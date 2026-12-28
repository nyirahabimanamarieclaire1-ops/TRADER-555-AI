import React, { useMemo, useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { getInstrument } from '../shared/instruments.ts';
import { calculatePositionSize, evaluateOrderRisk, roundMoney } from '../shared/riskEngine.ts';
import type { MarketQuote, OrderSide, OrderType, RiskProfile } from '../shared/types.ts';
import { authFetch } from '../lib/firebase.ts';
import { makeSafeId, recordPaperExecution, type PaperAccountRecord } from '../lib/tradingStore.ts';

interface OrderTicketProps {
  uid: string;
  account: PaperAccountRecord;
  riskProfile: RiskProfile;
  quotes: MarketQuote[];
  openPositionsCount: number;
  currentExposure: number;
  defaultSymbol: string;
  source?: 'MANUAL' | 'HYBRID';
  onExecuted: (message: string) => void;
}

export const OrderTicket: React.FC<OrderTicketProps> = ({
  uid,
  account,
  riskProfile,
  quotes,
  openPositionsCount,
  currentExposure,
  defaultSymbol,
  source = 'MANUAL',
  onExecuted,
}) => {
  const [symbol, setSymbol] = useState(defaultSymbol);
  const [side, setSide] = useState<OrderSide>('BUY');
  const [orderType, setOrderType] = useState<OrderType>('MARKET');
  const [qty, setQty] = useState('');
  const [requestedPrice, setRequestedPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const spec = getInstrument(symbol);
  const quote = quotes.find((q) => q.symbol === symbol);
  const entry = orderType === 'MARKET'
    ? (side === 'BUY' ? quote?.ask ?? spec?.basePrice ?? 1 : quote?.bid ?? spec?.basePrice ?? 1)
    : Number(requestedPrice) || quote?.last || spec?.basePrice || 1;

  const effectiveSl = Number(stopLoss) > 0 ? Number(stopLoss) : null;
  const effectiveTp = Number(takeProfit) > 0 ? Number(takeProfit) : null;
  const parsedQty = Number(qty) > 0 ? Number(qty) : (spec?.minQty ?? 0.01);

  const preview = useMemo(() => {
    if (!spec) return null;
    return evaluateOrderRisk({
      profile: riskProfile,
      spec,
      side,
      quantity: parsedQty,
      entryPrice: entry,
      stopLoss: effectiveSl,
      takeProfit: effectiveTp,
      spreadBps: quote?.spreadBps ?? spec.baseSpreadBps,
      quoteStale: quote?.stale ?? false,
      equity: account.equity,
      availableBalance: account.availableBalance,
      dailyPnl: account.dailyPnl,
      peakEquity: account.peakEquity,
      openPositionsCount,
      currentExposure,
    });
  }, [spec, riskProfile, side, parsedQty, entry, effectiveSl, effectiveTp, quote, account, openPositionsCount, currentExposure]);

  const applyAutoLevels = () => {
    if (!spec) return;
    const dist = entry * Math.max(0.004, (spec.volatilityPct / 100) * 0.6);
    const sl = side === 'BUY' ? roundMoney(entry - dist, spec.decimals) : roundMoney(entry + dist, spec.decimals);
    const tp = side === 'BUY' ? roundMoney(entry + dist * 2.1, spec.decimals) : roundMoney(Math.max(spec.pipSize, entry - dist * 2.1), spec.decimals);
    setStopLoss(String(sl));
    setTakeProfit(String(tp));
    const sized = calculatePositionSize(account.equity, riskProfile.riskPerTradePct, spec, entry, sl);
    setQty(String(Math.max(spec.minQty, sized)));
    setErrorMsg(null);
  };

  const handleSubmitConfirmed = async () => {
    if (!spec) return;
    setSubmitting(true);
    setErrorMsg(null);
    const idempotencyKey = makeSafeId('idem');
    try {
      const res = await authFetch('/api/v1/paper/execute', {
        method: 'POST',
        body: JSON.stringify({
          accountId: account.id,
          idempotencyKey,
          symbol: spec.symbol,
          side,
          orderType,
          quantity: parsedQty,
          requestedPrice: orderType === 'MARKET' ? undefined : entry,
          stopLoss: effectiveSl,
          takeProfit: effectiveTp,
          equity: account.equity,
          availableBalance: account.availableBalance,
          dailyPnl: account.dailyPnl,
          peakEquity: account.peakEquity,
          openPositionsCount,
          currentExposure,
          riskProfile,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.approved) {
        setErrorMsg(data.rejectionReason || data.error || 'Order rejected by risk engine.');
        setConfirmOpen(false);
        return;
      }

      await recordPaperExecution(uid, account, {
        ...data.execution,
        source,
      });
      setConfirmOpen(false);
      onExecuted(`${side} ${parsedQty} ${spec.symbol} executed at ${data.execution.fillPrice} (Paper Mode).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Execution failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!spec) return null;

  return (
    <div className="bg-[#0b1222] border border-[#1a2540] rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-100">Order Ticket</h3>
          <p className="text-xs text-slate-400">Paper Trading Environment · Virtual Funds Only</p>
        </div>
        <button
          type="button"
          onClick={applyAutoLevels}
          className="text-xs font-medium text-blue-400 hover:text-blue-300 border border-blue-500/30 rounded-md px-3 py-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Auto-Size ({riskProfile.riskPerTradePct}%)
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3">
        <div>
          <label className="block text-xs text-slate-400 mb-1">Instrument</label>
          <select
            value={symbol}
            onChange={(e) => {
              const next = e.target.value;
              setSymbol(next);
              const s = getInstrument(next);
              if (s && !s.supportedOrderTypes.includes(orderType)) setOrderType('MARKET');
              setStopLoss('');
              setTakeProfit('');
              setQty('');
            }}
            className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
          >
            {quotes.map((q) => (
              <option key={q.symbol} value={q.symbol}>
                {q.symbol} — {q.name} ({q.marketCategory})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-[#060b17] rounded-lg border border-[#1a2540]">
          <button
            type="button"
            onClick={() => setSide('BUY')}
            className={`py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
              side === 'BUY' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Buy / Long
          </button>
          <button
            type="button"
            onClick={() => setSide('SELL')}
            className={`py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
              side === 'SELL' ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Sell / Short
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Order Type</label>
            <select
              value={orderType}
              onChange={(e) => setOrderType(e.target.value as OrderType)}
              className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm text-slate-100"
            >
              {spec.supportedOrderTypes.map((ot) => (
                <option key={ot} value={ot}>{ot}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Quantity ({spec.marketCategory === 'FOREX' ? 'Lots' : 'Units'})
            </label>
            <input
              type="number"
              step={spec.qtyStep}
              min={spec.minQty}
              placeholder={String(spec.minQty)}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100"
            />
          </div>
        </div>

        {orderType !== 'MARKET' && (
          <div>
            <label className="block text-xs text-slate-400 mb-1">Limit / Trigger Price</label>
            <input
              type="number"
              step={spec.pipSize}
              placeholder={String(entry)}
              value={requestedPrice}
              onChange={(e) => setRequestedPrice(e.target.value)}
              className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100"
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Stop-Loss {riskProfile.requireStopLoss ? '(Required)' : ''}</label>
            <input
              type="number"
              step={spec.pipSize}
              placeholder={side === 'BUY' ? 'Below entry' : 'Above entry'}
              value={stopLoss}
              onChange={(e) => setStopLoss(e.target.value)}
              className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Take-Profit</label>
            <input
              type="number"
              step={spec.pipSize}
              placeholder={side === 'BUY' ? 'Above entry' : 'Below entry'}
              value={takeProfit}
              onChange={(e) => setTakeProfit(e.target.value)}
              className="w-full bg-[#060b17] border border-[#1e2c49] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100"
            />
          </div>
        </div>
      </div>

      {preview && (
        <div className="border-t border-[#1a2540] pt-3 space-y-2 text-xs">
          <div className="flex justify-between"><span className="text-slate-400">Reference Entry</span><span className="font-mono tabular-nums text-slate-200">{entry.toFixed(spec.decimals)}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">Estimated Exposure</span><span className="font-mono tabular-nums text-slate-200">${preview.estimatedExposure.toLocaleString()}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">Estimated Fees / Spread</span><span className="font-mono tabular-nums text-slate-200">${(preview.estimatedFees + preview.estimatedSpreadCost).toFixed(2)}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">Loss at Stop-Loss</span><span className="font-mono tabular-nums text-amber-300">${preview.monetaryRisk.toFixed(2)} ({preview.riskPctOfEquity.toFixed(2)}%)</span></div>
          <div className={`flex items-start gap-2 pt-1 ${preview.approved ? 'text-emerald-400' : 'text-red-400'}`}>
            {preview.approved ? <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" /> : <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />}
            <span>{preview.approved ? 'Risk Engine: Approved for Paper Execution' : preview.reason}</span>
          </div>
        </div>
      )}

      {errorMsg && <div className="text-xs text-red-400 border border-red-500/30 bg-red-500/10 rounded-lg p-2.5">{errorMsg}</div>}

      <button
        type="button"
        disabled={!preview?.approved || submitting}
        onClick={() => setConfirmOpen(true)}
        className={`w-full py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
          side === 'BUY' ? 'bg-emerald-600 hover:bg-emerald-500 text-white' : 'bg-red-600 hover:bg-red-500 text-white'
        }`}
      >
        Review {side} Paper Order
      </button>

      {confirmOpen && preview && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#0b1222] border border-[#243456] rounded-xl max-w-md w-full p-6 space-y-4">
            <h4 className="text-lg font-semibold text-slate-100">Confirm Paper Order</h4>
            <p className="text-xs text-slate-400">This order executes strictly inside your isolated virtual PAPER account and cannot reach any live broker.</p>
            <div className="border-y border-[#1a2540] py-3 space-y-1.5 text-sm">
              <div className="flex justify-between"><span className="text-slate-400">Action</span><span className="font-semibold text-slate-100">{side} {parsedQty} {spec.symbol}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Order Type</span><span className="text-slate-100">{orderType}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Entry / SL / TP</span><span className="font-mono tabular-nums text-slate-200">{entry.toFixed(spec.decimals)} / {effectiveSl ?? '—'} / {effectiveTp ?? '—'}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Risk at Stop</span><span className="font-mono tabular-nums text-amber-300">${preview.monetaryRisk.toFixed(2)}</span></div>
            </div>
            <div className="flex gap-3 justify-end">
              <button type="button" onClick={() => setConfirmOpen(false)} className="px-4 py-2 text-sm text-slate-300 border border-[#263554] rounded-lg hover:bg-slate-800 cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitConfirmed}
                className="px-4 py-2 text-sm font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Executing...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
