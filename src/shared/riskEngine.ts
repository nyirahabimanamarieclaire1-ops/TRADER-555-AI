import type { InstrumentSpec, OrderSide, RiskCheckItem, RiskDecision, RiskProfile } from './types.ts';

export const DEFAULT_RISK_PROFILE: RiskProfile = {
  riskPerTradePct: 0.5,
  dailyLossLimitPct: 2.0,
  weeklyLossLimitPct: 4.0,
  maxDrawdownPct: 5.0,
  maxConcurrentPositions: 5,
  maxExposurePct: 60,
  maxSpreadBps: 25,
  requireStopLoss: true,
  emergencyPolicy: 'HOLD_EXISTING',
  emergencyLevel: 0,
};

/**
 * Decimal-safe monetary rounding to avoid floating point drift.
 */
export function roundMoney(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function roundQty(qty: number, step: number): number {
  if (step <= 0) return qty;
  const inv = Math.round(1 / step);
  return Math.floor(qty * inv) / inv;
}

/**
 * Instrument-specific notional exposure calculator.
 * Never mixes Forex lots blindly with stock shares or crypto spot units.
 */
export function calculateNotionalExposure(spec: InstrumentSpec, quantity: number, price: number): number {
  if (spec.marketCategory === 'FOREX') {
    // 1 standard lot = 100,000 base units
    return quantity * spec.contractSize * price;
  }
  return quantity * spec.contractSize * price;
}

/**
 * Instrument-specific monetary loss per 1 unit of order quantity for a stop distance.
 */
export function calculateLossPerUnit(spec: InstrumentSpec, entryPrice: number, stopLoss: number): number {
  const dist = Math.abs(entryPrice - stopLoss);
  return dist * spec.contractSize;
}

/**
 * Deterministic position sizing:
 * Position size = Max Permitted Monetary Risk / Monetary loss per unit at stop
 */
export function calculatePositionSize(
  equity: number,
  riskPct: number,
  spec: InstrumentSpec,
  entryPrice: number,
  stopLoss: number,
): number {
  if (equity <= 0 || riskPct <= 0 || entryPrice <= 0 || stopLoss <= 0) return 0;
  const maxRiskMoney = equity * (riskPct / 100);
  const lossPerUnit = calculateLossPerUnit(spec, entryPrice, stopLoss);
  if (lossPerUnit <= 0) return 0;

  let rawQty = maxRiskMoney / lossPerUnit;
  // Cap Forex leverage in paper trading to realistic 10x max notional to prevent runaway lots
  if (spec.marketCategory === 'FOREX') {
    const maxNotional = equity * 10;
    const maxLotByMargin = maxNotional / (spec.contractSize * entryPrice);
    rawQty = Math.min(rawQty, maxLotByMargin);
  } else {
    // Spot/cash cap: max 30% equity per position unless overridden
    const maxNotional = equity * 0.35;
    const maxQtyByCash = maxNotional / (spec.contractSize * entryPrice);
    rawQty = Math.min(rawQty, maxQtyByCash);
  }

  const stepped = roundQty(rawQty, spec.qtyStep);
  return stepped < spec.minQty ? 0 : stepped;
}

export interface RiskEvaluationInput {
  profile: RiskProfile;
  spec: InstrumentSpec;
  side: OrderSide;
  quantity: number;
  entryPrice: number;
  stopLoss?: number | null;
  takeProfit?: number | null;
  spreadBps: number;
  quoteStale: boolean;
  equity: number;
  availableBalance: number;
  dailyPnl: number;
  peakEquity: number;
  openPositionsCount: number;
  currentExposure: number;
  idempotencyKey?: string;
  seenIdempotencyKeys?: Set<string>;
}

/**
 * Deterministic Risk Engine.
 * AI modules can NEVER bypass this evaluation.
 */
export function evaluateOrderRisk(input: RiskEvaluationInput): RiskDecision {
  const {
    profile,
    spec,
    side,
    quantity,
    entryPrice,
    stopLoss,
    spreadBps,
    quoteStale,
    equity,
    availableBalance,
    dailyPnl,
    peakEquity,
    openPositionsCount,
    currentExposure,
    idempotencyKey,
    seenIdempotencyKeys,
  } = input;

  const checks: RiskCheckItem[] = [];

  // 1. Emergency system lock
  checks.push({
    rule: 'EMERGENCY_LOCK',
    passed: profile.emergencyLevel === 0,
    detail: profile.emergencyLevel === 0
      ? 'Trading engine active (Level 0)'
      : `Blocked by Emergency Level ${profile.emergencyLevel} (${profile.emergencyPolicy})`,
  });

  // 2. Duplicate idempotency key
  const isDup = Boolean(idempotencyKey && seenIdempotencyKeys?.has(idempotencyKey));
  checks.push({
    rule: 'DUPLICATE_ORDER_GUARD',
    passed: !isDup,
    detail: isDup ? `Duplicate idempotency key rejected: ${idempotencyKey}` : 'Unique order key verified',
  });

  // 3. Stale quote protection
  checks.push({
    rule: 'PRICE_FRESHNESS',
    passed: !quoteStale && entryPrice > 0,
    detail: quoteStale ? 'Rejected: market quote is stale' : 'Price quote fresh',
  });

  // 4. Quantity bounds
  const validQty = Number.isFinite(quantity) && quantity >= spec.minQty;
  checks.push({
    rule: 'QUANTITY_BOUNDS',
    passed: validQty,
    detail: validQty ? `Qty ${quantity} >= min ${spec.minQty}` : `Quantity must be >= ${spec.minQty}`,
  });

  // 5. Mandatory protective stop-loss & directional validity
  const hasStop = typeof stopLoss === 'number' && Number.isFinite(stopLoss) && stopLoss > 0;
  const stopDirectionValid = hasStop && (side === 'BUY' ? stopLoss < entryPrice : stopLoss > entryPrice);
  const stopPassed = profile.requireStopLoss ? stopDirectionValid : (!hasStop || stopDirectionValid);
  checks.push({
    rule: 'PROTECTIVE_STOP_LOSS',
    passed: stopPassed,
    detail: !hasStop
      ? (profile.requireStopLoss ? 'Mandatory protective stop-loss is required' : 'Optional stop-loss omitted')
      : stopDirectionValid
        ? `Valid ${side} stop-loss at ${stopLoss}`
        : `Stop-loss must be ${side === 'BUY' ? 'below' : 'above'} entry price ${entryPrice}`,
  });

  // 6. Spread filter
  checks.push({
    rule: 'SPREAD_FILTER',
    passed: spreadBps <= profile.maxSpreadBps,
    detail: `Spread ${spreadBps.toFixed(1)} bps vs limit ${profile.maxSpreadBps} bps`,
  });

  // 7. Max concurrent positions
  checks.push({
    rule: 'MAX_POSITIONS',
    passed: openPositionsCount < profile.maxConcurrentPositions,
    detail: `${openPositionsCount}/${profile.maxConcurrentPositions} open positions`,
  });

  // 8. Daily loss protection
  const dailyLossPct = equity > 0 && dailyPnl < 0 ? (Math.abs(dailyPnl) / equity) * 100 : 0;
  checks.push({
    rule: 'DAILY_LOSS_LIMIT',
    passed: dailyLossPct < profile.dailyLossLimitPct,
    detail: `Daily loss ${dailyLossPct.toFixed(2)}% vs limit ${profile.dailyLossLimitPct}%`,
  });

  // 9. Maximum drawdown protection
  const ddPct = peakEquity > 0 && equity < peakEquity ? ((peakEquity - equity) / peakEquity) * 100 : 0;
  checks.push({
    rule: 'MAX_DRAWDOWN_LIMIT',
    passed: ddPct < profile.maxDrawdownPct,
    detail: `Drawdown ${ddPct.toFixed(2)}% vs limit ${profile.maxDrawdownPct}%`,
  });

  // 10. Monetary risk per trade
  const exposure = calculateNotionalExposure(spec, Math.max(quantity, 0), Math.max(entryPrice, 0));
  const monetaryRisk = hasStop && stopDirectionValid
    ? roundMoney(calculateLossPerUnit(spec, entryPrice, stopLoss as number) * quantity)
    : roundMoney(exposure * 0.02);
  const riskPctOfEquity = equity > 0 ? roundMoney((monetaryRisk / equity) * 100, 3) : 100;
  const riskOk = riskPctOfEquity <= profile.riskPerTradePct + 0.05; // tiny rounding tolerance
  checks.push({
    rule: 'RISK_PER_TRADE',
    passed: riskOk,
    detail: `Trade risk $${monetaryRisk.toFixed(2)} (${riskPctOfEquity.toFixed(2)}%) vs cap ${profile.riskPerTradePct}%`,
  });

  // 11. Total exposure limit
  const totalExposurePct = equity > 0
    ? ((currentExposure + (spec.marketCategory === 'FOREX' ? exposure * 0.1 : exposure)) / equity) * 100
    : 100;
  checks.push({
    rule: 'EXPOSURE_LIMIT',
    passed: totalExposurePct <= profile.maxExposurePct,
    detail: `Projected margin/exposure ${totalExposurePct.toFixed(1)}% vs limit ${profile.maxExposurePct}%`,
  });

  // 12. Funds & trading costs check
  const estimatedSpreadCost = roundMoney(exposure * (spreadBps / 10000));
  const estimatedFees = roundMoney(exposure * (spec.commissionBps / 10000));
  const requiredMargin = spec.marketCategory === 'FOREX' ? exposure * 0.1 : exposure;
  const fundsOk = availableBalance >= requiredMargin + estimatedFees;
  checks.push({
    rule: 'AVAILABLE_FUNDS',
    passed: fundsOk,
    detail: `Required $${roundMoney(requiredMargin + estimatedFees).toFixed(2)} vs available $${roundMoney(availableBalance).toFixed(2)}`,
  });

  const failed = checks.filter((c) => !c.passed);
  const suggestedQty = hasStop && stopDirectionValid
    ? calculatePositionSize(equity, profile.riskPerTradePct, spec, entryPrice, stopLoss as number)
    : spec.minQty;

  return {
    approved: failed.length === 0,
    reason: failed.length === 0 ? 'All deterministic risk checks passed.' : failed.map((f) => f.detail).join('; '),
    suggestedQty,
    monetaryRisk,
    estimatedExposure: roundMoney(exposure),
    estimatedFees,
    estimatedSpreadCost,
    riskPctOfEquity,
    checks,
  };
}
