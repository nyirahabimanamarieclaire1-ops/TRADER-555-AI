import type { BrokerCapability, EconomicEvent, InstrumentSpec, MarketCategory, MarketNewsItem, Timeframe } from './types.ts';

const FX_TFS: Timeframe[] = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1'];
const STD_TFS: Timeframe[] = ['M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1'];

export const INSTRUMENTS: InstrumentSpec[] = [
  // ---------- FOREX (9 pairs) ----------
  {
    symbol: 'EUR/USD', name: 'Euro / US Dollar', marketCategory: 'FOREX', instrumentType: 'FX_PAIR',
    currency: 'USD', decimals: 5, pipSize: 0.0001, contractSize: 100000, minQty: 0.01, qtyStep: 0.01,
    basePrice: 1.0842, volatilityPct: 0.48, baseSpreadBps: 1.2, commissionBps: 0.5,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/5 (Sun 22:00 – Fri 22:00 UTC)', sectorOrGroup: 'Major FX',
  },
  {
    symbol: 'GBP/USD', name: 'British Pound / US Dollar', marketCategory: 'FOREX', instrumentType: 'FX_PAIR',
    currency: 'USD', decimals: 5, pipSize: 0.0001, contractSize: 100000, minQty: 0.01, qtyStep: 0.01,
    basePrice: 1.2685, volatilityPct: 0.62, baseSpreadBps: 1.5, commissionBps: 0.5,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/5 (Sun 22:00 – Fri 22:00 UTC)', sectorOrGroup: 'Major FX',
  },
  {
    symbol: 'USD/JPY', name: 'US Dollar / Japanese Yen', marketCategory: 'FOREX', instrumentType: 'FX_PAIR',
    currency: 'JPY', decimals: 3, pipSize: 0.01, contractSize: 100000, minQty: 0.01, qtyStep: 0.01,
    basePrice: 151.42, volatilityPct: 0.65, baseSpreadBps: 1.4, commissionBps: 0.5,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/5 (Sun 22:00 – Fri 22:00 UTC)', sectorOrGroup: 'Major FX',
  },
  {
    symbol: 'USD/CHF', name: 'US Dollar / Swiss Franc', marketCategory: 'FOREX', instrumentType: 'FX_PAIR',
    currency: 'CHF', decimals: 5, pipSize: 0.0001, contractSize: 100000, minQty: 0.01, qtyStep: 0.01,
    basePrice: 0.8815, volatilityPct: 0.52, baseSpreadBps: 1.8, commissionBps: 0.5,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/5 (Sun 22:00 – Fri 22:00 UTC)', sectorOrGroup: 'Major FX',
  },
  {
    symbol: 'USD/CAD', name: 'US Dollar / Canadian Dollar', marketCategory: 'FOREX', instrumentType: 'FX_PAIR',
    currency: 'CAD', decimals: 5, pipSize: 0.0001, contractSize: 100000, minQty: 0.01, qtyStep: 0.01,
    basePrice: 1.3894, volatilityPct: 0.45, baseSpreadBps: 1.9, commissionBps: 0.5,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/5 (Sun 22:00 – Fri 22:00 UTC)', sectorOrGroup: 'Major FX',
  },
  {
    symbol: 'AUD/USD', name: 'Australian Dollar / US Dollar', marketCategory: 'FOREX', instrumentType: 'FX_PAIR',
    currency: 'USD', decimals: 5, pipSize: 0.0001, contractSize: 100000, minQty: 0.01, qtyStep: 0.01,
    basePrice: 0.6548, volatilityPct: 0.68, baseSpreadBps: 1.6, commissionBps: 0.5,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/5 (Sun 22:00 – Fri 22:00 UTC)', sectorOrGroup: 'Major FX',
  },
  {
    symbol: 'NZD/USD', name: 'New Zealand Dollar / US Dollar', marketCategory: 'FOREX', instrumentType: 'FX_PAIR',
    currency: 'USD', decimals: 5, pipSize: 0.0001, contractSize: 100000, minQty: 0.01, qtyStep: 0.01,
    basePrice: 0.5982, volatilityPct: 0.72, baseSpreadBps: 2.1, commissionBps: 0.5,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/5 (Sun 22:00 – Fri 22:00 UTC)', sectorOrGroup: 'Major FX',
  },
  {
    symbol: 'EUR/JPY', name: 'Euro / Japanese Yen', marketCategory: 'FOREX', instrumentType: 'FX_PAIR',
    currency: 'JPY', decimals: 3, pipSize: 0.01, contractSize: 100000, minQty: 0.01, qtyStep: 0.01,
    basePrice: 164.18, volatilityPct: 0.76, baseSpreadBps: 2.2, commissionBps: 0.5,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/5 (Sun 22:00 – Fri 22:00 UTC)', sectorOrGroup: 'Cross FX',
  },
  {
    symbol: 'GBP/JPY', name: 'British Pound / Japanese Yen', marketCategory: 'FOREX', instrumentType: 'FX_PAIR',
    currency: 'JPY', decimals: 3, pipSize: 0.01, contractSize: 100000, minQty: 0.01, qtyStep: 0.01,
    basePrice: 192.05, volatilityPct: 0.92, baseSpreadBps: 2.6, commissionBps: 0.5,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/5 (Sun 22:00 – Fri 22:00 UTC)', sectorOrGroup: 'Cross FX',
  },

  // ---------- CRYPTOCURRENCY (8 spot pairs — no leverage) ----------
  {
    symbol: 'BTC/USDT', name: 'Bitcoin', marketCategory: 'CRYPTO', instrumentType: 'CRYPTO_SPOT',
    currency: 'USDT', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.0001, qtyStep: 0.0001,
    basePrice: 94250, volatilityPct: 2.6, baseSpreadBps: 2.0, commissionBps: 10,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/7 Continuous Spot', sectorOrGroup: 'Layer 1',
  },
  {
    symbol: 'ETH/USDT', name: 'Ethereum', marketCategory: 'CRYPTO', instrumentType: 'CRYPTO_SPOT',
    currency: 'USDT', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.001, qtyStep: 0.001,
    basePrice: 3285, volatilityPct: 3.1, baseSpreadBps: 2.5, commissionBps: 10,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/7 Continuous Spot', sectorOrGroup: 'Layer 1',
  },
  {
    symbol: 'SOL/USDT', name: 'Solana', marketCategory: 'CRYPTO', instrumentType: 'CRYPTO_SPOT',
    currency: 'USDT', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.01, qtyStep: 0.01,
    basePrice: 196.4, volatilityPct: 4.5, baseSpreadBps: 4.0, commissionBps: 10,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/7 Continuous Spot', sectorOrGroup: 'Layer 1',
  },
  {
    symbol: 'BNB/USDT', name: 'BNB', marketCategory: 'CRYPTO', instrumentType: 'CRYPTO_SPOT',
    currency: 'USDT', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.01, qtyStep: 0.01,
    basePrice: 642.5, volatilityPct: 2.9, baseSpreadBps: 3.5, commissionBps: 10,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/7 Continuous Spot', sectorOrGroup: 'Exchange',
  },
  {
    symbol: 'XRP/USDT', name: 'XRP', marketCategory: 'CRYPTO', instrumentType: 'CRYPTO_SPOT',
    currency: 'USDT', decimals: 4, pipSize: 0.0001, contractSize: 1, minQty: 1, qtyStep: 1,
    basePrice: 2.142, volatilityPct: 4.8, baseSpreadBps: 5.0, commissionBps: 10,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/7 Continuous Spot', sectorOrGroup: 'Payments',
  },
  {
    symbol: 'ADA/USDT', name: 'Cardano', marketCategory: 'CRYPTO', instrumentType: 'CRYPTO_SPOT',
    currency: 'USDT', decimals: 4, pipSize: 0.0001, contractSize: 1, minQty: 1, qtyStep: 1,
    basePrice: 0.785, volatilityPct: 4.4, baseSpreadBps: 5.5, commissionBps: 10,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/7 Continuous Spot', sectorOrGroup: 'Layer 1',
  },
  {
    symbol: 'DOGE/USDT', name: 'Dogecoin', marketCategory: 'CRYPTO', instrumentType: 'CRYPTO_SPOT',
    currency: 'USDT', decimals: 5, pipSize: 0.00001, contractSize: 1, minQty: 10, qtyStep: 10,
    basePrice: 0.3125, volatilityPct: 5.6, baseSpreadBps: 6.0, commissionBps: 10,
    supportedOrderTypes: ['MARKET', 'LIMIT'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/7 Continuous Spot', sectorOrGroup: 'Meme',
  },
  {
    symbol: 'LTC/USDT', name: 'Litecoin', marketCategory: 'CRYPTO', instrumentType: 'CRYPTO_SPOT',
    currency: 'USDT', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.01, qtyStep: 0.01,
    basePrice: 104.8, volatilityPct: 3.3, baseSpreadBps: 4.2, commissionBps: 10,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: FX_TFS,
    fractionalAllowed: true, sessionHours: '24/7 Continuous Spot', sectorOrGroup: 'Payments',
  },

  // ---------- STOCKS (10 US equities) ----------
  {
    symbol: 'AAPL', name: 'Apple Inc.', marketCategory: 'STOCKS', instrumentType: 'EQUITY',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 234.6, volatilityPct: 1.45, baseSpreadBps: 1.5, commissionBps: 1.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, sessionHours: 'NYSE/NASDAQ 14:30 – 21:00 UTC', sectorOrGroup: 'Technology',
  },
  {
    symbol: 'MSFT', name: 'Microsoft Corp.', marketCategory: 'STOCKS', instrumentType: 'EQUITY',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 446.2, volatilityPct: 1.4, baseSpreadBps: 1.5, commissionBps: 1.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, sessionHours: 'NYSE/NASDAQ 14:30 – 21:00 UTC', sectorOrGroup: 'Technology',
  },
  {
    symbol: 'NVDA', name: 'NVIDIA Corp.', marketCategory: 'STOCKS', instrumentType: 'EQUITY',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 142.85, volatilityPct: 2.9, baseSpreadBps: 2.0, commissionBps: 1.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, sessionHours: 'NYSE/NASDAQ 14:30 – 21:00 UTC', sectorOrGroup: 'Semiconductors',
  },
  {
    symbol: 'AMZN', name: 'Amazon.com Inc.', marketCategory: 'STOCKS', instrumentType: 'EQUITY',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 218.4, volatilityPct: 1.85, baseSpreadBps: 1.8, commissionBps: 1.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, sessionHours: 'NYSE/NASDAQ 14:30 – 21:00 UTC', sectorOrGroup: 'Consumer Tech',
  },
  {
    symbol: 'GOOGL', name: 'Alphabet Inc.', marketCategory: 'STOCKS', instrumentType: 'EQUITY',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 186.75, volatilityPct: 1.7, baseSpreadBps: 1.8, commissionBps: 1.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, sessionHours: 'NYSE/NASDAQ 14:30 – 21:00 UTC', sectorOrGroup: 'Technology',
  },
  {
    symbol: 'META', name: 'Meta Platforms Inc.', marketCategory: 'STOCKS', instrumentType: 'EQUITY',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 612.3, volatilityPct: 2.25, baseSpreadBps: 2.0, commissionBps: 1.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, sessionHours: 'NYSE/NASDAQ 14:30 – 21:00 UTC', sectorOrGroup: 'Social/AI',
  },
  {
    symbol: 'TSLA', name: 'Tesla Inc.', marketCategory: 'STOCKS', instrumentType: 'EQUITY',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 342.15, volatilityPct: 3.4, baseSpreadBps: 2.5, commissionBps: 1.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, sessionHours: 'NYSE/NASDAQ 14:30 – 21:00 UTC', sectorOrGroup: 'Automotive',
  },
  {
    symbol: 'JPM', name: 'JPMorgan Chase & Co.', marketCategory: 'STOCKS', instrumentType: 'EQUITY',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 244.8, volatilityPct: 1.3, baseSpreadBps: 1.6, commissionBps: 1.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, sessionHours: 'NYSE/NASDAQ 14:30 – 21:00 UTC', sectorOrGroup: 'Financials',
  },
  {
    symbol: 'AMD', name: 'Advanced Micro Devices', marketCategory: 'STOCKS', instrumentType: 'EQUITY',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 138.45, volatilityPct: 2.75, baseSpreadBps: 2.2, commissionBps: 1.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, sessionHours: 'NYSE/NASDAQ 14:30 – 21:00 UTC', sectorOrGroup: 'Semiconductors',
  },
  {
    symbol: 'NFLX', name: 'Netflix Inc.', marketCategory: 'STOCKS', instrumentType: 'EQUITY',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 912.6, volatilityPct: 2.1, baseSpreadBps: 2.2, commissionBps: 1.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, sessionHours: 'NYSE/NASDAQ 14:30 – 21:00 UTC', sectorOrGroup: 'Media',
  },

  // ---------- COMMODITIES (5 instruments — CFD / Futures reference) ----------
  {
    symbol: 'XAU/USD', name: 'Gold (Spot/CFD)', marketCategory: 'COMMODITIES', instrumentType: 'CFD_COMMODITY',
    tradableProxy: 'Spot Gold CFD (1 oz unit) / COMEX GC Ref',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 2742.5, volatilityPct: 1.15, baseSpreadBps: 2.5, commissionBps: 2.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, expiryNote: 'Undated Spot CFD (no rollover)', sessionHours: 'Sun 23:00 – Fri 22:00 UTC', sectorOrGroup: 'Precious Metals',
  },
  {
    symbol: 'XAG/USD', name: 'Silver (Spot/CFD)', marketCategory: 'COMMODITIES', instrumentType: 'CFD_COMMODITY',
    tradableProxy: 'Spot Silver CFD (1 oz unit) / COMEX SI Ref',
    currency: 'USD', decimals: 3, pipSize: 0.001, contractSize: 1, minQty: 1, qtyStep: 1,
    basePrice: 31.85, volatilityPct: 1.9, baseSpreadBps: 4.5, commissionBps: 2.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: STD_TFS,
    fractionalAllowed: false, expiryNote: 'Undated Spot CFD (no rollover)', sessionHours: 'Sun 23:00 – Fri 22:00 UTC', sectorOrGroup: 'Precious Metals',
  },
  {
    symbol: 'WTI', name: 'Crude Oil WTI (Futures Ref)', marketCategory: 'COMMODITIES', instrumentType: 'FUTURES_REF',
    tradableProxy: 'WTI Front-Month CFD / NYMEX CL Ref',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 1, qtyStep: 1,
    basePrice: 70.45, volatilityPct: 2.35, baseSpreadBps: 4.0, commissionBps: 2.5,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: STD_TFS,
    fractionalAllowed: false, expiryNote: 'Monthly futures rollover required', sessionHours: 'Sun 23:00 – Fri 22:00 UTC', sectorOrGroup: 'Energy',
  },
  {
    symbol: 'NG', name: 'Natural Gas (Futures Ref)', marketCategory: 'COMMODITIES', instrumentType: 'FUTURES_REF',
    tradableProxy: 'Henry Hub CFD / NYMEX NG Ref',
    currency: 'USD', decimals: 3, pipSize: 0.001, contractSize: 100, minQty: 1, qtyStep: 1,
    basePrice: 3.185, volatilityPct: 3.8, baseSpreadBps: 8.0, commissionBps: 3.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: STD_TFS,
    fractionalAllowed: false, expiryNote: 'Monthly contract rollover awareness', sessionHours: 'Sun 23:00 – Fri 22:00 UTC', sectorOrGroup: 'Energy',
  },
  {
    symbol: 'HG', name: 'Copper (Futures Ref)', marketCategory: 'COMMODITIES', instrumentType: 'FUTURES_REF',
    tradableProxy: 'High Grade Copper CFD / COMEX HG Ref',
    currency: 'USD', decimals: 4, pipSize: 0.0005, contractSize: 100, minQty: 1, qtyStep: 1,
    basePrice: 4.265, volatilityPct: 1.65, baseSpreadBps: 5.0, commissionBps: 2.5,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: STD_TFS,
    fractionalAllowed: false, expiryNote: 'Quarterly contract rollover', sessionHours: 'Sun 23:00 – Fri 22:00 UTC', sectorOrGroup: 'Industrial Metals',
  },

  // ---------- INDICES (6 benchmarks — explicitly mapped to tradable ETF/CFD proxy) ----------
  {
    symbol: 'SPX/SPY', name: 'S&P 500 (via SPY ETF/CFD)', marketCategory: 'INDICES', instrumentType: 'ETF_PROXY_INDEX',
    tradableProxy: 'SPY ETF / US500 CFD (index value not directly tradable)',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 598.4, volatilityPct: 1.05, baseSpreadBps: 1.2, commissionBps: 1.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, sessionHours: 'US RTH 14:30 – 21:00 UTC', sectorOrGroup: 'US Broad',
  },
  {
    symbol: 'NDX/QQQ', name: 'NASDAQ 100 (via QQQ ETF/CFD)', marketCategory: 'INDICES', instrumentType: 'ETF_PROXY_INDEX',
    tradableProxy: 'QQQ ETF / NAS100 CFD (index value not directly tradable)',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 512.8, volatilityPct: 1.35, baseSpreadBps: 1.5, commissionBps: 1.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, sessionHours: 'US RTH 14:30 – 21:00 UTC', sectorOrGroup: 'US Tech',
  },
  {
    symbol: 'DJI/DIA', name: 'Dow Jones (via DIA ETF/CFD)', marketCategory: 'INDICES', instrumentType: 'ETF_PROXY_INDEX',
    tradableProxy: 'DIA ETF / US30 CFD (index value not directly tradable)',
    currency: 'USD', decimals: 2, pipSize: 0.01, contractSize: 1, minQty: 0.1, qtyStep: 0.1,
    basePrice: 438.2, volatilityPct: 0.92, baseSpreadBps: 1.5, commissionBps: 1.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: STD_TFS,
    fractionalAllowed: true, sessionHours: 'US RTH 14:30 – 21:00 UTC', sectorOrGroup: 'US Blue Chip',
  },
  {
    symbol: 'DAX40', name: 'DAX 40 (via DE40 CFD)', marketCategory: 'INDICES', instrumentType: 'ETF_PROXY_INDEX',
    tradableProxy: 'DE40 Index CFD / EXS1 ETF',
    currency: 'EUR', decimals: 1, pipSize: 0.1, contractSize: 0.1, minQty: 1, qtyStep: 1,
    basePrice: 19620, volatilityPct: 1.15, baseSpreadBps: 2.0, commissionBps: 1.5,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: STD_TFS,
    fractionalAllowed: false, sessionHours: 'XETRA 08:00 – 16:30 UTC', sectorOrGroup: 'Europe',
  },
  {
    symbol: 'FTSE100', name: 'FTSE 100 (via UK100 CFD)', marketCategory: 'INDICES', instrumentType: 'ETF_PROXY_INDEX',
    tradableProxy: 'UK100 Index CFD / ISF ETF',
    currency: 'GBP', decimals: 1, pipSize: 0.1, contractSize: 0.1, minQty: 1, qtyStep: 1,
    basePrice: 8245, volatilityPct: 0.88, baseSpreadBps: 2.2, commissionBps: 1.5,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: STD_TFS,
    fractionalAllowed: false, sessionHours: 'LSE 08:00 – 16:30 UTC', sectorOrGroup: 'Europe',
  },
  {
    symbol: 'NI225', name: 'Nikkei 225 (via JP225 CFD)', marketCategory: 'INDICES', instrumentType: 'ETF_PROXY_INDEX',
    tradableProxy: 'JP225 Index CFD / EWJ ETF',
    currency: 'JPY', decimals: 0, pipSize: 1, contractSize: 0.05, minQty: 1, qtyStep: 1,
    basePrice: 38940, volatilityPct: 1.4, baseSpreadBps: 3.0, commissionBps: 2.0,
    supportedOrderTypes: ['MARKET', 'LIMIT', 'STOP'], supportedTimeframes: STD_TFS,
    fractionalAllowed: false, sessionHours: 'TSE 00:00 – 06:00 UTC', sectorOrGroup: 'Asia Pacific',
  },
];

export const INSTRUMENT_MAP: Record<string, InstrumentSpec> = Object.fromEntries(
  INSTRUMENTS.map((i) => [i.symbol, i]),
);

export function getInstrument(symbol: string): InstrumentSpec | undefined {
  return INSTRUMENT_MAP[symbol];
}

export function getInstrumentsByCategory(category: MarketCategory): InstrumentSpec[] {
  return INSTRUMENTS.filter((i) => i.marketCategory === category);
}

export function getMarketSessionStatus(category: MarketCategory, now = new Date()): 'OPEN' | 'CLOSED' | 'PRE_MARKET' {
  if (category === 'CRYPTO') return 'OPEN';
  const day = now.getUTCDay(); // 0=Sun, 6=Sat
  const hour = now.getUTCHours() + now.getUTCMinutes() / 60;
  if (category === 'FOREX' || category === 'COMMODITIES') {
    if (day === 6) return 'CLOSED';
    if (day === 0 && hour < 22) return 'CLOSED';
    if (day === 5 && hour >= 22) return 'CLOSED';
    return 'OPEN';
  }
  // Stocks & US-focused indices
  if (day === 0 || day === 6) return 'CLOSED';
  if (hour >= 14.5 && hour < 21) return 'OPEN';
  if (hour >= 9 && hour < 14.5) return 'PRE_MARKET';
  return 'CLOSED';
}

export const BROKER_CAPABILITIES: BrokerCapability[] = [
  {
    provider: 'INTERNAL_PAPER',
    label: 'TRADER 555 Simulated Paper Brokerage',
    markets: ['FOREX', 'CRYPTO', 'STOCKS', 'COMMODITIES', 'INDICES'],
    orderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'],
    sandboxAvailable: true,
    liveEnabledInApp: false,
    description: 'Fully isolated internal paper execution engine with realistic fees, spread, slippage, SL/TP, and immutable ledger.',
  },
  {
    provider: 'MT5_BRIDGE',
    label: 'MetaTrader 5 Bridge Adapter',
    markets: ['FOREX', 'COMMODITIES', 'INDICES'],
    orderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'],
    sandboxAvailable: true,
    liveEnabledInApp: false,
    description: 'Modular REST/ZeroMQ bridge specification for MT5 practice brokers. Disabled until configured and verified externally.',
  },
  {
    provider: 'BINANCE_SPOT',
    label: 'Binance Spot REST/WS Adapter',
    markets: ['CRYPTO'],
    orderTypes: ['MARKET', 'LIMIT', 'STOP_LIMIT'],
    sandboxAvailable: true,
    liveEnabledInApp: false,
    description: 'Spot-only market data and sandbox execution connector. Leveraged derivatives disabled by policy.',
  },
  {
    provider: 'ALPACA_EQUITIES',
    label: 'Alpaca Stocks Paper API Adapter',
    markets: ['STOCKS', 'INDICES'],
    orderTypes: ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT'],
    sandboxAvailable: true,
    liveEnabledInApp: false,
    description: 'US equities and index ETF proxy connector with fractional share support. Paper sandbox only by default.',
  },
];

export const STRATEGY_TEMPLATES = [
  {
    type: 'EMA_CROSSOVER' as const,
    name: 'EMA 9/20 Crossover',
    description: 'Captures directional momentum shifts when fast EMA(9) crosses EMA(20) aligned with EMA(50) bias.',
    defaultStopLossPct: 1.2,
    defaultTakeProfitPct: 2.8,
  },
  {
    type: 'RSI_REVERSAL' as const,
    name: 'RSI Mean Reversion',
    description: 'Identifies oversold (<32) and overbought (>68) exhaustion setups with tight protective stops.',
    defaultStopLossPct: 1.0,
    defaultTakeProfitPct: 2.2,
  },
  {
    type: 'MACD_MOMENTUM' as const,
    name: 'MACD Histogram Momentum',
    description: 'Enters when MACD line crosses signal line with expanding histogram confirmation.',
    defaultStopLossPct: 1.4,
    defaultTakeProfitPct: 3.0,
  },
  {
    type: 'BOLLINGER_REVERSAL' as const,
    name: 'Bollinger Band Reversal',
    description: 'Targets reversion toward the 20-period mean after stretched closes outside 2σ bands.',
    defaultStopLossPct: 1.1,
    defaultTakeProfitPct: 2.1,
  },
  {
    type: 'BREAKOUT' as const,
    name: 'Range Breakout',
    description: 'Captures expansion moves beyond the trailing 20-bar high or low with volume confirmation.',
    defaultStopLossPct: 1.5,
    defaultTakeProfitPct: 3.5,
  },
  {
    type: 'TREND_FOLLOWING' as const,
    name: 'ADX Trend Following',
    description: 'Trades pullbacks in strong trends when ADX > 22 and directional indicators confirm direction.',
    defaultStopLossPct: 1.6,
    defaultTakeProfitPct: 3.8,
  },
  {
    type: 'SUPPORT_RESISTANCE' as const,
    name: 'Support & Resistance Bounce',
    description: 'Reacts at calculated swing pivot levels with strict invalidation just beyond the zone.',
    defaultStopLossPct: 0.9,
    defaultTakeProfitPct: 2.4,
  },
  {
    type: 'ATR_VOLATILITY' as const,
    name: 'ATR Volatility Expansion',
    description: 'Sizes entries dynamically using 1.5× ATR stops and 3.0× ATR targets during expansion phases.',
    defaultStopLossPct: 1.3,
    defaultTakeProfitPct: 2.9,
  },
  {
    type: 'MULTI_TIMEFRAME' as const,
    name: 'Multi-Timeframe Bias Sync',
    description: 'Requires macro SMA(50)/EMA(200) alignment before accepting lower-timeframe momentum triggers.',
    defaultStopLossPct: 1.2,
    defaultTakeProfitPct: 3.0,
  },
  {
    type: 'VOLUME_CONFIRMATION' as const,
    name: 'Volume-Confirmed Impulse',
    description: 'Filters directional breakouts to candles with volume ≥ 1.2× trailing 20-bar average volume.',
    defaultStopLossPct: 1.4,
    defaultTakeProfitPct: 3.1,
  },
];

export const ECONOMIC_CALENDAR: EconomicEvent[] = [
  { id: 'ec-1', time: '2026-12-28 13:30 UTC', currency: 'USD', event: 'Initial Jobless Claims', impact: 'HIGH', forecast: '218K', previous: '220K', category: 'FOREX' },
  { id: 'ec-2', time: '2026-12-29 10:00 UTC', currency: 'EUR', event: 'Eurozone Consumer Confidence', impact: 'MEDIUM', forecast: '-14.2', previous: '-14.5', category: 'FOREX' },
  { id: 'ec-3', time: '2026-12-30 15:00 UTC', currency: 'USD', event: 'Pending Home Sales MoM', impact: 'MEDIUM', forecast: '0.8%', previous: '1.1%', category: 'INDICES' },
  { id: 'ec-4', time: '2026-12-30 15:30 UTC', currency: 'USD', event: 'EIA Crude Oil Inventories', impact: 'HIGH', forecast: '-1.9M', previous: '-2.4M', category: 'COMMODITIES' },
  { id: 'ec-5', time: '2026-12-31 01:30 UTC', currency: 'CNY', event: 'NBS Manufacturing PMI', impact: 'HIGH', forecast: '50.4', previous: '50.3', category: 'COMMODITIES' },
  { id: 'ec-6', time: '2027-01-02 15:00 UTC', currency: 'USD', event: 'ISM Manufacturing PMI', impact: 'HIGH', forecast: '48.8', previous: '48.4', category: 'STOCKS' },
  { id: 'ec-7', time: '2027-01-03 13:30 UTC', currency: 'USD', event: 'Non-Farm Payrolls (NFP)', impact: 'HIGH', forecast: '185K', previous: '212K', category: 'FOREX' },
  { id: 'ec-8', time: '2027-01-04 00:00 UTC', currency: 'BTC', event: 'Bitcoin Difficulty Adjustment Window', impact: 'LOW', forecast: '+1.8%', previous: '+1.1%', category: 'CRYPTO' },
];

export const MARKET_NEWS_SEED: MarketNewsItem[] = [
  { id: 'nw-1', title: 'Treasury yields stabilize ahead of year-end rebalancing flows', summary: 'G10 FX pairs traded within tight intraday ranges as macro desks monitor US rate expectations.', source: 'Macro Wire Reference', marketCategory: 'FOREX', symbol: 'EUR/USD', sentiment: 'NEUTRAL', publishedAt: '2026-12-27T00:45:00Z' },
  { id: 'nw-2', title: 'Spot crypto liquidity remains concentrated in BTC and ETH pairs', summary: 'Spot order books show tighter spreads during European/US overlap sessions with lower leverage stress.', source: 'Digital Asset Brief', marketCategory: 'CRYPTO', symbol: 'BTC/USDT', sentiment: 'POSITIVE', publishedAt: '2026-12-27T00:20:00Z' },
  { id: 'nw-3', title: 'Semiconductor demand supports large-cap tech index weighting', summary: 'Data-center capital expenditure forecasts continue to anchor Nasdaq 100 earnings breadth.', source: 'Equity Desk Reference', marketCategory: 'STOCKS', symbol: 'NVDA', sentiment: 'POSITIVE', publishedAt: '2026-12-26T22:10:00Z' },
  { id: 'nw-4', title: 'Gold holds key support as central bank buying persists', summary: 'Spot XAU/USD tracks real yield movements while physical demand cushions intraday pullbacks.', source: 'Metals Monitor', marketCategory: 'COMMODITIES', symbol: 'XAU/USD', sentiment: 'POSITIVE', publishedAt: '2026-12-26T21:00:00Z' },
  { id: 'nw-5', title: 'Broad equity indices reflect defensive sector rotation', summary: 'SPY and QQQ implied volatility remains contained below historical Q4 median levels.', source: 'Index Strategy Note', marketCategory: 'INDICES', symbol: 'SPX/SPY', sentiment: 'NEUTRAL', publishedAt: '2026-12-26T19:30:00Z' },
  { id: 'nw-6', title: 'Crude oil balances supply discipline against seasonal demand', summary: 'WTI front-month curve shows mild backwardation ahead of next weekly inventory release.', source: 'Energy Research', marketCategory: 'COMMODITIES', symbol: 'WTI', sentiment: 'NEGATIVE', publishedAt: '2026-12-26T18:15:00Z' },
];
