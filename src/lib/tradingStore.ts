import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, ADMIN_EMAIL } from './firebase.ts';
import { DEFAULT_RISK_PROFILE, roundMoney } from '../shared/riskEngine.ts';
import type {
  BotStatus,
  MarketCategory,
  OperatingMode,
  OrderSide,
  OrderType,
  RiskProfile,
  StrategyTemplateType,
  Timeframe,
} from '../shared/types.ts';

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName?: string;
  role: 'USER' | 'READ_ONLY' | 'ADMIN' | 'SUPER_ADMIN';
  status: 'ACTIVE' | 'SUSPENDED';
  jurisdiction?: string;
  riskDisclosureAccepted: boolean;
  operatingMode: OperatingMode;
  marketModes?: Record<MarketCategory, OperatingMode>;
  notificationPrefs?: Record<string, boolean>;
}

export interface PaperAccountRecord {
  id: string;
  ownerId: string;
  name: string;
  environment: 'PAPER';
  currency: string;
  startingBalance: number;
  availableBalance: number;
  equity: number;
  realizedPnl: number;
  unrealizedPnl: number;
  dailyPnl: number;
  peakEquity: number;
  maxDrawdownPct: number;
  totalTrades: number;
  winningTrades: number;
  status: 'ACTIVE' | 'PAUSED' | 'LOCKED';
}

export interface PaperOrderRecord {
  id: string;
  ownerId: string;
  accountId: string;
  idempotencyKey: string;
  environment: 'PAPER';
  symbol: string;
  marketCategory: MarketCategory;
  side: OrderSide;
  orderType: OrderType;
  quantity: number;
  requestedPrice?: number;
  fillPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
  fee?: number;
  spreadCost?: number;
  slippageCost?: number;
  status: 'PENDING' | 'FILLED' | 'PARTIALLY_FILLED' | 'CANCELLED' | 'REJECTED';
  source: 'MANUAL' | 'AUTOMATED' | 'HYBRID';
  rejectionReason?: string;
  strategyId?: string;
  signalId?: string;
  createdAt?: { seconds: number } | string;
}

export interface PaperPositionRecord {
  id: string;
  ownerId: string;
  accountId: string;
  environment: 'PAPER';
  symbol: string;
  marketCategory: MarketCategory;
  side: OrderSide;
  quantity: number;
  entryPrice: number;
  currentPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
  unrealizedPnl?: number;
  realizedPnl?: number;
  feesPaid?: number;
  status: 'OPEN' | 'CLOSED';
  closeReason?: string;
  strategyId?: string;
  signalId?: string;
  openedAt?: { seconds: number } | string;
}

export interface PaperTransactionRecord {
  id: string;
  ownerId: string;
  accountId: string;
  orderId?: string;
  type: 'DEPOSIT' | 'FEE' | 'REALIZED_PNL' | 'SPREAD' | 'SLIPPAGE' | 'RESET';
  amount: number;
  balanceAfter: number;
  currency: string;
  description: string;
  createdAt?: { seconds: number } | string;
}

export interface StrategyRecord {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  templateType: StrategyTemplateType;
  marketCategory: MarketCategory;
  symbols?: string[];
  timeframe: Timeframe;
  executionMode: OperatingMode;
  stopLossPct?: number;
  takeProfitPct?: number;
  riskPerTradePct?: number;
  active: boolean;
}

export interface BacktestSummaryRecord {
  id: string;
  ownerId: string;
  strategyName: string;
  symbol: string;
  marketCategory: MarketCategory;
  timeframe: Timeframe;
  startingCapital: number;
  finalEquity?: number;
  netReturnPct: number;
  totalTrades: number;
  winRate: number;
  profitFactor?: number;
  maxDrawdownPct?: number;
  sharpeRatio?: number;
  createdAt?: { seconds: number } | string;
}

export interface SignalRecord {
  id: string;
  ownerId: string;
  symbol: string;
  marketCategory: MarketCategory;
  timeframe: Timeframe;
  action: 'BUY' | 'SELL' | 'HOLD';
  entryPrice: number;
  stopLoss?: number;
  takeProfit?: number;
  confidence: number;
  riskReward?: number;
  explanation: string;
  invalidation?: string;
  trend?: string;
  riskReason?: string;
  status: 'GENERATED' | 'RISK_APPROVED' | 'REJECTED' | 'EXPIRED' | 'EXECUTED' | 'CANCELLED';
  dataSource?: string;
  createdAt?: { seconds: number } | string;
}

export interface WatchlistRecord {
  id: string;
  symbol: string;
  name: string;
  marketCategory: MarketCategory;
}

export interface BotRecord {
  id: string;
  ownerId: string;
  name: string;
  strategyId: string;
  accountId: string;
  marketCategory: MarketCategory;
  symbol: string;
  timeframe: Timeframe;
  status: BotStatus;
  tradesExecuted?: number;
}

export interface BrokerConnRecord {
  id: string;
  ownerId: string;
  provider: string;
  label: string;
  marketCategory: MarketCategory;
  environment: 'SANDBOX' | 'PAPER' | 'LIVE_DISABLED';
  status: 'DISABLED' | 'CONNECTED' | 'ERROR';
}

export interface NotificationRecord {
  id: string;
  ownerId: string;
  type: string;
  title: string;
  message: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL' | 'SUCCESS';
  read: boolean;
  createdAt?: { seconds: number } | string;
}

export interface AuditLogRecord {
  id: string;
  ownerId: string;
  action: string;
  category: 'AUTH' | 'RISK' | 'ORDER' | 'EXECUTION' | 'EMERGENCY' | 'ADMIN' | 'STRATEGY' | 'BROKER';
  details: string;
  createdAt?: { seconds: number } | string;
}

export interface SupportTicketRecord {
  id: string;
  ownerId: string;
  subject: string;
  message: string;
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED';
  createdAt?: { seconds: number } | string;
}

export const DEFAULT_ACCOUNT_ID = 'paper_primary';

export async function bootstrapUserWorkspace(uid: string, email: string, displayName: string): Promise<{
  profile: UserProfileRecord;
  riskProfile: RiskProfile;
  account: PaperAccountRecord;
}> {
  const profilePath = `users/${uid}/private/profile`;
  const riskPath = `users/${uid}/riskProfile/default`;
  const accPath = `users/${uid}/paperAccounts/${DEFAULT_ACCOUNT_ID}`;

  try {
    const profileSnap = await getDoc(doc(db, 'users', uid, 'private', 'profile'));
    let profile: UserProfileRecord;

    if (!profileSnap.exists()) {
      const role = email === ADMIN_EMAIL ? 'SUPER_ADMIN' : 'USER';
      const newProfile: UserProfileRecord = {
        uid,
        email,
        displayName: displayName.slice(0, 100),
        role,
        status: 'ACTIVE',
        jurisdiction: 'Global Paper Sandbox',
        riskDisclosureAccepted: true,
        operatingMode: 'HYBRID',
        marketModes: {
          FOREX: 'AUTOMATED',
          CRYPTO: 'MANUAL',
          STOCKS: 'MANUAL',
          COMMODITIES: 'AUTOMATED',
          INDICES: 'MANUAL',
        },
        notificationPrefs: { signals: true, orders: true, risk: true, bots: true },
      };
      await setDoc(doc(db, 'users', uid, 'private', 'profile'), {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile = newProfile;
    } else {
      profile = profileSnap.data() as UserProfileRecord;
    }

    const riskSnap = await getDoc(doc(db, 'users', uid, 'riskProfile', 'default'));
    let riskProfile: RiskProfile = DEFAULT_RISK_PROFILE;
    if (!riskSnap.exists()) {
      await setDoc(doc(db, 'users', uid, 'riskProfile', 'default'), {
        ownerId: uid,
        ...DEFAULT_RISK_PROFILE,
        updatedAt: serverTimestamp(),
      });
    } else {
      const d = riskSnap.data() as Partial<RiskProfile>;
      riskProfile = { ...DEFAULT_RISK_PROFILE, ...d };
    }

    const accSnap = await getDoc(doc(db, 'users', uid, 'paperAccounts', DEFAULT_ACCOUNT_ID));
    let account: PaperAccountRecord;
    if (!accSnap.exists()) {
      const starting = 10000;
      const batch = writeBatch(db);
      account = {
        id: DEFAULT_ACCOUNT_ID,
        ownerId: uid,
        name: 'Primary Paper Account',
        environment: 'PAPER',
        currency: 'USD',
        startingBalance: starting,
        availableBalance: starting,
        equity: starting,
        realizedPnl: 0,
        unrealizedPnl: 0,
        dailyPnl: 0,
        peakEquity: starting,
        maxDrawdownPct: 0,
        totalTrades: 0,
        winningTrades: 0,
        status: 'ACTIVE',
      };
      batch.set(doc(db, 'users', uid, 'paperAccounts', DEFAULT_ACCOUNT_ID), {
        ownerId: uid,
        name: account.name,
        environment: 'PAPER',
        currency: 'USD',
        startingBalance: starting,
        availableBalance: starting,
        equity: starting,
        realizedPnl: 0,
        unrealizedPnl: 0,
        dailyPnl: 0,
        peakEquity: starting,
        maxDrawdownPct: 0,
        totalTrades: 0,
        winningTrades: 0,
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'paperTransactions', makeSafeId('tx_dep')), {
        ownerId: uid,
        accountId: DEFAULT_ACCOUNT_ID,
        type: 'DEPOSIT',
        amount: starting,
        balanceAfter: starting,
        currency: 'USD',
        description: 'Initial virtual paper trading balance allocation (not real money)',
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'auditLogs', makeSafeId('aud')), {
        ownerId: uid,
        action: 'WORKSPACE_INITIALIZED',
        category: 'AUTH',
        details: 'Created isolated PAPER account with $10,000 virtual funds and default risk rules.',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      account = { id: accSnap.id, ...(accSnap.data() as Omit<PaperAccountRecord, 'id'>) };
    }

    return { profile, riskProfile, account };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${profilePath} | ${riskPath} | ${accPath}`);
  }
}

function tsToMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'string') return Date.parse(val) || 0;
  if (typeof val === 'object' && val !== null) {
    if ('toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
      return (val as { toMillis: () => number }).toMillis();
    }
    if ('seconds' in val && typeof (val as { seconds: number }).seconds === 'number') {
      return (val as { seconds: number }).seconds * 1000;
    }
  }
  return 0;
}

function sortByTimestampDesc<T extends { createdAt?: unknown; openedAt?: unknown }>(items: T[], field: 'createdAt' | 'openedAt' = 'createdAt'): T[] {
  return items.sort((a, b) => tsToMs(b[field]) - tsToMs(a[field]));
}

export async function fetchUserDashboardData(uid: string) {
  try {
    const [
      ordersSnap,
      posSnap,
      txSnap,
      stratSnap,
      btSnap,
      sigSnap,
      watchSnap,
      botSnap,
      brokerSnap,
      notifSnap,
      auditSnap,
      ticketSnap,
      accountsSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'paperOrders'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'paperPositions'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'paperTransactions'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'strategies'), where('ownerId', '==', uid), limit(30))),
      getDocs(query(collection(db, 'users', uid, 'backtests'), where('ownerId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'users', uid, 'signals'), where('ownerId', '==', uid), limit(60))),
      getDocs(query(collection(db, 'users', uid, 'watchlist'), where('ownerId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'users', uid, 'bots'), where('ownerId', '==', uid), limit(25))),
      getDocs(query(collection(db, 'users', uid, 'brokerConnections'), where('ownerId', '==', uid), limit(20))),
      getDocs(query(collection(db, 'users', uid, 'notifications'), where('ownerId', '==', uid), limit(60))),
      getDocs(query(collection(db, 'users', uid, 'auditLogs'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'supportTickets'), where('ownerId', '==', uid), limit(20))),
      getDocs(query(collection(db, 'users', uid, 'paperAccounts'), where('ownerId', '==', uid), limit(10))),
    ]);

    return {
      accounts: accountsSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as PaperAccountRecord[],
      orders: sortByTimestampDesc(ordersSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as PaperOrderRecord[], 'createdAt').slice(0, 50),
      positions: sortByTimestampDesc(posSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as PaperPositionRecord[], 'openedAt').slice(0, 50),
      transactions: sortByTimestampDesc(txSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as PaperTransactionRecord[], 'createdAt').slice(0, 50),
      strategies: stratSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as StrategyRecord[],
      backtests: sortByTimestampDesc(btSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as BacktestSummaryRecord[], 'createdAt').slice(0, 30),
      signals: sortByTimestampDesc(sigSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as SignalRecord[], 'createdAt').slice(0, 40),
      watchlist: watchSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as WatchlistRecord[],
      bots: botSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as BotRecord[],
      brokers: brokerSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as BrokerConnRecord[],
      notifications: sortByTimestampDesc(notifSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as NotificationRecord[], 'createdAt').slice(0, 40),
      auditLogs: sortByTimestampDesc(auditSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as AuditLogRecord[], 'createdAt').slice(0, 50),
      tickets: ticketSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as SupportTicketRecord[],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}`);
  }
}

export async function recordPaperExecution(
  uid: string,
  account: PaperAccountRecord,
  exec: {
    idempotencyKey: string;
    symbol: string;
    marketCategory: MarketCategory;
    side: OrderSide;
    orderType: OrderType;
    quantity: number;
    requestedPrice: number;
    fillPrice: number;
    stopLoss: number;
    takeProfit: number;
    fee: number;
    spreadCost: number;
    slippageCost: number;
    status: 'FILLED' | 'PENDING';
    source: 'MANUAL' | 'AUTOMATED' | 'HYBRID';
    strategyId?: string;
    signalId?: string;
    exposure: number;
  },
): Promise<{ orderId: string; positionId?: string }> {
  try {
    const orderId = makeSafeId('ord');
    const batch = writeBatch(db);
    const totalCost = roundMoney(exec.fee + exec.spreadCost + exec.slippageCost);
    const marginUsed = exec.marketCategory === 'FOREX' ? roundMoney(exec.exposure * 0.1) : roundMoney(exec.exposure);
    const nextBalance = roundMoney(Math.max(0, account.availableBalance - marginUsed - totalCost));

    batch.set(doc(db, 'users', uid, 'paperOrders', orderId), {
      ownerId: uid,
      accountId: account.id,
      idempotencyKey: exec.idempotencyKey,
      environment: 'PAPER',
      symbol: exec.symbol,
      marketCategory: exec.marketCategory,
      side: exec.side,
      orderType: exec.orderType,
      quantity: exec.quantity,
      requestedPrice: exec.requestedPrice,
      fillPrice: exec.fillPrice,
      stopLoss: exec.stopLoss,
      takeProfit: exec.takeProfit,
      fee: exec.fee,
      spreadCost: exec.spreadCost,
      slippageCost: exec.slippageCost,
      status: exec.status,
      source: exec.source,
      ...(exec.strategyId ? { strategyId: exec.strategyId } : {}),
      ...(exec.signalId ? { signalId: exec.signalId } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    let positionId: string | undefined;
    if (exec.status === 'FILLED') {
      positionId = makeSafeId('pos');
      batch.set(doc(db, 'users', uid, 'paperPositions', positionId), {
        ownerId: uid,
        accountId: account.id,
        environment: 'PAPER',
        symbol: exec.symbol,
        marketCategory: exec.marketCategory,
        side: exec.side,
        quantity: exec.quantity,
        entryPrice: exec.fillPrice,
        currentPrice: exec.fillPrice,
        stopLoss: exec.stopLoss,
        takeProfit: exec.takeProfit,
        unrealizedPnl: 0,
        realizedPnl: 0,
        feesPaid: totalCost,
        status: 'OPEN',
        ...(exec.strategyId ? { strategyId: exec.strategyId } : {}),
        ...(exec.signalId ? { signalId: exec.signalId } : {}),
        openedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'users', uid, 'paperAccounts', account.id), {
        availableBalance: nextBalance,
        equity: roundMoney(account.equity - totalCost),
        dailyPnl: roundMoney(account.dailyPnl - totalCost),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'users', uid, 'paperTransactions', makeSafeId('tx')), {
        ownerId: uid,
        accountId: account.id,
        orderId,
        type: 'FEE',
        amount: -totalCost,
        balanceAfter: nextBalance,
        currency: account.currency,
        description: `${exec.side} ${exec.quantity} ${exec.symbol} (fee $${exec.fee}, spread $${exec.spreadCost}, slip $${exec.slippageCost})`,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'users', uid, 'notifications', makeSafeId('ntf')), {
      ownerId: uid,
      type: exec.status === 'FILLED' ? 'ORDER_FILLED' : 'ORDER_PENDING',
      title: `${exec.side} ${exec.symbol} ${exec.status === 'FILLED' ? 'Filled' : 'Placed'}`,
      message: `${exec.source} paper ${exec.orderType} order for ${exec.quantity} ${exec.symbol} @ ${exec.fillPrice}.`,
      severity: 'SUCCESS',
      read: false,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'auditLogs', makeSafeId('aud')), {
      ownerId: uid,
      action: 'PAPER_ORDER_EXECUTED',
      category: 'EXECUTION',
      details: `${exec.source} ${exec.side} ${exec.quantity} ${exec.symbol} @ ${exec.fillPrice} [PAPER] key=${exec.idempotencyKey}`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { orderId, positionId };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/paperOrders`);
  }
}

export async function closePaperPosition(
  uid: string,
  account: PaperAccountRecord,
  pos: PaperPositionRecord,
  exitPrice: number,
  contractSize: number,
  commissionBps: number,
  closeReason = 'MANUAL_CLOSE',
): Promise<number> {
  try {
    const dir = pos.side === 'BUY' ? 1 : -1;
    const grossPnl = (exitPrice - pos.entryPrice) * pos.quantity * contractSize * dir;
    const exitExposure = exitPrice * pos.quantity * contractSize;
    const exitFee = roundMoney(exitExposure * (commissionBps / 10000));
    const realizedPnl = roundMoney(grossPnl - exitFee);
    const entryExposure = pos.entryPrice * pos.quantity * contractSize;
    const marginReleased = pos.marketCategory === 'FOREX' ? roundMoney(entryExposure * 0.1) : roundMoney(entryExposure);

    const nextAvailable = roundMoney(account.availableBalance + marginReleased + realizedPnl);
    const nextRealized = roundMoney(account.realizedPnl + realizedPnl);
    const nextEquity = roundMoney(account.equity + realizedPnl);
    const nextPeak = Math.max(account.peakEquity, nextEquity);
    const ddPct = nextPeak > 0 ? roundMoney(((nextPeak - nextEquity) / nextPeak) * 100, 2) : 0;

    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'paperPositions', pos.id), {
      currentPrice: exitPrice,
      unrealizedPnl: 0,
      realizedPnl,
      feesPaid: roundMoney((pos.feesPaid ?? 0) + exitFee),
      status: 'CLOSED',
      closeReason,
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'users', uid, 'paperAccounts', account.id), {
      availableBalance: nextAvailable,
      equity: nextEquity,
      realizedPnl: nextRealized,
      dailyPnl: roundMoney(account.dailyPnl + realizedPnl),
      peakEquity: nextPeak,
      maxDrawdownPct: Math.max(account.maxDrawdownPct, ddPct),
      totalTrades: (account.totalTrades ?? 0) + 1,
      winningTrades: (account.winningTrades ?? 0) + (realizedPnl > 0 ? 1 : 0),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'paperTransactions', makeSafeId('tx')), {
      ownerId: uid,
      accountId: account.id,
      orderId: pos.id,
      type: 'REALIZED_PNL',
      amount: realizedPnl,
      balanceAfter: nextAvailable,
      currency: account.currency,
      description: `Closed ${pos.side} ${pos.quantity} ${pos.symbol} @ ${exitPrice} (${closeReason})`,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'auditLogs', makeSafeId('aud')), {
      ownerId: uid,
      action: 'POSITION_CLOSED',
      category: 'EXECUTION',
      details: `Closed ${pos.symbol} (${closeReason}) realized P/L $${realizedPnl}`,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'notifications', makeSafeId('ntf')), {
      ownerId: uid,
      type: 'POSITION_CLOSED',
      title: `Closed ${pos.symbol}`,
      message: `${closeReason} @ ${exitPrice}. Net P/L: ${realizedPnl >= 0 ? '+' : ''}$${realizedPnl.toFixed(2)}.`,
      severity: realizedPnl >= 0 ? 'SUCCESS' : 'WARNING',
      read: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return realizedPnl;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/paperPositions/${pos.id}`);
  }
}

export async function toggleWatchlistItem(uid: string, symbol: string, name: string, marketCategory: MarketCategory, isSaved: boolean): Promise<void> {
  const key = symbol.replace(/[^a-zA-Z0-9_-]/g, '_');
  const ref = doc(db, 'users', uid, 'watchlist', key);
  try {
    if (isSaved) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        symbol,
        name,
        marketCategory,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isSaved ? OperationType.DELETE : OperationType.CREATE, `users/${uid}/watchlist/${key}`);
  }
}

export async function saveRiskProfile(uid: string, profile: RiskProfile): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'riskProfile', 'default'), {
      ...profile,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'users', uid, 'auditLogs', makeSafeId('aud')), {
      ownerId: uid,
      action: profile.emergencyLevel > 0 ? `EMERGENCY_LEVEL_${profile.emergencyLevel}` : 'RISK_PROFILE_UPDATED',
      category: profile.emergencyLevel > 0 ? 'EMERGENCY' : 'RISK',
      details: `Risk=${profile.riskPerTradePct}%, DailyLoss=${profile.dailyLossLimitPct}%, MaxDD=${profile.maxDrawdownPct}%, Emergency=${profile.emergencyLevel} (${profile.emergencyPolicy})`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/riskProfile/default`);
  }
}

export async function saveStrategy(uid: string, strat: Omit<StrategyRecord, 'id' | 'ownerId'>): Promise<string> {
  const id = makeSafeId('strat');
  try {
    await setDoc(doc(db, 'users', uid, 'strategies', id), {
      ownerId: uid,
      name: strat.name.slice(0, 100),
      description: (strat.description ?? '').slice(0, 400),
      templateType: strat.templateType,
      marketCategory: strat.marketCategory,
      symbols: (strat.symbols ?? []).slice(0, 20),
      timeframe: strat.timeframe,
      executionMode: strat.executionMode,
      stopLossPct: strat.stopLossPct ?? 1.2,
      takeProfitPct: strat.takeProfitPct ?? 2.6,
      riskPerTradePct: strat.riskPerTradePct ?? 0.5,
      active: strat.active,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'users', uid, 'auditLogs', makeSafeId('aud')), {
      ownerId: uid,
      action: 'STRATEGY_CREATED',
      category: 'STRATEGY',
      details: `Created strategy "${strat.name}" (${strat.templateType}, ${strat.marketCategory})`,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/strategies/${id}`);
  }
}

export async function saveSignalRecord(uid: string, signal: Omit<SignalRecord, 'id' | 'ownerId' | 'createdAt'>): Promise<string> {
  const id = makeSafeId('sig');
  try {
    await setDoc(doc(db, 'users', uid, 'signals', id), {
      ownerId: uid,
      symbol: signal.symbol,
      marketCategory: signal.marketCategory,
      timeframe: signal.timeframe,
      action: signal.action,
      entryPrice: signal.entryPrice,
      stopLoss: signal.stopLoss ?? 0,
      takeProfit: signal.takeProfit ?? 0,
      confidence: signal.confidence,
      riskReward: signal.riskReward ?? 0,
      explanation: signal.explanation.slice(0, 1500),
      invalidation: (signal.invalidation ?? '').slice(0, 500),
      trend: (signal.trend ?? '').slice(0, 64),
      riskReason: (signal.riskReason ?? '').slice(0, 500),
      status: signal.status,
      dataSource: (signal.dataSource ?? '').slice(0, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/signals/${id}`);
  }
}

export async function saveBacktestSummary(uid: string, run: Omit<BacktestSummaryRecord, 'id' | 'ownerId' | 'createdAt'>): Promise<string> {
  const id = makeSafeId('bt');
  try {
    await setDoc(doc(db, 'users', uid, 'backtests', id), {
      ownerId: uid,
      strategyName: run.strategyName.slice(0, 100),
      symbol: run.symbol,
      marketCategory: run.marketCategory,
      timeframe: run.timeframe,
      startingCapital: run.startingCapital,
      finalEquity: run.finalEquity ?? run.startingCapital,
      netReturnPct: run.netReturnPct,
      totalTrades: run.totalTrades,
      winRate: run.winRate,
      profitFactor: run.profitFactor ?? 0,
      maxDrawdownPct: run.maxDrawdownPct ?? 0,
      sharpeRatio: run.sharpeRatio ?? 0,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/backtests/${id}`);
  }
}

export async function saveBotRecord(uid: string, bot: Omit<BotRecord, 'id' | 'ownerId'>): Promise<string> {
  const id = makeSafeId('bot');
  try {
    await setDoc(doc(db, 'users', uid, 'bots', id), {
      ownerId: uid,
      name: bot.name.slice(0, 80),
      strategyId: bot.strategyId,
      accountId: bot.accountId,
      marketCategory: bot.marketCategory,
      symbol: bot.symbol,
      timeframe: bot.timeframe,
      status: bot.status,
      tradesExecuted: bot.tradesExecuted ?? 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/bots/${id}`);
  }
}

export async function updateBotStatus(uid: string, botId: string, status: BotStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'bots', botId), { status, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/bots/${botId}`);
  }
}

export async function saveBrokerConnection(uid: string, conn: Omit<BrokerConnRecord, 'id' | 'ownerId'>): Promise<string> {
  const id = makeSafeId('brk');
  try {
    await setDoc(doc(db, 'users', uid, 'brokerConnections', id), {
      ownerId: uid,
      provider: conn.provider.slice(0, 64),
      label: conn.label.slice(0, 80),
      marketCategory: conn.marketCategory,
      environment: conn.environment,
      status: conn.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'users', uid, 'auditLogs', makeSafeId('aud')), {
      ownerId: uid,
      action: 'BROKER_CONN_ADDED',
      category: 'BROKER',
      details: `Added connector metadata ${conn.provider} (${conn.environment})`,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/brokerConnections/${id}`);
  }
}

export async function markNotificationRead(uid: string, notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notifId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/notifications/${notifId}`);
  }
}

export async function updateUserSettings(
  uid: string,
  patch: Partial<Pick<UserProfileRecord, 'displayName' | 'jurisdiction' | 'operatingMode' | 'marketModes' | 'riskDisclosureAccepted' | 'notificationPrefs'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'profile'), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/profile`);
  }
}

export async function resetPaperAccount(uid: string, account: PaperAccountRecord, newStartingBalance: number): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'paperAccounts', account.id), {
      startingBalance: newStartingBalance,
      availableBalance: newStartingBalance,
      equity: newStartingBalance,
      realizedPnl: 0,
      unrealizedPnl: 0,
      dailyPnl: 0,
      peakEquity: newStartingBalance,
      maxDrawdownPct: 0,
      totalTrades: 0,
      winningTrades: 0,
      status: 'ACTIVE',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'paperTransactions', makeSafeId('tx')), {
      ownerId: uid,
      accountId: account.id,
      type: 'RESET',
      amount: newStartingBalance,
      balanceAfter: newStartingBalance,
      currency: account.currency,
      description: `Virtual paper balance reset to $${newStartingBalance.toLocaleString()}`,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'auditLogs', makeSafeId('aud')), {
      ownerId: uid,
      action: 'PAPER_ACCOUNT_RESET',
      category: 'ORDER',
      details: `Reset virtual balance to $${newStartingBalance}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/paperAccounts/${account.id}`);
  }
}

export async function submitSupportTicket(uid: string, subject: string, message: string): Promise<void> {
  const id = makeSafeId('tkt');
  try {
    await setDoc(doc(db, 'users', uid, 'supportTickets', id), {
      ownerId: uid,
      subject: subject.slice(0, 120),
      message: message.slice(0, 1500),
      status: 'OPEN',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/supportTickets/${id}`);
  }
}
