import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Cpu,
  HelpCircle,
  Lock,
  MessageSquare,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch, fmtUsd } from '../api/client';
import { Agent, DecisionTrace } from '../types';

interface AgentProfileModalProps {
  agentId: string | null;
  onClose: () => void;
}

const AGENT_PERM_COL: Record<string, string> = {
  'CEO-001': 'ceo_perm',
  'GROWTH-001': 'growth_perm',
  'DELIVERY-001': 'delivery_perm',
  'RESOURCE-001': 'resource_perm',
  'FINANCE-001': 'finance_perm',
  'SECURITY-001': 'security_perm',
  'INTELLIGENCE-001': 'intelligence_perm',
  'TAX-001': 'tax_perm',
};

export const AgentProfileModal: React.FC<AgentProfileModalProps> = ({ agentId, onClose }) => {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'OVERVIEW' | 'TOOLS_MATRIX' | 'MESSAGES_TASKS' | 'DECISIONS' | 'COSTS_SECURITY'>('OVERVIEW');
  const [whyData, setWhyData] = useState<any | null>(null);

  useEffect(() => {
    if (!agentId) return;
    setLoading(true);
    setWhyData(null);
    apiFetch(`/api/agents/${agentId}`)
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, [agentId]);

  const askWhy = async (traceId: string) => {
    const res = await apiFetch(`/api/decisions/${traceId}/why`);
    setWhyData(res);
  };

  if (!agentId) return null;

  const ag: Agent | undefined = data?.agent;
  const budgetUsedPct = ag?.budget_limit_usd
    ? Math.min(100, Math.round(((ag.operating_cost_usd || 0) / ag.budget_limit_usd) * 100))
    : 5;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-xs">
      <div className="autoget-card rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header + Live Status Indicator */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/15 border border-purple-500/35">
              <Bot className="w-5 h-5 text-purple-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  {ag?.id || agentId}
                </span>
                <h2 className="text-lg font-bold text-white">{ag?.name || 'Loading Specialist...'}</h2>
                {ag && (
                  <span className="flex items-center gap-1.5 text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    {ag.status}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">{ag?.role}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 15-Section Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 px-6 py-2.5 bg-[#070b16] border-b border-slate-800 text-xs font-medium">
          {[
            { k: 'OVERVIEW', label: '1–3 & 13. Overview, Mission, Tasks & KPIs' },
            { k: 'TOOLS_MATRIX', label: '4–5. Dedicated Tools & Permission Matrix' },
            { k: 'MESSAGES_TASKS', label: '6–8. Timeline, Messages In & Out' },
            { k: 'DECISIONS', label: '9–10. Decisions & "Why did you do this?"' },
            { k: 'COSTS_SECURITY', label: '11–12 & 14–15. Tokens, Budget, Errors & Security' },
          ].map((t) => (
            <button
              key={t.k}
              onClick={() => setTab(t.k as any)}
              className={`px-3 py-1.5 rounded-xl transition ${
                tab === t.k
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 font-semibold'
                  : 'text-slate-400 hover:text-white bg-slate-900/60 border border-transparent'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading || !data || !ag ? (
          <div className="p-12 text-center text-xs font-mono text-slate-400">Loading 15-section agent audit profile...</div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {tab === 'OVERVIEW' && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                    <div className="text-[10px] font-mono uppercase text-purple-300 mb-1">1 & 2. Overview & Mission</div>
                    <p className="text-xs text-slate-200 leading-relaxed">{ag.mission}</p>
                    {ag.niche_domain && (
                      <div className="mt-2 inline-block px-2 py-0.5 rounded bg-purple-500/20 border border-purple-400/30 text-[10px] font-mono text-purple-200">
                        SPECIALIST NICHE: {ag.niche_domain}
                      </div>
                    )}
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                    <div className="text-[10px] font-mono uppercase text-cyan-300 mb-1">13. Agent Performance KPIs</div>
                    <div className="grid grid-cols-2 gap-2 mt-2 text-xs font-mono">
                      {Object.entries(ag.kpis || {}).map(([k, v]) => (
                        <div key={k} className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                          <span className="text-[10px] text-slate-400 block">{k.replace(/_/g, ' ')}</span>
                          <span className="text-emerald-300 font-bold">{String(v)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Responsibilities, Permissions, Restrictions */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                    <div className="font-semibold text-slate-200 mb-2">Core Responsibilities</div>
                    <ul className="space-y-1.5 text-slate-300">
                      {ag.responsibilities.map((r, i) => (
                        <li key={i}>• {r}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                    <div className="font-semibold text-emerald-300 mb-2 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Authorized Authority
                    </div>
                    <ul className="space-y-1.5 text-slate-300">
                      {ag.permissions.map((p, i) => (
                        <li key={i}>✓ {p}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl border border-red-500/25 bg-red-500/5 p-4">
                    <div className="font-semibold text-red-300 mb-2 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" /> Hard Governance Restrictions
                    </div>
                    <ul className="space-y-1.5 text-slate-300">
                      {ag.restrictions.map((r, i) => (
                        <li key={i}>✕ {r}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* 3. Current Tasks */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <div className="text-xs font-bold text-white mb-2">3. Current Live & Delegated Tasks</div>
                  <div className="p-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-xs text-cyan-200 mb-2 font-mono">
                    Active Focus: {ag.current_task}
                  </div>
                  <div className="space-y-1.5">
                    {(data.tasks || []).map((tsk: any) => (
                      <div key={tsk.id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs flex items-center justify-between">
                        <div>
                          <span className="font-mono text-purple-300 font-bold mr-2">{tsk.task_code}</span>
                          <span className="text-white font-medium">{tsk.title}</span>
                          <span className="text-slate-400 ml-2 text-[11px]">({tsk.description})</span>
                        </div>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-900 text-cyan-300">
                          {tsk.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {tab === 'TOOLS_MATRIX' && (
              <>
                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5 mb-2.5">
                    <Wrench className="w-4 h-4 text-cyan-400" /> 4. Dedicated Permission-Checked Tools ({ag.tools.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ag.tools.map((t) => (
                      <span key={t} className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-cyan-300">
                        {t}()
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 overflow-x-auto">
                  <div className="text-xs font-bold text-white mb-2.5">
                    5. Configurable Company Permission Matrix ({ag.id} Highlighted)
                  </div>
                  <table className="w-full text-left text-[11px] font-mono border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="p-2">Action</th>
                        <th className="p-2">Your Role ({ag.id})</th>
                        <th className="p-2">CEO-001</th>
                        <th className="p-2">FINANCE-001</th>
                        <th className="p-2">SECURITY-001</th>
                        <th className="p-2">TAX-001</th>
                        <th className="p-2">Owner Gate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {(data.permission_matrix || []).map((pm: any) => {
                        const myCol = AGENT_PERM_COL[ag.id] || 'ceo_perm';
                        return (
                          <tr key={pm.action_key}>
                            <td className="p-2 font-sans font-medium text-white">{pm.action_label}</td>
                            <td className="p-2 font-bold text-cyan-300 bg-cyan-500/10">{pm[myCol]}</td>
                            <td className="p-2 text-slate-300">{pm.ceo_perm}</td>
                            <td className="p-2 text-slate-300">{pm.finance_perm}</td>
                            <td className="p-2 text-slate-300">{pm.security_perm}</td>
                            <td className="p-2 text-slate-300">{pm.tax_perm}</td>
                            <td className="p-2 text-amber-300">{pm.owner_required ? 'MANDATORY' : 'Policy'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {tab === 'MESSAGES_TASKS' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                    <div className="text-xs font-bold text-white mb-2">7. Messages Received ({data.messages_received?.length || 0})</div>
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {(data.messages_received || []).map((m: any) => (
                        <div key={m.id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                          <div className="flex justify-between font-mono text-[10px] text-cyan-300">
                            <span>{m.message_id} • From {m.sender}</span>
                            <span>{m.message_type} [{m.status}]</span>
                          </div>
                          <div className="font-semibold text-white mt-0.5">{m.subject}</div>
                          <div className="text-[11px] text-slate-400">{m.content}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                    <div className="text-xs font-bold text-white mb-2">8. Messages Sent ({data.messages_sent?.length || 0})</div>
                    <div className="space-y-2 max-h-56 overflow-y-auto">
                      {(data.messages_sent || []).map((m: any) => (
                        <div key={m.id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs">
                          <div className="flex justify-between font-mono text-[10px] text-purple-300">
                            <span>{m.message_id} • To {m.recipient}</span>
                            <span>{m.message_type} [{m.status}]</span>
                          </div>
                          <div className="font-semibold text-white mt-0.5">{m.subject}</div>
                          <div className="text-[11px] text-slate-400">{m.content}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                  <div className="text-xs font-bold text-white mb-2">6. Chronological Action Audit Timeline</div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {(data.activity_timeline || []).map((act: any) => (
                      <div key={act.id} className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-xs flex flex-wrap justify-between gap-2">
                        <div>
                          <span className="font-mono text-cyan-300 mr-2">{act.action_id}</span>
                          <span className="font-mono font-semibold text-white">{act.action}</span>
                          <span className="text-slate-400 ml-2">{act.reason}</span>
                        </div>
                        <span className="font-mono text-[10px] text-emerald-300">{act.permission_check} → {act.outcome}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'DECISIONS' && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3 text-xs font-mono">
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                    <span className="text-slate-400 block">10. Successful / Mediated</span>
                    <span className="text-lg font-bold text-emerald-300">
                      {data.success_failure_summary?.success_count ?? 0}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
                    <span className="text-slate-400 block">Blocked Threats / Escalated</span>
                    <span className="text-lg font-bold text-amber-300">
                      {data.success_failure_summary?.blocked_or_escalated_count ?? 0}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                    <span className="text-slate-400 block">Pass Reliability</span>
                    <span className="text-lg font-bold text-cyan-300">{ag.success_rate}%</span>
                  </div>
                </div>

                {whyData && (
                  <div className="p-4 rounded-2xl border-2 border-purple-400/60 bg-purple-950/25 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-purple-300">
                        STRUCTURED EXPLANATION — {whyData.trace_code} ({whyData.action_type})
                      </span>
                      <button onClick={() => setWhyData(null)} className="text-slate-400 hover:text-white">
                        Close
                      </button>
                    </div>
                    <div className="text-white font-semibold">{whyData.why_summary}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                      <div className="p-2 rounded bg-slate-950 border border-slate-800">
                        <span className="text-cyan-300 font-mono block">Evidence & Source Trust:</span>
                        {whyData.evidence_observed?.input} ({whyData.evidence_observed?.source_trust_level})
                      </div>
                      <div className="p-2 rounded bg-slate-950 border border-slate-800">
                        <span className="text-purple-300 font-mono block">Governing Policy & Tools:</span>
                        {whyData.governing_policy} • [{(whyData.authorized_tools_invoked || []).join(', ')}]
                      </div>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">{whyData.disclosure_note}</div>
                  </div>
                )}

                <div className="space-y-2.5">
                  {(data.decisions || []).map((d: DecisionTrace) => (
                    <div key={d.id} className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-cyan-300 font-bold">
                          {d.trace_code} • Day {d.sim_day} • {d.action_type}
                        </span>
                        <button
                          onClick={() => askWhy(d.id)}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/40 text-purple-200 font-semibold text-[11px]"
                        >
                          <HelpCircle className="w-3.5 h-3.5" /> Why did you do this?
                        </button>
                      </div>
                      <div className="font-bold text-white mt-1">{d.decision_made}</div>
                      <p className="text-slate-300 mt-0.5">{d.reason}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'COSTS_SECURITY' && (
              <div className="space-y-4 text-xs">
                <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                  <div className="font-bold text-white mb-2 flex items-center gap-1.5">
                    <Cpu className="w-4 h-4 text-cyan-400" /> 11 & 12. Token Metering & Per-Agent Cost Budget Control
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mb-3">
                    Engine: <span className="text-cyan-300">{ag.model_name || 'Deterministic-SimEngine-v2 (Offline)'}</span> (Simulated operating cost labeled separately)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 font-mono">
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                      <span className="text-[10px] text-slate-500 block">Invocations / Tools</span>
                      <span className="text-white font-bold">{ag.invocations_count ?? ag.decisions_count} / {ag.tool_calls_count ?? ag.decisions_count}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                      <span className="text-[10px] text-slate-500 block">Input Tokens</span>
                      <span className="text-slate-200">{(ag.input_tokens ?? Math.round(ag.tokens_used * 0.68)).toLocaleString()}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                      <span className="text-[10px] text-slate-500 block">Output Tokens</span>
                      <span className="text-slate-200">{(ag.output_tokens ?? Math.round(ag.tokens_used * 0.32)).toLocaleString()}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                      <span className="text-[10px] text-slate-500 block">Retry Cost</span>
                      <span className="text-amber-300">{fmtUsd(ag.retry_cost_usd ?? 0, 4)}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800">
                      <span className="text-[10px] text-slate-500 block">Spent / Budget</span>
                      <span className="text-cyan-300 font-bold">{fmtUsd(ag.operating_cost_usd)} / {fmtUsd(ag.budget_limit_usd ?? 300, 0)}</span>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full mt-3 overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-cyan-400 to-purple-500" style={{ width: `${budgetUsedPct}%` }} />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                    <div className="font-bold text-white mb-2">14. Error & Blocked Call Logs</div>
                    {(data.detected_errors || []).length === 0 ? (
                      <p className="text-emerald-400">Zero unhandled errors or unauthorized bypasses.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {data.detected_errors.map((e: any) => (
                          <div key={e.id} className="p-2 rounded bg-red-500/10 border border-red-500/30">
                            <div className="font-mono text-[10px] text-red-300">{e.action} → {e.outcome}</div>
                            <div className="text-slate-300">{e.reason}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                    <div className="font-bold text-white mb-2">15. Security Incidents Monitored</div>
                    <div className="space-y-1.5">
                      {(data.security_events || []).map((inc: any) => (
                        <div key={inc.id} className="p-2 rounded bg-slate-950 border border-slate-800">
                          <div className="flex justify-between font-mono text-[10px] text-amber-300">
                            <span>{inc.incident_code} • {inc.threat_category}</span>
                            <span>Risk {inc.risk_score} ({inc.confidence_pct}% conf)</span>
                          </div>
                          <div className="text-slate-300 mt-0.5">{inc.recommended_containment}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
