import React, { useEffect, useState } from 'react';
import {
  Area,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  Compass,
  FileWarning,
  Mail,
  Package,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch, fmtUsd } from '../api/client';
import { PageKey } from '../types';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';

interface OverviewPageProps {
  refreshTick: number;
  onNavigate: (page: PageKey) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({ refreshTick, onNavigate }) => {
  const [data, setData] = useState<any | null>(null);

  useEffect(() => {
    apiFetch('/api/overview').then(setData).catch(console.error);
  }, [refreshTick]);

  if (!data) {
    return <div className="p-8 text-xs font-mono text-slate-400">Synchronizing company command center...</div>;
  }

  const { financial: fin, counts, forecast, projects, alerts, recent_ledger, emails } = data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-cyan-400">
            Central Company Command Center • Simulated Day {fin.current_day} / 30
          </span>
          <h1 className="text-xl font-extrabold text-white mt-0.5">Executive Overview</h1>
        </div>
        <PageReportHistoryBar moduleKey="OVERVIEW" pageTitle="Executive Overview" />
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
        <div className="autoget-card autoget-card-hover rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Total Cash</span>
            <Wallet className="w-3.5 h-3.5 text-cyan-400" />
          </div>
          <div className="text-base font-mono font-bold text-white mt-1.5">{fmtUsd(fin.total_cash)}</div>
          <div className="text-[10px] font-mono text-cyan-300 mt-1">Avail: {fmtUsd(fin.available_cash, 0)}</div>
        </div>

        <div className="autoget-card autoget-card-hover rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Total Revenue</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-base font-mono font-bold text-emerald-300 mt-1.5">{fmtUsd(fin.total_revenue)}</div>
          <div className="text-[10px] font-mono text-slate-400 mt-1">Today: {fmtUsd(fin.daily_revenue, 0)}</div>
        </div>

        <div className="autoget-card autoget-card-hover rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Net Profit</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-base font-mono font-bold text-white mt-1.5">{fmtUsd(fin.net_profit)}</div>
          <div className="text-[10px] font-mono text-emerald-400 mt-1">Margin: {fin.profit_margin_pct}%</div>
        </div>

        <button
          onClick={() => onNavigate('work')}
          className="text-left autoget-card autoget-card-hover rounded-2xl p-3.5"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Active Projects</span>
            <Briefcase className="w-3.5 h-3.5 text-blue-400" />
          </div>
          <div className="text-base font-mono font-bold text-white mt-1.5">{counts.active_projects}</div>
          <div className="text-[10px] font-mono text-amber-300 mt-1">
            {counts.delayed_projects} Held • {counts.completed_projects} Done
          </div>
        </button>

        <button
          onClick={() => onNavigate('needs')}
          className="text-left autoget-card autoget-card-hover rounded-2xl p-3.5"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Open Needs & Inv</span>
            <Compass className="w-3.5 h-3.5 text-purple-400" />
          </div>
          <div className="text-base font-mono font-bold text-white mt-1.5">
            {counts.pending_needs} RFQs
          </div>
          <div className="text-[10px] font-mono text-slate-400 mt-1">
            {counts.outstanding_invoices} Open Invoices
          </div>
        </button>

        <button
          onClick={() => onNavigate('inventory')}
          className="text-left autoget-card autoget-card-hover rounded-2xl p-3.5"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Partners & Stock</span>
            <Package className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-base font-mono font-bold text-white mt-1.5">
            {counts.partners_count} Partners
          </div>
          <div className="text-[10px] font-mono text-amber-300 mt-1">
            {counts.low_stock_resources} Low-Stock SKUs
          </div>
        </button>
      </div>

      {/* Main Chart + Business Predictions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 autoget-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-bold text-white">
                Cash Balance Evolution: Ledger Actuals vs. AI Forecast (ORACLE-06)
              </h2>
              <p className="text-xs text-slate-400">
                Solid cyan = auditable historical ledger • Dashed purple = quantitative pipeline projection
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono">
              <span className="flex items-center gap-1.5 text-cyan-300">
                <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" /> Historical
              </span>
              <span className="flex items-center gap-1.5 text-purple-300">
                <span className="w-2.5 h-0.5 bg-purple-400 inline-block" /> AI Forecast
              </span>
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={forecast.series}>
                <defs>
                  <linearGradient id="cashActualGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 10 }} />
                <YAxis
                  tick={{ fill: '#94a3b8', fontSize: 10 }}
                  tickFormatter={(v) => `$${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                  formatter={(value: any) => fmtUsd(Number(value))}
                />
                <Area
                  type="monotone"
                  dataKey="actual_cash"
                  name="Actual Cash"
                  stroke="#22d3ee"
                  strokeWidth={2.5}
                  fill="url(#cashActualGrad)"
                />
                <Line
                  type="monotone"
                  dataKey="forecast_cash"
                  name="AI Forecast Cash"
                  stroke="#a855f7"
                  strokeWidth={2.2}
                  strokeDasharray="5 5"
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Predictive Intelligence & Alerts */}
        <div className="lg:col-span-4 autoget-card rounded-2xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-purple-400" /> AI Business Predictions
              </h2>
              <span className="text-[10px] font-mono text-purple-300">ORACLE-06</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 mb-3">
              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-[10px] text-slate-400">+10d Est. Cash</div>
                <div className="text-xs font-mono font-bold text-purple-300 mt-0.5">
                  {fmtUsd(forecast.projected_horizon_cash)}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-[10px] text-slate-400">30d Run-Rate Rev</div>
                <div className="text-xs font-mono font-bold text-emerald-300 mt-0.5">
                  {fmtUsd(forecast.projected_monthly_revenue)}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {forecast.recommendations.map((rec: any, idx: number) => (
                <div key={idx} className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800/90 text-xs">
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="text-cyan-300 font-semibold">{rec.category}</span>
                    <span className={rec.priority === 'HIGH' ? 'text-amber-400' : 'text-slate-400'}>
                      {rec.priority}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1 leading-snug">{rec.detail}</p>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={() => onNavigate('demo-lab')}
            className="w-full py-2 rounded-xl bg-gradient-to-r from-cyan-500/20 to-purple-500/20 hover:from-cyan-500/30 hover:to-purple-500/30 border border-cyan-400/35 text-xs font-semibold text-cyan-200 transition"
          >
            Launch Interactive Demo Scenarios →
          </button>
        </div>
      </div>

      {/* Active Projects + Critical Alerts + Synthetic Inbox/Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 autoget-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-white">Active Work Pipeline</h2>
            <button onClick={() => onNavigate('work')} className="text-xs text-cyan-400 hover:underline">
              Open Work →
            </button>
          </div>
          <div className="space-y-2.5">
            {projects.map((p: any) => (
              <div key={p.id} className="p-3 rounded-xl bg-slate-900/70 border border-slate-800/90">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-cyan-300">{p.id}</span>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded ${
                      p.status === 'COMPLETED'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : p.status === 'DELAYED'
                        ? 'bg-red-500/15 text-red-300'
                        : 'bg-blue-500/15 text-blue-300'
                    }`}
                  >
                    {p.lifecycle_stage} • {p.progress_pct}%
                  </span>
                </div>
                <div className="text-xs font-semibold text-white mt-1">{p.title}</div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1 font-mono">
                  <span>{p.customer_name}</span>
                  <span className="text-emerald-400">
                    {fmtUsd(p.quoted_price_usd, 0)} ({p.profitability_pct}%)
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full mt-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      p.status === 'DELAYED' ? 'bg-red-500' : 'bg-gradient-to-r from-cyan-400 to-blue-500'
                    }`}
                    style={{ width: `${p.progress_pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-4">
          {/* Critical Alerts */}
          <div className="autoget-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-red-400" /> Open Critical & Predictive Alerts
              </h2>
              <button onClick={() => onNavigate('iot')} className="text-xs text-cyan-400 hover:underline">
                AI + IoT Command →
              </button>
            </div>
            <div className="space-y-2">
              {alerts.slice(0, 3).map((al: any) => (
                <div
                  key={al.id}
                  className={`p-3 rounded-xl border text-xs ${
                    al.severity === 'RED'
                      ? 'border-red-500/35 bg-red-500/10'
                      : 'border-amber-500/35 bg-amber-500/10'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className={al.severity === 'RED' ? 'text-red-300 font-bold' : 'text-amber-300 font-bold'}>
                      [{al.severity}] {al.alert_code}
                    </span>
                    <span className="text-slate-300">Detected by {al.detecting_agent_id}</span>
                  </div>
                  <div className="font-semibold text-white mt-0.5">{al.title}</div>
                  <div className="text-[11px] text-slate-300 mt-0.5">{al.recommended_action}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Synthetic Inbox & Recent Audit Stream */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="autoget-card rounded-2xl p-4">
              <div className="text-xs font-bold text-white flex items-center gap-1.5 mb-2.5">
                <Mail className="w-3.5 h-3.5 text-cyan-400" /> Synthetic Company Inbox
              </div>
              <div className="space-y-2">
                {emails.slice(0, 4).map((em: any) => (
                  <div key={em.id} className="p-2 rounded-lg bg-slate-900/80 border border-slate-800 text-[11px]">
                    <div className="flex items-center justify-between font-mono text-[9px] text-slate-400">
                      <span>{em.sender_name}</span>
                      <span
                        className={
                          em.status === 'QUARANTINED' ? 'text-red-400 font-bold' : 'text-amber-300'
                        }
                      >
                        {em.trust_level}
                      </span>
                    </div>
                    <div className="font-medium text-slate-200 truncate mt-0.5">{em.subject}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="autoget-card rounded-2xl p-4">
              <div className="text-xs font-bold text-white flex items-center gap-1.5 mb-2.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Live Ledger Feed
              </div>
              <div className="space-y-2">
                {recent_ledger.slice(0, 4).map((lg: any) => (
                  <div key={lg.id} className="p-2 rounded-lg bg-slate-900/80 border border-slate-800 text-[11px]">
                    <div className="flex items-center justify-between font-mono text-[9px] text-cyan-300">
                      <span>Day {lg.sim_day} • {lg.actor}</span>
                      <span className="text-slate-500">{lg.entry_hash?.slice(0, 8)}</span>
                    </div>
                    <div className="font-mono text-[10px] text-slate-200 truncate mt-0.5">{lg.action}</div>
                    <div className="text-[10px] text-slate-400 truncate">{lg.reason}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
