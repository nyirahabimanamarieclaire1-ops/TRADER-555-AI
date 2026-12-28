import type { Candle, IndicatorSnapshot } from './types.ts';

function round(val: number, decimals = 6): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

export function calcSMA(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export function calcEMA(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (period <= 0 || values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let prev = sum / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export function calcRSI(values: number[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length <= period) return out;
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 1; i <= period; i++) {
    const delta = values[i] - values[i - 1];
    if (delta >= 0) avgGain += delta;
    else avgLoss += Math.abs(delta);
  }
  avgGain /= period;
  avgLoss /= period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < values.length; i++) {
    const delta = values[i] - values[i - 1];
    const gain = delta > 0 ? delta : 0;
    const loss = delta < 0 ? Math.abs(delta) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function calcMACD(values: number[], fast = 12, slow = 26, signalPeriod = 9) {
  const emaFast = calcEMA(values, fast);
  const emaSlow = calcEMA(values, slow);
  const macdLine: (number | null)[] = new Array(values.length).fill(null);
  const validMacd: number[] = [];
  const validIndices: number[] = [];

  for (let i = 0; i < values.length; i++) {
    if (emaFast[i] !== null && emaSlow[i] !== null) {
      const m = (emaFast[i] as number) - (emaSlow[i] as number);
      macdLine[i] = m;
      validMacd.push(m);
      validIndices.push(i);
    }
  }

  const signalLine: (number | null)[] = new Array(values.length).fill(null);
  const histogram: (number | null)[] = new Array(values.length).fill(null);
  const sigEMA = calcEMA(validMacd, signalPeriod);

  for (let j = 0; j < sigEMA.length; j++) {
    const idx = validIndices[j];
    const s = sigEMA[j];
    if (s !== null && macdLine[idx] !== null) {
      signalLine[idx] = s;
      histogram[idx] = (macdLine[idx] as number) - s;
    }
  }

  return { line: macdLine, signal: signalLine, histogram };
}

export function calcStdDev(values: number[], period = 20): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return out;
  for (let i = period - 1; i < values.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += values[j];
    const mean = sum / period;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) sq += (values[j] - mean) ** 2;
    out[i] = Math.sqrt(sq / period);
  }
  return out;
}

export function calcBollingerBands(values: number[], period = 20, mult = 2) {
  const middle = calcSMA(values, period);
  const std = calcStdDev(values, period);
  const upper: (number | null)[] = new Array(values.length).fill(null);
  const lower: (number | null)[] = new Array(values.length).fill(null);
  const bandwidthPct: (number | null)[] = new Array(values.length).fill(null);
  for (let i = 0; i < values.length; i++) {
    if (middle[i] !== null && std[i] !== null) {
      const m = middle[i] as number;
      const s = std[i] as number;
      upper[i] = m + mult * s;
      lower[i] = m - mult * s;
      bandwidthPct[i] = m > 0 ? ((upper[i] as number) - (lower[i] as number)) / m * 100 : 0;
    }
  }
  return { upper, middle, lower, bandwidthPct };
}

export function calcATR(candles: Candle[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length <= period) return out;
  const tr: number[] = [candles[0].high - candles[0].low];
  for (let i = 1; i < candles.length; i++) {
    const h = candles[i].high;
    const l = candles[i].low;
    const pc = candles[i - 1].close;
    tr.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
  }
  let atr = 0;
  for (let i = 1; i <= period; i++) atr += tr[i];
  atr /= period;
  out[period] = atr;
  for (let i = period + 1; i < candles.length; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    out[i] = atr;
  }
  return out;
}

export function calcStochastic(candles: Candle[], kPeriod = 14, dPeriod = 3) {
  const k: (number | null)[] = new Array(candles.length).fill(null);
  for (let i = kPeriod - 1; i < candles.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      hi = Math.max(hi, candles[j].high);
      lo = Math.min(lo, candles[j].low);
    }
    const range = hi - lo;
    k[i] = range === 0 ? 50 : ((candles[i].close - lo) / range) * 100;
  }
  const d: (number | null)[] = new Array(candles.length).fill(null);
  for (let i = kPeriod - 1 + dPeriod - 1; i < candles.length; i++) {
    let sum = 0;
    let valid = true;
    for (let j = i - dPeriod + 1; j <= i; j++) {
      if (k[j] === null) { valid = false; break; }
      sum += k[j] as number;
    }
    if (valid) d[i] = sum / dPeriod;
  }
  return { k, d };
}

export function calcCCI(candles: Candle[], period = 20): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length < period) return out;
  const tp = candles.map((c) => (c.high + c.low + c.close) / 3);
  for (let i = period - 1; i < tp.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += tp[j];
    const sma = sum / period;
    let devSum = 0;
    for (let j = i - period + 1; j <= i; j++) devSum += Math.abs(tp[j] - sma);
    const meanDev = devSum / period;
    out[i] = meanDev === 0 ? 0 : (tp[i] - sma) / (0.015 * meanDev);
  }
  return out;
}

export function calcWilliamsR(candles: Candle[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  for (let i = period - 1; i < candles.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      hi = Math.max(hi, candles[j].high);
      lo = Math.min(lo, candles[j].low);
    }
    const range = hi - lo;
    out[i] = range === 0 ? -50 : ((hi - candles[i].close) / range) * -100;
  }
  return out;
}

export function calcADX(candles: Candle[], period = 14) {
  const adx: (number | null)[] = new Array(candles.length).fill(null);
  const plusDI: (number | null)[] = new Array(candles.length).fill(null);
  const minusDI: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length < period * 2) return { adx, plusDI, minusDI };

  const tr: number[] = [0];
  const pdm: number[] = [0];
  const mdm: number[] = [0];
  for (let i = 1; i < candles.length; i++) {
    const up = candles[i].high - candles[i - 1].high;
    const dn = candles[i - 1].low - candles[i].low;
    pdm.push(up > dn && up > 0 ? up : 0);
    mdm.push(dn > up && dn > 0 ? dn : 0);
    tr.push(Math.max(
      candles[i].high - candles[i].low,
      Math.abs(candles[i].high - candles[i - 1].close),
      Math.abs(candles[i].low - candles[i - 1].close),
    ));
  }

  let sTR = 0, sPDM = 0, sMDM = 0;
  for (let i = 1; i <= period; i++) { sTR += tr[i]; sPDM += pdm[i]; sMDM += mdm[i]; }

  const dxArr: number[] = [];
  const dxIdx: number[] = [];

  for (let i = period; i < candles.length; i++) {
    if (i > period) {
      sTR = sTR - sTR / period + tr[i];
      sPDM = sPDM - sPDM / period + pdm[i];
      sMDM = sMDM - sMDM / period + mdm[i];
    }
    const pdi = sTR === 0 ? 0 : (sPDM / sTR) * 100;
    const mdi = sTR === 0 ? 0 : (sMDM / sTR) * 100;
    plusDI[i] = pdi;
    minusDI[i] = mdi;
    const dx = pdi + mdi === 0 ? 0 : (Math.abs(pdi - mdi) / (pdi + mdi)) * 100;
    dxArr.push(dx);
    dxIdx.push(i);
  }

  if (dxArr.length >= period) {
    let val = 0;
    for (let j = 0; j < period; j++) val += dxArr[j];
    val /= period;
    adx[dxIdx[period - 1]] = val;
    for (let j = period; j < dxArr.length; j++) {
      val = (val * (period - 1) + dxArr[j]) / period;
      adx[dxIdx[j]] = val;
    }
  }

  return { adx, plusDI, minusDI };
}

export function calcOBV(candles: Candle[]): number[] {
  const out: number[] = [0];
  for (let i = 1; i < candles.length; i++) {
    if (candles[i].close > candles[i - 1].close) out.push(out[i - 1] + candles[i].volume);
    else if (candles[i].close < candles[i - 1].close) out.push(out[i - 1] - candles[i].volume);
    else out.push(out[i - 1]);
  }
  return out;
}

export function calcVWAP(candles: Candle[]): number | null {
  let pv = 0;
  let v = 0;
  const slice = candles.slice(-Math.min(48, candles.length));
  for (const c of slice) {
    const tp = (c.high + c.low + c.close) / 3;
    pv += tp * c.volume;
    v += c.volume;
  }
  return v > 0 ? pv / v : null;
}

export function calcHistoricalVolatility(closes: number[], period = 20): number | null {
  if (closes.length <= period) return null;
  const returns: number[] = [];
  for (let i = closes.length - period; i < closes.length; i++) {
    if (closes[i - 1] > 0 && closes[i] > 0) {
      returns.push(Math.log(closes[i] / closes[i - 1]));
    }
  }
  if (returns.length < 5) return null;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length;
  return Math.sqrt(variance * 252) * 100;
}

export function detectSupportResistance(candles: Candle[]): { support: number[]; resistance: number[] } {
  const lookback = candles.slice(-Math.min(100, candles.length));
  const lastClose = lookback[lookback.length - 1]?.close ?? 0;
  const highs: number[] = [];
  const lows: number[] = [];

  for (let i = 2; i < lookback.length - 2; i++) {
    const c = lookback[i];
    if (c.high > lookback[i - 1].high && c.high > lookback[i - 2].high && c.high > lookback[i + 1].high && c.high > lookback[i + 2].high) {
      highs.push(c.high);
    }
    if (c.low < lookback[i - 1].low && c.low < lookback[i - 2].low && c.low < lookback[i + 1].low && c.low < lookback[i + 2].low) {
      lows.push(c.low);
    }
  }

  const support = lows.filter((p) => p < lastClose).sort((a, b) => b - a).slice(0, 3);
  const resistance = highs.filter((p) => p > lastClose).sort((a, b) => a - b).slice(0, 3);
  return { support, resistance };
}

export function computeIndicatorSnapshot(candles: Candle[], decimals = 5): IndicatorSnapshot {
  const n = candles.length;
  const lastIdx = n - 1;
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume);
  const lastPrice = closes[lastIdx] ?? 0;

  const ema9 = calcEMA(closes, 9)[lastIdx] ?? null;
  const ema20 = calcEMA(closes, 20)[lastIdx] ?? null;
  const ema50 = calcEMA(closes, 50)[lastIdx] ?? null;
  const ema100 = calcEMA(closes, 100)[lastIdx] ?? null;
  const ema200 = calcEMA(closes, 200)[lastIdx] ?? null;
  const sma20 = calcSMA(closes, 20)[lastIdx] ?? null;
  const sma50 = calcSMA(closes, 50)[lastIdx] ?? null;
  const sma200 = calcSMA(closes, 200)[lastIdx] ?? null;
  const rsi14 = calcRSI(closes, 14)[lastIdx] ?? null;
  const macd = calcMACD(closes, 12, 26, 9);
  const stoch = calcStochastic(candles, 14, 3);
  const cci20 = calcCCI(candles, 20)[lastIdx] ?? null;
  const williamsR14 = calcWilliamsR(candles, 14)[lastIdx] ?? null;
  const atr14 = calcATR(candles, 14)[lastIdx] ?? null;
  const bb = calcBollingerBands(closes, 20, 2);
  const stdDev20 = calcStdDev(closes, 20)[lastIdx] ?? null;
  const histVol = calcHistoricalVolatility(closes, 20);
  const adx = calcADX(candles, 14);
  const obvArr = calcOBV(candles);
  const obv = n > 0 ? obvArr[lastIdx] : null;
  const volumeMa20 = calcSMA(volumes, 20)[lastIdx] ?? null;
  const vwap = calcVWAP(candles);
  const sr = detectSupportResistance(candles);

  const sufficientData = n >= 30;
  let trendClassification: IndicatorSnapshot['trendClassification'] = 'INSUFFICIENT_DATA';
  if (sufficientData && ema9 !== null && ema20 !== null && ema50 !== null) {
    if (ema9 > ema20 && ema20 > ema50 && lastPrice >= ema20) trendClassification = 'BULLISH';
    else if (ema9 < ema20 && ema20 < ema50 && lastPrice <= ema20) trendClassification = 'BEARISH';
    else trendClassification = 'SIDEWAYS';
  }

  let momentumClassification: IndicatorSnapshot['momentumClassification'] = 'NEUTRAL';
  if (rsi14 !== null) {
    if (rsi14 >= 70) momentumClassification = 'OVERBOUGHT';
    else if (rsi14 <= 30) momentumClassification = 'OVERSOLD';
    else if (rsi14 >= 55) momentumClassification = 'BULLISH';
    else if (rsi14 <= 45) momentumClassification = 'BEARISH';
  }

  const atrPct = atr14 !== null && lastPrice > 0 ? (atr14 / lastPrice) * 100 : 0;
  let volatilityClassification: IndicatorSnapshot['volatilityClassification'] = 'NORMAL';
  if (atrPct < 0.25) volatilityClassification = 'LOW';
  else if (atrPct > 2.2) volatilityClassification = 'EXTREME';
  else if (atrPct > 1.0) volatilityClassification = 'HIGH';

  const r = (v: number | null, d = decimals) => (v === null || Number.isNaN(v) ? null : round(v, d));

  return {
    timestamp: new Date().toISOString(),
    candleCount: n,
    sufficientData,
    ema9: r(ema9),
    ema20: r(ema20),
    ema50: r(ema50),
    ema100: r(ema100),
    ema200: r(ema200),
    sma20: r(sma20),
    sma50: r(sma50),
    sma200: r(sma200),
    rsi14: r(rsi14, 2),
    macd: {
      line: r(macd.line[lastIdx] ?? null, decimals + 1),
      signal: r(macd.signal[lastIdx] ?? null, decimals + 1),
      histogram: r(macd.histogram[lastIdx] ?? null, decimals + 1),
    },
    stochastic: {
      k: r(stoch.k[lastIdx] ?? null, 2),
      d: r(stoch.d[lastIdx] ?? null, 2),
    },
    cci20: r(cci20, 2),
    williamsR14: r(williamsR14, 2),
    atr14: r(atr14, decimals),
    bollinger: {
      upper: r(bb.upper[lastIdx] ?? null),
      middle: r(bb.middle[lastIdx] ?? null),
      lower: r(bb.lower[lastIdx] ?? null),
      bandwidthPct: r(bb.bandwidthPct[lastIdx] ?? null, 2),
    },
    stdDev20: r(stdDev20, decimals + 1),
    histVolatilityPct: r(histVol, 2),
    adx14: {
      adx: r(adx.adx[lastIdx] ?? null, 2),
      plusDI: r(adx.plusDI[lastIdx] ?? null, 2),
      minusDI: r(adx.minusDI[lastIdx] ?? null, 2),
    },
    obv: obv === null ? null : Math.round(obv),
    volumeMa20: volumeMa20 === null ? null : Math.round(volumeMa20),
    vwap: r(vwap),
    supportLevels: sr.support.map((v) => round(v, decimals)),
    resistanceLevels: sr.resistance.map((v) => round(v, decimals)),
    trendClassification,
    momentumClassification,
    volatilityClassification,
  };
}
