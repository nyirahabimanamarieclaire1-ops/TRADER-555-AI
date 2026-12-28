import React, { useEffect, useState } from 'react';
import { Play, Pause, Square, AlertOctagon, Shield, KeyRound, Download, Check, Plus } from 'lucide-react';
import { BROKER_CAPABILITIES, ECONOMIC_CALENDAR, INSTRUMENTS, MARKET_NEWS_SEED, STRATEGY_TEMPLATES } from '../shared/instruments.ts';
import type { BacktestResult, BotStatus, EmergencyPolicy, MarketCategory, MarketQuote, OperatingMode, RiskProfile, StrategyTemplateType, Timeframe } from '../shared/types.ts';
import { authFetch } from '../lib/firebase.ts';
import {
  markNotificationRead,
  resetPaperAccount,
  saveBacktestSummary,
  saveBotRecord,
  saveBrokerConnection,
  saveRiskProfile,
  saveStrategy,
  submitSupportTicket,
  updateBotStatus,
  updateUserSettings,
  type AuditLogRecord,
  type BacktestSummaryRecord,
  type BotRecord,
  type BrokerConnRecord,
  type NotificationRecord,
  type PaperAccountRecord,
  type PaperOrderRecord,
  type PaperTransactionRecord,
  type StrategyRecord,
  type SupportTicketRecord,
  type UserProfileRecord,
} from '../lib/tradingStore.ts';
import { DrawdownChart, EquityCurveChart, ReturnsBarChart } from './TradingCharts.tsx';

// ---------- STRATEGIES & STRATEGY LABORATORY ----------
export const StrategiesView: React.FC<{
  uid: string;
  strategies: StrategyRecord[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ uid, strategies, onRefresh, onToast }) => {
  const [name, setName] = useState('EMA Trend Paper Alpha');
  const [templateType, setTemplateType] = useState<StrategyTemplateType>('EMA_CROSSOVER');
  const [marketCategory, setMarketCategory] = useState<MarketCategory>('FOREX');
  const [timeframe, setTimeframe] = useState<Timeframe>('H1');
  const [executionMode, setExecutionMode] = useState<OperatingMode>('AUTOMATED');
  const [stopLossPct, setStopLossPct] = useState(1.2);
  const [takeProfitPct, setTakeProfitPct] = useState(2.8);
  const [riskPerTradePct, setRiskPerTradePct] = useState(0.5);
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const defaultSym = INSTRUMENTS.find((i) => i.marketCategory === marketCategory)?.symbol ?? 'EUR/USD';
      const tpl = STRATEGY_TEMPLATES.find((t) => t.type === templateType);
      await saveStrategy(uid, {
        name: name.trim() || tpl?.name || 'Custom Strategy',
        description: tpl?.description ?? '',
        templateType,
        marketCategory,
        symbols: [defaultSym],
        timeframe,
        executionMode,
        stopLossPct,
        takeProfitPct,
        riskPerTradePct,
        active: true,
      });
      await onRefresh();
      onToast(`Strategy "${name}" saved to workspace.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleCreate} className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-3.5">
          <h3 className="text-base font-semibold text-slate-100">Strategy Builder</h3>
          <p className="text-xs text-slate-400">Configure rules, timeframe, and risk caps across any of the 5 market categories.</p>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Strategy Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100" />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Template Engine</label>
            <select value={templateType} onChange={(e) => setTemplateType(e.target.value as StrategyTemplateType)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100">
              {STRATEGY_TEMPLATES.map((t) => <option key={t.type} value={t.type}>{t.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Market</label>
              <select value={marketCategory} onChange={(e) => setMarketCategory(e.target.value as MarketCategory)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100">
                {(['FOREX', 'CRYPTO', 'STOCKS', 'COMMODITIES', 'INDICES'] as MarketCategory[]).map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Timeframe</label>
              <select value={timeframe} onChange={(e) => setTimeframe(e.target.value as Timeframe)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100">
                {(['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1'] as Timeframe[]).map((tf) => <option key={tf} value={tf}>{tf}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs text-slate-400 mb-1">SL %</label>
              <input type="number" step="0.1" min="0.2" max="20" value={stopLossPct} onChange={(e) => setStopLossPct(Number(e.target.value))} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-2 py-2 text-sm font-mono tabular-nums text-slate-100" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">TP %</label>
              <input type="number" step="0.1" min="0.2" max="40" value={takeProfitPct} onChange={(e) => setTakeProfitPct(Number(e.target.value))} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-2 py-2 text-sm font-mono tabular-nums text-slate-100" />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Risk %</label>
              <input type="number" step="0.1" min="0.1" max="5" value={riskPerTradePct} onChange={(e) => setRiskPerTradePct(Number(e.target.value))} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-2 py-2 text-sm font-mono tabular-nums text-slate-100" />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Execution Mode</label>
            <select value={executionMode} onChange={(e) => setExecutionMode(e.target.value as OperatingMode)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100">
              <option value="AUTOMATED">Automated (Paper)</option>
              <option value="MANUAL">Manual Confirmation</option>
              <option value="HYBRID">Hybrid</option>
            </select>
          </div>
          <button disabled={saving} type="submit" className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2">
            <Plus className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Strategy'}
          </button>
        </form>

        <div className="lg:col-span-2 bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-100">Saved Strategies ({strategies.length})</h3>
          {strategies.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">No custom strategies created yet. Save one on the left to connect it to automated paper bots.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-slate-400 border-b border-[#1a2540]">
                  <tr>
                    <th className="text-left py-2">Strategy</th>
                    <th className="text-left py-2">Market / TF</th>
                    <th className="text-left py-2">Mode</th>
                    <th className="text-right py-2">SL / TP</th>
                    <th className="text-right py-2">Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#141f35]">
                  {strategies.map((s) => (
                    <tr key={s.id} className="hover:bg-[#0f182d]">
                      <td className="py-2.5">
                        <div className="font-medium text-slate-100">{s.name}</div>
                        <div className="text-xs text-slate-400">{s.templateType}</div>
                      </td>
                      <td className="py-2.5 text-xs text-slate-300">{s.marketCategory} · {s.timeframe}</td>
                      <td className="py-2.5 text-xs text-blue-400">{s.executionMode}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-xs text-slate-300">{s.stopLossPct ?? 1.2}% / {s.takeProfitPct ?? 2.6}%</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-xs text-slate-300">{s.riskPerTradePct ?? 0.5}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="border-t border-[#1a2540] pt-4">
            <h4 className="text-sm font-semibold text-slate-200 mb-3">Built-in Quantitative Strategy Templates (10)</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {STRATEGY_TEMPLATES.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  onClick={() => { setTemplateType(t.type); setName(t.name); setStopLossPct(t.defaultStopLossPct); setTakeProfitPct(t.defaultTakeProfitPct); }}
                  className="text-left p-3 rounded-lg bg-[#060b17] border border-[#1a2540] hover:border-blue-500/50 transition-colors cursor-pointer"
                >
                  <div className="text-sm font-medium text-slate-100">{t.name}</div>
                  <div className="text-xs text-slate-400 mt-0.5 line-clamp-2">{t.description}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ---------- BACKTESTING ENGINE ----------
export const BacktestingView: React.FC<{
  uid: string;
  history: BacktestSummaryRecord[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ uid, history, onRefresh, onToast }) => {
  const [symbol, setSymbol] = useState('EUR/USD');
  const [templateType, setTemplateType] = useState<StrategyTemplateType>('EMA_CROSSOVER');
  const [timeframe, setTimeframe] = useState<Timeframe>('H1');
  const [startingCapital, setStartingCapital] = useState(10000);
  const [commissionBps, setCommissionBps] = useState(2);
  const [spreadBps, setSpreadBps] = useState(2);
  const [slippageBps, setSlippageBps] = useState(1);
  const [stopLossPct, setStopLossPct] = useState(1.2);
  const [takeProfitPct, setTakeProfitPct] = useState(2.8);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [dataMeta, setDataMeta] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setError(null);
    try {
      const tpl = STRATEGY_TEMPLATES.find((t) => t.type === templateType);
      const res = await authFetch('/api/v1/backtests/run', {
        method: 'POST',
        body: JSON.stringify({
          strategyName: tpl?.name ?? templateType,
          templateType,
          symbol,
          timeframe,
          startingCapital,
          commissionBps,
          spreadBps,
          slippageBps,
          riskPerTradePct: 0.5,
          stopLossPct,
          takeProfitPct,
          candleCount: 240,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Backtest failed');
      const r: BacktestResult = data.result;
      setResult(r);
      setDataMeta(`${data.dataSource} · ${data.dataQuality}`);
      await saveBacktestSummary(uid, {
        strategyName: r.strategyName,
        symbol: r.symbol,
        marketCategory: r.marketCategory,
        timeframe: r.timeframe,
        startingCapital: r.startingCapital,
        finalEquity: r.finalEquity,
        netReturnPct: r.netReturnPct,
        totalTrades: r.totalTrades,
        winRate: r.winRate,
        profitFactor: r.profitFactor,
        maxDrawdownPct: r.maxDrawdownPct,
        sharpeRatio: r.sharpeRatio,
      });
      await onRefresh();
      onToast(`Backtest completed: ${r.totalTrades} trades simulated.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backtest error');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleRun} className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label className="block text-xs text-slate-400 mb-1">Instrument</label>
          <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-2.5 py-2 text-sm text-slate-100">
            {INSTRUMENTS.map((i) => <option key={i.symbol} value={i.symbol}>{i.symbol}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Strategy</label>
          <select value={templateType} onChange={(e) => setTemplateType(e.target.value as StrategyTemplateType)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-2.5 py-2 text-sm text-slate-100">
            {STRATEGY_TEMPLATES.map((t) => <option key={t.type} value={t.type}>{t.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Timeframe</label>
          <select value={timeframe} onChange={(e) => setTimeframe(e.target.value as Timeframe)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-2.5 py-2 text-sm text-slate-100">
            {(['M15', 'M30', 'H1', 'H4', 'D1'] as Timeframe[]).map((tf) => <option key={tf} value={tf}>{tf}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Capital ($)</label>
          <input type="number" min="100" value={startingCapital} onChange={(e) => setStartingCapital(Number(e.target.value))} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-2.5 py-2 text-sm font-mono tabular-nums text-slate-100" />
        </div>
        <div className="grid grid-cols-3 gap-1">
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">Fee bps</label>
            <input type="number" min="0" value={commissionBps} onChange={(e) => setCommissionBps(Number(e.target.value))} className="w-full bg-[#060b17] border border-[#1e2c49] rounded px-1.5 py-2 text-xs font-mono text-slate-100" />
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">Sprd</label>
            <input type="number" min="0" value={spreadBps} onChange={(e) => setSpreadBps(Number(e.target.value))} className="w-full bg-[#060b17] border border-[#1e2c49] rounded px-1.5 py-2 text-xs font-mono text-slate-100" />
          </div>
          <div>
            <label className="block text-[10px] text-slate-400 mb-1">Slip</label>
            <input type="number" min="0" value={slippageBps} onChange={(e) => setSlippageBps(Number(e.target.value))} className="w-full bg-[#060b17] border border-[#1e2c49] rounded px-1.5 py-2 text-xs font-mono text-slate-100" />
          </div>
        </div>
        <button disabled={running} type="submit" className="py-2 px-4 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap">
          {running ? 'Running...' : 'Run Backtest'}
        </button>
      </form>

      {error && <div className="text-sm text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg p-3">{error}</div>}

      {result && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              ['Final Equity', `$${result.finalEquity.toLocaleString()}`],
              ['Net Return', `${result.netReturnPct >= 0 ? '+' : ''}${result.netReturnPct}%`],
              ['Trades', String(result.totalTrades)],
              ['Win Rate', `${result.winRate}%`],
              ['Profit Factor', String(result.profitFactor)],
              ['Max Drawdown', `-${result.maxDrawdownPct}%`],
              ['Sharpe', String(result.sharpeRatio)],
            ].map(([label, val]) => (
              <div key={label} className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-3.5">
                <div className="text-xs text-slate-400">{label}</div>
                <div className="text-lg font-mono tabular-nums font-semibold text-slate-100 mt-1">{val}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-sm font-semibold text-slate-100">Equity Curve ({result.symbol} · {result.timeframe})</h3>
                <span className="text-xs text-slate-400">{dataMeta}</span>
              </div>
              <EquityCurveChart data={result.equityCurve} />
            </div>
            <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-4">
              <div>
                <h4 className="text-sm font-semibold text-slate-100 mb-2">Walk-Forward (70/30 Split)</h4>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between"><span className="text-slate-400">In-Sample Return</span><span className="font-mono text-slate-200">{result.walkForward.inSampleReturnPct}%</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Out-of-Sample Return</span><span className="font-mono text-slate-200">{result.walkForward.outOfSampleReturnPct}%</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Degradation</span><span className="font-mono text-amber-300">{result.walkForward.degradationPct}%</span></div>
                </div>
              </div>
              <div className="border-t border-[#1a2540] pt-3">
                <h4 className="text-sm font-semibold text-slate-100 mb-2">Monte Carlo (200 Reshuffles)</h4>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between"><span className="text-slate-400">P10 (Conservative)</span><span className="font-mono text-red-300">{result.monteCarlo.p10ReturnPct}%</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">P50 (Median)</span><span className="font-mono text-slate-200">{result.monteCarlo.p50ReturnPct}%</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">P90 (Optimistic)</span><span className="font-mono text-emerald-300">{result.monteCarlo.p90ReturnPct}%</span></div>
                  <div className="flex justify-between"><span className="text-slate-400">Worst Sim Drawdown</span><span className="font-mono text-red-400">-{result.monteCarlo.worstDrawdownPct}%</span></div>
                </div>
              </div>
              <p className="text-[11px] text-slate-400 border-t border-[#1a2540] pt-2">{result.disclaimer}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
              <h4 className="text-sm font-semibold text-slate-100 mb-2">Drawdown Curve</h4>
              <DrawdownChart data={result.equityCurve} />
            </div>
            <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
              <h4 className="text-sm font-semibold text-slate-100 mb-2">Segment Returns (%)</h4>
              <ReturnsBarChart data={result.monthlyReturns.map((m) => ({ name: m.period, value: m.returnPct }))} height={160} />
            </div>
          </div>
        </div>
      )}

      <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-100 mb-3">Saved Backtest Runs ({history.length})</h3>
        {history.length === 0 ? (
          <p className="text-sm text-slate-400">Run your first historical simulation above to save results.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-400 border-b border-[#1a2540]">
                <tr>
                  <th className="text-left py-2">Strategy</th>
                  <th className="text-left py-2">Symbol</th>
                  <th className="text-right py-2">Trades</th>
                  <th className="text-right py-2">Win %</th>
                  <th className="text-right py-2">Return %</th>
                  <th className="text-right py-2">Max DD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#141f35]">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 text-slate-200">{h.strategyName}</td>
                    <td className="py-2 text-xs text-slate-400">{h.symbol} · {h.timeframe}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{h.totalTrades}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{h.winRate}%</td>
                    <td className={`py-2 text-right font-mono tabular-nums ${h.netReturnPct >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{h.netReturnPct >= 0 ? '+' : ''}{h.netReturnPct}%</td>
                    <td className="py-2 text-right font-mono tabular-nums text-red-400">-{h.maxDrawdownPct ?? 0}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

// ---------- AUTOMATED BOTS WORKER VIEW ----------
export const AutomatedBotsView: React.FC<{
  uid: string;
  account: PaperAccountRecord;
  strategies: StrategyRecord[];
  bots: BotRecord[];
  riskProfile: RiskProfile;
  openPositionsCount: number;
  currentExposure: number;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ uid, account, strategies, bots, riskProfile, openPositionsCount, currentExposure, onRefresh, onToast }) => {
  const [name, setName] = useState('FX Paper Bot 01');
  const [symbol, setSymbol] = useState('EUR/USD');
  const [strategyId, setStrategyId] = useState(strategies[0]?.id ?? 'default_ema');
  const [timeframe, setTimeframe] = useState<Timeframe>('H1');
  const [workerStats, setWorkerStats] = useState<{ runningBots: number; evaluations: number; loopRunning: boolean } | null>(null);

  useEffect(() => {
    void authFetch('/api/v1/workers').then((r) => r.json()).then((d) => {
      if (d.summary) setWorkerStats(d.summary);
    }).catch(() => undefined);
  }, [bots.length]);

  const createAndSyncBot = async (e: React.FormEvent) => {
    e.preventDefault();
    const spec = INSTRUMENTS.find((i) => i.symbol === symbol);
    if (!spec) return;
    const strat = strategies.find((s) => s.id === strategyId);
    const botId = await saveBotRecord(uid, {
      name,
      strategyId: strat?.id ?? 'default_ema',
      accountId: account.id,
      marketCategory: spec.marketCategory,
      symbol,
      timeframe,
      status: 'RUNNING',
      tradesExecuted: 0,
    });
    await authFetch('/api/v1/workers/sync', {
      method: 'POST',
      body: JSON.stringify({
        id: botId,
        name,
        strategyId: strat?.id ?? 'default_ema',
        templateType: strat?.templateType ?? 'EMA_CROSSOVER',
        accountId: account.id,
        marketCategory: spec.marketCategory,
        symbol,
        timeframe,
        stopLossPct: strat?.stopLossPct ?? 1.2,
        takeProfitPct: strat?.takeProfitPct ?? 2.6,
        status: 'RUNNING',
        riskProfile,
        equity: account.equity,
        availableBalance: account.availableBalance,
        openPositionsCount,
        currentExposure,
        dailyPnl: account.dailyPnl,
        peakEquity: account.peakEquity,
        tradesExecuted: 0,
      }),
    });
    await onRefresh();
    onToast(`Automated paper bot "${name}" started on server worker.`);
  };

  const controlBot = async (bot: BotRecord, status: BotStatus) => {
    await updateBotStatus(uid, bot.id, status);
    await authFetch(`/api/v1/workers/${bot.id}/control`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }).catch(() => undefined);
    await onRefresh();
    onToast(`Bot "${bot.name}" set to ${status}.`);
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-4 flex flex-wrap gap-6 items-center justify-between">
        <div>
          <div className="text-sm font-semibold text-slate-100">Independent Paper Execution Worker</div>
          <div className="text-xs text-slate-400">Runs server-side · Locked to PAPER environment · Zero live broker access</div>
        </div>
        <div className="flex gap-6 text-xs font-mono tabular-nums">
          <div><span className="text-slate-400">Engine:</span> <span className="text-emerald-400">{workerStats?.loopRunning ? 'ACTIVE' : 'STANDBY'}</span></div>
          <div><span className="text-slate-400">Running:</span> <span className="text-slate-100">{bots.filter((b) => b.status === 'RUNNING').length}</span></div>
          <div><span className="text-slate-400">Evals:</span> <span className="text-slate-100">{workerStats?.evaluations ?? 0}</span></div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={createAndSyncBot} className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-3.5">
          <h3 className="text-base font-semibold text-slate-100">Deploy Automated Paper Bot</h3>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Bot Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} required className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100" />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Instrument</label>
            <select value={symbol} onChange={(e) => setSymbol(e.target.value)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100">
              {INSTRUMENTS.map((i) => <option key={i.symbol} value={i.symbol}>{i.symbol} ({i.marketCategory})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Strategy</label>
            <select value={strategyId} onChange={(e) => setStrategyId(e.target.value)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100">
              <option value="default_ema">Default EMA 9/20 Crossover</option>
              {strategies.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.templateType})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Timeframe</label>
            <select value={timeframe} onChange={(e) => setTimeframe(e.target.value as Timeframe)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100">
              {(['M5', 'M15', 'M30', 'H1', 'H4', 'D1'] as Timeframe[]).map((tf) => <option key={tf} value={tf}>{tf}</option>)}
            </select>
          </div>
          <button type="submit" className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg cursor-pointer">
            Start Automated Paper Bot
          </button>
        </form>

        <div className="lg:col-span-2 bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
          <h3 className="text-base font-semibold text-slate-100 mb-4">Active & Saved Bots ({bots.length})</h3>
          {bots.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">No automated paper bots configured yet.</p>
          ) : (
            <div className="space-y-3">
              {bots.map((bot) => (
                <div key={bot.id} className="p-4 bg-[#060b17] border border-[#1a2540] rounded-lg flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-slate-100">{bot.name}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{bot.symbol} · {bot.marketCategory} · {bot.timeframe} · Trades: {bot.tradesExecuted ?? 0}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-medium mr-2 ${bot.status === 'RUNNING' ? 'text-emerald-400' : bot.status === 'EMERGENCY_HALT' ? 'text-red-400' : 'text-amber-400'}`}>
                      {bot.status}
                    </span>
                    <button type="button" onClick={() => controlBot(bot, 'RUNNING')} title="Start / Resume" className="p-2 rounded bg-[#101c36] hover:bg-emerald-600/30 text-emerald-400 cursor-pointer"><Play className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => controlBot(bot, 'PAUSED')} title="Pause" className="p-2 rounded bg-[#101c36] hover:bg-amber-600/30 text-amber-400 cursor-pointer"><Pause className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => controlBot(bot, 'STOPPED')} title="Stop" className="p-2 rounded bg-[#101c36] hover:bg-red-600/30 text-red-400 cursor-pointer"><Square className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ---------- RISK MANAGEMENT & 3-LEVEL EMERGENCY SYSTEM ----------
export const RiskManagementView: React.FC<{
  uid: string;
  riskProfile: RiskProfile;
  onUpdateRisk: (p: RiskProfile) => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ uid, riskProfile, onUpdateRisk, onToast }) => {
  const [form, setForm] = useState<RiskProfile>(riskProfile);
  const [saving, setSaving] = useState(false);

  useEffect(() => setForm(riskProfile), [riskProfile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveRiskProfile(uid, form);
      await onUpdateRisk(form);
      onToast('Deterministic risk controls saved.');
    } finally {
      setSaving(false);
    }
  };

  const triggerEmergency = async (level: 0 | 1 | 2 | 3) => {
    const next: RiskProfile = { ...form, emergencyLevel: level };
    await saveRiskProfile(uid, next);
    await authFetch('/api/v1/risk/emergency', { method: 'POST', body: JSON.stringify({ level }) }).catch(() => undefined);
    setForm(next);
    await onUpdateRisk(next);
    onToast(level === 0 ? 'Emergency lock cleared.' : `Emergency Level ${level} activated (existing positions preserved per policy).`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <form onSubmit={handleSave} className="lg:col-span-2 bg-[#0b1222] border border-[#1a2540] rounded-xl p-6 space-y-5">
        <div>
          <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2"><Shield className="w-4 h-4 text-blue-400" /> Deterministic Risk Limits</h3>
          <p className="text-xs text-slate-400 mt-0.5">AI modules and automated workers cannot bypass these rules.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            ['Risk Per Trade (%)', 'riskPerTradePct', 0.1, 5, 0.1],
            ['Daily Loss Limit (%)', 'dailyLossLimitPct', 0.5, 20, 0.25],
            ['Weekly Loss Limit (%)', 'weeklyLossLimitPct', 1, 40, 0.5],
            ['Max Drawdown (%)', 'maxDrawdownPct', 1, 50, 0.5],
            ['Max Concurrent Positions', 'maxConcurrentPositions', 1, 50, 1],
            ['Max Exposure (%)', 'maxExposurePct', 10, 200, 5],
            ['Max Spread Filter (bps)', 'maxSpreadBps', 1, 200, 1],
          ].map(([label, key, min, max, step]) => (
            <div key={String(key)}>
              <label className="block text-xs text-slate-400 mb-1">{label}</label>
              <input
                type="number"
                min={Number(min)}
                max={Number(max)}
                step={Number(step)}
                value={Number(form[key as keyof RiskProfile])}
                onChange={(e) => setForm({ ...form, [key as keyof RiskProfile]: Number(e.target.value) })}
                className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100"
              />
            </div>
          ))}
          <div>
            <label className="block text-xs text-slate-400 mb-1">Emergency Position Policy</label>
            <select
              value={form.emergencyPolicy}
              onChange={(e) => setForm({ ...form, emergencyPolicy: e.target.value as EmergencyPolicy })}
              className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100"
            >
              <option value="HOLD_EXISTING">Hold Existing (No Silent Liquidation)</option>
              <option value="TIGHTEN_STOPS">Tighten Stops Only</option>
              <option value="CLOSE_WITH_CONFIRMATION">Prompt User Confirmation Before Close</option>
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
          <input type="checkbox" checked={form.requireStopLoss} onChange={(e) => setForm({ ...form, requireStopLoss: e.target.checked })} className="accent-blue-600 w-4 h-4" />
          Mandatory protective stop-loss required on every order
        </label>

        <button disabled={saving} type="submit" className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg cursor-pointer">
          {saving ? 'Saving...' : 'Save Risk Policy'}
        </button>
      </form>

      <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-red-400">
          <AlertOctagon className="w-5 h-5" />
          <h3 className="text-base font-semibold">3-Level Emergency System</h3>
        </div>
        <p className="text-xs text-slate-400">Current Level: <strong className="text-slate-100">Level {form.emergencyLevel}</strong>. Positions are never silently liquidated during an emergency.</p>
        <div className="space-y-2.5">
          <button type="button" onClick={() => triggerEmergency(1)} className="w-full text-left p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 cursor-pointer">
            <div className="text-sm font-semibold text-amber-300">Level 1: Pause New Orders</div>
            <div className="text-xs text-slate-400">Halts new order creation across manual & auto.</div>
          </button>
          <button type="button" onClick={() => triggerEmergency(2)} className="w-full text-left p-3 rounded-lg border border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20 cursor-pointer">
            <div className="text-sm font-semibold text-orange-300">Level 2: Stop All Workers</div>
            <div className="text-xs text-slate-400">Stops background automated worker loop.</div>
          </button>
          <button type="button" onClick={() => triggerEmergency(3)} className="w-full text-left p-3 rounded-lg border border-red-500/50 bg-red-500/15 hover:bg-red-500/25 cursor-pointer">
            <div className="text-sm font-semibold text-red-400">Level 3: Emergency Shutdown</div>
            <div className="text-xs text-slate-400">Full lockout applying policy: {form.emergencyPolicy}.</div>
          </button>
          {form.emergencyLevel > 0 && (
            <button type="button" onClick={() => triggerEmergency(0)} className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold cursor-pointer">
              Clear Emergency Lock (Resume Level 0)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

// ---------- BROKER CONNECTIONS & ENCRYPTED VAULT ----------
export const BrokerConnectionsView: React.FC<{
  uid: string;
  brokers: BrokerConnRecord[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ uid, brokers, onRefresh, onToast }) => {
  const [provider, setProvider] = useState('MT5_BRIDGE');
  const [label, setLabel] = useState('Practice Demo Connector');
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [busy, setBusy] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const cap = BROKER_CAPABILITIES.find((b) => b.provider === provider);
      const id = await saveBrokerConnection(uid, {
        provider,
        label,
        marketCategory: cap?.markets[0] ?? 'FOREX',
        environment: 'SANDBOX',
        status: 'DISABLED',
      });
      if (apiKey.length >= 8 && apiSecret.length >= 8) {
        await authFetch(`/api/v1/brokers/${id}/credentials`, {
          method: 'POST',
          body: JSON.stringify({ provider, apiKey, apiSecret }),
        });
        setApiKey('');
        setApiSecret('');
      }
      await onRefresh();
      onToast(`Connector "${label}" added (credentials encrypted server-side with AES-256-GCM; live routing blocked).`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-100 mb-3">Broker & Exchange Capability Matrix</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-400 border-b border-[#1a2540]">
              <tr>
                <th className="text-left py-2">Provider</th>
                <th className="text-left py-2">Markets</th>
                <th className="text-left py-2">Order Types</th>
                <th className="text-left py-2">Live Routing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141f35]">
              {BROKER_CAPABILITIES.map((b) => (
                <tr key={b.provider}>
                  <td className="py-3">
                    <div className="font-medium text-slate-100">{b.label}</div>
                    <div className="text-xs text-slate-400">{b.description}</div>
                  </td>
                  <td className="py-3 text-xs text-slate-300">{b.markets.join(' · ')}</td>
                  <td className="py-3 text-xs text-slate-300">{b.orderTypes.join(', ')}</td>
                  <td className="py-3 text-xs text-amber-400">{b.liveEnabledInApp ? 'Enabled' : 'Blocked (Paper Only)'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleAdd} className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-3.5">
          <h3 className="text-base font-semibold text-slate-100 flex items-center gap-2"><KeyRound className="w-4 h-4 text-blue-400" /> Configure Sandbox Connector</h3>
          <p className="text-xs text-slate-400">API credentials are encrypted server-side via AES-256-GCM and never stored in Firestore or exposed to browser JS.</p>
          <select value={provider} onChange={(e) => setProvider(e.target.value)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100">
            {BROKER_CAPABILITIES.filter((b) => b.provider !== 'INTERNAL_PAPER').map((b) => <option key={b.provider} value={b.provider}>{b.label}</option>)}
          </select>
          <input placeholder="Connector label" value={label} onChange={(e) => setLabel(e.target.value)} required className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100" />
          <input type="password" placeholder="Sandbox API Key (optional, encrypted on server)" value={apiKey} onChange={(e) => setApiKey(e.target.value)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100" />
          <input type="password" placeholder="Sandbox API Secret (optional, encrypted on server)" value={apiSecret} onChange={(e) => setApiSecret(e.target.value)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100" />
          <button disabled={busy} type="submit" className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg cursor-pointer">
            {busy ? 'Encrypting...' : 'Save Disabled Sandbox Connector'}
          </button>
        </form>

        <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-3">
          <h3 className="text-base font-semibold text-slate-100">Saved Connectors ({brokers.length})</h3>
          {brokers.length === 0 ? (
            <p className="text-sm text-slate-400">Only the internal isolated PAPER brokerage is active.</p>
          ) : brokers.map((b) => (
            <div key={b.id} className="p-3 bg-[#060b17] border border-[#1a2540] rounded-lg flex justify-between items-center">
              <div>
                <div className="text-sm font-medium text-slate-100">{b.label}</div>
                <div className="text-xs text-slate-400">{b.provider} · {b.environment}</div>
              </div>
              <span className="text-xs text-amber-400">{b.status}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// ---------- NEWS & ECONOMIC CALENDAR ----------
export const NewsAndCalendarView: React.FC<{ mode: 'news' | 'calendar' }> = ({ mode }) => {
  if (mode === 'calendar') {
    return (
      <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-100 mb-3">Economic Calendar (UTC Reference Schedule)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-slate-400 border-b border-[#1a2540]">
              <tr>
                <th className="text-left py-2">Time</th>
                <th className="text-left py-2">Currency</th>
                <th className="text-left py-2">Event</th>
                <th className="text-left py-2">Impact</th>
                <th className="text-right py-2">Forecast</th>
                <th className="text-right py-2">Previous</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#141f35]">
              {ECONOMIC_CALENDAR.map((ev) => (
                <tr key={ev.id}>
                  <td className="py-2.5 text-xs font-mono text-slate-400">{ev.time}</td>
                  <td className="py-2.5 font-medium text-slate-200">{ev.currency}</td>
                  <td className="py-2.5 text-slate-100">{ev.event}</td>
                  <td className={`py-2.5 text-xs font-medium ${ev.impact === 'HIGH' ? 'text-red-400' : ev.impact === 'MEDIUM' ? 'text-amber-400' : 'text-slate-400'}`}>{ev.impact}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-200">{ev.forecast}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-400">{ev.previous}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {MARKET_NEWS_SEED.map((item) => (
        <div key={item.id} className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-2">
          <div className="text-xs text-slate-400">{item.marketCategory} · {item.symbol} · {item.source} · {item.sentiment}</div>
          <h4 className="text-sm font-semibold text-slate-100">{item.title}</h4>
          <p className="text-xs text-slate-400 leading-relaxed">{item.summary}</p>
        </div>
      ))}
    </div>
  );
};

// ---------- NOTIFICATIONS / SETTINGS / SUPPORT / ADMIN ----------
export const NotificationsView: React.FC<{
  uid: string;
  notifications: NotificationRecord[];
  onRefresh: () => Promise<void>;
}> = ({ uid, notifications, onRefresh }) => (
  <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-3">
    <h3 className="text-base font-semibold text-slate-100">Notifications ({notifications.length})</h3>
    {notifications.length === 0 ? (
      <p className="text-sm text-slate-400">No alerts yet. Executed orders, risk rejections, and bot events appear here.</p>
    ) : notifications.map((n) => (
      <div key={n.id} className={`p-4 rounded-lg border flex justify-between items-start gap-4 ${n.read ? 'bg-[#060b17] border-[#141f35]' : 'bg-[#0f182d] border-blue-500/40'}`}>
        <div>
          <div className="text-xs text-slate-400">{n.type} · {n.severity}</div>
          <div className="text-sm font-semibold text-slate-100 mt-0.5">{n.title}</div>
          <div className="text-xs text-slate-400 mt-0.5">{n.message}</div>
        </div>
        {!n.read && (
          <button
            type="button"
            onClick={async () => { await markNotificationRead(uid, n.id); await onRefresh(); }}
            className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Check className="w-3.5 h-3.5" /> Mark Read
          </button>
        )}
      </div>
    ))}
  </div>
);

export const SettingsAndSupportView: React.FC<{
  uid: string;
  profile: UserProfileRecord;
  account: PaperAccountRecord;
  orders: PaperOrderRecord[];
  transactions: PaperTransactionRecord[];
  tickets: SupportTicketRecord[];
  mode: 'settings' | 'support';
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}> = ({ uid, profile, account, orders, transactions, tickets, mode, onRefresh, onToast }) => {
  const [operatingMode, setOperatingMode] = useState<OperatingMode>(profile.operatingMode);
  const [marketModes, setMarketModes] = useState<Record<MarketCategory, OperatingMode>>(
    profile.marketModes ?? { FOREX: 'AUTOMATED', CRYPTO: 'MANUAL', STOCKS: 'MANUAL', COMMODITIES: 'AUTOMATED', INDICES: 'MANUAL' },
  );
  const [resetBalance, setResetBalance] = useState(10000);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const exportCsv = () => {
    const header = 'OrderId,Symbol,Category,Side,Type,Qty,FillPrice,Fee,Spread,Slippage,Status,Source\n';
    const rows = orders.map((o) => `${o.id},${o.symbol},${o.marketCategory},${o.side},${o.orderType},${o.quantity},${o.fillPrice ?? ''},${o.fee ?? 0},${o.spreadCost ?? 0},${o.slippageCost ?? 0},${o.status},${o.source}`).join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trader555-paper-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (mode === 'support') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await submitSupportTicket(uid, subject, message);
            setSubject('');
            setMessage('');
            await onRefresh();
            onToast('Support ticket submitted.');
          }}
          className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-3.5"
        >
          <h3 className="text-base font-semibold text-slate-100">Help & Support Ticket</h3>
          <input required placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100" />
          <textarea required rows={4} placeholder="Describe your question or issue..." value={message} onChange={(e) => setMessage(e.target.value)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100" />
          <button type="submit" className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg cursor-pointer">Submit Ticket</button>
        </form>
        <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-3">
          <h3 className="text-base font-semibold text-slate-100">Your Tickets ({tickets.length})</h3>
          {tickets.length === 0 ? <p className="text-sm text-slate-400">No support requests submitted.</p> : tickets.map((t) => (
            <div key={t.id} className="p-3 bg-[#060b17] border border-[#1a2540] rounded-lg">
              <div className="text-sm font-medium text-slate-100">{t.subject}</div>
              <div className="text-xs text-slate-400 mt-0.5">{t.message}</div>
              <div className="text-[11px] text-blue-400 mt-1">{t.status}</div>
            </div>
          ))}
          <div className="text-xs text-slate-400 border-t border-[#1a2540] pt-3">
            TRADER 555 AI is a software analytics and paper trading platform, not a licensed broker or investment adviser. Past or simulated results do not guarantee future returns.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-4">
        <h3 className="text-base font-semibold text-slate-100">Operating & Hybrid Market Modes</h3>
        <div>
          <label className="block text-xs text-slate-400 mb-1">Global Default Mode</label>
          <select value={operatingMode} onChange={(e) => setOperatingMode(e.target.value as OperatingMode)} className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100">
            <option value="MANUAL">Manual Only</option>
            <option value="HYBRID">Hybrid (Per-Market)</option>
            <option value="AUTOMATED">Automated (Paper Worker)</option>
          </select>
        </div>
        <div className="space-y-2">
          {(['FOREX', 'CRYPTO', 'STOCKS', 'COMMODITIES', 'INDICES'] as MarketCategory[]).map((cat) => (
            <div key={cat} className="flex items-center justify-between text-sm">
              <span className="text-slate-300">{cat}</span>
              <select
                value={marketModes[cat]}
                onChange={(e) => setMarketModes({ ...marketModes, [cat]: e.target.value as OperatingMode })}
                className="bg-[#060b17] border border-[#1e2c49] rounded px-2.5 py-1.5 text-xs text-slate-100"
              >
                <option value="AUTOMATED">Automated</option>
                <option value="MANUAL">Manual</option>
                <option value="HYBRID">Hybrid</option>
              </select>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={async () => {
            await updateUserSettings(uid, { operatingMode, marketModes });
            await onRefresh();
            onToast('Operating mode preferences saved.');
          }}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          Save Preferences
        </button>
      </div>

      <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-5">
        <div>
          <h3 className="text-base font-semibold text-slate-100">Paper Account Controls</h3>
          <p className="text-xs text-slate-400 mt-1">Virtual demonstration balance only — never real money.</p>
          <div className="flex gap-2 mt-3">
            <input type="number" min="1000" max="1000000" step="1000" value={resetBalance} onChange={(e) => setResetBalance(Number(e.target.value))} className="flex-1 bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm font-mono text-slate-100" />
            <button
              type="button"
              onClick={async () => { await resetPaperAccount(uid, account, resetBalance); await onRefresh(); onToast(`Paper balance reset to $${resetBalance.toLocaleString()}.`); }}
              className="px-4 py-2 border border-amber-500/40 text-amber-300 hover:bg-amber-500/10 rounded-lg text-sm cursor-pointer"
            >
              Reset Balance
            </button>
          </div>
        </div>
        <div className="border-t border-[#1a2540] pt-4 space-y-2">
          <h4 className="text-sm font-semibold text-slate-100">Export Account Data</h4>
          <p className="text-xs text-slate-400">{orders.length} orders · {transactions.length} immutable ledger transactions.</p>
          <button type="button" onClick={exportCsv} className="px-4 py-2 bg-[#101c36] hover:bg-[#162749] border border-[#243456] text-slate-100 rounded-lg text-sm flex items-center gap-2 cursor-pointer">
            <Download className="w-4 h-4" /> Export Orders CSV
          </button>
        </div>
      </div>
    </div>
  );
};

export const AdminControlView: React.FC<{
  auditLogs: AuditLogRecord[];
  quotes: MarketQuote[];
}> = ({ auditLogs, quotes }) => {
  const [overview, setOverview] = useState<{
    worker: { totalBots: number; runningBots: number; evaluations: number };
    providers: Array<{ name: string; status: string; latencyMs: number | null; lastError: string | null }>;
    wsConnections: number;
    encryptedCredentialsCount: number;
    memoryMb: number;
    uptimeSec: number;
  } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    void authFetch('/api/v1/admin/overview')
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Admin access required');
        setOverview(d);
      })
      .catch((e) => setErr(e instanceof Error ? e.message : 'Unable to load admin metrics'));
  }, []);

  if (err) {
    return <div className="bg-[#0b1222] border border-red-500/30 rounded-xl p-6 text-sm text-red-400">{err}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-4"><div className="text-xs text-slate-400">Active WS Clients</div><div className="text-xl font-mono font-semibold mt-1">{overview?.wsConnections ?? 0}</div></div>
        <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-4"><div className="text-xs text-slate-400">Server Workers Running</div><div className="text-xl font-mono font-semibold mt-1">{overview?.worker.runningBots ?? 0}</div></div>
        <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-4"><div className="text-xs text-slate-400">Memory Usage</div><div className="text-xl font-mono font-semibold mt-1">{overview?.memoryMb ?? 0} MB</div></div>
        <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-4"><div className="text-xs text-slate-400">Instruments Tracked</div><div className="text-xl font-mono font-semibold mt-1">{quotes.length}</div></div>
      </div>

      <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-100 mb-3">Market Data Provider Health</h3>
        <div className="space-y-2">
          {(overview?.providers ?? []).map((p) => (
            <div key={p.name} className="p-3 bg-[#060b17] border border-[#1a2540] rounded-lg flex flex-wrap justify-between gap-2 text-xs">
              <span className="font-medium text-slate-200">{p.name}</span>
              <span className={p.status === 'CONNECTED' ? 'text-emerald-400' : 'text-amber-400'}>
                {p.status} · {p.latencyMs ?? 0}ms {p.lastError ? `(${p.lastError})` : ''}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
        <h3 className="text-base font-semibold text-slate-100 mb-3">Immutable Audit Trail ({auditLogs.length})</h3>
        <div className="max-h-72 overflow-y-auto divide-y divide-[#141f35] text-xs">
          {auditLogs.map((l) => (
            <div key={l.id} className="py-2 flex flex-wrap justify-between gap-2">
              <span className="text-slate-200 font-medium">{l.category} · {l.action}</span>
              <span className="text-slate-400">{l.details}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
