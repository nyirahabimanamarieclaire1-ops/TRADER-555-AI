import 'dotenv/config';
import http from 'http';
import path from 'path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  BROKER_CAPABILITIES,
  ECONOMIC_CALENDAR,
  INSTRUMENTS,
  MARKET_NEWS_SEED,
  STRATEGY_TEMPLATES,
  getInstrument,
} from './src/shared/instruments.ts';
import { computeIndicatorSnapshot } from './src/shared/indicators.ts';
import { DEFAULT_RISK_PROFILE, evaluateOrderRisk, roundMoney, calculateNotionalExposure } from './src/shared/riskEngine.ts';
import { runBacktest } from './src/shared/strategyAndBacktest.ts';
import type { MarketCategory, RiskProfile, StrategyTemplateType, Timeframe } from './src/shared/types.ts';
import { MarketDataService } from './server/marketDataService.ts';
import { generateGeminiAnalysis } from './server/aiService.ts';
import { PaperTradingWorker } from './server/paperWorker.ts';
import {
  attachRequestId,
  encryptSecret,
  getAllowedOrigins,
  requireAdmin,
  requireAuth,
  safeLog,
  verifyBearerToken,
  type AuthRequest,
} from './server/security.ts';

const PORT = 3000;
const app = express();
const server = http.createServer(app);
const marketData = new MarketDataService();

// Authenticated WebSocket client registry
interface WsClient {
  ws: WebSocket;
  userId: string | null;
  subscribedChannels: Set<string>;
  lastPing: number;
  messageCountWindow: number;
  windowStart: number;
}
const wsClients = new Set<WsClient>();

function broadcastToUser(userId: string, event: object): void {
  const payload = JSON.stringify(event);
  for (const client of wsClients) {
    if (client.userId === userId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function broadcastQuotes(quotes: unknown[]): void {
  const payload = JSON.stringify({ type: 'QUOTES_UPDATE', data: quotes, timestamp: new Date().toISOString() });
  for (const client of wsClients) {
    if (client.subscribedChannels.has('markets') && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

const worker = new PaperTradingWorker(marketData, (evt) => {
  broadcastToUser(evt.userId, evt);
});

// Server-side encrypted credential vault (never returned in API responses or written to Firestore)
const encryptedCredentialVault = new Map<string, { ciphertext: string; iv: string; tag: string; provider: string; updatedAt: string }>();

// Per-user idempotency key cache for duplicate-order prevention
const serverIdempotencyKeys = new Map<string, Set<string>>();

// ---------- Security & Middleware ----------
app.set('trust proxy', 1);
app.use(attachRequestId);
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  frameguard: false, // Required for AI Studio iframe embedding
}));
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const allowed = getAllowedOrigins();
    if (allowed.includes(origin) || /\.run\.app$/.test(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true,
}));
app.use(express.json({ limit: '512kb' }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Rate limit exceeded. Please retry shortly.' },
});
app.use('/api/v1/', apiLimiter);

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  message: { error: 'AI analysis rate limit exceeded. Please wait a minute.' },
});

// ---------- Validation Schemas ----------
const RiskProfileSchema = z.object({
  riskPerTradePct: z.number().min(0.05).max(5),
  dailyLossLimitPct: z.number().min(0.25).max(20),
  weeklyLossLimitPct: z.number().min(0.5).max(40).default(4),
  maxDrawdownPct: z.number().min(1).max(50),
  maxConcurrentPositions: z.number().int().min(1).max(50),
  maxExposurePct: z.number().min(5).max(200).default(60),
  maxSpreadBps: z.number().min(1).max(500).default(25),
  requireStopLoss: z.boolean(),
  emergencyPolicy: z.enum(['HOLD_EXISTING', 'CLOSE_WITH_CONFIRMATION', 'TIGHTEN_STOPS']),
  emergencyLevel: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
});

const PaperOrderValidateSchema = z.object({
  accountId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  idempotencyKey: z.string().min(4).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  symbol: z.string().min(1).max(32),
  side: z.enum(['BUY', 'SELL']),
  orderType: z.enum(['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT']),
  quantity: z.number().positive().max(10000000),
  requestedPrice: z.number().positive().optional(),
  stopLoss: z.number().positive().optional().nullable(),
  takeProfit: z.number().positive().optional().nullable(),
  equity: z.number().positive(),
  availableBalance: z.number().nonnegative(),
  dailyPnl: z.number().default(0),
  peakEquity: z.number().positive(),
  openPositionsCount: z.number().int().min(0).default(0),
  currentExposure: z.number().min(0).default(0),
  riskProfile: RiskProfileSchema.default(DEFAULT_RISK_PROFILE),
});

const BacktestSchema = z.object({
  strategyName: z.string().min(1).max(100),
  templateType: z.enum([
    'EMA_CROSSOVER', 'RSI_REVERSAL', 'MACD_MOMENTUM', 'BOLLINGER_REVERSAL',
    'BREAKOUT', 'TREND_FOLLOWING', 'SUPPORT_RESISTANCE', 'ATR_VOLATILITY',
    'MULTI_TIMEFRAME', 'VOLUME_CONFIRMATION',
  ]),
  symbol: z.string().min(1).max(32),
  timeframe: z.enum(['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1']).default('H1'),
  startingCapital: z.number().min(100).max(10000000).default(10000),
  commissionBps: z.number().min(0).max(100).default(2),
  spreadBps: z.number().min(0).max(100).default(2),
  slippageBps: z.number().min(0).max(100).default(1),
  riskPerTradePct: z.number().min(0.1).max(5).default(0.5),
  stopLossPct: z.number().min(0.2).max(20).default(1.2),
  takeProfitPct: z.number().min(0.2).max(40).default(2.6),
  candleCount: z.number().int().min(80).max(300).default(220),
});

// ---------- Public Market & System Endpoints ----------
app.get('/api/v1/system/health', (_req, res) => {
  res.json({
    status: 'OK',
    service: 'TRADER 555 AI',
    environment: 'PAPER_ISOLATED',
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    providers: marketData.getProviderStatuses(),
    worker: worker.getStatusSummary(),
    wsConnections: wsClients.size,
  });
});

app.get('/api/v1/markets/overview', (_req, res) => {
  const quotes = marketData.getAllQuotes();
  const categories: MarketCategory[] = ['FOREX', 'CRYPTO', 'STOCKS', 'COMMODITIES', 'INDICES'];
  const summary = categories.map((cat) => {
    const items = quotes.filter((q) => q.marketCategory === cat);
    const gainers = items.filter((q) => q.changePct > 0).length;
    const avgChangePct = items.length ? roundMoney(items.reduce((a, b) => a + b.changePct, 0) / items.length, 2) : 0;
    return { category: cat, count: items.length, gainers, avgChangePct, status: items[0]?.marketStatus ?? 'OPEN' };
  });
  res.json({ categories: summary, providers: marketData.getProviderStatuses(), timestamp: new Date().toISOString() });
});

app.get('/api/v1/instruments', (req, res) => {
  const cat = typeof req.query.category === 'string' ? req.query.category.toUpperCase() : undefined;
  const list = cat ? INSTRUMENTS.filter((i) => i.marketCategory === cat) : INSTRUMENTS;
  res.json({ instruments: list });
});

app.get('/api/v1/market-data/quotes', (req, res) => {
  const cat = typeof req.query.category === 'string' ? req.query.category.toUpperCase() as MarketCategory : undefined;
  res.json({ quotes: marketData.getAllQuotes(cat), timestamp: new Date().toISOString() });
});

app.get('/api/v1/market-data/candles', async (req, res) => {
  const symbol = typeof req.query.symbol === 'string' ? req.query.symbol : '';
  const timeframe = (typeof req.query.timeframe === 'string' ? req.query.timeframe : 'H1') as Timeframe;
  const limit = Number(req.query.limit ?? 160);
  const spec = getInstrument(symbol);
  if (!spec) {
    res.status(404).json({ error: `Instrument not found: ${symbol}` });
    return;
  }
  try {
    const data = await marketData.getCandles(symbol, timeframe, Number.isFinite(limit) ? limit : 160);
    const indicators = computeIndicatorSnapshot(data.candles, spec.decimals);
    res.json({ symbol, timeframe, spec, quote: marketData.getQuote(symbol), ...data, indicators });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load candles' });
  }
});

app.get('/api/v1/market-data/calendar', (_req, res) => {
  res.json({ events: ECONOMIC_CALENDAR });
});

app.get('/api/v1/market-data/news', (_req, res) => {
  res.json({ items: MARKET_NEWS_SEED });
});

app.get('/api/v1/strategies/templates', (_req, res) => {
  res.json({ templates: STRATEGY_TEMPLATES });
});

app.get('/api/v1/brokers/capabilities', (_req, res) => {
  res.json({ brokers: BROKER_CAPABILITIES, liveRoutingBlocked: true });
});

// ---------- Protected Trading, AI, Risk & Backtesting Endpoints ----------
app.post('/api/v1/ai/analyze', requireAuth, aiLimiter, async (req: AuthRequest, res) => {
  const schema = z.object({
    symbol: z.string().min(1).max(32),
    timeframe: z.enum(['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1']).default('H1'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request parameters', details: parsed.error.flatten() });
    return;
  }
  const spec = getInstrument(parsed.data.symbol);
  if (!spec) {
    res.status(404).json({ error: `Unknown instrument: ${parsed.data.symbol}` });
    return;
  }
  try {
    const { candles, dataSource, dataQuality } = await marketData.getCandles(spec.symbol, parsed.data.timeframe, 180);
    const report = await generateGeminiAnalysis(spec, parsed.data.timeframe, candles, dataSource, dataQuality);
    safeLog('INFO', 'ai_analysis_generated', { uid: req.user?.uid, symbol: spec.symbol, action: report.action });
    res.json({ report });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI analysis failed';
    safeLog('ERROR', 'ai_analysis_error', { uid: req.user?.uid, symbol: spec.symbol, error: msg });
    res.status(502).json({ error: msg });
  }
});

app.post('/api/v1/risk/evaluate', requireAuth, (req: AuthRequest, res) => {
  const parsed = PaperOrderValidateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid risk payload', details: parsed.error.flatten() });
    return;
  }
  const spec = getInstrument(parsed.data.symbol);
  const quote = marketData.getQuote(parsed.data.symbol);
  if (!spec || !quote) {
    res.status(404).json({ error: 'Instrument unavailable' });
    return;
  }
  const entry = parsed.data.requestedPrice ?? (parsed.data.side === 'BUY' ? quote.ask : quote.bid);
  const decision = evaluateOrderRisk({
    profile: parsed.data.riskProfile as RiskProfile,
    spec,
    side: parsed.data.side,
    quantity: parsed.data.quantity,
    entryPrice: entry,
    stopLoss: parsed.data.stopLoss,
    takeProfit: parsed.data.takeProfit,
    spreadBps: quote.spreadBps,
    quoteStale: quote.stale,
    equity: parsed.data.equity,
    availableBalance: parsed.data.availableBalance,
    dailyPnl: parsed.data.dailyPnl,
    peakEquity: parsed.data.peakEquity,
    openPositionsCount: parsed.data.openPositionsCount,
    currentExposure: parsed.data.currentExposure,
    idempotencyKey: parsed.data.idempotencyKey,
    seenIdempotencyKeys: serverIdempotencyKeys.get(req.user!.uid),
  });
  res.json({ decision, quote });
});

app.post('/api/v1/paper/execute', requireAuth, (req: AuthRequest, res) => {
  const parsed = PaperOrderValidateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid paper order payload', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const spec = getInstrument(d.symbol);
  const quote = marketData.getQuote(d.symbol);
  if (!spec || !quote) {
    res.status(404).json({ error: `Unknown instrument: ${d.symbol}` });
    return;
  }
  if (!spec.supportedOrderTypes.includes(d.orderType)) {
    res.status(400).json({ error: `Order type ${d.orderType} is not supported for ${spec.symbol}` });
    return;
  }

  const uid = req.user!.uid;
  if (!serverIdempotencyKeys.has(uid)) serverIdempotencyKeys.set(uid, new Set());
  const keySet = serverIdempotencyKeys.get(uid)!;

  const entryPrice = d.orderType === 'MARKET'
    ? (d.side === 'BUY' ? quote.ask : quote.bid)
    : (d.requestedPrice ?? quote.last);

  const decision = evaluateOrderRisk({
    profile: d.riskProfile as RiskProfile,
    spec,
    side: d.side,
    quantity: d.quantity,
    entryPrice,
    stopLoss: d.stopLoss,
    takeProfit: d.takeProfit,
    spreadBps: quote.spreadBps,
    quoteStale: quote.stale,
    equity: d.equity,
    availableBalance: d.availableBalance,
    dailyPnl: d.dailyPnl,
    peakEquity: d.peakEquity,
    openPositionsCount: d.openPositionsCount,
    currentExposure: d.currentExposure,
    idempotencyKey: d.idempotencyKey,
    seenIdempotencyKeys: keySet,
  });

  if (!decision.approved) {
    safeLog('WARN', 'paper_order_rejected', { uid, symbol: spec.symbol, side: d.side, reason: decision.reason });
    res.status(422).json({
      approved: false,
      environment: 'PAPER',
      status: 'REJECTED',
      rejectionReason: decision.reason,
      decision,
    });
    return;
  }

  keySet.add(d.idempotencyKey);
  const slippageBps = d.orderType === 'MARKET' ? 1.5 : 0;
  const slipFactor = d.side === 'BUY' ? 1 + slippageBps / 10000 : 1 - slippageBps / 10000;
  const fillPrice = d.orderType === 'MARKET' ? roundMoney(entryPrice * slipFactor, spec.decimals) : roundMoney(entryPrice, spec.decimals);
  const exposure = calculateNotionalExposure(spec, d.quantity, fillPrice);
  const slippageCost = roundMoney(exposure * (slippageBps / 10000));

  const execution = {
    environment: 'PAPER' as const,
    status: d.orderType === 'MARKET' ? ('FILLED' as const) : ('PENDING' as const),
    symbol: spec.symbol,
    marketCategory: spec.marketCategory,
    side: d.side,
    orderType: d.orderType,
    quantity: d.quantity,
    requestedPrice: entryPrice,
    fillPrice,
    stopLoss: d.stopLoss ?? 0,
    takeProfit: d.takeProfit ?? 0,
    fee: decision.estimatedFees,
    spreadCost: decision.estimatedSpreadCost,
    slippageCost,
    exposure: roundMoney(exposure),
    idempotencyKey: d.idempotencyKey,
    executedAt: new Date().toISOString(),
  };

  broadcastToUser(uid, { type: 'ORDER_EXECUTION', execution });
  safeLog('INFO', 'paper_order_executed', { uid, symbol: spec.symbol, side: d.side, qty: d.quantity, env: 'PAPER' });
  res.json({ approved: true, execution, decision });
});

app.post('/api/v1/backtests/run', requireAuth, async (req: AuthRequest, res) => {
  const parsed = BacktestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid backtest configuration', details: parsed.error.flatten() });
    return;
  }
  const c = parsed.data;
  const spec = getInstrument(c.symbol);
  if (!spec) {
    res.status(404).json({ error: `Unknown instrument: ${c.symbol}` });
    return;
  }
  try {
    const { candles, dataSource, dataQuality } = await marketData.getCandles(spec.symbol, c.timeframe, c.candleCount);
    const result = runBacktest({
      strategyName: c.strategyName,
      templateType: c.templateType as StrategyTemplateType,
      spec,
      timeframe: c.timeframe,
      candles,
      startingCapital: c.startingCapital,
      commissionBps: c.commissionBps,
      spreadBps: c.spreadBps,
      slippageBps: c.slippageBps,
      riskPerTradePct: c.riskPerTradePct,
      stopLossPct: c.stopLossPct,
      takeProfitPct: c.takeProfitPct,
    });
    res.json({ result, dataSource, dataQuality });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Backtest failed' });
  }
});

// ---------- Automated Paper Worker Endpoints ----------
app.get('/api/v1/workers', requireAuth, (req: AuthRequest, res) => {
  res.json({
    summary: worker.getStatusSummary(),
    bots: worker.getUserBots(req.user!.uid),
  });
});

app.post('/api/v1/workers/sync', requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({
    id: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
    name: z.string().min(1).max(80),
    strategyId: z.string().min(1).max(128),
    templateType: z.enum([
      'EMA_CROSSOVER', 'RSI_REVERSAL', 'MACD_MOMENTUM', 'BOLLINGER_REVERSAL',
      'BREAKOUT', 'TREND_FOLLOWING', 'SUPPORT_RESISTANCE', 'ATR_VOLATILITY',
      'MULTI_TIMEFRAME', 'VOLUME_CONFIRMATION',
    ]),
    accountId: z.string().min(1).max(128),
    marketCategory: z.enum(['FOREX', 'CRYPTO', 'STOCKS', 'COMMODITIES', 'INDICES']),
    symbol: z.string().min(1).max(32),
    timeframe: z.enum(['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1']),
    stopLossPct: z.number().min(0.2).max(20).default(1.2),
    takeProfitPct: z.number().min(0.2).max(40).default(2.6),
    status: z.enum(['RUNNING', 'PAUSED', 'STOPPED', 'EMERGENCY_HALT']),
    riskProfile: RiskProfileSchema.default(DEFAULT_RISK_PROFILE),
    equity: z.number().positive(),
    availableBalance: z.number().nonnegative(),
    openPositionsCount: z.number().int().min(0).default(0),
    currentExposure: z.number().min(0).default(0),
    dailyPnl: z.number().default(0),
    peakEquity: z.number().positive(),
    tradesExecuted: z.number().int().min(0).default(0),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid worker payload', details: parsed.error.flatten() });
    return;
  }
  const bot = worker.upsertBot({ ...parsed.data, userId: req.user!.uid, riskProfile: parsed.data.riskProfile as RiskProfile });
  const { seenKeys: _omit, ...safeBot } = bot;
  res.json({ bot: safeBot });
});

app.post('/api/v1/workers/:botId/control', requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({ status: z.enum(['RUNNING', 'PAUSED', 'STOPPED', 'EMERGENCY_HALT']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }
  const updated = worker.setBotStatus(req.user!.uid, String(req.params.botId), parsed.data.status);
  if (!updated) {
    res.status(404).json({ error: 'Bot not found for this user' });
    return;
  }
  const { seenKeys: _omit, ...safeBot } = updated;
  res.json({ bot: safeBot });
});

app.post('/api/v1/risk/emergency', requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({ level: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid emergency level' });
    return;
  }
  const affectedBots = parsed.data.level > 0 ? worker.emergencyHaltUser(req.user!.uid, parsed.data.level as 1 | 2 | 3) : 0;
  res.json({ level: parsed.data.level, affectedBots, timestamp: new Date().toISOString() });
});

// Encrypted Broker Credentials Vault Endpoint (stores AES-256-GCM ciphertext only, never echoed)
app.post('/api/v1/brokers/:connId/credentials', requireAuth, (req: AuthRequest, res) => {
  const schema = z.object({
    provider: z.string().min(1).max(64),
    apiKey: z.string().min(8).max(256),
    apiSecret: z.string().min(8).max(256),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid credential payload' });
    return;
  }
  const vaultKey = `${req.user!.uid}:${req.params.connId}`;
  const encrypted = encryptSecret(JSON.stringify({ apiKey: parsed.data.apiKey, apiSecret: parsed.data.apiSecret }));
  encryptedCredentialVault.set(vaultKey, { ...encrypted, provider: parsed.data.provider, updatedAt: new Date().toISOString() });
  safeLog('INFO', 'broker_credentials_encrypted', { uid: req.user!.uid, provider: parsed.data.provider });
  res.json({ stored: true, encrypted: true, algorithm: 'AES-256-GCM', liveRoutingBlocked: true });
});

app.delete('/api/v1/brokers/:connId/credentials', requireAuth, (req: AuthRequest, res) => {
  const vaultKey = `${req.user!.uid}:${req.params.connId}`;
  const removed = encryptedCredentialVault.delete(vaultKey);
  res.json({ revoked: removed });
});

// Admin-only system health metrics
app.get('/api/v1/admin/overview', requireAuth, requireAdmin, (_req, res) => {
  res.json({
    worker: worker.getStatusSummary(),
    providers: marketData.getProviderStatuses(),
    wsConnections: wsClients.size,
    encryptedCredentialsCount: encryptedCredentialVault.size,
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// ---------- Authenticated WebSocket Server (/ws) ----------
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  const client: WsClient = {
    ws,
    userId: null,
    subscribedChannels: new Set(['markets']),
    lastPing: Date.now(),
    messageCountWindow: 0,
    windowStart: Date.now(),
  };
  wsClients.add(client);

  ws.send(JSON.stringify({
    type: 'CONNECTED',
    quotes: marketData.getAllQuotes(),
    timestamp: new Date().toISOString(),
  }));

  ws.on('message', async (raw) => {
    const now = Date.now();
    if (now - client.windowStart > 10000) {
      client.windowStart = now;
      client.messageCountWindow = 0;
    }
    if (++client.messageCountWindow > 40) return; // Per-socket rate limit

    try {
      const msg = JSON.parse(raw.toString()) as { type?: string; token?: string; channel?: string };
      if (msg.type === 'PING') {
        client.lastPing = now;
        ws.send(JSON.stringify({ type: 'PONG', timestamp: new Date().toISOString() }));
        return;
      }
      if (msg.type === 'AUTH' && typeof msg.token === 'string') {
        const decoded = await verifyBearerToken(msg.token);
        if (decoded) {
          client.userId = decoded.uid;
          client.subscribedChannels.add('private');
          ws.send(JSON.stringify({ type: 'AUTH_OK', uid: decoded.uid }));
        } else {
          ws.send(JSON.stringify({ type: 'AUTH_ERROR', error: 'Invalid token' }));
        }
        return;
      }
      if (msg.type === 'SUBSCRIBE' && msg.channel === 'markets') {
        client.subscribedChannels.add('markets');
      }
    } catch {
      // Ignore malformed messages safely
    }
  });

  ws.on('close', () => {
    wsClients.delete(client);
  });
});

// Market feed refresh + WS broadcast loop
void marketData.refreshLiveProviders();
setInterval(() => {
  void marketData.refreshLiveProviders();
}, 45000);

setInterval(() => {
  const quotes = marketData.stepReferenceTicks();
  broadcastQuotes(quotes);
}, 3500);

worker.startLoop(15000);

// ---------- Vite Dev Middleware / Production Static Assets ----------
async function start() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    safeLog('INFO', 'server_started', { port: PORT, env: process.env.NODE_ENV ?? 'development' });
  });
}

void start();
