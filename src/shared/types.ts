export type MarketCategory = 'FOREX' | 'CRYPTO' | 'STOCKS' | 'COMMODITIES' | 'INDICES';
export type Timeframe = 'M1' | 'M5' | 'M15' | 'M30' | 'H1' | 'H4' | 'D1' | 'W1';
export type OrderSide = 'BUY' | 'SELL';
export type SignalAction = 'BUY' | 'SELL' | 'HOLD';
export type OrderType = 'MARKET' | 'LIMIT' | 'STOP' | 'STOP_LIMIT';
export type OperatingMode = 'MANUAL' | 'AUTOMATED' | 'HYBRID';
export type TradingEnvironment = 'PAPER';
export type DataQuality = 'LIVE' | 'DELAYED' | 'REFERENCE_SIMULATED';
export type UserRole = 'USER' | 'READ_ONLY' | 'ADMIN' | 'SUPER_ADMIN';
export type BotStatus = 'RUNNING' | 'PAUSED' | 'STOPPED' | 'EMERGENCY_HALT';
export type EmergencyPolicy = 'HOLD_EXISTING' | 'CLOSE_WITH_CONFIRMATION' | 'TIGHTEN_STOPS';
export type StrategyTemplateType =
  | 'EMA_CROSSOVER'
  | 'RSI_REVERSAL'
  | 'MACD_MOMENTUM'
  | 'BOLLINGER_REVERSAL'
  | 'BREAKOUT'
  | 'TREND_FOLLOWING'
  | 'SUPPORT_RESISTANCE'
  | 'ATR_VOLATILITY'
  | 'MULTI_TIMEFRAME'
  | 'VOLUME_CONFIRMATION';

export interface InstrumentSpec {
  symbol: string;
  name: string;
  marketCategory: MarketCategory;
  instrumentType: 'FX_PAIR' | 'CRYPTO_SPOT' | 'EQUITY' | 'CFD_COMMODITY' | 'ETF_PROXY_INDEX' | 'FUTURES_REF';
  tradableProxy?: string;
  currency: string;
  decimals: number;
  pipSize: number;
  contractSize: number;
  minQty: number;
  qtyStep: number;
  basePrice: number;
  volatilityPct: number;
  baseSpreadBps: number;
  commissionBps: number;
  supportedOrderTypes: OrderType[];
  supportedTimeframes: Timeframe[];
  fractionalAllowed: boolean;
  expiryNote?: string;
  sessionHours: string;
  sectorOrGroup: string;
}

export interface MarketQuote {
  symbol: string;
  name: string;
  marketCategory: MarketCategory;
  instrumentType: InstrumentSpec['instrumentType'];
  tradableProxy?: string;
  bid: number;
  ask: number;
  last: number;
  open: number;
  high: number;
  low: number;
  change: number;
  changePct: number;
  volume: number;
  spreadBps: number;
  marketStatus: 'OPEN' | 'CLOSED' | 'PRE_MARKET';
  provider: string;
  dataQuality: DataQuality;
  currency: string;
  timestamp: string;
  stale: boolean;
}

export interface Candle {
  time: number; // Unix seconds UTC
  label: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface IndicatorSnapshot {
  timestamp: string;
  candleCount: number;
  sufficientData: boolean;
  ema9: number | null;
  ema20: number | null;
  ema50: number | null;
  ema100: number | null;
  ema200: number | null;
  sma20: number | null;
  sma50: number | null;
  sma200: number | null;
  rsi14: number | null;
  macd: { line: number | null; signal: number | null; histogram: number | null };
  stochastic: { k: number | null; d: number | null };
  cci20: number | null;
  williamsR14: number | null;
  atr14: number | null;
  bollinger: { upper: number | null; middle: number | null; lower: number | null; bandwidthPct: number | null };
  stdDev20: number | null;
  histVolatilityPct: number | null;
  adx14: { adx: number | null; plusDI: number | null; minusDI: number | null };
  obv: number | null;
  volumeMa20: number | null;
  vwap: number | null;
  supportLevels: number[];
  resistanceLevels: number[];
  trendClassification: 'BULLISH' | 'BEARISH' | 'SIDEWAYS' | 'INSUFFICIENT_DATA';
  momentumClassification: 'OVERBOUGHT' | 'OVERSOLD' | 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  volatilityClassification: 'LOW' | 'NORMAL' | 'HIGH' | 'EXTREME';
}

export interface RiskProfile {
  riskPerTradePct: number;
  dailyLossLimitPct: number;
  weeklyLossLimitPct: number;
  maxDrawdownPct: number;
  maxConcurrentPositions: number;
  maxExposurePct: number;
  maxSpreadBps: number;
  requireStopLoss: boolean;
  emergencyPolicy: EmergencyPolicy;
  emergencyLevel: 0 | 1 | 2 | 3;
}

export interface RiskCheckItem {
  rule: string;
  passed: boolean;
  detail: string;
}

export interface RiskDecision {
  approved: boolean;
  reason: string;
  suggestedQty: number;
  monetaryRisk: number;
  estimatedExposure: number;
  estimatedFees: number;
  estimatedSpreadCost: number;
  riskPctOfEquity: number;
  checks: RiskCheckItem[];
}

export interface AIAnalysisReport {
  symbol: string;
  marketCategory: MarketCategory;
  timeframe: Timeframe;
  timestamp: string;
  dataSource: string;
  dataQuality: DataQuality;
  action: SignalAction;
  confidence: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskReward: number;
  trend: string;
  trendStrength: string;
  volatility: string;
  momentum: string;
  supportLevels: number[];
  resistanceLevels: number[];
  detectedSummary: string;
  supportingIndicators: string[];
  marketConditions: string;
  invalidation: string;
  riskObservations: string;
  explanation: string;
  indicators: IndicatorSnapshot;
}

export interface BacktestTrade {
  id: number;
  side: OrderSide;
  entryTime: string;
  exitTime: string;
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  grossPnl: number;
  fees: number;
  netPnl: number;
  returnPct: number;
  reason: string;
}

export interface BacktestResult {
  strategyName: string;
  templateType: StrategyTemplateType;
  symbol: string;
  marketCategory: MarketCategory;
  timeframe: Timeframe;
  startingCapital: number;
  finalEquity: number;
  netReturnPct: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  profitFactor: number;
  avgWin: number;
  avgLoss: number;
  maxDrawdownPct: number;
  sharpeRatio: number;
  totalFees: number;
  equityCurve: { idx: number; label: string; equity: number; drawdownPct: number }[];
  monthlyReturns: { period: string; returnPct: number }[];
  trades: BacktestTrade[];
  walkForward: { inSampleReturnPct: number; outOfSampleReturnPct: number; degradationPct: number };
  monteCarlo: { p10ReturnPct: number; p50ReturnPct: number; p90ReturnPct: number; worstDrawdownPct: number };
  disclaimer: string;
}

export interface BrokerCapability {
  provider: string;
  label: string;
  markets: MarketCategory[];
  orderTypes: OrderType[];
  sandboxAvailable: boolean;
  liveEnabledInApp: boolean;
  description: string;
}

export interface EconomicEvent {
  id: string;
  time: string;
  currency: string;
  event: string;
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  forecast: string;
  previous: string;
  category: MarketCategory;
}

export interface MarketNewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  marketCategory: MarketCategory;
  symbol: string;
  sentiment: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL';
  publishedAt: string;
}
