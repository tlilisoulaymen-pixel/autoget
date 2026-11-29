import React, { useEffect, useState } from 'react';
import { AlertTriangle, Compass, Play, Plus, Sparkles } from 'lucide-react';
import { apiFetch, fmtUsd } from '../api/client';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';

interface NeedsPageProps {
  refreshTick: number;
  canManage: boolean;
  onRefreshShell: () => void;
}

export const NeedsPage: React.FC<NeedsPageProps> = ({ refreshTick, canManage, onRefreshShell }) => {
  const [needs, setNeeds] = useState<any[]>([]);
  const [shortages, setShortages] = useState<any[]>([]);
  const [discountMap, setDiscountMap] = useState<Record<string, number>>({});
  const [deadlineMap, setDeadlineMap] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = () => {
    apiFetch('/api/needs').then((res) => {
      setNeeds(res.needs || []);
      setShortages(res.resource_shortages || []);
    });
  };

  useEffect(() => {
    load();
  }, [refreshTick]);

  const handleDiscover = async () => {
    const res = await apiFetch('/api/needs/discover', { method: 'POST' });
    setFeedback(`NOVA-02 discovered new opportunity ${res.need?.id}: ${res.need?.title}`);
    load();
    onRefreshShell();
  };

  const handleProcess = async (needId: string) => {
    setBusyId(needId);
    setFeedback('');
    try {
      const res = await apiFetch(`/api/needs/${needId}/process`, {
        method: 'POST',
        body: JSON.stringify({
          requested_discount_pct: discountMap[needId] ?? 0,
          requested_deadline_days: deadlineMap[needId] ?? 6,
        }),
      });
      setFeedback(
        `Workflow Result (${needId}): ${res.status}` +
          (res.project ? ` → Launched ${res.project.id} (${fmtUsd(res.project.quoted_price_usd)})` : '') +
          (res.conflict_resolved ? ` [Mediated Discount: ${res.final_discount_pct}%]` : '')
      );
      load();
      onRefreshShell();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-cyan-400">
            Marketplace Demand & Opportunity Intelligence
          </span>
          <h1 className="text-xl font-extrabold text-white mt-0.5">Customer Needs & Market RFQs</h1>
        </div>
        <div className="flex items-center gap-2">
          {canManage && (
            <button
              onClick={handleDiscover}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950"
            >
              <Plus className="w-3.5 h-3.5" /> Scan Market Leads (NOVA-02)
            </button>
          )}
          <PageReportHistoryBar moduleKey="NEEDS" pageTitle="Market Needs & Demand" />
        </div>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-xs font-mono text-cyan-200">
          {feedback}
        </div>
      )}

      {shortages.length > 0 && (
        <div className="autoget-card rounded-2xl p-4 border border-amber-500/35 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Active Material Watchlist:</strong>{' '}
              {shortages.map((s) => `${s.sku} (${s.quantity - s.reserved_qty} free / min ${s.min_threshold})`).join(' • ')}
            </span>
          </div>
          <span className="text-[10px] font-mono text-slate-400">
            Auto-replenishment enabled up to $12,000 cap
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {needs.map((n) => (
          <div key={n.id} className="autoget-card rounded-2xl p-5 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-cyan-300 font-bold">
                  {n.id} • Day {n.sim_day} • {n.urgency}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    n.ai_recommendation === 'ACCEPT'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : n.ai_recommendation === 'NEGOTIATE'
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-red-500/15 text-red-300'
                  }`}
                >
                  AI: {n.ai_recommendation} ({n.status})
                </span>
              </div>

              <h3 className="text-base font-bold text-white mt-1.5">{n.title}</h3>
              <div className="text-xs text-slate-400">{n.customer_name} • {n.source_channel}</div>
              <p className="text-xs text-slate-300 mt-2">{n.description}</p>

              <div className="grid grid-cols-3 gap-2 mt-3 p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-slate-500 block">Client Budget</span>
                  <span className="text-white font-semibold">{fmtUsd(n.estimated_budget_usd, 0)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Est. Cost</span>
                  <span className="text-slate-300">{fmtUsd(n.estimated_cost_usd, 0)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Est. Margin</span>
                  <span className={n.estimated_margin_pct >= 22 ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                    {n.estimated_margin_pct}%
                  </span>
                </div>
              </div>

              <div className="mt-2.5 text-[11px] text-purple-200 bg-purple-500/10 border border-purple-500/20 rounded-lg p-2">
                <Sparkles className="w-3 h-3 inline mr-1 text-purple-400" />
                {n.ai_rationale}
              </div>
            </div>

            {canManage && n.status !== 'CONVERTED' && n.status !== 'REJECTED' && (
              <div className="pt-3 border-t border-slate-800 space-y-2.5">
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <label className="text-slate-400 block mb-0.5 font-mono">
                      Req. Discount %: {discountMap[n.id] ?? 0}%
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={25}
                      step={1}
                      value={discountMap[n.id] ?? 0}
                      onChange={(e) => setDiscountMap({ ...discountMap, [n.id]: Number(e.target.value) })}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-0.5 font-mono">
                      Req. Lead Time: {deadlineMap[n.id] ?? 6}d
                    </label>
                    <input
                      type="range"
                      min={1}
                      max={14}
                      step={1}
                      value={deadlineMap[n.id] ?? 6}
                      onChange={(e) => setDeadlineMap({ ...deadlineMap, [n.id]: Number(e.target.value) })}
                      className="w-full accent-purple-400"
                    />
                  </div>
                </div>

                <button
                  onClick={() => handleProcess(n.id)}
                  disabled={busyId === n.id}
                  className="w-full py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>
                    {busyId === n.id ? 'Agents Coordinating...' : 'Coordinate Multi-Agent Quote & Launch'}
                  </span>
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
