import React, { useCallback, useEffect, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  Bot,
  ClipboardList,
  Compass,
  DollarSign,
  Plus,
  Rocket,
  Sparkles,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { apiFetch, fmtUsd } from '../api/client';
import { PageKey } from '../types';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';
import { Badge, Button, PageHeader, PageSkeleton, Panel, Stat, toneFor } from '@/components/ui/kit';

interface GrowthPageProps {
  refreshTick: number;
  canManage: boolean;
  onRefreshShell: () => void;
  onNavigate: (page: PageKey) => void;
  onSelectAgent: (id: string) => void;
}

export const GrowthPage: React.FC<GrowthPageProps> = ({
  refreshTick,
  canManage,
  onRefreshShell,
  onNavigate,
  onSelectAgent,
}) => {
  const [data, setData] = useState<any | null>(null);
  const [discoverBusy, setDiscoverBusy] = useState(false);
  const [groqBrief, setGroqBrief] = useState<{ text: string; meta: string } | null>(null);
  const [groqBusy, setGroqBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  const load = useCallback(() => {
    apiFetch('/api/growth').then(setData).catch(console.error);
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshTick]);

  const handleDiscoverLead = async () => {
    setDiscoverBusy(true);
    setFeedback('');
    try {
      const res = await apiFetch('/api/needs/discover', { method: 'POST' });
      setFeedback(`GROWTH-001 generated new opportunity ${res.need?.id}: ${res.need?.title}`);
      load();
      onRefreshShell();
    } finally {
      setDiscoverBusy(false);
    }
  };

  const handleAskGroqStrategy = async () => {
    setGroqBusy(true);
    try {
      const res = await apiFetch('/api/llm/groq', {
        method: 'POST',
        body: JSON.stringify({
          agent_id: 'GROWTH-001',
          prompt:
            'Give 3 concrete revenue growth generation actions based on our live pipeline, stock constraints, and top customers. Include exact dollar impact.',
          max_tokens: 420,
        }),
      });
      setGroqBrief({
        text: res.reply,
        meta: `${String(res.provider).toUpperCase()} • ${res.model} • ${res.usage?.total_tokens ?? 0} tokens`,
      });
    } catch (err: any) {
      setGroqBrief({ text: `Groq unavailable: ${err.message}`, meta: 'OFFLINE' });
    } finally {
      setGroqBusy(false);
    }
  };

  if (!data) {
    return <PageSkeleton label="Loading Growth Generation Engine…" />;
  }

  const { kpis, funnel, channels, series, top_customers, recommendations, forecast, growth_agent, recent_activity } = data;
  const maxFunnelVal = Math.max(1, ...(funnel || []).map((f: any) => Number(f.value_usd || 0)));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Growth generation engine"
        description="Revenue pipeline, conversion funnel &amp; channel attribution."
        meta={
          <Badge tone="gold">
            {growth_agent?.id} • {growth_agent?.status}
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" icon={ClipboardList} onClick={() => onNavigate('order-intake')}>
              Intake customer order
            </Button>
            {canManage && (
              <Button variant="primary" size="sm" icon={Plus} loading={discoverBusy} onClick={handleDiscoverLead}>
                Discover lead (GROWTH-001)
              </Button>
            )}
            <Button variant="secondary" size="sm" icon={Sparkles} loading={groqBusy} onClick={handleAskGroqStrategy}>
              Groq growth brief
            </Button>
            <PageReportHistoryBar moduleKey="NEEDS" pageTitle="Growth Generation Analytics" />
          </div>
        }
      />

      {feedback && (
        <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs font-mono text-emerald-200">
          {feedback}
        </div>
      )}

      {/* Highlighted Hero Growth Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <Stat
          label="Open Pipeline"
          value={fmtUsd(kpis.pipeline_value_usd, 0)}
          hint={`${kpis.open_leads} of ${kpis.leads_total} leads active`}
          tone="orange"
          icon={Compass}
          onClick={() => onNavigate('needs')}
        />
        <Stat
          label="Total Bookings Won"
          value={fmtUsd(kpis.bookings_value_usd, 0)}
          hint={`${kpis.bookings_count} launched projects`}
          tone="green"
          icon={Rocket}
          onClick={() => onNavigate('work')}
        />
        <Stat
          label="Cash Collected"
          value={fmtUsd(kpis.cash_collected_usd, 0)}
          hint={`+${fmtUsd(kpis.pending_receivables_usd, 0)} receivables`}
          icon={DollarSign}
          onClick={() => onNavigate('payments')}
        />
        <Stat
          label="Commercial Win Rate"
          value={kpis.win_rate_pct != null ? `${kpis.win_rate_pct}%` : '—'}
          hint={`Avg margin ${kpis.avg_won_margin_pct ?? 0}%`}
          tone="amber"
          icon={Target}
        />
        <Stat
          label="Growth-Sourced Won"
          value={fmtUsd(kpis.growth_sourced_won_usd, 0)}
          hint={`${kpis.growth_sourced_leads} outbound/CRM/RFQ leads`}
          tone="gold"
          icon={TrendingUp}
        />
        <Stat
          label="GROWTH-001 ROI"
          value={
            growth_agent?.bookings_per_usd_of_agent_cost != null
              ? `${growth_agent.bookings_per_usd_of_agent_cost}×`
              : '—'
          }
          hint={`Opex ${fmtUsd(growth_agent?.operating_cost_usd ?? 0)}`}
          tone="blue"
          icon={Bot}
          onClick={() => onSelectAgent('GROWTH-001')}
        />
      </div>

      {/* Live Groq Strategy Card (when invoked) */}
      {groqBrief && (
        <div className="autoget-card rounded-2xl p-4 border border-purple-500/40 bg-purple-500/5 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-mono text-purple-300">
            <span className="flex items-center gap-1.5 font-bold">
              <Sparkles className="size-3.5" /> GROWTH-001 Live Groq Strategy Recommendation
            </span>
            <span>{groqBrief.meta}</span>
          </div>
          <div className="text-xs text-slate-200 whitespace-pre-line leading-relaxed">{groqBrief.text}</div>
        </div>
      )}

      {/* Row 2: Conversion Funnel + Cumulative Growth Trajectory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Panel title="Lead-to-cash conversion funnel" icon={Target} className="lg:col-span-5">
          <div className="space-y-3">
            {(funnel || []).map((st: any, idx: number) => {
              const pct = Math.max(6, Math.round((Number(st.value_usd || 0) / maxFunnelVal) * 100));
              return (
                <div key={st.stage} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      {idx + 1}. {st.stage}
                    </span>
                    <span className="font-mono text-cyan-300">
                      {st.count} deals · <strong>{fmtUsd(st.value_usd, 0)}</strong>
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-amber-400 to-emerald-400 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800 grid grid-cols-2 gap-2.5 text-xs font-mono">
            <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
              <span className="text-[10px] text-slate-500 block">Avg Deal Size</span>
              <span className="text-white font-bold">{fmtUsd(kpis.avg_deal_size_usd ?? 0, 0)}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
              <span className="text-[10px] text-slate-500 block">+14d Est. Revenue</span>
              <span className="text-purple-300 font-bold">{fmtUsd(forecast?.projected_monthly_revenue_usd ?? 0, 0)}</span>
            </div>
          </div>
          <div className="text-[10px] text-slate-500 mt-2">{forecast?.note}</div>
        </Panel>

        <Panel title="Cumulative growth trajectory (Leads → Bookings → Cash)" icon={TrendingUp} className="lg:col-span-7">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={series}>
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
                  dataKey="cumulative_leads_usd"
                  name="Cumulative Pipeline"
                  stroke="#C3A6FF"
                  fill="#C3A6FF"
                  fillOpacity={0.12}
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="cumulative_bookings_usd"
                  name="Cumulative Bookings Won"
                  stroke="#FF7A45"
                  strokeWidth={2.5}
                />
                <Line
                  type="monotone"
                  dataKey="cumulative_cash_usd"
                  name="Cumulative Cash Collected"
                  stroke="#4CC38A"
                  strokeWidth={2.5}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Row 3: Channel Attribution + Prioritized Growth Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Panel title="Channel attribution (Growth-sourced vs. Inbound)" icon={Rocket} className="lg:col-span-6">
          <div className="space-y-2.5">
            {(channels || []).map((ch: any) => (
              <div
                key={ch.channel}
                className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white">{ch.label}</span>
                    {ch.growth_sourced && <Badge tone="gold">Growth-sourced</Badge>}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    {ch.leads} leads • {ch.won} won • {ch.open} open • {ch.rejected} rejected
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-emerald-400 font-bold">{fmtUsd(ch.won_usd, 0)} won</div>
                  <div className="text-[10px] text-amber-300">
                    +{fmtUsd(ch.pipeline_usd, 0)} open
                    {ch.win_rate_pct != null ? ` (${ch.win_rate_pct}% win)` : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Prioritized growth actions (Evidence-grounded)" icon={Sparkles} className="lg:col-span-6">
          <div className="space-y-2.5">
            {(recommendations || []).map((rec: any, idx: number) => (
              <div key={idx} className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-start justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge tone={toneFor(rec.kind === 'FIX_CAPACITY' ? 'HIGH' : 'OK')}>{rec.kind}</Badge>
                    <span className="font-semibold text-white">{rec.title}</span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">{rec.detail}</p>
                  <div className="text-[10px] font-mono text-slate-500">{rec.evidence}</div>
                </div>
                {rec.target_page && (
                  <Button
                    size="sm"
                    variant="secondary"
                    iconRight={ArrowUpRight}
                    onClick={() => onNavigate(rec.target_page as PageKey)}
                  >
                    Open
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* Row 4: Top Customer Bookings Concentration + GROWTH-001 Audit Trail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Panel title="Customer bookings concentration" icon={Users} className="lg:col-span-5">
          <div className="space-y-2.5">
            {(top_customers || []).map((tc: any) => (
              <div key={tc.customer} className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between text-xs">
                <span className="font-semibold text-white">{tc.customer}</span>
                <span className="font-mono text-cyan-300">
                  {fmtUsd(tc.bookings_usd, 0)} <span className="text-slate-500">({tc.share_pct}%)</span>
                </span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="GROWTH-001 Recent Commercial Audit Log" icon={Bot} className="lg:col-span-7">
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {(recent_activity || []).map((act: any) => (
              <div key={act.id} className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs">
                <div className="flex items-center justify-between font-mono text-[10px] text-cyan-300">
                  <span>{act.action_id} • Day {act.sim_day} • {act.action}</span>
                  <Badge tone={toneFor(act.outcome)}>{act.outcome}</Badge>
                </div>
                <div className="text-slate-200 mt-0.5">{act.reason}</div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
};
