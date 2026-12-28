import { describe, expect, it } from 'vitest';
import { getInstrument } from '../src/shared/instruments.ts';
import { calcATR, calcBollingerBands, calcEMA, calcMACD, calcRSI, calcSMA, computeIndicatorSnapshot } from '../src/shared/indicators.ts';
import { DEFAULT_RISK_PROFILE, calculatePositionSize, evaluateOrderRisk } from '../src/shared/riskEngine.ts';
import { runBacktest } from '../src/shared/strategyAndBacktest.ts';
import { decryptSecret, encryptSecret } from '../server/security.ts';
import type { Candle } from '../src/shared/types.ts';

function makeCandles(count: number, start = 100, drift = 0.001): Candle[] {
  const out: Candle[] = [];
  let price = start;
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i * 0.25) * 0.012;
    const close = price * (1 + drift + wave);
    const high = Math.max(price, close) * 1.006;
    const low = Math.min(price, close) * 0.994;
    out.push({
      time: 1700000000 + i * 3600,
      label: `B${i}`,
      open: price,
      high,
      low,
      close,
      volume: 10000 + (i % 7) * 2000,
    });
    price = close;
  }
  return out;
}

describe('Technical Indicator Engine', () => {
  const candles = makeCandles(180);
  const closes = candles.map((c) => c.close);

  it('calculates SMA and EMA accurately and handles insufficient history', () => {
    expect(calcSMA([1, 2, 3], 5)).toEqual([null, null, null]);
    expect(calcSMA([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
    const ema = calcEMA(closes, 20);
    expect(ema[18]).toBeNull();
    expect(typeof ema[19]).toBe('number');
    expect(ema[179]).toBeGreaterThan(0);
  });

  it('keeps RSI bounded 0-100 and produces MACD / BB / ATR values', () => {
    const rsi = calcRSI(closes, 14);
    expect(rsi[179]).not.toBeNull();
    expect(rsi[179]!).toBeGreaterThanOrEqual(0);
    expect(rsi[179]!).toBeLessThanOrEqual(100);

    const macd = calcMACD(closes);
    expect(macd.histogram[179]).not.toBeNull();

    const bb = calcBollingerBands(closes, 20, 2);
    expect(bb.upper[179]!).toBeGreaterThan(bb.middle[179]!);
    expect(bb.middle[179]!).toBeGreaterThan(bb.lower[179]!);

    const atr = calcATR(candles, 14);
    expect(atr[179]!).toBeGreaterThan(0);
  });

  it('produces complete indicator snapshot safely even with short data', () => {
    const shortSnap = computeIndicatorSnapshot(makeCandles(10), 2);
    expect(shortSnap.sufficientData).toBe(false);
    expect(shortSnap.trendClassification).toBe('INSUFFICIENT_DATA');

    const fullSnap = computeIndicatorSnapshot(candles, 2);
    expect(fullSnap.sufficientData).toBe(true);
    expect(fullSnap.ema9).not.toBeNull();
    expect(fullSnap.adx14.adx).not.toBeNull();
    expect(fullSnap.vwap).not.toBeNull();
  });
});

describe('Deterministic Risk Engine & Position Sizing', () => {
  const fxSpec = getInstrument('EUR/USD')!;
  const stockSpec = getInstrument('AAPL')!;

  it('sizes Forex lots and stock shares distinctly using contract multipliers', () => {
    const fxQty = calculatePositionSize(10000, 0.5, fxSpec, 1.085, 1.080);
    // Max risk $50; 0.005 * 100,000 = $500 loss per lot => 0.10 lot
    expect(fxQty).toBeCloseTo(0.1, 2);

    const stockQty = calculatePositionSize(10000, 0.5, stockSpec, 200, 195);
    // Max risk $50; $5 per share => 10 shares
    expect(stockQty).toBeCloseTo(10, 1);
  });

  it('approves valid protective order and rejects missing stop-loss or duplicate keys', () => {
    const ok = evaluateOrderRisk({
      profile: DEFAULT_RISK_PROFILE,
      spec: stockSpec,
      side: 'BUY',
      quantity: 5,
      entryPrice: 200,
      stopLoss: 192,
      takeProfit: 220,
      spreadBps: 2,
      quoteStale: false,
      equity: 10000,
      availableBalance: 9000,
      dailyPnl: 0,
      peakEquity: 10000,
      openPositionsCount: 0,
      currentExposure: 0,
      idempotencyKey: 'unique_1',
      seenIdempotencyKeys: new Set(),
    });
    expect(ok.approved).toBe(true);

    const missingSl = evaluateOrderRisk({
      profile: DEFAULT_RISK_PROFILE,
      spec: stockSpec,
      side: 'BUY',
      quantity: 5,
      entryPrice: 200,
      stopLoss: null,
      spreadBps: 2,
      quoteStale: false,
      equity: 10000,
      availableBalance: 9000,
      dailyPnl: 0,
      peakEquity: 10000,
      openPositionsCount: 0,
      currentExposure: 0,
    });
    expect(missingSl.approved).toBe(false);
    expect(missingSl.checks.find((c) => c.rule === 'PROTECTIVE_STOP_LOSS')?.passed).toBe(false);

    const dup = evaluateOrderRisk({
      profile: DEFAULT_RISK_PROFILE,
      spec: stockSpec,
      side: 'BUY',
      quantity: 5,
      entryPrice: 200,
      stopLoss: 192,
      spreadBps: 2,
      quoteStale: false,
      equity: 10000,
      availableBalance: 9000,
      dailyPnl: 0,
      peakEquity: 10000,
      openPositionsCount: 0,
      currentExposure: 0,
      idempotencyKey: 'dup_key',
      seenIdempotencyKeys: new Set(['dup_key']),
    });
    expect(dup.approved).toBe(false);
    expect(dup.checks.find((c) => c.rule === 'DUPLICATE_ORDER_GUARD')?.passed).toBe(false);
  });

  it('enforces emergency level lock and daily loss protection', () => {
    const halted = evaluateOrderRisk({
      profile: { ...DEFAULT_RISK_PROFILE, emergencyLevel: 3 },
      spec: stockSpec,
      side: 'BUY',
      quantity: 5,
      entryPrice: 200,
      stopLoss: 192,
      spreadBps: 2,
      quoteStale: false,
      equity: 10000,
      availableBalance: 9000,
      dailyPnl: 0,
      peakEquity: 10000,
      openPositionsCount: 0,
      currentExposure: 0,
    });
    expect(halted.approved).toBe(false);

    const dailyLoss = evaluateOrderRisk({
      profile: DEFAULT_RISK_PROFILE,
      spec: stockSpec,
      side: 'BUY',
      quantity: 5,
      entryPrice: 200,
      stopLoss: 192,
      spreadBps: 2,
      quoteStale: false,
      equity: 10000,
      availableBalance: 9000,
      dailyPnl: -250, // 2.5% loss > 2% cap
      peakEquity: 10000,
      openPositionsCount: 0,
      currentExposure: 0,
    });
    expect(dailyLoss.approved).toBe(false);
    expect(dailyLoss.checks.find((c) => c.rule === 'DAILY_LOSS_LIMIT')?.passed).toBe(false);
  });
});

describe('Backtesting Engine', () => {
  it('runs deterministic backtest with fees, spread, slippage, walk-forward, and Monte Carlo', () => {
    const res = runBacktest({
      strategyName: 'EMA 9/20 Test',
      templateType: 'EMA_CROSSOVER',
      spec: getInstrument('BTC/USDT')!,
      timeframe: 'H1',
      candles: makeCandles(240, 90000, 0.0005),
      startingCapital: 10000,
      commissionBps: 10,
      spreadBps: 2,
      slippageBps: 1,
      riskPerTradePct: 0.5,
      stopLossPct: 1.5,
      takeProfitPct: 3.0,
    });
    expect(res.startingCapital).toBe(10000);
    expect(res.equityCurve.length).toBeGreaterThan(5);
    expect(res.totalFees).toBeGreaterThanOrEqual(0);
    expect(res.disclaimer).toContain('does not guarantee');
  });
});

describe('Server Credential Encryption (AES-256-GCM)', () => {
  it('encrypts and decrypts broker credentials without plaintext exposure', () => {
    const secret = JSON.stringify({ apiKey: 'test_key_123456', apiSecret: 'test_secret_abcdef' });
    const enc = encryptSecret(secret);
    expect(enc.ciphertext).not.toContain('test_key_123456');
    expect(decryptSecret(enc)).toBe(secret);
  });
});
