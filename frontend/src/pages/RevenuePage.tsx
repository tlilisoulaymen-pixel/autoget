import React, { useEffect, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
} from 'recharts';
import { apiFetch, fmtUsd } from '../api/client';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';
import { PageSkeleton } from '@/components/ui/kit';

interface RevenuePageProps {
  refreshTick: number;
}

export const RevenuePage: React.FC<RevenuePageProps> = ({ refreshTick }) => {
  const [horizon, setHorizon] = useState(12);
  const [data, setData] = useState<any | null>(null);

  useEffect(() => {
    apiFetch(`/api/revenue?horizon_days=${horizon}`).then(setData);
  }, [refreshTick, horizon]);

  if (!data) {
    return <PageSkeleton label="Loading revenue…" />;
  }

  const { financial: fin, forecast, revenue_by_project, revenue_by_customer, agent_costs } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[22px] font-semibold leading-tight text-white">Revenue</h1>
          </div>
                  </div>
        <div className="flex items-center gap-2">
          {[7, 12, 22].map((h) => (
            <button
              key={h}
              onClick={() => setHorizon(h)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-mono border ${
                horizon === h
                  ? 'bg-[#22180F] text-slate-100 border-[#4A2D1C]'
                  : 'bg-slate-900 text-slate-400 border-slate-800'
              }`}
            >
              +{h}D Forecast
            </button>
          ))}
          <PageReportHistoryBar moduleKey="REVENUE" pageTitle="Revenue & Financial Performance" />
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: 'Daily Revenue', val: fmtUsd(fin.daily_revenue), color: 'text-cyan-300' },
          { label: 'Weekly Revenue', val: fmtUsd(fin.weekly_revenue), color: 'text-emerald-300' },
          { label: 'Monthly Revenue', val: fmtUsd(fin.monthly_revenue), color: 'text-white' },
          { label: 'Monthly Expenses', val: fmtUsd(fin.monthly_expenses), color: 'text-amber-300' },
          { label: 'Net Profit', val: fmtUsd(fin.net_profit), color: 'text-emerald-400' },
          { label: 'Gross/Net Margin', val: `${fin.profit_margin_pct}%`, color: 'text-purple-300' },
        ].map((item, i) => (
          <div key={i} className="autoget-card rounded-2xl p-3.5">
            <div className="text-[10px] uppercase text-slate-400">{item.label}</div>
            <div className={`text-base font-mono font-bold mt-1 ${item.color}`}>{item.val}</div>
          </div>
        ))}
      </div>

      {/* Main Forecast Chart with Uncertainty Band */}
      <div className="autoget-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Cash and revenue vs. forecast
            </h2>
            <p className="text-xs text-slate-400">
              Days 1–{fin.current_day} from the ledger, then a {horizon}-day forecast.
            </p>
          </div>
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={forecast.series}>
              <CartesianGrid strokeDasharray="3 3" stroke="#232830" />
              <XAxis dataKey="label" tick={{ fill: '#9AA3AD', fontSize: 10 }} />
              <YAxis tick={{ fill: '#9AA3AD', fontSize: 10 }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
              <Tooltip
                contentStyle={{ backgroundColor: '#12151A', borderColor: '#2E343D', borderRadius: 12, fontSize: 12 }}
                formatter={(val: any) => fmtUsd(Number(val))}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Area
                type="monotone"
                dataKey="cash_upper_bound"
                name="Forecast Upper Bound"
                stroke="none"
                fill="#FFC700"
                fillOpacity={0.12}
              />
              <Line type="monotone" dataKey="actual_cash" name="Actual Cash (Ledger)" stroke="#FF7A45" strokeWidth={2.6} />
              <Line
                type="monotone"
                dataKey="forecast_cash"
                name="Forecast cash"
                stroke="#FFC700"
                strokeWidth={2.2}
                strokeDasharray="6 4"
              />
              <Bar dataKey="actual_revenue" name="Daily Actual Revenue" fill="#4CC38A" radius={[4, 4, 0, 0]} />
              <Bar dataKey="forecast_revenue" name="Predicted Daily Revenue" fill="#FFC700" radius={[4, 4, 0, 0]} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Profitability by Project + Agent Cost Analytics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="autoget-card rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-3">Revenue and cost by project</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenue_by_project}>
                <CartesianGrid strokeDasharray="3 3" stroke="#232830" />
                <XAxis dataKey="id" tick={{ fill: '#9AA3AD', fontSize: 11 }} />
                <YAxis tick={{ fill: '#9AA3AD', fontSize: 10 }} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#12151A', borderColor: '#2E343D', borderRadius: 12, fontSize: 12 }}
                  formatter={(v: any) => fmtUsd(Number(v))}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="quoted_price_usd" name="Quoted Revenue" fill="#FF7A45" radius={[4, 4, 0, 0]} />
                <Bar dataKey="estimated_cost_usd" name="Estimated Cost" fill="#F2C14E" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="autoget-card rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-white mb-3">Revenue by customer</h3>
          <div className="space-y-2.5 mb-4">
            {revenue_by_customer.map((c: any) => (
              <div key={c.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/70 border border-slate-800 text-xs">
                <div>
                  <span className="font-semibold text-white">{c.name}</span>
                  <span className="text-slate-400 font-mono ml-2">({c.country})</span>
                </div>
                <div className="font-mono">
                  <span className="text-emerald-400 font-bold">{fmtUsd(c.total_volume_usd, 0)}</span>
                  {c.outstanding_balance_usd > 0 && (
                    <span className="text-amber-300 ml-2">+{fmtUsd(c.outstanding_balance_usd, 0)} due</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="text-xs font-semibold text-purple-300 mb-2">AI spend by agent</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {agent_costs.map((a: any) => (
              <div key={a.id} className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono">
                <div className="text-purple-300 font-bold">{a.id}</div>
                <div className="text-white">{fmtUsd(a.operating_cost_usd)}</div>
                <div className="text-[10px] text-slate-500">{a.tokens_used.toLocaleString()} tok</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
