import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Play,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { apiFetch, fmtUsd } from '../api/client';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';

const STAGES = [
  'CUSTOMER_REQUEST',
  'ANALYSIS',
  'QUOTATION',
  'APPROVAL',
  'RESOURCE_ALLOCATION',
  'EXECUTION',
  'QUALITY_VERIFICATION',
  'DELIVERY',
  'INVOICE',
  'PAYMENT',
];

interface WorkPageProps {
  refreshTick: number;
  canManage: boolean;
  onRefreshShell: () => void;
}

export const WorkPage: React.FC<WorkPageProps> = ({ refreshTick, canManage, onRefreshShell }) => {
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [advancing, setAdvancing] = useState(false);

  const loadProjects = async () => {
    const res = await apiFetch('/api/projects');
    const list = res.projects || [];
    setProjects(list);
    if (!selectedId && list.length > 0) {
      setSelectedId(list[0].id);
    }
  };

  useEffect(() => {
    loadProjects();
  }, [refreshTick]);

  useEffect(() => {
    if (!selectedId) return;
    apiFetch(`/api/projects/${selectedId}`).then(setDetail);
  }, [selectedId, refreshTick]);

  const handleAdvance = async (id: string) => {
    setAdvancing(true);
    setStatusMsg('');
    try {
      const res = await apiFetch(`/api/projects/${id}/advance`, { method: 'POST' });
      if (res.blocked_by_zone_security) {
        setStatusMsg(res.message);
      } else {
        setStatusMsg(`Advanced ${id} → ${res.project?.lifecycle_stage} (${res.project?.progress_pct}%)`);
      }
      await loadProjects();
      const updated = await apiFetch(`/api/projects/${id}`);
      setDetail(updated);
      onRefreshShell();
    } finally {
      setAdvancing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[22px] font-semibold leading-tight text-white">Work</h1>
          </div>
                  </div>
        <PageReportHistoryBar moduleKey="WORK" pageTitle="Work & Project Operations" />
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl border border-cyan-500/35 bg-cyan-500/10 text-xs font-mono text-cyan-200">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Project List */}
        <div className="lg:col-span-5 space-y-3">
          {projects.map((p) => {
            const active = p.id === selectedId;
            return (
              <button
                key={p.id}
                onClick={() => setSelectedId(p.id)}
                className={`w-full text-left autoget-card rounded-2xl p-4 transition ${
                  active ? 'border-cyan-400/60 shadow-[0_0_20px_rgba(255,122,69,0.18)]' : 'hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="font-bold text-cyan-300">{p.id} • {p.zone_id}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] ${
                      p.status === 'COMPLETED'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : p.status === 'DELAYED'
                        ? 'bg-red-500/15 text-red-300'
                        : 'bg-blue-500/15 text-blue-300'
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-white mt-1.5">{p.title}</h3>
                <div className="text-xs text-slate-400">{p.customer_name}</div>

                <div className="grid grid-cols-3 gap-2 mt-3 text-[11px] font-mono">
                  <div>
                    <span className="text-slate-500 block">Quote</span>
                    <span className="text-slate-100">{fmtUsd(p.quoted_price_usd, 0)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Actual/Est</span>
                    <span className="text-slate-300">
                      {fmtUsd(p.actual_cost_usd, 0)} / {fmtUsd(p.estimated_cost_usd, 0)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Margin</span>
                    <span className="text-emerald-400 font-bold">{p.profitability_pct}%</span>
                  </div>
                </div>

                <div className="w-full h-1.5 bg-slate-800 rounded-full mt-3 overflow-hidden">
                  <div
                    className={`h-full ${
                      p.status === 'DELAYED' ? 'bg-red-500' : 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                    }`}
                    style={{ width: `${p.progress_pct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Detailed 10-Stage Lifecycle View */}
        <div className="lg:col-span-7">
          {detail?.project ? (
            <div className="autoget-card rounded-2xl p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono text-cyan-300">
                    <span>{detail.project.id}</span>
                    <span>•</span>
                    <span>Deadline Day {detail.project.deadline_day}</span>
                    <span>•</span>
                    <span>QA {detail.project.quality_score}%</span>
                  </div>
                  <h2 className="text-lg font-bold text-white mt-1">{detail.project.title}</h2>
                  <p className="text-xs text-slate-400 mt-0.5">{detail.project.description}</p>
                </div>

                {canManage && detail.project.status !== 'COMPLETED' && (
                  <button
                    onClick={() => handleAdvance(detail.project.id)}
                    disabled={advancing}
                    className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] gap-1.5 px-3.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs shadow-lg disabled:opacity-50 font-semibold transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{advancing ? 'Advancing…' : 'Advance to next stage'}</span>
                  </button>
                )}
              </div>

              {/* 10-Stage Visual Stepper */}
              <div>
                <div className="text-xs font-semibold text-slate-200 mb-2.5">
                  Lifecycle
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {STAGES.map((st, idx) => {
                    const curIdx = STAGES.indexOf(detail.project.lifecycle_stage);
                    const done = idx <= curIdx;
                    const current = idx === curIdx;
                    return (
                      <div
                        key={st}
                        className={`p-2 rounded-xl border text-[10px] font-mono ${
                          current
                            ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200 font-bold'
                            : done
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                            : 'border-slate-800 bg-slate-950/60 text-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span>0{idx + 1}</span>
                          {done && <CheckCircle2 className="w-3 h-3" />}
                        </div>
                        <div className="mt-1 truncate">{st.replace('_', ' ')}</div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Financial & Agent Allocation Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Quoted Revenue</span>
                  <span className="text-sm font-mono font-bold text-white">
                    {fmtUsd(detail.project.quoted_price_usd)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Estimated Cost</span>
                  <span className="text-sm font-mono font-semibold text-slate-300">
                    {fmtUsd(detail.project.estimated_cost_usd)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Actual Incurred</span>
                  <span className="text-sm font-mono font-semibold text-cyan-300">
                    {fmtUsd(detail.project.actual_cost_usd)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Agents</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {(detail.project.assigned_agents || []).map((a: string) => (
                      <span key={a} className="rounded-md border border-slate-700 bg-slate-800/60 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">{a}</span>
                    ))}
                  </span>
                </div>
              </div>

              {/* Activity Timeline */}
              <div>
                <div className="text-xs font-semibold text-slate-200 mb-2">
                  Activity
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {(detail.events || []).map((ev: any) => (
                    <div
                      key={ev.id}
                      className="p-3 rounded-xl bg-slate-950/90 border border-slate-800/80 flex items-start justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-mono text-[10px] text-cyan-300">
                          Day {ev.sim_day} • {ev.agent_id} • {ev.stage}
                        </div>
                        <div className="font-semibold text-slate-100 mt-0.5">{ev.summary}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{ev.details}</div>
                      </div>
                      {ev.cost_impact_usd > 0 && (
                        <span className="font-mono text-[11px] text-amber-300 shrink-0">
                          Cost: {fmtUsd(ev.cost_impact_usd)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="autoget-card rounded-2xl p-8 text-center text-xs text-slate-400">
              Pick a project to see its lifecycle.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
