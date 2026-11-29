import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Lock,
  MessageSquare,
  Send,
  ShieldAlert,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch, fmtUsd } from '../../api/client';
import { AgentStatusIndicator } from './AgentStatusIndicator';
import { CANONICAL_AGENT_META } from './AgentCard';

interface AgentDetailsPanelProps {
  agentId: string | null;
  liveStatusOverride?: string;
  liveReasonOverride?: string;
  onClose: () => void;
  onViewFullAgentDetails: (agentId: string) => void;
}

export const AgentDetailsPanel: React.FC<AgentDetailsPanelProps> = ({
  agentId,
  liveStatusOverride,
  liveReasonOverride,
  onClose,
  onViewFullAgentDetails,
}) => {
  const [detail, setDetail] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [llmPrompt, setLlmPrompt] = useState('');
  const [llmBusy, setLlmBusy] = useState(false);
  const [llmReply, setLlmReply] = useState<{ text: string; meta: string } | null>(null);

  useEffect(() => {
    if (!agentId) return;
    setLoading(true);
    setLlmReply(null);
    setLlmPrompt('');
    apiFetch(`/api/agents/${agentId}`)
      .then(setDetail)
      .finally(() => setLoading(false));
  }, [agentId]);

  const askAgentViaLlm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentId || !llmPrompt.trim() || llmBusy) return;
    setLlmBusy(true);
    try {
      const res = await apiFetch('/api/llm/groq', {
        method: 'POST',
        body: JSON.stringify({
          prompt: llmPrompt.trim(),
          agent_id: agentId,
          system_prompt: `Respond strictly from the perspective and authority boundaries of ${agentId} (${detail?.agent?.name || agentId}).`,
          include_company_context: true,
        }),
      });
      setLlmReply({
        text: res.reply,
        meta: `${String(res.provider).toUpperCase()} • ${res.model} • ${res.usage?.total_tokens ?? 0} tokens`,
      });
    } catch (err: any) {
      setLlmReply({
        text: `LLM request failed: ${err.message}`,
        meta: 'ERROR',
      });
    } finally {
      setLlmBusy(false);
    }
  };

  if (!agentId) return null;

  const ag = detail?.agent;
  const canonicalTitle =
    agentId === 'CEO-001'
      ? 'CEO — MASTER ORCHESTRATOR'
      : CANONICAL_AGENT_META[agentId]?.displayTitle || ag?.name || agentId;
  const effectiveStatus = liveStatusOverride || ag?.status || 'ONLINE';

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs">
      <div className="w-full max-w-xl h-full bg-[#070c18] border-l border-slate-800 flex flex-col shadow-2xl">
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-[#090f1f]">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/12 border border-cyan-500/30 mt-0.5">
              <Bot className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold text-white">{canonicalTitle}</h2>
                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-cyan-300">
                  {agentId}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{ag?.name} • {ag?.role}</p>
              <div className="mt-2">
                <AgentStatusIndicator status={effectiveStatus} size="sm" />
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action CTA: VIEW AGENT DETAILS */}
        <div className="px-5 py-3 border-b border-slate-800/90 bg-[#060a14] flex items-center justify-between gap-3">
          <span className="text-[11px] font-mono text-slate-400">
            Connected to live SQLite agent state & MessageBus
          </span>
          <button
            type="button"
            onClick={() => {
              const idToOpen = agentId;
              onClose();
              onViewFullAgentDetails(idToOpen);
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-extrabold text-xs shadow-lg transition"
          >
            <span>VIEW AGENT DETAILS</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {loading || !detail || !ag ? (
          <div className="p-10 text-center text-xs font-mono text-slate-400">
            Loading live agent telemetry...
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            {/* Mission & Current Task */}
            <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
              <div className="text-[10px] font-mono uppercase text-purple-300">Mission & Active State</div>
              <p className="text-slate-200 leading-relaxed">{ag.mission}</p>
              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 font-mono text-[11px] text-cyan-200">
                <span className="text-slate-500">Current Task / Status: </span>
                {liveReasonOverride || ag.current_task}
              </div>
            </div>

            {/* Direct Live LLM Specialist Prompt */}
            <div className="p-3.5 rounded-xl bg-[#0b1328] border border-cyan-500/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                  Consult {agentId} via Live Groq LLM
                </span>
                <span className="text-[10px] font-mono text-emerald-400">/api/llm/groq</span>
              </div>
              <form onSubmit={askAgentViaLlm} className="flex items-center gap-2">
                <input
                  type="text"
                  value={llmPrompt}
                  onChange={(e) => setLlmPrompt(e.target.value)}
                  placeholder={`Ask ${agentId} about its active tasks, risks, or policies...`}
                  className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  disabled={llmBusy}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-1 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{llmBusy ? '...' : 'Ask'}</span>
                </button>
              </form>
              {llmReply && (
                <div className="p-2.5 rounded-lg bg-slate-950/95 border border-slate-800 space-y-1">
                  <div className="text-[10px] font-mono text-purple-300">{llmReply.meta}</div>
                  <div className="text-xs text-slate-200 whitespace-pre-line leading-relaxed">
                    {llmReply.text}
                  </div>
                </div>
              )}
            </div>

            {/* Operational Costs & KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono">
              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[10px] text-slate-500 block">Operating Cost</span>
                <span className="text-cyan-300 font-bold">{fmtUsd(ag.operating_cost_usd)}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[10px] text-slate-500 block">Budget Cap</span>
                <span className="text-slate-200">{fmtUsd(ag.budget_limit_usd ?? 300, 0)}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[10px] text-slate-500 block">Tokens</span>
                <span className="text-slate-200">{ag.tokens_used.toLocaleString()}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <span className="text-[10px] text-slate-500 block">Pass Rate</span>
                <span className="text-emerald-400 font-bold">{ag.success_rate}%</span>
              </div>
            </div>

            {ag.kpis && Object.keys(ag.kpis).length > 0 && (
              <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                <div className="text-[10px] font-mono uppercase text-cyan-300 mb-2">Performance KPIs</div>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                  {Object.entries(ag.kpis).map(([k, v]) => (
                    <div key={k} className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                      <span className="text-[10px] text-slate-500 block">{k.replace(/_/g, ' ')}</span>
                      <span className="text-white font-bold">{String(v)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Responsibilities & Permission Limits */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800">
                <div className="font-semibold text-white mb-1.5 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Responsibilities & Authority
                </div>
                <ul className="space-y-1 text-slate-300 text-[11px]">
                  {(ag.responsibilities || []).map((r: string, i: number) => (
                    <li key={i}>• {r}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3.5 rounded-xl bg-red-500/5 border border-red-500/25">
                <div className="font-semibold text-red-300 mb-1.5 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" /> Permission Limits & Restrictions
                </div>
                <ul className="space-y-1 text-slate-300 text-[11px]">
                  {(ag.restrictions || []).map((r: string, i: number) => (
                    <li key={i}>✕ {r}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Available Tools */}
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800">
              <div className="font-semibold text-white mb-2 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-cyan-400" /> Available Gateway Tools ({ag.tools?.length || 0})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(ag.tools || []).map((t: string) => (
                  <span
                    key={t}
                    className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 font-mono text-[10px] text-cyan-300"
                  >
                    {t}()
                  </span>
                ))}
              </div>
            </div>

            {/* Recent Decisions & Explanations */}
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
              <div className="font-semibold text-white">Decisions & Structured Explanations</div>
              {(detail.decisions || []).slice(0, 4).map((d: any) => (
                <div key={d.id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                  <div className="flex justify-between font-mono text-[10px] text-purple-300">
                    <span>{d.trace_code} • Day {d.sim_day}</span>
                    <span>{d.status}</span>
                  </div>
                  <div className="font-semibold text-white mt-0.5">{d.decision_made}</div>
                  <p className="text-[11px] text-slate-400 mt-0.5">{d.reason}</p>
                </div>
              ))}
            </div>

            {/* Messages Sent & Received */}
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
              <div className="font-semibold text-white flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-cyan-400" /> Recent Messages Sent & Received
              </div>
              {(detail.communications || []).slice(0, 5).map((m: any) => (
                <div key={m.id} className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-[11px]">
                  <div className="flex justify-between font-mono text-[10px] text-cyan-300">
                    <span>{m.message_id}: {m.sender} → {m.recipient}</span>
                    <span>{m.message_type}</span>
                  </div>
                  <div className="text-slate-200 mt-0.5">{m.subject}</div>
                </div>
              ))}
            </div>

            {/* Recent Actions & Error History */}
            <div className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-800 space-y-2">
              <div className="font-semibold text-white flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" /> Recent Actions & Error History
              </div>
              {(detail.detected_errors || []).length === 0 ? (
                <div className="text-[11px] text-emerald-400 font-mono">
                  0 unhandled errors • {(detail.activity_timeline || []).length} verified ledger actions recorded.
                </div>
              ) : (
                (detail.detected_errors || []).slice(0, 3).map((e: any) => (
                  <div key={e.id} className="p-2 rounded bg-red-500/10 border border-red-500/30 text-[11px]">
                    <div className="font-mono text-[10px] text-red-300">{e.action} → {e.outcome}</div>
                    <div className="text-slate-300">{e.reason}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
