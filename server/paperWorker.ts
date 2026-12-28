import crypto from 'crypto';
import { getInstrument } from '../src/shared/instruments.ts';
import { evaluateOrderRisk, roundMoney, calculateNotionalExposure, calculatePositionSize } from '../src/shared/riskEngine.ts';
import { evaluateStrategyAtIndex } from '../src/shared/strategyAndBacktest.ts';
import { calcADX, calcATR, calcBollingerBands, calcEMA, calcMACD, calcRSI, calcSMA } from '../src/shared/indicators.ts';
import type { BotStatus, MarketCategory, MarketQuote, OrderSide, RiskProfile, StrategyTemplateType, Timeframe } from '../src/shared/types.ts';
import type { MarketDataService } from './marketDataService.ts';
import { safeLog } from './security.ts';

export interface ActiveWorkerBot {
  id: string;
  userId: string;
  name: string;
  strategyId: string;
  templateType: StrategyTemplateType;
  accountId: string;
  marketCategory: MarketCategory;
  symbol: string;
  timeframe: Timeframe;
  stopLossPct: number;
  takeProfitPct: number;
  status: BotStatus;
  riskProfile: RiskProfile;
  equity: number;
  availableBalance: number;
  openPositionsCount: number;
  currentExposure: number;
  dailyPnl: number;
  peakEquity: number;
  tradesExecuted: number;
  lastSignal: string | null;
  lastHeartbeat: string;
  lastError: string | null;
  seenKeys: Set<string>;
}

export interface WorkerExecutionEvent {
  type: 'BOT_STATUS' | 'BOT_ORDER_EXECUTED' | 'BOT_ORDER_REJECTED' | 'BOT_HEARTBEAT';
  userId: string;
  botId: string;
  payload: Record<string, unknown>;
  timestamp: string;
}

/**
 * Isolated Automated & Hybrid Paper Execution Worker.
 * Physically locked to environment = 'PAPER'. Cannot access or route to any live broker.
 */
export class PaperTradingWorker {
  private bots = new Map<string, ActiveWorkerBot>();
  private marketData: MarketDataService;
  private emitEvent: (evt: WorkerExecutionEvent) => void;
  private timer: NodeJS.Timeout | null = null;
  private evaluationCount = 0;

  constructor(marketData: MarketDataService, emitEvent: (evt: WorkerExecutionEvent) => void) {
    this.marketData = marketData;
    this.emitEvent = emitEvent;
  }

  public startLoop(intervalMs = 15000): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, intervalMs);
    safeLog('INFO', 'paper_worker_loop_started', { intervalMs, environment: 'PAPER' });
  }

  public stopLoop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public getStatusSummary() {
    const all = Array.from(this.bots.values());
    return {
      environment: 'PAPER',
      loopRunning: Boolean(this.timer),
      totalBots: all.length,
      runningBots: all.filter((b) => b.status === 'RUNNING').length,
      pausedBots: all.filter((b) => b.status === 'PAUSED').length,
      evaluations: this.evaluationCount,
    };
  }

  public getUserBots(userId: string): Omit<ActiveWorkerBot, 'seenKeys'>[] {
    return Array.from(this.bots.values())
      .filter((b) => b.userId === userId)
      .map(({ seenKeys: _omit, ...rest }) => rest);
  }

  public upsertBot(bot: Omit<ActiveWorkerBot, 'seenKeys' | 'lastHeartbeat' | 'lastError' | 'lastSignal'>): ActiveWorkerBot {
    const existing = this.bots.get(bot.id);
    if (existing && existing.userId !== bot.userId) {
      throw new Error('Forbidden: bot belongs to another user');
    }
    const merged: ActiveWorkerBot = {
      ...bot,
      seenKeys: existing?.seenKeys ?? new Set<string>(),
      lastHeartbeat: new Date().toISOString(),
      lastError: null,
      lastSignal: existing?.lastSignal ?? null,
    };
    this.bots.set(bot.id, merged);
    this.emitEvent({
      type: 'BOT_STATUS',
      userId: bot.userId,
      botId: bot.id,
      payload: { status: merged.status, name: merged.name, symbol: merged.symbol },
      timestamp: merged.lastHeartbeat,
    });
    return merged;
  }

  public setBotStatus(userId: string, botId: string, status: BotStatus): ActiveWorkerBot | null {
    const bot = this.bots.get(botId);
    if (!bot || bot.userId !== userId) return null;
    bot.status = status;
    bot.lastHeartbeat = new Date().toISOString();
    this.emitEvent({
      type: 'BOT_STATUS',
      userId,
      botId,
      payload: { status, name: bot.name, symbol: bot.symbol },
      timestamp: bot.lastHeartbeat,
    });
    return bot;
  }

  public emergencyHaltUser(userId: string, level: 1 | 2 | 3): number {
    let affected = 0;
    const now = new Date().toISOString();
    for (const bot of this.bots.values()) {
      if (bot.userId !== userId) continue;
      bot.status = level === 1 ? 'PAUSED' : level === 2 ? 'STOPPED' : 'EMERGENCY_HALT';
      bot.riskProfile.emergencyLevel = level;
      bot.lastHeartbeat = now;
      affected++;
      this.emitEvent({
        type: 'BOT_STATUS',
        userId,
        botId: bot.id,
        payload: { status: bot.status, emergencyLevel: level },
        timestamp: now,
      });
    }
    safeLog('WARN', 'user_emergency_halt', { userId, level, affectedBots: affected });
    return affected;
  }

  public async evaluateBotNow(bot: ActiveWorkerBot): Promise<void> {
    if (bot.status !== 'RUNNING') return;
    const spec = getInstrument(bot.symbol);
    const quote: MarketQuote | undefined = this.marketData.getQuote(bot.symbol);
    if (!spec || !quote) {
      bot.lastError = `Missing spec or quote for ${bot.symbol}`;
      return;
    }

    try {
      const { candles } = await this.marketData.getCandles(bot.symbol, bot.timeframe, 120);
      const closes = candles.map((c) => c.close);
      const volumes = candles.map((c) => c.volume);
      const pre = {
        ema9: calcEMA(closes, 9),
        ema20: calcEMA(closes, 20),
        ema50: calcEMA(closes, 50),
        sma50: calcSMA(closes, 50),
        rsi14: calcRSI(closes, 14),
        macd: calcMACD(closes, 12, 26, 9),
        bb: calcBollingerBands(closes, 20, 2),
        atr14: calcATR(candles, 14),
        adx: calcADX(candles, 14),
        volMa20: calcSMA(volumes, 20),
      };

      const sig = evaluateStrategyAtIndex(bot.templateType, candles, candles.length - 1, pre);
      bot.lastSignal = `${sig.action} (${sig.confidence}%) — ${sig.reason}`;
      bot.lastHeartbeat = new Date().toISOString();
      bot.lastError = null;
      this.evaluationCount++;

      if (sig.action === 'BUY' || sig.action === 'SELL') {
        const side: OrderSide = sig.action;
        const entryPrice = side === 'BUY' ? quote.ask : quote.bid;
        const sl = side === 'BUY'
          ? roundMoney(entryPrice * (1 - bot.stopLossPct / 100), spec.decimals)
          : roundMoney(entryPrice * (1 + bot.stopLossPct / 100), spec.decimals);
        const tp = side === 'BUY'
          ? roundMoney(entryPrice * (1 + bot.takeProfitPct / 100), spec.decimals)
          : roundMoney(entryPrice * (1 - bot.takeProfitPct / 100), spec.decimals);

        const qty = calculatePositionSize(bot.equity, bot.riskProfile.riskPerTradePct, spec, entryPrice, sl);
        const idempotencyKey = `bot_${bot.id}_${candles[candles.length - 1].time}`;

        const decision = evaluateOrderRisk({
          profile: bot.riskProfile,
          spec,
          side,
          quantity: qty,
          entryPrice,
          stopLoss: sl,
          takeProfit: tp,
          spreadBps: quote.spreadBps,
          quoteStale: quote.stale,
          equity: bot.equity,
          availableBalance: bot.availableBalance,
          dailyPnl: bot.dailyPnl,
          peakEquity: bot.peakEquity,
          openPositionsCount: bot.openPositionsCount,
          currentExposure: bot.currentExposure,
          idempotencyKey,
          seenIdempotencyKeys: bot.seenKeys,
        });

        if (!decision.approved) {
          this.emitEvent({
            type: 'BOT_ORDER_REJECTED',
            userId: bot.userId,
            botId: bot.id,
            payload: { symbol: spec.symbol, side, reason: decision.reason },
            timestamp: bot.lastHeartbeat,
          });
          return;
        }

        bot.seenKeys.add(idempotencyKey);
        const exposure = calculateNotionalExposure(spec, qty, entryPrice);
        const slippageCost = roundMoney(exposure * 0.0002);
        const fillPrice = roundMoney(side === 'BUY' ? entryPrice * 1.0002 : entryPrice * 0.9998, spec.decimals);
        bot.tradesExecuted++;

        this.emitEvent({
          type: 'BOT_ORDER_EXECUTED',
          userId: bot.userId,
          botId: bot.id,
          payload: {
            environment: 'PAPER',
            orderId: `pord_${crypto.randomUUID().slice(0, 12)}`,
            idempotencyKey,
            accountId: bot.accountId,
            strategyId: bot.strategyId,
            symbol: spec.symbol,
            marketCategory: spec.marketCategory,
            side,
            orderType: 'MARKET',
            quantity: qty,
            requestedPrice: entryPrice,
            fillPrice,
            stopLoss: sl,
            takeProfit: tp,
            fee: decision.estimatedFees,
            spreadCost: decision.estimatedSpreadCost,
            slippageCost,
            source: 'AUTOMATED',
            reason: sig.reason,
          },
          timestamp: bot.lastHeartbeat,
        });
      }
    } catch (err) {
      bot.lastError = err instanceof Error ? err.message : 'Worker evaluation error';
      safeLog('ERROR', 'bot_evaluation_error', { botId: bot.id, err: bot.lastError });
    }
  }

  private async tick(): Promise<void> {
    const running = Array.from(this.bots.values()).filter((b) => b.status === 'RUNNING');
    for (const bot of running) {
      await this.evaluateBotNow(bot);
    }
  }
}
