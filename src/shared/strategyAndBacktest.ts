import { calcADX, calcATR, calcBollingerBands, calcEMA, calcMACD, calcRSI, calcSMA } from './indicators.ts';
import { calculatePositionSize, roundMoney } from './riskEngine.ts';
import type { BacktestResult, BacktestTrade, Candle, InstrumentSpec, SignalAction, StrategyTemplateType, Timeframe } from './types.ts';

export interface StrategyEvalResult {
  action: SignalAction;
  confidence: number;
  reason: string;
}

/**
 * Evaluates a strategy rule deterministically at candle index `i` (strictly no look-ahead bias!).
 */
export function evaluateStrategyAtIndex(
  templateType: StrategyTemplateType,
  candles: Candle[],
  i: number,
  pre?: {
    ema9: (number | null)[];
    ema20: (number | null)[];
    ema50: (number | null)[];
    sma50: (number | null)[];
    rsi14: (number | null)[];
    macd: { line: (number | null)[]; signal: (number | null)[]; histogram: (number | null)[] };
    bb: { upper: (number | null)[]; middle: (number | null)[]; lower: (number | null)[] };
    atr14: (number | null)[];
    adx: { adx: (number | null)[]; plusDI: (number | null)[]; minusDI: (number | null)[] };
    volMa20: (number | null)[];
  },
): StrategyEvalResult {
  if (i < 52 || !pre) return { action: 'HOLD', confidence: 0, reason: 'Insufficient lookback history' };
  const c = candles[i];
  const prev = candles[i - 1];
  const ema9 = pre.ema9[i], ema9p = pre.ema9[i - 1];
  const ema20 = pre.ema20[i], ema20p = pre.ema20[i - 1];
  const ema50 = pre.ema50[i];
  const rsi = pre.rsi14[i], rsip = pre.rsi14[i - 1];
  const mLine = pre.macd.line[i], mSig = pre.macd.signal[i];
  const mLineP = pre.macd.line[i - 1], mSigP = pre.macd.signal[i - 1];
  const bbU = pre.bb.upper[i], bbL = pre.bb.lower[i];
  const adxV = pre.adx.adx[i], pDI = pre.adx.plusDI[i], mDI = pre.adx.minusDI[i];
  const volMa = pre.volMa20[i];

  switch (templateType) {
    case 'EMA_CROSSOVER':
      if (ema9 !== null && ema20 !== null && ema9p !== null && ema20p !== null) {
        if (ema9p <= ema20p && ema9 > ema20 && (ema50 === null || c.close >= ema50 * 0.995)) {
          return { action: 'BUY', confidence: 68, reason: 'EMA(9) crossed above EMA(20) with trend support' };
        }
        if (ema9p >= ema20p && ema9 < ema20 && (ema50 === null || c.close <= ema50 * 1.005)) {
          return { action: 'SELL', confidence: 68, reason: 'EMA(9) crossed below EMA(20) with bearish slope' };
        }
      }
      return { action: 'HOLD', confidence: 40, reason: 'No EMA crossover' };

    case 'RSI_REVERSAL':
      if (rsi !== null && rsip !== null) {
        if (rsip < 32 && rsi >= 32) return { action: 'BUY', confidence: 65, reason: `RSI recovered above oversold (${rsi.toFixed(1)})` };
        if (rsip > 68 && rsi <= 68) return { action: 'SELL', confidence: 65, reason: `RSI rolled down from overbought (${rsi.toFixed(1)})` };
      }
      return { action: 'HOLD', confidence: 35, reason: 'RSI inside neutral zone' };

    case 'MACD_MOMENTUM':
      if (mLine !== null && mSig !== null && mLineP !== null && mSigP !== null) {
        if (mLineP <= mSigP && mLine > mSig) return { action: 'BUY', confidence: 67, reason: 'MACD crossed bullishly above signal line' };
        if (mLineP >= mSigP && mLine < mSig) return { action: 'SELL', confidence: 67, reason: 'MACD crossed bearishly below signal line' };
      }
      return { action: 'HOLD', confidence: 38, reason: 'No MACD signal cross' };

    case 'BOLLINGER_REVERSAL':
      if (bbU !== null && bbL !== null) {
        if (prev.close < bbL && c.close >= bbL) return { action: 'BUY', confidence: 64, reason: 'Price reclaimed lower Bollinger Band' };
        if (prev.close > bbU && c.close <= bbU) return { action: 'SELL', confidence: 64, reason: 'Price rejected upper Bollinger Band' };
      }
      return { action: 'HOLD', confidence: 35, reason: 'Price inside Bollinger Bands' };

    case 'BREAKOUT': {
      let hi = -Infinity, lo = Infinity;
      for (let j = i - 20; j < i; j++) {
        hi = Math.max(hi, candles[j].high);
        lo = Math.min(lo, candles[j].low);
      }
      if (c.close > hi) return { action: 'BUY', confidence: 71, reason: 'Closed above 20-bar resistance high' };
      if (c.close < lo) return { action: 'SELL', confidence: 71, reason: 'Closed below 20-bar support low' };
      return { action: 'HOLD', confidence: 36, reason: 'Price within 20-bar range' };
    }

    case 'TREND_FOLLOWING':
      if (adxV !== null && pDI !== null && mDI !== null && ema20 !== null && adxV >= 20) {
        if (pDI > mDI && c.close > ema20 && prev.low <= ema20) return { action: 'BUY', confidence: 72, reason: `ADX ${adxV.toFixed(1)} bullish pullback continuation` };
        if (mDI > pDI && c.close < ema20 && prev.high >= ema20) return { action: 'SELL', confidence: 72, reason: `ADX ${adxV.toFixed(1)} bearish pullback continuation` };
      }
      return { action: 'HOLD', confidence: 34, reason: 'Trend pullback condition unmet' };

    case 'SUPPORT_RESISTANCE': {
      let hi = -Infinity, lo = Infinity;
      for (let j = i - 30; j < i; j++) {
        hi = Math.max(hi, candles[j].high);
        lo = Math.min(lo, candles[j].low);
      }
      const range = hi - lo;
      if (range > 0) {
        if (c.low <= lo + range * 0.08 && c.close > c.open) return { action: 'BUY', confidence: 63, reason: 'Bullish rejection near 30-bar support zone' };
        if (c.high >= hi - range * 0.08 && c.close < c.open) return { action: 'SELL', confidence: 63, reason: 'Bearish rejection near 30-bar resistance zone' };
      }
      return { action: 'HOLD', confidence: 30, reason: 'Not at swing level' };
    }

    case 'ATR_VOLATILITY': {
      const atr = pre.atr14[i];
      if (atr !== null && ema20 !== null) {
        if (c.close > ema20 + atr * 1.1 && prev.close <= ema20 + atr * 1.1) return { action: 'BUY', confidence: 69, reason: 'Upside ATR volatility breakout' };
        if (c.close < ema20 - atr * 1.1 && prev.close >= ema20 - atr * 1.1) return { action: 'SELL', confidence: 69, reason: 'Downside ATR volatility breakout' };
      }
      return { action: 'HOLD', confidence: 35, reason: 'No ATR breakout' };
    }

    case 'MULTI_TIMEFRAME': {
      const macro = pre.sma50[i];
      if (macro !== null && ema9 !== null && ema20 !== null && rsi !== null) {
        if (c.close > macro && ema9 > ema20 && rsi > 45 && rsi < 66 && prev.close <= ema9) {
          return { action: 'BUY', confidence: 74, reason: 'Macro SMA(50) bullish bias synced with EMA(9/20) impulse' };
        }
        if (c.close < macro && ema9 < ema20 && rsi < 55 && rsi > 34 && prev.close >= ema9) {
          return { action: 'SELL', confidence: 74, reason: 'Macro SMA(50) bearish bias synced with EMA(9/20) impulse' };
        }
      }
      return { action: 'HOLD', confidence: 38, reason: 'Timeframe alignment pending' };
    }

    case 'VOLUME_CONFIRMATION':
      if (volMa !== null && ema9 !== null && ema20 !== null && c.volume >= volMa * 1.2) {
        if (c.close > c.open && ema9 > ema20 && c.close > prev.high) {
          return { action: 'BUY', confidence: 70, reason: 'High-volume bullish expansion bar' };
        }
        if (c.close < c.open && ema9 < ema20 && c.close < prev.low) {
          return { action: 'SELL', confidence: 70, reason: 'High-volume bearish expansion bar' };
        }
      }
      return { action: 'HOLD', confidence: 33, reason: 'Insufficient volume confirmation' };
  }
}

export interface BacktestConfig {
  strategyName: string;
  templateType: StrategyTemplateType;
  spec: InstrumentSpec;
  timeframe: Timeframe;
  candles: Candle[];
  startingCapital: number;
  commissionBps: number;
  spreadBps: number;
  slippageBps: number;
  riskPerTradePct: number;
  stopLossPct: number;
  takeProfitPct: number;
}

/**
 * Time-ordered historical backtest engine (zero look-ahead bias).
 * Entries evaluate strictly on bar `i` close and execute on bar `i+1` open.
 */
export function runBacktest(cfg: BacktestConfig): BacktestResult {
  const { candles, spec, startingCapital, commissionBps, spreadBps, slippageBps, riskPerTradePct, stopLossPct, takeProfitPct } = cfg;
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

  let equity = startingCapital;
  let peakEquity = startingCapital;
  let maxDrawdownPct = 0;
  let totalFees = 0;
  const trades: BacktestTrade[] = [];
  const equityCurve: BacktestResult['equityCurve'] = [];
  const totalCostRate = (commissionBps + spreadBps / 2 + slippageBps) / 10000;

  let openPos: null | {
    side: 'BUY' | 'SELL';
    entryPrice: number;
    entryTime: string;
    qty: number;
    sl: number;
    tp: number;
    entryFee: number;
  } = null;

  for (let i = 52; i < candles.length - 1; i++) {
    const bar = candles[i];

    // Manage existing position SL/TP on current bar
    if (openPos) {
      let exitPrice: number | null = null;
      let reason = '';
      if (openPos.side === 'BUY') {
        if (bar.low <= openPos.sl) { exitPrice = openPos.sl; reason = 'STOP_LOSS'; }
        else if (bar.high >= openPos.tp) { exitPrice = openPos.tp; reason = 'TAKE_PROFIT'; }
      } else {
        if (bar.high >= openPos.sl) { exitPrice = openPos.sl; reason = 'STOP_LOSS'; }
        else if (bar.low <= openPos.tp) { exitPrice = openPos.tp; reason = 'TAKE_PROFIT'; }
      }

      if (exitPrice !== null) {
        const dir = openPos.side === 'BUY' ? 1 : -1;
        const grossPnl = (exitPrice - openPos.entryPrice) * openPos.qty * spec.contractSize * dir;
        const exitFee = exitPrice * openPos.qty * spec.contractSize * totalCostRate;
        const fees = roundMoney(openPos.entryFee + exitFee);
        const netPnl = roundMoney(grossPnl - fees);
        equity = roundMoney(equity + netPnl);
        totalFees = roundMoney(totalFees + fees);
        trades.push({
          id: trades.length + 1,
          side: openPos.side,
          entryTime: openPos.entryTime,
          exitTime: bar.label,
          entryPrice: openPos.entryPrice,
          exitPrice,
          quantity: openPos.qty,
          grossPnl: roundMoney(grossPnl),
          fees,
          netPnl,
          returnPct: roundMoney((netPnl / Math.max(1, startingCapital)) * 100, 3),
          reason,
        });
        openPos = null;
      }
    }

    // Evaluate signal strictly on closed bar i, execute on bar i+1 open
    if (!openPos) {
      const sig = evaluateStrategyAtIndex(cfg.templateType, candles, i, pre);
      if (sig.action === 'BUY' || sig.action === 'SELL') {
        const nextBar = candles[i + 1];
        const slipFactor = sig.action === 'BUY' ? 1 + slippageBps / 10000 : 1 - slippageBps / 10000;
        const entryPrice = nextBar.open * slipFactor;
        const sl = sig.action === 'BUY'
          ? entryPrice * (1 - stopLossPct / 100)
          : entryPrice * (1 + stopLossPct / 100);
        const tp = sig.action === 'BUY'
          ? entryPrice * (1 + takeProfitPct / 100)
          : entryPrice * (1 - takeProfitPct / 100);
        const qty = calculatePositionSize(equity, riskPerTradePct, spec, entryPrice, sl);
        if (qty >= spec.minQty) {
          const entryFee = entryPrice * qty * spec.contractSize * totalCostRate;
          openPos = { side: sig.action, entryPrice, entryTime: nextBar.label, qty, sl, tp, entryFee };
        }
      }
    }

    peakEquity = Math.max(peakEquity, equity);
    const ddPct = peakEquity > 0 ? ((peakEquity - equity) / peakEquity) * 100 : 0;
    maxDrawdownPct = Math.max(maxDrawdownPct, ddPct);

    if (i % Math.max(1, Math.floor(candles.length / 80)) === 0 || i === candles.length - 2) {
      equityCurve.push({
        idx: i,
        label: bar.label,
        equity: roundMoney(equity),
        drawdownPct: roundMoney(ddPct, 2),
      });
    }
  }

  // Close any open trade at final candle
  if (openPos) {
    const lastBar = candles[candles.length - 1];
    const dir = openPos.side === 'BUY' ? 1 : -1;
    const grossPnl = (lastBar.close - openPos.entryPrice) * openPos.qty * spec.contractSize * dir;
    const exitFee = lastBar.close * openPos.qty * spec.contractSize * totalCostRate;
    const fees = roundMoney(openPos.entryFee + exitFee);
    const netPnl = roundMoney(grossPnl - fees);
    equity = roundMoney(equity + netPnl);
    totalFees = roundMoney(totalFees + fees);
    trades.push({
      id: trades.length + 1,
      side: openPos.side,
      entryTime: openPos.entryTime,
      exitTime: lastBar.label,
      entryPrice: openPos.entryPrice,
      exitPrice: lastBar.close,
      quantity: openPos.qty,
      grossPnl: roundMoney(grossPnl),
      fees,
      netPnl,
      returnPct: roundMoney((netPnl / Math.max(1, startingCapital)) * 100, 3),
      reason: 'END_OF_DATA',
    });
  }

  const wins = trades.filter((t) => t.netPnl > 0);
  const losses = trades.filter((t) => t.netPnl <= 0);
  const grossWin = wins.reduce((a, b) => a + b.netPnl, 0);
  const grossLoss = Math.abs(losses.reduce((a, b) => a + b.netPnl, 0));
  const profitFactor = grossLoss > 0 ? roundMoney(grossWin / grossLoss, 2) : grossWin > 0 ? 9.99 : 0;
  const winRate = trades.length > 0 ? roundMoney((wins.length / trades.length) * 100, 1) : 0;
  const netReturnPct = roundMoney(((equity - startingCapital) / startingCapital) * 100, 2);

  // Sharpe approximation on trade returns
  const rets = trades.map((t) => t.returnPct);
  const meanRet = rets.length ? rets.reduce((a, b) => a + b, 0) / rets.length : 0;
  const stdRet = rets.length > 1
    ? Math.sqrt(rets.reduce((a, b) => a + (b - meanRet) ** 2, 0) / rets.length)
    : 0;
  const sharpeRatio = stdRet > 0 ? roundMoney((meanRet / stdRet) * Math.sqrt(Math.min(252, rets.length)), 2) : 0;

  // Walk-forward 70/30 split
  const splitIdx = Math.floor(trades.length * 0.7);
  const inSamplePnl = trades.slice(0, splitIdx).reduce((a, b) => a + b.netPnl, 0);
  const outSamplePnl = trades.slice(splitIdx).reduce((a, b) => a + b.netPnl, 0);
  const inSampleReturnPct = roundMoney((inSamplePnl / startingCapital) * 100, 2);
  const outOfSampleReturnPct = roundMoney((outSamplePnl / startingCapital) * 100, 2);

  // Monte Carlo (200 deterministic reshuffles using LCG seed)
  const simReturns: number[] = [];
  let worstSimDd = maxDrawdownPct;
  if (trades.length > 2) {
    let seed = 555001;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let s = 0; s < 200; s++) {
      let simEq = startingCapital;
      let simPeak = startingCapital;
      let simDd = 0;
      for (let k = 0; k < trades.length; k++) {
        const pick = trades[Math.floor(rand() * trades.length)];
        simEq += pick.netPnl;
        simPeak = Math.max(simPeak, simEq);
        simDd = Math.max(simDd, simPeak > 0 ? ((simPeak - simEq) / simPeak) * 100 : 0);
      }
      simReturns.push(((simEq - startingCapital) / startingCapital) * 100);
      worstSimDd = Math.max(worstSimDd, simDd);
    }
    simReturns.sort((a, b) => a - b);
  }
  const pct = (p: number) => (simReturns.length ? roundMoney(simReturns[Math.floor((simReturns.length - 1) * p)], 2) : netReturnPct);

  // Chunk into 4 period buckets for monthly/segment returns visualization
  const bucketSize = Math.max(1, Math.ceil(trades.length / 6));
  const monthlyReturns: BacktestResult['monthlyReturns'] = [];
  for (let b = 0; b < trades.length; b += bucketSize) {
    const chunk = trades.slice(b, b + bucketSize);
    const pnl = chunk.reduce((a, t) => a + t.netPnl, 0);
    monthlyReturns.push({
      period: `Seg ${Math.floor(b / bucketSize) + 1}`,
      returnPct: roundMoney((pnl / startingCapital) * 100, 2),
    });
  }

  return {
    strategyName: cfg.strategyName,
    templateType: cfg.templateType,
    symbol: spec.symbol,
    marketCategory: spec.marketCategory,
    timeframe: cfg.timeframe,
    startingCapital,
    finalEquity: equity,
    netReturnPct,
    totalTrades: trades.length,
    winningTrades: wins.length,
    losingTrades: losses.length,
    winRate,
    profitFactor,
    avgWin: wins.length ? roundMoney(grossWin / wins.length) : 0,
    avgLoss: losses.length ? roundMoney(grossLoss / losses.length) : 0,
    maxDrawdownPct: roundMoney(maxDrawdownPct, 2),
    sharpeRatio,
    totalFees,
    equityCurve,
    monthlyReturns,
    trades: trades.slice(-50),
    walkForward: {
      inSampleReturnPct,
      outOfSampleReturnPct,
      degradationPct: roundMoney(inSampleReturnPct - outOfSampleReturnPct, 2),
    },
    monteCarlo: {
      p10ReturnPct: pct(0.1),
      p50ReturnPct: pct(0.5),
      p90ReturnPct: pct(0.9),
      worstDrawdownPct: roundMoney(worstSimDd, 2),
    },
    disclaimer: 'Historical simulated performance does not guarantee future results. Paper execution modeling includes fees, spread, and slippage.',
  };
}
