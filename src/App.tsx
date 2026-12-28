import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Briefcase,
  Calendar,
  ChevronRight,
  Cpu,
  FlaskConical,
  Globe,
  HelpCircle,
  History,
  LayoutDashboard,
  Link2,
  ListOrdered,
  LogOut,
  Menu,
  Newspaper,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  UserCog,
  X,
} from 'lucide-react';
import { ADMIN_EMAIL, auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import {
  bootstrapUserWorkspace,
  closePaperPosition,
  fetchUserDashboardData,
  saveSignalRecord,
  toggleWatchlistItem,
  type AuditLogRecord,
  type BacktestSummaryRecord,
  type BotRecord,
  type BrokerConnRecord,
  type NotificationRecord,
  type PaperAccountRecord,
  type PaperOrderRecord,
  type PaperPositionRecord,
  type PaperTransactionRecord,
  type SignalRecord,
  type StrategyRecord,
  type SupportTicketRecord,
  type UserProfileRecord,
  type WatchlistRecord,
} from './lib/tradingStore.ts';
import { getInstrument } from './shared/instruments.ts';
import { DEFAULT_RISK_PROFILE, calculateNotionalExposure, roundMoney } from './shared/riskEngine.ts';
import type { AIAnalysisReport, Candle, IndicatorSnapshot, MarketCategory, MarketQuote, RiskProfile, Timeframe } from './shared/types.ts';
import { AllocationPieChart, EquityCurveChart, PriceIndicatorChart, ReturnsBarChart } from './components/TradingCharts.tsx';
import { OrderTicket } from './components/OrderTicket.tsx';
import {
  AdminControlView,
  AutomatedBotsView,
  BacktestingView,
  BrokerConnectionsView,
  NewsAndCalendarView,
  NotificationsView,
  RiskManagementView,
  SettingsAndSupportView,
  StrategiesView,
} from './components/SecondaryViews.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';

type NavView =
  | 'overview' | 'markets' | 'watchlist' | 'ai' | 'signals' | 'detail'
  | 'automated' | 'manual' | 'hybrid' | 'positions' | 'pending' | 'history'
  | 'strategies' | 'backtesting' | 'news' | 'calendar'
  | 'portfolio' | 'risk'
  | 'notifications' | 'brokers' | 'settings' | 'support' | 'admin';

const NAV_GROUPS: Array<{ title: string; items: Array<{ id: NavView; label: string; icon: React.ComponentType<{ className?: string }> }> }> = [
  {
    title: 'Main',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'markets', label: 'Markets', icon: Globe },
      { id: 'watchlist', label: 'Watchlist', icon: Star },
      { id: 'ai', label: 'AI Intelligence', icon: Cpu },
      { id: 'signals', label: 'Trading Signals', icon: Target },
    ],
  },
  {
    title: 'Trading',
    items: [
      { id: 'automated', label: 'Automated Trading', icon: Bot },
      { id: 'manual', label: 'Manual Trading', icon: TrendingUp },
      { id: 'hybrid', label: 'Hybrid Trading', icon: Activity },
      { id: 'positions', label: 'Open Positions', icon: Briefcase },
      { id: 'pending', label: 'Pending Orders', icon: ListOrdered },
      { id: 'history', label: 'Trade History', icon: History },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      { id: 'strategies', label: 'Strategy Lab', icon: FlaskConical },
      { id: 'backtesting', label: 'Backtesting', icon: BarChart3 },
      { id: 'news', label: 'Market News', icon: Newspaper },
      { id: 'calendar', label: 'Economic Calendar', icon: Calendar },
    ],
  },
  {
    title: 'Portfolio',
    items: [
      { id: 'portfolio', label: 'My Portfolio', icon: Briefcase },
      { id: 'risk', label: 'Risk Management', icon: ShieldCheck },
    ],
  },
  {
    title: 'System',
    items: [
      { id: 'notifications', label: 'Notifications', icon: Bell },
      { id: 'brokers', label: 'Broker Connections', icon: Link2 },
      { id: 'settings', label: 'Settings', icon: Settings },
      { id: 'support', label: 'Help & Support', icon: HelpCircle },
    ],
  },
];

function fmtPrice(val: number, decimals = 2): string {
  return val.toLocaleString(undefined, { minimumFractionDigits: Math.min(decimals, 5), maximumFractionDigits: Math.min(decimals, 5) });
}

function TraderApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<NavView>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [quotes, setQuotes] = useState<MarketQuote[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  // Market & detail state
  const [marketTab, setMarketTab] = useState<MarketCategory>('FOREX');
  const [marketSearch, setMarketSearch] = useState('');
  const [selectedSymbol, setSelectedSymbol] = useState('EUR/USD');
  const [timeframe, setTimeframe] = useState<Timeframe>('H1');
  const [candles, setCandles] = useState<Candle[]>([]);
  const [indicators, setIndicators] = useState<IndicatorSnapshot | null>(null);
  const [candleMeta, setCandleMeta] = useState<{ source: string; quality: string }>({ source: '', quality: '' });
  const [aiReport, setAiReport] = useState<AIAnalysisReport | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Persisted Firestore workspace state
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [riskProfile, setRiskProfile] = useState<RiskProfile>(DEFAULT_RISK_PROFILE);
  const [account, setAccount] = useState<PaperAccountRecord | null>(null);
  const [orders, setOrders] = useState<PaperOrderRecord[]>([]);
  const [positions, setPositions] = useState<PaperPositionRecord[]>([]);
  const [transactions, setTransactions] = useState<PaperTransactionRecord[]>([]);
  const [strategies, setStrategies] = useState<StrategyRecord[]>([]);
  const [backtests, setBacktests] = useState<BacktestSummaryRecord[]>([]);
  const [signals, setSignals] = useState<SignalRecord[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistRecord[]>([]);
  const [bots, setBots] = useState<BotRecord[]>([]);
  const [brokers, setBrokers] = useState<BrokerConnRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 4500);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Public quotes initial fetch + WebSocket real-time feed
  useEffect(() => {
    fetch('/api/v1/market-data/quotes')
      .then((r) => r.json())
      .then((d) => { if (Array.isArray(d.quotes)) setQuotes(d.quotes); })
      .catch(() => undefined);

    let closed = false;
    let reconnectTimer: number | undefined;
    const connectWs = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = async () => {
        setWsConnected(true);
        if (auth.currentUser) {
          const token = await auth.currentUser.getIdToken();
          ws.send(JSON.stringify({ type: 'AUTH', token }));
        }
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'CONNECTED' && Array.isArray(msg.quotes)) setQuotes(msg.quotes);
          if (msg.type === 'QUOTES_UPDATE' && Array.isArray(msg.data)) setQuotes(msg.data);
          if (msg.type === 'BOT_ORDER_EXECUTED' && msg.payload) {
            showToast(`Automated bot executed ${msg.payload.side} ${msg.payload.symbol} (PAPER)`);
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (!closed) reconnectTimer = window.setTimeout(connectWs, 3500);
      };
    };

    connectWs();
    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [showToast]);

  // Authenticate WS socket when user signs in
  useEffect(() => {
    if (!user || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    void user.getIdToken().then((token) => {
      wsRef.current?.send(JSON.stringify({ type: 'AUTH', token }));
    });
  }, [user, wsConnected]);

  const refreshWorkspace = useCallback(async () => {
    if (!user) return;
    const data = await fetchUserDashboardData(user.uid);
    if (data.accounts.length) setAccount(data.accounts[0]);
    setOrders(data.orders);
    setPositions(data.positions);
    setTransactions(data.transactions);
    setStrategies(data.strategies);
    setBacktests(data.backtests);
    setSignals(data.signals);
    setWatchlist(data.watchlist);
    setBots(data.bots);
    setBrokers(data.brokers);
    setNotifications(data.notifications);
    setAuditLogs(data.auditLogs);
    setTickets(data.tickets);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setLoadingWorkspace(true);
    bootstrapUserWorkspace(user.uid, user.email ?? '', user.displayName ?? 'Trader')
      .then(async (res) => {
        setProfile(res.profile);
        setRiskProfile(res.riskProfile);
        setAccount(res.account);
        await refreshWorkspace();
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'Workspace bootstrap failed');
      })
      .finally(() => setLoadingWorkspace(false));
  }, [user, refreshWorkspace, showToast]);

  // Load candles & technical indicators whenever symbol or timeframe changes
  useEffect(() => {
    if (view !== 'detail' && view !== 'ai' && view !== 'manual' && view !== 'hybrid') return;
    fetch(`/api/v1/market-data/candles?symbol=${encodeURIComponent(selectedSymbol)}&timeframe=${timeframe}&limit=160`)
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.candles)) setCandles(d.candles);
        if (d.indicators) setIndicators(d.indicators);
        setCandleMeta({ source: d.dataSource ?? '', quality: d.dataQuality ?? '' });
      })
      .catch(() => undefined);
  }, [selectedSymbol, timeframe, view]);

  // Live unrealized P/L from WebSocket quotes
  const openPositions = useMemo(() => {
    return positions
      .filter((p) => p.status === 'OPEN')
      .map((p) => {
        const q = quotes.find((qt) => qt.symbol === p.symbol);
        const spec = getInstrument(p.symbol);
        const curPrice = q ? (p.side === 'BUY' ? q.bid : q.ask) : (p.currentPrice ?? p.entryPrice);
        const dir = p.side === 'BUY' ? 1 : -1;
        const unreal = roundMoney((curPrice - p.entryPrice) * p.quantity * (spec?.contractSize ?? 1) * dir);
        const exp = calculateNotionalExposure(spec ?? { contractSize: 1, marketCategory: p.marketCategory } as never, p.quantity, curPrice);
        return { ...p, livePrice: curPrice, liveUnrealizedPnl: unreal, liveExposure: p.marketCategory === 'FOREX' ? exp * 0.1 : exp };
      });
  }, [positions, quotes]);

  const totalUnrealizedPnl = useMemo(() => roundMoney(openPositions.reduce((a, b) => a + b.liveUnrealizedPnl, 0)), [openPositions]);
  const totalExposure = useMemo(() => roundMoney(openPositions.reduce((a, b) => a + b.liveExposure, 0)), [openPositions]);
  const liveEquity = useMemo(() => roundMoney((account?.equity ?? 10000) + totalUnrealizedPnl), [account, totalUnrealizedPnl]);
  const winRate = useMemo(() => {
    if (!account || !account.totalTrades) return 0;
    return roundMoney((account.winningTrades / account.totalTrades) * 100, 1);
  }, [account]);

  const runAiAnalysis = async (sym = selectedSymbol) => {
    if (!user) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await authFetch('/api/v1/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({ symbol: sym, timeframe }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI analysis failed');
      const report: AIAnalysisReport = data.report;
      setAiReport(report);
      await saveSignalRecord(user.uid, {
        symbol: report.symbol,
        marketCategory: report.marketCategory,
        timeframe: report.timeframe,
        action: report.action,
        entryPrice: report.entryPrice,
        stopLoss: report.stopLoss,
        takeProfit: report.takeProfit,
        confidence: report.confidence,
        riskReward: report.riskReward,
        explanation: report.explanation,
        invalidation: report.invalidation,
        trend: report.trend,
        riskReason: report.riskObservations,
        status: report.action === 'HOLD' ? 'GENERATED' : 'RISK_APPROVED',
        dataSource: `${report.dataSource} (${report.dataQuality})`,
      });
      await refreshWorkspace();
      showToast(`AI signal saved: ${report.action} ${report.symbol} (${report.confidence}%)`);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to run Gemini AI analysis');
    } finally {
      setAiLoading(false);
    }
  };

  const handleClosePosition = async (pos: typeof openPositions[number]) => {
    if (!user || !account) return;
    const spec = getInstrument(pos.symbol);
    const realized = await closePaperPosition(user.uid, account, pos, pos.livePrice, spec?.contractSize ?? 1, spec?.commissionBps ?? 1, 'MANUAL_CLOSE');
    await refreshWorkspace();
    showToast(`Closed ${pos.symbol}. Realized P/L: ${realized >= 0 ? '+' : ''}$${realized.toFixed(2)}`);
  };

  const isAdmin = Boolean(user?.email === ADMIN_EMAIL && user?.emailVerified);
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  // ---------- SIGN-IN GATE ----------
  if (!authReady) {
    return <div className="min-h-screen bg-[#050914] flex items-center justify-center text-slate-400 text-sm">Loading TRADER 555 AI...</div>;
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#050914] text-slate-100 flex flex-col">
        <header className="flex items-center justify-between gap-8 px-6 lg:px-12 py-5 border-b border-[#141f35]">
          <div className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">TRADER 555 AI</div>
          <div className="hidden md:flex items-center gap-6 text-sm text-slate-400">
            <span>Forex</span><span>Crypto</span><span>Stocks</span><span>Commodities</span><span>Indices</span>
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="px-4 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            Sign in with Google
          </button>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-white leading-tight">
              Multi-market trading intelligence, isolated for safety.
            </h1>
            <p className="text-base text-slate-400 leading-relaxed max-w-xl">
              Analyze Forex, Cryptocurrency, Stocks, Commodities, and Indices in one unified terminal powered by mathematical technical indicators, Gemini AI analysis, deterministic risk limits, and a completely isolated paper execution engine.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="px-6 py-3 text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg cursor-pointer"
              >
                Launch Paper Trading Terminal
              </button>
              <span className="text-xs text-slate-400">Virtual funds only · No live broker routing</span>
            </div>
            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-[#141f35] text-sm">
              <div><div className="text-xl font-mono font-semibold text-white">38</div><div className="text-xs text-slate-400">Instruments tracked</div></div>
              <div><div className="text-xl font-mono font-semibold text-white">20+</div><div className="text-xs text-slate-400">Technical indicators</div></div>
              <div><div className="text-xl font-mono font-semibold text-white">12</div><div className="text-xs text-slate-400">Deterministic risk gates</div></div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#1a2540] pb-3">
              <span className="text-sm font-semibold text-slate-100">Live Market Stream Preview</span>
              <span className="text-xs text-slate-400">{wsConnected ? 'WebSocket Connected' : 'Connecting...'}</span>
            </div>
            <div className="divide-y divide-[#141f35]">
              {quotes.slice(0, 8).map((q) => (
                <div key={q.symbol} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-semibold text-slate-100">{q.symbol}</span>
                    <span className="text-xs text-slate-500 ml-2">{q.marketCategory} · {q.dataQuality === 'LIVE' ? 'LIVE' : 'REF'}</span>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-slate-100">{fmtPrice(q.last, getInstrument(q.symbol)?.decimals ?? 2)}</div>
                    <div className={`text-xs ${q.changePct >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {q.changePct >= 0 ? '+' : ''}{q.changePct.toFixed(2)}%
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </main>
        <footer className="px-6 py-4 border-t border-[#141f35] text-center text-xs text-slate-500">
          TRADER 555 AI is a software analytics and paper trading platform, not a licensed broker or investment adviser. No guaranteed profits.
        </footer>
      </div>
    );
  }

  // ---------- MAIN WORKSPACE ----------
  const equityHistory = (() => {
    const start = account?.startingBalance ?? 10000;
    const closed = positions.filter((p) => p.status === 'CLOSED').reverse();
    let eq = start;
    const pts = [{ label: 'Start', equity: start }];
    closed.forEach((p, idx) => {
      eq = roundMoney(eq + (p.realizedPnl ?? 0));
      pts.push({ label: `#${idx + 1}`, equity: eq });
    });
    pts.push({ label: 'Now', equity: liveEquity });
    return pts;
  })();

  const allocationData = (() => {
    const map = new Map<string, number>();
    for (const p of openPositions) {
      map.set(p.marketCategory, roundMoney((map.get(p.marketCategory) ?? 0) + p.liveExposure));
    }
    if (account && account.availableBalance > 0) map.set('CASH', roundMoney(account.availableBalance));
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  })();

  const marketPerfData = (['FOREX', 'CRYPTO', 'STOCKS', 'COMMODITIES', 'INDICES'] as MarketCategory[]).map((cat) => {
    const items = quotes.filter((q) => q.marketCategory === cat);
    const avg = items.length ? roundMoney(items.reduce((a, b) => a + b.changePct, 0) / items.length, 2) : 0;
    return { name: cat.slice(0, 6), value: avg };
  });

  const filteredMarkets = quotes.filter((q) => {
    if (view === 'watchlist') return watchlist.some((w) => w.symbol === q.symbol);
    if (q.marketCategory !== marketTab) return false;
    if (!marketSearch.trim()) return true;
    const s = marketSearch.toLowerCase();
    return q.symbol.toLowerCase().includes(s) || q.name.toLowerCase().includes(s);
  });

  const openInstrument = (sym: string) => {
    setSelectedSymbol(sym);
    setAiReport(null);
    setAiError(null);
    setView('detail');
  };

  const navClick = (id: NavView) => {
    setView(id);
    setMobileMenuOpen(false);
  };

  const selectedSpec = getInstrument(selectedSymbol);
  const selectedQuote = quotes.find((q) => q.symbol === selectedSymbol);

  return (
    <div className="min-h-screen bg-[#050914] text-slate-100 flex">
      {/* Sidebar */}
      <aside className={`fixed lg:static inset-y-0 left-0 z-40 w-60 bg-[#070c18] border-r border-[#141f35] flex flex-col transition-transform ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
        <div className="h-14 px-5 flex items-center justify-between border-b border-[#141f35]">
          <button type="button" onClick={() => navClick('overview')} className="text-base font-bold tracking-tight text-white cursor-pointer whitespace-nowrap">
            TRADER 555 AI
          </button>
          <button type="button" onClick={() => setMobileMenuOpen(false)} className="lg:hidden text-slate-400 cursor-pointer"><X className="w-5 h-5" /></button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="px-2.5 text-[11px] font-semibold text-slate-500 mb-1.5">{group.title}</div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = view === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navClick(item.id)}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-sm transition-colors cursor-pointer whitespace-nowrap ${
                        active ? 'bg-blue-600/15 text-blue-400 font-medium' : 'text-slate-400 hover:text-slate-100 hover:bg-[#0d1527]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.id === 'notifications' && unreadNotifs > 0 && (
                        <span className="text-[11px] font-mono text-blue-400">{unreadNotifs}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {isAdmin && (
            <div>
              <div className="px-2.5 text-[11px] font-semibold text-amber-500/80 mb-1.5">Administration</div>
              <button
                type="button"
                onClick={() => navClick('admin')}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm cursor-pointer ${
                  view === 'admin' ? 'bg-amber-500/15 text-amber-300 font-medium' : 'text-slate-400 hover:text-slate-100 hover:bg-[#0d1527]'
                }`}
              >
                <UserCog className="w-4 h-4 shrink-0" /> Admin Control
              </button>
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-[#141f35]">
          <div className="text-xs text-slate-400 truncate px-2 mb-2">{user.email}</div>
          <button
            type="button"
            onClick={() => void logOut()}
            className="w-full flex items-center gap-2 px-2.5 py-2 text-sm text-slate-400 hover:text-red-400 rounded-lg hover:bg-[#0d1527] cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 px-4 lg:px-6 border-b border-[#141f35] bg-[#070c18]/90 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button type="button" onClick={() => setMobileMenuOpen(true)} className="lg:hidden text-slate-300 cursor-pointer"><Menu className="w-5 h-5" /></button>
            <div className="text-sm font-semibold text-slate-100 capitalize truncate">
              {view === 'detail' ? `${selectedSymbol} Workspace` : view}
            </div>
            <span className="hidden sm:inline text-xs text-slate-500">·</span>
            <span className="hidden sm:inline text-xs text-amber-400 font-medium whitespace-nowrap">Paper Trading Environment</span>
          </div>
          <div className="flex items-center gap-4 text-xs shrink-0">
            <span className="flex items-center gap-1.5 text-slate-400 whitespace-nowrap">
              <span className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-emerald-400' : 'bg-slate-500'}`} />
              {wsConnected ? 'Live Stream' : 'Reconnecting'}
            </span>
            <button
              type="button"
              onClick={() => navClick('manual')}
              className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap"
            >
              New Paper Order
            </button>
          </div>
        </header>

        {riskProfile.emergencyLevel > 0 && (
          <div className="bg-red-500/15 border-b border-red-500/40 px-6 py-2.5 text-xs text-red-300 flex items-center justify-between gap-4">
            <span>Emergency Level {riskProfile.emergencyLevel} active ({riskProfile.emergencyPolicy}). New orders are blocked.</span>
            <button type="button" onClick={() => navClick('risk')} className="underline text-red-200 cursor-pointer whitespace-nowrap">Manage Emergency Lock</button>
          </div>
        )}

        {toast && (
          <div className="fixed bottom-5 right-5 z-50 bg-[#0f192f] border border-blue-500/40 text-slate-100 text-sm px-4 py-3 rounded-lg shadow-xl max-w-sm">
            {toast}
          </div>
        )}

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {loadingWorkspace && (
            <div className="text-xs text-slate-400">Synchronizing persistent workspace from Firestore...</div>
          )}

          {/* ---------- OVERVIEW ---------- */}
          {view === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                {[
                  ['Total Balance', `$${roundMoney(account?.startingBalance ?? 10000).toLocaleString()}`, 'Virtual Paper Funds'],
                  ['Available Balance', `$${roundMoney(account?.availableBalance ?? 10000).toLocaleString()}`, 'Free margin'],
                  ['Total Equity', `$${liveEquity.toLocaleString()}`, `${totalUnrealizedPnl >= 0 ? '+' : ''}$${totalUnrealizedPnl.toFixed(2)} unreal.`],
                  ['Daily P/L', `${(account?.dailyPnl ?? 0) >= 0 ? '+' : ''}$${(account?.dailyPnl ?? 0).toFixed(2)}`, 'Realized + fees'],
                  ['Realized P/L', `${(account?.realizedPnl ?? 0) >= 0 ? '+' : ''}$${(account?.realizedPnl ?? 0).toFixed(2)}`, 'Closed trades'],
                  ['Open Positions', String(openPositions.length), `Cap ${riskProfile.maxConcurrentPositions}`],
                  ['Executed Trades', String(account?.totalTrades ?? 0), 'Paper ledger'],
                  ['Win Rate', `${winRate}%`, `${account?.winningTrades ?? 0} winning`],
                  ['Max Drawdown', `-${(account?.maxDrawdownPct ?? 0).toFixed(2)}%`, `Limit -${riskProfile.maxDrawdownPct}%`],
                  ['Active Bots', String(bots.filter((b) => b.status === 'RUNNING').length), `Risk Level ${riskProfile.emergencyLevel}`],
                ].map(([label, value, sub]) => (
                  <div key={label} className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-4">
                    <div className="text-xs text-slate-400">{label}</div>
                    <div className="text-lg font-mono tabular-nums font-semibold text-white mt-1">{value}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
                  <div className="flex justify-between items-center mb-3">
                    <h3 className="text-sm font-semibold text-slate-100">Paper Account Equity Curve</h3>
                    <span className="text-xs text-slate-400">USD · Isolated PAPER</span>
                  </div>
                  <EquityCurveChart data={equityHistory} />
                </div>
                <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-100 mb-2">Portfolio Allocation</h3>
                  <AllocationPieChart data={allocationData} />
                  <div className="grid grid-cols-2 gap-1.5 text-xs mt-2">
                    {allocationData.map((a) => (
                      <div key={a.name} className="flex justify-between text-slate-400">
                        <span>{a.name}</span>
                        <span className="font-mono text-slate-200">${a.value.toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-100 mb-3">Avg Move by Market (%)</h3>
                  <ReturnsBarChart data={marketPerfData} />
                </div>

                <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-3">
                  <div className="flex justify-between items-center">
                    <h3 className="text-sm font-semibold text-slate-100">Latest AI Signals</h3>
                    <button type="button" onClick={() => navClick('ai')} className="text-xs text-blue-400 cursor-pointer">Analyze</button>
                  </div>
                  {signals.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">No AI signals yet. Open AI Intelligence to generate real Gemini analysis.</p>
                  ) : signals.slice(0, 4).map((s) => (
                    <div key={s.id} className="p-2.5 bg-[#060b17] border border-[#141f35] rounded-lg text-xs flex justify-between items-center">
                      <div>
                        <span className="font-semibold text-slate-100">{s.symbol}</span>
                        <span className="text-slate-500 ml-2">{s.timeframe}</span>
                      </div>
                      <span className={s.action === 'BUY' ? 'text-emerald-400 font-semibold' : s.action === 'SELL' ? 'text-red-400 font-semibold' : 'text-slate-400'}>
                        {s.action} · {s.confidence}%
                      </span>
                    </div>
                  ))}
                </div>

                <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-3">
                  <div className="flex justify-between items-center">
                    <h3 className="text-sm font-semibold text-slate-100">Recent Paper Activity</h3>
                    <button type="button" onClick={() => navClick('history')} className="text-xs text-blue-400 cursor-pointer">History</button>
                  </div>
                  {orders.length === 0 ? (
                    <p className="text-xs text-slate-400 py-6 text-center">No trades executed yet. Place a manual order or deploy a paper bot.</p>
                  ) : orders.slice(0, 4).map((o) => (
                    <div key={o.id} className="p-2.5 bg-[#060b17] border border-[#141f35] rounded-lg text-xs flex justify-between items-center">
                      <div>
                        <span className={o.side === 'BUY' ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>{o.side}</span>
                        <span className="text-slate-100 ml-1.5">{o.symbol}</span>
                      </div>
                      <span className="font-mono text-slate-300">{o.quantity} · {o.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ---------- MARKETS & WATCHLIST ---------- */}
          {(view === 'markets' || view === 'watchlist') && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {view === 'markets' ? (
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0b1222] border border-[#1a2540] rounded-lg">
                    {(['FOREX', 'CRYPTO', 'STOCKS', 'COMMODITIES', 'INDICES'] as MarketCategory[]).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setMarketTab(cat)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          marketTab === cat ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-100'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                ) : (
                  <h2 className="text-base font-semibold text-slate-100">Saved Watchlist ({watchlist.length})</h2>
                )}
                <input
                  placeholder="Search symbol or name..."
                  value={marketSearch}
                  onChange={(e) => setMarketSearch(e.target.value)}
                  className="bg-[#0b1222] border border-[#1a2540] rounded-lg px-3 py-2 text-sm text-slate-100 w-64"
                />
              </div>

              <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-xs text-slate-400 bg-[#070c18] border-b border-[#1a2540]">
                      <tr>
                        <th className="text-left py-3 px-4">Instrument</th>
                        <th className="text-right py-3 px-4">Last Price</th>
                        <th className="text-right py-3 px-4">Change %</th>
                        <th className="text-right py-3 px-4">Spread (bps)</th>
                        <th className="text-left py-3 px-4">Data / Status</th>
                        <th className="text-right py-3 px-4">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#141f35]">
                      {filteredMarkets.map((q) => {
                        const saved = watchlist.some((w) => w.symbol === q.symbol);
                        const dec = getInstrument(q.symbol)?.decimals ?? 2;
                        return (
                          <tr key={q.symbol} className="hover:bg-[#0f182d] transition-colors">
                            <td className="py-3 px-4">
                              <button type="button" onClick={() => openInstrument(q.symbol)} className="text-left cursor-pointer group">
                                <div className="font-semibold text-slate-100 group-hover:text-blue-400 flex items-center gap-1.5">
                                  {q.symbol} <ChevronRight className="w-3.5 h-3.5 opacity-40 group-hover:opacity-100" />
                                </div>
                                <div className="text-xs text-slate-400">{q.name}{q.tradableProxy ? ` · ${q.tradableProxy.split('/')[0]}` : ''}</div>
                              </button>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-100">{fmtPrice(q.last, dec)}</td>
                            <td className={`py-3 px-4 text-right font-mono tabular-nums ${q.changePct >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                              {q.changePct >= 0 ? '+' : ''}{q.changePct.toFixed(2)}%
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-300">{q.spreadBps.toFixed(1)}</td>
                            <td className="py-3 px-4 text-xs text-slate-400">{q.dataQuality === 'LIVE' ? 'LIVE' : q.dataQuality === 'DELAYED' ? 'DELAYED' : 'REF'} · {q.marketStatus}</td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={async () => {
                                  await toggleWatchlistItem(user.uid, q.symbol, q.name, q.marketCategory, saved);
                                  await refreshWorkspace();
                                }}
                                className={`p-1.5 rounded cursor-pointer ${saved ? 'text-amber-400' : 'text-slate-500 hover:text-slate-200'}`}
                                title={saved ? 'Remove from watchlist' : 'Add to watchlist'}
                              >
                                <Star className="w-4 h-4" fill={saved ? 'currentColor' : 'none'} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredMarkets.length === 0 && (
                        <tr><td colSpan={6} className="py-8 text-center text-sm text-slate-400">No instruments match this filter.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ---------- INSTRUMENT DETAIL / AI INTELLIGENCE ---------- */}
          {(view === 'detail' || view === 'ai') && selectedSpec && (
            <div className="space-y-6">
              <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-400">{selectedSpec.marketCategory} · {selectedSpec.instrumentType} · {selectedSpec.sessionHours}</div>
                  <div className="flex items-baseline gap-3 mt-1">
                    <h2 className="text-2xl font-bold text-white">{selectedSpec.symbol}</h2>
                    <span className="text-xl font-mono tabular-nums text-slate-100">{fmtPrice(selectedQuote?.last ?? selectedSpec.basePrice, selectedSpec.decimals)}</span>
                    <span className={`text-sm font-mono tabular-nums ${(selectedQuote?.changePct ?? 0) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      {(selectedQuote?.changePct ?? 0) >= 0 ? '+' : ''}{(selectedQuote?.changePct ?? 0).toFixed(2)}%
                    </span>
                  </div>
                  {selectedSpec.tradableProxy && <div className="text-xs text-amber-400 mt-1">Tradable mapping: {selectedSpec.tradableProxy}</div>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select value={selectedSymbol} onChange={(e) => setSelectedSymbol(e.target.value)} className="bg-[#060b17] border border-[#1e2c49] rounded-lg px-2.5 py-2 text-xs text-slate-100">
                    {quotes.map((q) => <option key={q.symbol} value={q.symbol}>{q.symbol}</option>)}
                  </select>
                  <select value={timeframe} onChange={(e) => setTimeframe(e.target.value as Timeframe)} className="bg-[#060b17] border border-[#1e2c49] rounded-lg px-2.5 py-2 text-xs text-slate-100">
                    {selectedSpec.supportedTimeframes.map((tf) => <option key={tf} value={tf}>{tf}</option>)}
                  </select>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void runAiAnalysis(selectedSymbol)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> {aiLoading ? 'Analyzing...' : 'Run Gemini AI Analysis'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
                    <div className="flex justify-between items-center mb-2 text-xs text-slate-400">
                      <span className="font-semibold text-slate-200">Price & Trend Overlays (EMA 9 / 20 / 50 + Bollinger)</span>
                      <span>{candleMeta.source} · {candleMeta.quality}</span>
                    </div>
                    <PriceIndicatorChart candles={candles} decimals={selectedSpec.decimals} showEma showBB />
                  </div>

                  {aiError && <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-sm text-red-400">{aiError}</div>}

                  {aiReport && (
                    <div className="bg-[#0b1222] border border-blue-500/30 rounded-xl p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs text-slate-400">Gemini AI Report · {aiReport.timeframe} · {aiReport.dataQuality}</div>
                          <h3 className={`text-lg font-bold ${aiReport.action === 'BUY' ? 'text-emerald-400' : aiReport.action === 'SELL' ? 'text-red-400' : 'text-amber-300'}`}>
                            {aiReport.action} Signal — {aiReport.confidence}% Confluence
                          </h3>
                        </div>
                        <div className="text-right text-xs font-mono tabular-nums text-slate-300">
                          <div>Entry {aiReport.entryPrice} · SL {aiReport.stopLoss} · TP {aiReport.takeProfit}</div>
                          <div>R:R {aiReport.riskReward}:1 · {aiReport.trend}</div>
                        </div>
                      </div>
                      <p className="text-sm text-slate-200">{aiReport.explanation}</p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2 border-t border-[#1a2540]">
                        <div><span className="text-slate-400">Supporting Indicators:</span> <span className="text-slate-200">{aiReport.supportingIndicators.join(' · ')}</span></div>
                        <div><span className="text-slate-400">Invalidation:</span> <span className="text-amber-300">{aiReport.invalidation}</span></div>
                      </div>
                      <div className="text-xs text-slate-400">Risk Note: {aiReport.riskObservations} (A signal is not an order; risk engine approval is required.)</div>
                    </div>
                  )}

                  {indicators && (
                    <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
                      <h3 className="text-sm font-semibold text-slate-100 mb-3">Mathematical Indicator Matrix ({indicators.candleCount} bars)</h3>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                        {[
                          ['EMA 9 / 20', `${indicators.ema9 ?? '—'} / ${indicators.ema20 ?? '—'}`],
                          ['EMA 50 / SMA 50', `${indicators.ema50 ?? '—'} / ${indicators.sma50 ?? '—'}`],
                          ['RSI (14)', `${indicators.rsi14 ?? '—'} (${indicators.momentumClassification})`],
                          ['MACD Hist', `${indicators.macd.histogram ?? '—'}`],
                          ['Stoch K / D', `${indicators.stochastic.k ?? '—'} / ${indicators.stochastic.d ?? '—'}`],
                          ['CCI (20) / Will %R', `${indicators.cci20 ?? '—'} / ${indicators.williamsR14 ?? '—'}`],
                          ['ATR (14)', `${indicators.atr14 ?? '—'}`],
                          ['ADX (14)', `${indicators.adx14.adx ?? '—'}`],
                          ['BB Bandwidth', `${indicators.bollinger.bandwidthPct ?? '—'}%`],
                          ['Hist Vol %', `${indicators.histVolatilityPct ?? '—'}%`],
                          ['VWAP', `${indicators.vwap ?? '—'}`],
                          ['Trend', indicators.trendClassification],
                        ].map(([k, v]) => (
                          <div key={k} className="p-2.5 bg-[#060b17] border border-[#141f35] rounded-lg">
                            <div className="text-[11px] font-sans text-slate-400">{k}</div>
                            <div className="text-slate-100 mt-0.5">{v}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {account && (
                  <OrderTicket
                    uid={user.uid}
                    account={account}
                    riskProfile={riskProfile}
                    quotes={quotes}
                    openPositionsCount={openPositions.length}
                    currentExposure={totalExposure}
                    defaultSymbol={selectedSymbol}
                    onExecuted={async (msg) => { await refreshWorkspace(); showToast(msg); }}
                  />
                )}
              </div>
            </div>
          )}

          {/* ---------- SIGNALS ---------- */}
          {view === 'signals' && (
            <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="text-base font-semibold text-slate-100">Generated AI Signals ({signals.length})</h2>
                <button type="button" onClick={() => navClick('ai')} className="px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg cursor-pointer">Generate New Signal</button>
              </div>
              {signals.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">No signals recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {signals.map((s) => (
                    <div key={s.id} className="p-4 bg-[#060b17] border border-[#1a2540] rounded-lg space-y-1.5">
                      <div className="flex flex-wrap justify-between gap-2 text-sm">
                        <span className="font-semibold text-slate-100">{s.symbol} · {s.marketCategory} · {s.timeframe}</span>
                        <span className={`font-semibold ${s.action === 'BUY' ? 'text-emerald-400' : s.action === 'SELL' ? 'text-red-400' : 'text-amber-300'}`}>
                          {s.action} ({s.confidence}%) · {s.status}
                        </span>
                      </div>
                      <div className="text-xs font-mono text-slate-400">Entry {s.entryPrice} · SL {s.stopLoss ?? '—'} · TP {s.takeProfit ?? '—'} · R:R {s.riskReward ?? '—'}</div>
                      <p className="text-xs text-slate-300">{s.explanation}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ---------- MANUAL & HYBRID TRADING ---------- */}
          {(view === 'manual' || view === 'hybrid') && account && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-4">
                <div className="flex justify-between items-center">
                  <h3 className="text-base font-semibold text-slate-100">{view === 'hybrid' ? 'Hybrid Execution Workspace' : 'Manual Paper Trading Desk'}</h3>
                  <span className="text-xs text-slate-400">{selectedSymbol} · {timeframe}</span>
                </div>
                <PriceIndicatorChart candles={candles} decimals={selectedSpec?.decimals ?? 2} showEma />
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2 pt-2">
                  {(['FOREX', 'CRYPTO', 'STOCKS', 'COMMODITIES', 'INDICES'] as MarketCategory[]).map((cat) => (
                    <div key={cat} className="p-2.5 bg-[#060b17] border border-[#141f35] rounded-lg text-xs">
                      <div className="text-slate-400">{cat}</div>
                      <div className="font-semibold text-blue-400 mt-0.5">{profile?.marketModes?.[cat] ?? 'MANUAL'}</div>
                    </div>
                  ))}
                </div>
              </div>
              <OrderTicket
                uid={user.uid}
                account={account}
                riskProfile={riskProfile}
                quotes={quotes}
                openPositionsCount={openPositions.length}
                currentExposure={totalExposure}
                defaultSymbol={selectedSymbol}
                source={view === 'hybrid' ? 'HYBRID' : 'MANUAL'}
                onExecuted={async (msg) => { await refreshWorkspace(); showToast(msg); }}
              />
            </div>
          )}

          {/* ---------- AUTOMATED TRADING ---------- */}
          {view === 'automated' && account && (
            <AutomatedBotsView
              uid={user.uid}
              account={account}
              strategies={strategies}
              bots={bots}
              riskProfile={riskProfile}
              openPositionsCount={openPositions.length}
              currentExposure={totalExposure}
              onRefresh={refreshWorkspace}
              onToast={showToast}
            />
          )}

          {/* ---------- POSITIONS ---------- */}
          {view === 'positions' && (
            <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
              <h2 className="text-base font-semibold text-slate-100 mb-4">Open Paper Positions ({openPositions.length})</h2>
              {openPositions.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">No open positions. Open a trade in Manual or Automated Trading.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-xs text-slate-400 border-b border-[#1a2540]">
                      <tr>
                        <th className="text-left py-2">Symbol</th>
                        <th className="text-left py-2">Side</th>
                        <th className="text-right py-2">Qty</th>
                        <th className="text-right py-2">Entry</th>
                        <th className="text-right py-2">Live Price</th>
                        <th className="text-right py-2">SL / TP</th>
                        <th className="text-right py-2">Unrealized P/L</th>
                        <th className="text-right py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#141f35]">
                      {openPositions.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 font-semibold text-slate-100">{p.symbol}</td>
                          <td className={`py-3 font-semibold ${p.side === 'BUY' ? 'text-emerald-400' : 'text-red-400'}`}>{p.side}</td>
                          <td className="py-3 text-right font-mono tabular-nums">{p.quantity}</td>
                          <td className="py-3 text-right font-mono tabular-nums">{p.entryPrice}</td>
                          <td className="py-3 text-right font-mono tabular-nums">{p.livePrice}</td>
                          <td className="py-3 text-right font-mono tabular-nums text-xs text-slate-400">{p.stopLoss || '—'} / {p.takeProfit || '—'}</td>
                          <td className={`py-3 text-right font-mono tabular-nums font-semibold ${p.liveUnrealizedPnl >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                            {p.liveUnrealizedPnl >= 0 ? '+' : ''}${p.liveUnrealizedPnl.toFixed(2)}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void handleClosePosition(p)}
                              className="px-3 py-1 text-xs font-medium border border-red-500/40 text-red-300 hover:bg-red-500/15 rounded cursor-pointer"
                            >
                              Close
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ---------- PENDING & HISTORY ---------- */}
          {(view === 'pending' || view === 'history') && (
            <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
              <h2 className="text-base font-semibold text-slate-100 mb-4">{view === 'pending' ? 'Pending Orders' : 'Order & Execution History'}</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-xs text-slate-400 border-b border-[#1a2540]">
                    <tr>
                      <th className="text-left py-2">Symbol</th>
                      <th className="text-left py-2">Side / Type</th>
                      <th className="text-right py-2">Qty</th>
                      <th className="text-right py-2">Fill</th>
                      <th className="text-right py-2">Fees</th>
                      <th className="text-left py-2">Status / Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#141f35]">
                    {orders.filter((o) => (view === 'pending' ? o.status === 'PENDING' : true)).map((o) => (
                      <tr key={o.id}>
                        <td className="py-2.5 font-medium text-slate-100">{o.symbol}</td>
                        <td className="py-2.5 text-xs"><span className={o.side === 'BUY' ? 'text-emerald-400' : 'text-red-400'}>{o.side}</span> · {o.orderType}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{o.quantity}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{o.fillPrice ?? o.requestedPrice ?? '—'}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-xs text-slate-400">${((o.fee ?? 0) + (o.spreadCost ?? 0) + (o.slippageCost ?? 0)).toFixed(2)}</td>
                        <td className="py-2.5 text-xs text-slate-300">{o.status} · {o.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {orders.filter((o) => (view === 'pending' ? o.status === 'PENDING' : true)).length === 0 && (
                  <p className="text-sm text-slate-400 py-8 text-center">No records found.</p>
                )}
              </div>
            </div>
          )}

          {view === 'strategies' && <StrategiesView uid={user.uid} strategies={strategies} onRefresh={refreshWorkspace} onToast={showToast} />}
          {view === 'backtesting' && <BacktestingView uid={user.uid} history={backtests} onRefresh={refreshWorkspace} onToast={showToast} />}
          {view === 'risk' && <RiskManagementView uid={user.uid} riskProfile={riskProfile} onUpdateRisk={async (p) => { setRiskProfile(p); await refreshWorkspace(); }} onToast={showToast} />}
          {view === 'brokers' && <BrokerConnectionsView uid={user.uid} brokers={brokers} onRefresh={refreshWorkspace} onToast={showToast} />}
          {view === 'news' && <NewsAndCalendarView mode="news" />}
          {view === 'calendar' && <NewsAndCalendarView mode="calendar" />}
          {view === 'notifications' && <NotificationsView uid={user.uid} notifications={notifications} onRefresh={refreshWorkspace} />}
          {view === 'portfolio' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
                <h3 className="text-base font-semibold text-slate-100 mb-3">Isolated Account Ledger (Immutable)</h3>
                <div className="max-h-96 overflow-y-auto divide-y divide-[#141f35] text-xs">
                  {transactions.map((t) => (
                    <div key={t.id} className="py-2.5 flex justify-between gap-3">
                      <div>
                        <div className="text-slate-100 font-medium">{t.type}</div>
                        <div className="text-slate-400">{t.description}</div>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className={t.amount >= 0 ? 'text-emerald-400' : 'text-red-400'}>{t.amount >= 0 ? '+' : ''}${t.amount.toFixed(2)}</div>
                        <div className="text-slate-500">Bal ${t.balanceAfter.toFixed(2)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5">
                <h3 className="text-base font-semibold text-slate-100 mb-3">Asset Allocation</h3>
                <AllocationPieChart data={allocationData} />
              </div>
            </div>
          )}
          {(view === 'settings' || view === 'support') && profile && account && (
            <SettingsAndSupportView
              uid={user.uid}
              profile={profile}
              account={account}
              orders={orders}
              transactions={transactions}
              tickets={tickets}
              mode={view}
              onRefresh={refreshWorkspace}
              onToast={showToast}
            />
          )}
          {view === 'admin' && isAdmin && <AdminControlView auditLogs={auditLogs} quotes={quotes} />}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TraderApp />
    </ErrorBoundary>
  );
}
