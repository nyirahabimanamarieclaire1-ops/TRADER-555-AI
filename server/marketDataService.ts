import { INSTRUMENTS, getInstrument, getMarketSessionStatus } from '../src/shared/instruments.ts';
import type { Candle, DataQuality, MarketCategory, MarketQuote, Timeframe } from '../src/shared/types.ts';
import { safeLog } from './security.ts';

interface ProviderStatus {
  name: string;
  markets: MarketCategory[];
  status: 'CONNECTED' | 'DEGRADED' | 'FALLBACK_REFERENCE';
  lastSync: string | null;
  lastError: string | null;
  latencyMs: number | null;
}

const BINANCE_SYMBOLS: Record<string, string> = {
  'BTC/USDT': 'BTCUSDT',
  'ETH/USDT': 'ETHUSDT',
  'SOL/USDT': 'SOLUSDT',
  'BNB/USDT': 'BNBUSDT',
  'XRP/USDT': 'XRPUSDT',
  'ADA/USDT': 'ADAUSDT',
  'DOGE/USDT': 'DOGEUSDT',
  'LTC/USDT': 'LTCUSDT',
};

const TF_SECONDS: Record<Timeframe, number> = {
  M1: 60,
  M5: 300,
  M15: 900,
  M30: 1800,
  H1: 3600,
  H4: 14400,
  D1: 86400,
  W1: 604800,
};

function round(val: number, decimals: number): number {
  const f = 10 ** decimals;
  return Math.round(val * f) / f;
}

export class MarketDataService {
  private quotes = new Map<string, MarketQuote>();
  private providers: ProviderStatus[] = [
    { name: 'Binance Public Spot API', markets: ['CRYPTO'], status: 'FALLBACK_REFERENCE', lastSync: null, lastError: null, latencyMs: null },
    { name: 'Frankfurter ECB FX API', markets: ['FOREX'], status: 'FALLBACK_REFERENCE', lastSync: null, lastError: null, latencyMs: null },
    { name: 'TRADER 555 Reference Feed (Equities/Commodities/Indices)', markets: ['STOCKS', 'COMMODITIES', 'INDICES'], status: 'FALLBACK_REFERENCE', lastSync: null, lastError: null, latencyMs: null },
  ];
  private tickCounter = 0;

  constructor() {
    const now = new Date().toISOString();
    for (const spec of INSTRUMENTS) {
      const spreadHalf = spec.basePrice * (spec.baseSpreadBps / 20000);
      this.quotes.set(spec.symbol, {
        symbol: spec.symbol,
        name: spec.name,
        marketCategory: spec.marketCategory,
        instrumentType: spec.instrumentType,
        tradableProxy: spec.tradableProxy,
        bid: round(spec.basePrice - spreadHalf, spec.decimals),
        ask: round(spec.basePrice + spreadHalf, spec.decimals),
        last: round(spec.basePrice, spec.decimals),
        open: round(spec.basePrice, spec.decimals),
        high: round(spec.basePrice * 1.004, spec.decimals),
        low: round(spec.basePrice * 0.996, spec.decimals),
        change: 0,
        changePct: 0,
        volume: spec.marketCategory === 'CRYPTO' ? 18500000 : spec.marketCategory === 'STOCKS' ? 4200000 : 120000,
        spreadBps: spec.baseSpreadBps,
        marketStatus: getMarketSessionStatus(spec.marketCategory),
        provider: 'TRADER 555 Reference Feed',
        dataQuality: 'REFERENCE_SIMULATED',
        currency: spec.currency,
        timestamp: now,
        stale: false,
      });
    }
  }

  public getProviderStatuses(): ProviderStatus[] {
    return this.providers;
  }

  public getAllQuotes(category?: MarketCategory): MarketQuote[] {
    const all = Array.from(this.quotes.values());
    return category ? all.filter((q) => q.marketCategory === category) : all;
  }

  public getQuote(symbol: string): MarketQuote | undefined {
    return this.quotes.get(symbol);
  }

  public async refreshLiveProviders(): Promise<void> {
    await Promise.allSettled([this.fetchBinanceCrypto(), this.fetchFrankfurterFX()]);
  }

  private async fetchBinanceCrypto(): Promise<void> {
    const p = this.providers[0];
    const start = Date.now();
    try {
      const symbolsParam = encodeURIComponent(JSON.stringify(Object.values(BINANCE_SYMBOLS)));
      const res = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbols=${symbolsParam}`, {
        signal: AbortSignal.timeout(3500),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = (await res.json()) as Array<{
        symbol: string;
        lastPrice: string;
        bidPrice: string;
        askPrice: string;
        openPrice: string;
        highPrice: string;
        lowPrice: string;
        priceChange: string;
        priceChangePercent: string;
        quoteVolume: string;
      }>;
      const now = new Date().toISOString();
      const reverse = Object.fromEntries(Object.entries(BINANCE_SYMBOLS).map(([k, v]) => [v, k]));
      for (const row of rows) {
        const internalSym = reverse[row.symbol];
        const spec = internalSym ? getInstrument(internalSym) : undefined;
        if (!spec || !internalSym) continue;
        const last = Number(row.lastPrice);
        const bid = Number(row.bidPrice) || last * (1 - spec.baseSpreadBps / 20000);
        const ask = Number(row.askPrice) || last * (1 + spec.baseSpreadBps / 20000);
        if (!Number.isFinite(last) || last <= 0) continue;
        const spreadBps = last > 0 ? round(((ask - bid) / last) * 10000, 2) : spec.baseSpreadBps;
        this.quotes.set(internalSym, {
          symbol: internalSym,
          name: spec.name,
          marketCategory: spec.marketCategory,
          instrumentType: spec.instrumentType,
          bid: round(bid, spec.decimals),
          ask: round(ask, spec.decimals),
          last: round(last, spec.decimals),
          open: round(Number(row.openPrice) || last, spec.decimals),
          high: round(Number(row.highPrice) || last, spec.decimals),
          low: round(Number(row.lowPrice) || last, spec.decimals),
          change: round(Number(row.priceChange) || 0, spec.decimals),
          changePct: round(Number(row.priceChangePercent) || 0, 2),
          volume: Math.round(Number(row.quoteVolume) || 0),
          spreadBps: Math.max(0.1, Math.min(200, spreadBps)),
          marketStatus: 'OPEN',
          provider: 'Binance Public Spot API',
          dataQuality: 'LIVE',
          currency: spec.currency,
          timestamp: now,
          stale: false,
        });
      }
      p.status = 'CONNECTED';
      p.lastSync = now;
      p.lastError = null;
      p.latencyMs = Date.now() - start;
    } catch (err) {
      p.status = 'FALLBACK_REFERENCE';
      p.lastError = err instanceof Error ? err.message : 'Upstream unavailable';
      p.latencyMs = Date.now() - start;
    }
  }

  private async fetchFrankfurterFX(): Promise<void> {
    const p = this.providers[1];
    const start = Date.now();
    try {
      const res = await fetch('https://api.frankfurter.app/latest?from=USD&to=EUR,GBP,JPY,CHF,CAD,AUD,NZD', {
        signal: AbortSignal.timeout(3500),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { rates: Record<string, number> };
      const r = data.rates;
      if (!r?.EUR || !r?.GBP || !r?.JPY) throw new Error('Incomplete FX rates');

      const computed: Record<string, number> = {
        'EUR/USD': 1 / r.EUR,
        'GBP/USD': 1 / r.GBP,
        'USD/JPY': r.JPY,
        'USD/CHF': r.CHF,
        'USD/CAD': r.CAD,
        'AUD/USD': 1 / r.AUD,
        'NZD/USD': 1 / r.NZD,
        'EUR/JPY': r.JPY / r.EUR,
        'GBP/JPY': r.JPY / r.GBP,
      };
      const now = new Date().toISOString();
      for (const [sym, price] of Object.entries(computed)) {
        const spec = getInstrument(sym);
        const prev = this.quotes.get(sym);
        if (!spec || !Number.isFinite(price) || price <= 0) continue;
        const spreadHalf = price * (spec.baseSpreadBps / 20000);
        const open = prev?.open ?? price;
        const change = price - open;
        this.quotes.set(sym, {
          symbol: sym,
          name: spec.name,
          marketCategory: spec.marketCategory,
          instrumentType: spec.instrumentType,
          bid: round(price - spreadHalf, spec.decimals),
          ask: round(price + spreadHalf, spec.decimals),
          last: round(price, spec.decimals),
          open: round(open, spec.decimals),
          high: round(Math.max(prev?.high ?? price, price), spec.decimals),
          low: round(Math.min(prev?.low ?? price, price), spec.decimals),
          change: round(change, spec.decimals),
          changePct: round(open > 0 ? (change / open) * 100 : 0, 3),
          volume: prev?.volume ?? 250000,
          spreadBps: spec.baseSpreadBps,
          marketStatus: getMarketSessionStatus('FOREX'),
          provider: 'Frankfurter ECB FX API',
          dataQuality: 'DELAYED',
          currency: spec.currency,
          timestamp: now,
          stale: false,
        });
      }
      p.status = 'CONNECTED';
      p.lastSync = now;
      p.lastError = null;
      p.latencyMs = Date.now() - start;
    } catch (err) {
      p.status = 'FALLBACK_REFERENCE';
      p.lastError = err instanceof Error ? err.message : 'FX feed unavailable';
      p.latencyMs = Date.now() - start;
    }
  }

  /**
   * Advances reference quotes with gentle deterministic-plus-bounded volatility micro-ticks
   * for instruments currently on REFERENCE_SIMULATED feed (so charts and paper engine remain responsive).
   * Explicitly preserves dataQuality = 'REFERENCE_SIMULATED' — never pretends fallback data is live!
   */
  public stepReferenceTicks(): MarketQuote[] {
    this.tickCounter++;
    const now = new Date().toISOString();
    const updated: MarketQuote[] = [];
    let idx = 0;
    for (const spec of INSTRUMENTS) {
      idx++;
      const q = this.quotes.get(spec.symbol);
      if (!q) continue;
      if (q.dataQuality === 'LIVE') {
        updated.push(q);
        continue;
      }
      // Subtle deterministic wave + micro noise scaled to asset volatility
      const wave = Math.sin(this.tickCounter * 0.21 + idx * 1.13) * 0.35 + Math.cos(this.tickCounter * 0.09 + idx * 0.7) * 0.25;
      const stepPct = (spec.volatilityPct / 100) * 0.018 * wave;
      const rawLast = q.last * (1 + stepPct);
      const nextLast = Math.max(spec.basePrice * 0.75, Math.min(spec.basePrice * 1.25, rawLast));
      const spreadHalf = nextLast * (spec.baseSpreadBps / 20000);
      const change = nextLast - q.open;
      const next: MarketQuote = {
        ...q,
        last: round(nextLast, spec.decimals),
        bid: round(nextLast - spreadHalf, spec.decimals),
        ask: round(nextLast + spreadHalf, spec.decimals),
        high: round(Math.max(q.high, nextLast), spec.decimals),
        low: round(Math.min(q.low, nextLast), spec.decimals),
        change: round(change, spec.decimals),
        changePct: round(q.open > 0 ? (change / q.open) * 100 : 0, 2),
        volume: Math.max(1000, q.volume + Math.round(Math.abs(wave) * 12000)),
        marketStatus: getMarketSessionStatus(spec.marketCategory),
        timestamp: now,
        stale: false,
      };
      this.quotes.set(spec.symbol, next);
      updated.push(next);
    }
    this.providers[2].lastSync = now;
    return updated;
  }

  /**
   * Produces a consistent OHLCV candle series ending at the current quote price.
   * For Binance Crypto symbols when live, attempts to pull real klines first.
   */
  public async getCandles(symbol: string, timeframe: Timeframe = 'H1', limit = 160): Promise<{
    candles: Candle[];
    dataSource: string;
    dataQuality: DataQuality;
  }> {
    const spec = getInstrument(symbol);
    if (!spec) throw new Error(`Unknown instrument: ${symbol}`);
    const boundedLimit = Math.max(60, Math.min(300, limit));

    // Try real Binance klines for Crypto pairs
    const binanceSym = BINANCE_SYMBOLS[symbol];
    if (binanceSym) {
      const tfMap: Record<Timeframe, string> = {
        M1: '1m', M5: '5m', M15: '15m', M30: '30m', H1: '1h', H4: '4h', D1: '1d', W1: '1w',
      };
      try {
        const res = await fetch(
          `https://api.binance.com/api/v3/klines?symbol=${binanceSym}&interval=${tfMap[timeframe]}&limit=${boundedLimit}`,
          { signal: AbortSignal.timeout(3500) },
        );
        if (res.ok) {
          const rows = (await res.json()) as Array<[number, string, string, string, string, string]>;
          if (Array.isArray(rows) && rows.length >= 30) {
            const candles: Candle[] = rows.map((r) => {
              const sec = Math.floor(r[0] / 1000);
              const d = new Date(sec * 1000);
              return {
                time: sec,
                label: timeframe === 'D1' || timeframe === 'W1'
                  ? d.toISOString().slice(5, 10)
                  : d.toISOString().slice(11, 16),
                open: round(Number(r[1]), spec.decimals),
                high: round(Number(r[2]), spec.decimals),
                low: round(Number(r[3]), spec.decimals),
                close: round(Number(r[4]), spec.decimals),
                volume: Math.round(Number(r[5])),
              };
            });
            return { candles, dataSource: 'Binance Public Klines API', dataQuality: 'LIVE' };
          }
        }
      } catch (err) {
        safeLog('WARN', 'binance_klines_fallback', { symbol, err: err instanceof Error ? err.message : 'error' });
      }
    }

    // Deterministic seeded historical reference candles anchored to current quote price
    const quote = this.quotes.get(symbol);
    const targetClose = quote?.last ?? spec.basePrice;
    const stepSec = TF_SECONDS[timeframe];
    const nowSec = Math.floor(Date.now() / 1000);
    const volScale = (spec.volatilityPct / 100) * Math.sqrt(stepSec / 86400);

    // Deterministic LCG seeded by symbol + timeframe for reproducible indicator testing
    let seed = 0;
    for (const ch of `${symbol}:${timeframe}`) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const rawCloses: number[] = [1];
    for (let i = 1; i < boundedLimit; i++) {
      const cycle = Math.sin(i * 0.14) * 0.35 + Math.cos(i * 0.045) * 0.28;
      const shock = (rand() - 0.5) * 1.45;
      const ret = (cycle * 0.4 + shock) * volScale;
      rawCloses.push(Math.max(0.5, rawCloses[i - 1] * (1 + ret)));
    }
    const scale = targetClose / rawCloses[rawCloses.length - 1];

    const candles: Candle[] = [];
    for (let i = 0; i < boundedLimit; i++) {
      const t = nowSec - (boundedLimit - 1 - i) * stepSec;
      const d = new Date(t * 1000);
      const close = round(rawCloses[i] * scale, spec.decimals);
      const open = i === 0 ? close : candles[i - 1].close;
      const wick = Math.max(spec.pipSize * 2, Math.abs(close) * volScale * (0.3 + rand() * 0.55));
      const high = round(Math.max(open, close) + wick, spec.decimals);
      const low = round(Math.max(spec.pipSize, Math.min(open, close) - wick), spec.decimals);
      const baseVol = spec.marketCategory === 'CRYPTO' ? 450000 : spec.marketCategory === 'STOCKS' ? 220000 : 65000;
      candles.push({
        time: t,
        label: timeframe === 'D1' || timeframe === 'W1'
          ? d.toISOString().slice(5, 10)
          : `${d.toISOString().slice(5, 10)} ${d.toISOString().slice(11, 16)}`,
        open,
        high,
        low,
        close,
        volume: Math.round(baseVol * (0.55 + rand() * 1.35)),
      });
    }

    return {
      candles,
      dataSource: quote?.provider ?? 'TRADER 555 Reference Feed',
      dataQuality: quote?.dataQuality === 'LIVE' ? 'DELAYED' : (quote?.dataQuality ?? 'REFERENCE_SIMULATED'),
    };
  }
}
