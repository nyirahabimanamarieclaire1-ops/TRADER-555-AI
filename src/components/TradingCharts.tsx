import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { calcBollingerBands, calcEMA } from '../shared/indicators.ts';
import type { Candle } from '../shared/types.ts';

export const PriceIndicatorChart: React.FC<{ candles: Candle[]; decimals: number; showEma?: boolean; showBB?: boolean }> = ({
  candles,
  decimals,
  showEma = true,
  showBB = false,
}) => {
  const closes = candles.map((c) => c.close);
  const ema9 = calcEMA(closes, 9);
  const ema20 = calcEMA(closes, 20);
  const ema50 = calcEMA(closes, 50);
  const bb = calcBollingerBands(closes, 20, 2);

  const data = candles.slice(-90).map((c, idx, arr) => {
    const absIdx = candles.length - arr.length + idx;
    return {
      label: c.label,
      close: c.close,
      high: c.high,
      low: c.low,
      volume: c.volume,
      ema9: ema9[absIdx] ?? undefined,
      ema20: ema20[absIdx] ?? undefined,
      ema50: ema50[absIdx] ?? undefined,
      bbUpper: bb.upper[absIdx] ?? undefined,
      bbLower: bb.lower[absIdx] ?? undefined,
    };
  });

  if (!data.length) {
    return <div className="h-72 flex items-center justify-center text-sm text-slate-400">No historical candles available.</div>;
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
          <CartesianGrid stroke="#162136" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={28} axisLine={false} tickLine={false} />
          <YAxis
            domain={['auto', 'auto']}
            orientation="right"
            tick={{ fill: '#94a3b8', fontSize: 11 }}
            tickFormatter={(v: number) => v.toFixed(Math.min(4, decimals))}
            width={68}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{ backgroundColor: '#0b1222', borderColor: '#1e2c49', borderRadius: 8, fontSize: 12 }}
            labelStyle={{ color: '#94a3b8' }}
          />
          <Area type="monotone" dataKey="close" name="Price" stroke="#3b82f6" strokeWidth={2} fill="#1d4ed8" fillOpacity={0.14} dot={false} />
          {showEma && (
            <>
              <Line type="monotone" dataKey="ema9" name="EMA 9" stroke="#10b981" strokeWidth={1.3} dot={false} />
              <Line type="monotone" dataKey="ema20" name="EMA 20" stroke="#f59e0b" strokeWidth={1.3} dot={false} />
              <Line type="monotone" dataKey="ema50" name="EMA 50" stroke="#a855f7" strokeWidth={1.3} dot={false} />
            </>
          )}
          {showBB && (
            <>
              <Line type="monotone" dataKey="bbUpper" name="BB Upper" stroke="#64748b" strokeDasharray="4 3" strokeWidth={1} dot={false} />
              <Line type="monotone" dataKey="bbLower" name="BB Lower" stroke="#64748b" strokeDasharray="4 3" strokeWidth={1} dot={false} />
            </>
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};

export const EquityCurveChart: React.FC<{ data: { label: string; equity: number; drawdownPct?: number }[]; height?: number }> = ({ data, height = 220 }) => {
  if (!data.length) {
    return <div className="h-48 flex items-center justify-center text-sm text-slate-400">Execute trades or run a backtest to populate equity curve.</div>;
  }
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
          <CartesianGrid stroke="#162136" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={24} axisLine={false} tickLine={false} />
          <YAxis domain={['auto', 'auto']} tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v: number) => `$${Math.round(v).toLocaleString()}`} width={68} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{ backgroundColor: '#0b1222', borderColor: '#1e2c49', borderRadius: 8, fontSize: 12 }}
            formatter={(val: unknown) => [`$${Number(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 'Equity']}
          />
          <Area type="monotone" dataKey="equity" stroke="#10b981" strokeWidth={2} fill="#10b981" fillOpacity={0.14} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export const DrawdownChart: React.FC<{ data: { label: string; drawdownPct: number }[]; height?: number }> = ({ data, height = 160 }) => (
  <div style={{ height }} className="w-full">
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 6, right: 12, left: 4, bottom: 4 }}>
        <CartesianGrid stroke="#162136" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={24} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v: number) => `-${v}%`} width={54} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={{ backgroundColor: '#0b1222', borderColor: '#1e2c49', borderRadius: 8, fontSize: 12 }} />
        <Area type="monotone" dataKey="drawdownPct" name="Drawdown %" stroke="#ef4444" strokeWidth={1.6} fill="#ef4444" fillOpacity={0.18} />
      </AreaChart>
    </ResponsiveContainer>
  </div>
);

export const ReturnsBarChart: React.FC<{ data: { name: string; value: number }[]; height?: number }> = ({ data, height = 200 }) => (
  <div style={{ height }} className="w-full">
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
        <CartesianGrid stroke="#162136" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v: number) => `${v}%`} width={48} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={{ backgroundColor: '#0b1222', borderColor: '#1e2c49', borderRadius: 8, fontSize: 12 }} />
        <Bar dataKey="value" radius={[4, 4, 0, 0]}>
          {data.map((entry, idx) => (
            <Cell key={idx} fill={entry.value >= 0 ? '#10b981' : '#ef4444'} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>
);

const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#a855f7', '#06b6d4', '#64748b'];

export const AllocationPieChart: React.FC<{ data: { name: string; value: number }[] }> = ({ data }) => {
  const nonZero = data.filter((d) => d.value > 0);
  if (!nonZero.length) {
    return <div className="h-48 flex items-center justify-center text-sm text-slate-400">100% Cash Allocation</div>;
  }
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={nonZero} dataKey="value" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={2}>
            {nonZero.map((_entry, idx) => (
              <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{ backgroundColor: '#0b1222', borderColor: '#1e2c49', borderRadius: 8, fontSize: 12 }}
            formatter={(val: unknown) => `$${Number(val).toLocaleString(undefined, { maximumFractionDigits: 2 })}`}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
};
