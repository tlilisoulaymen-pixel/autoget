import React, { useEffect, useState } from 'react';
import { Filter, GitBranch, HelpCircle } from 'lucide-react';
import { apiFetch, fmtUsd } from '../api/client';
import { DecisionTrace } from '../types';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';

interface DecisionExplorerPageProps {
  refreshTick: number;
}

export const DecisionExplorerPage: React.FC<DecisionExplorerPageProps> = ({ refreshTick }) => {
  const [traces, setTraces] = useState<DecisionTrace[]>([]);
  const [selected, setSelected] = useState<DecisionTrace | null>(null);
  const [whyOverlay, setWhyOverlay] = useState<any | null>(null);
  const [agentFilter, setAgentFilter] = useState('ALL');
  const [riskFilter, setRiskFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    const q = new URLSearchParams();
    if (agentFilter !== 'ALL') q.set('agent_id', agentFilter);
    if (riskFilter !== 'ALL') q.set('risk_level', riskFilter);
    if (statusFilter !== 'ALL') q.set('status', statusFilter);
    apiFetch(`/api/decisions?${q.toString()}`).then((res) => {
      const list = res.traces || [];
      setTraces(list);
      if (list.length > 0 && (!selected || !list.find((t: DecisionTrace) => t.id === selected.id))) {
        setSelected(list[0]);
      }
    });
  }, [refreshTick, agentFilter, riskFilter, statusFilter]);

  const loadWhy = async (id: string) => {
    const res = await apiFetch(`/api/decisions/${id}/why`);
    setWhyOverlay(res);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-purple-400">
            Explainable AI Governance & Structured Provenance Audit
          </span>
          <h1 className="text-xl font-extrabold text-white mt-0.5">
            AI Intelligence & Decision Explorer (8-Agent Traceability)
          </h1>
        </div>
        <PageReportHistoryBar moduleKey="DECISION_EXPLORER" pageTitle="AI Decision Explorer" />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 autoget-card rounded-2xl p-3.5">
        <span className="text-xs font-mono text-slate-400 flex items-center gap-1.5 px-2">
          <Filter className="w-3.5 h-3.5 text-cyan-400" /> Filters:
        </span>
        <select
          value={agentFilter}
          onChange={(e) => setAgentFilter(e.target.value)}
          className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-mono text-white"
        >
          <option value="ALL">All 8 Specialized Agents</option>
          <option value="CEO-001">CEO-001 (Master Orchestrator)</option>
          <option value="GROWTH-001">GROWTH-001 (Growth & Sales)</option>
          <option value="DELIVERY-001">DELIVERY-001 (Delivery & Ops)</option>
          <option value="RESOURCE-001">RESOURCE-001 (Procurement & Stock)</option>
          <option value="FINANCE-001">FINANCE-001 (CFO & Accounting)</option>
          <option value="SECURITY-001">SECURITY-001 (Cybersecurity & Fraud)</option>
          <option value="INTELLIGENCE-001">INTELLIGENCE-001 (BI & Forecasting)</option>
          <option value="TAX-001">TAX-001 (TaxGuard VAT Specialist)</option>
        </select>

        <select
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value)}
          className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-mono text-white"
        >
          <option value="ALL">All Risk Levels</option>
          <option value="LOW">LOW</option>
          <option value="MEDIUM">MEDIUM</option>
          <option value="HIGH">HIGH</option>
          <option value="CRITICAL">CRITICAL</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-mono text-white"
        >
          <option value="ALL">All Outcomes</option>
          <option value="SUCCESS">SUCCESS</option>
          <option value="NEGOTIATED">NEGOTIATED</option>
          <option value="BLOCKED">BLOCKED</option>
          <option value="ESCALATED">ESCALATED</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 space-y-2.5 max-h-[760px] overflow-y-auto">
          {traces.map((t) => {
            const active = selected?.id === t.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setSelected(t);
                  setWhyOverlay(null);
                }}
                className={`w-full text-left autoget-card rounded-2xl p-4 transition ${
                  active ? 'border-purple-400 shadow-[0_0_20px_rgba(168,85,247,0.2)]' : 'hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-purple-300 font-bold">
                    {t.trace_code} • {t.agent_id}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold ${
                      t.status === 'BLOCKED'
                        ? 'bg-red-500/20 text-red-300'
                        : t.status === 'ESCALATED'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-300'
                    }`}
                  >
                    {t.status}
                  </span>
                </div>
                <div className="text-xs font-bold text-white mt-1.5">{t.action_type}</div>
                <div className="text-[11px] text-slate-300 mt-1 line-clamp-2">{t.decision_made}</div>
                <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-800/80 font-mono text-[10px] text-slate-400">
                  <span>Day {t.sim_day} • Risk: {t.risk_level}</span>
                  <span className="text-cyan-300">{fmtUsd(t.cost_usd, 4)}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8">
          {selected ? (
            <div className="autoget-card rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <div className="font-mono text-xs text-purple-300">
                    {selected.trace_code} • {selected.agent_id} ({selected.agent_name}) • Day {selected.sim_day}
                  </div>
                  <h2 className="text-lg font-extrabold text-white mt-1">{selected.action_type}</h2>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => loadWhy(selected.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/45 text-xs font-bold text-purple-200"
                  >
                    <HelpCircle className="w-4 h-4" /> Why did you do this?
                  </button>
                  <div className="text-right font-mono text-xs">
                    <div className="text-cyan-300 font-bold">Cost: {fmtUsd(selected.cost_usd, 4)}</div>
                    <div className="text-slate-400 text-[11px]">{selected.tokens_used.toLocaleString()} tok</div>
                  </div>
                </div>
              </div>

              {whyOverlay && (
                <div className="p-4 rounded-xl border border-purple-400/50 bg-purple-950/25 text-xs space-y-1.5">
                  <div className="font-mono font-bold text-purple-300">
                    STRUCTURED AUDIT EXPLANATION ({whyOverlay.trace_code})
                  </div>
                  <p className="text-white font-medium">{whyOverlay.why_summary}</p>
                  <p className="text-[11px] text-slate-400 font-mono">{whyOverlay.disclosure_note}</p>
                </div>
              )}

              <div className="rounded-xl bg-[#050811] border border-slate-800 p-4">
                <div className="text-[10px] font-mono uppercase text-slate-400 mb-3 flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-cyan-400" /> Visual Multi-Agent Consultation & Policy Graph
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <div className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-200">
                    Source: {selected.source_trust_level.split(' ')[0]}
                  </div>
                  <span className="text-cyan-400">→</span>
                  <div className="px-3 py-2 rounded-xl bg-purple-500/20 border border-purple-400/50 text-purple-200 font-bold">
                    Lead: {selected.agent_id}
                  </div>
                  {(selected.consulted_agents || []).map((ca, idx) => (
                    <React.Fragment key={idx}>
                      <span className="text-cyan-400">⇄</span>
                      <div className="px-3 py-2 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-200">
                        {ca.agent}: {ca.verdict}
                      </div>
                    </React.Fragment>
                  ))}
                  <span className="text-emerald-400">→</span>
                  <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold">
                    Ledger: {selected.status}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                  <div className="font-mono text-[10px] text-cyan-300 uppercase">1. Information Received</div>
                  <p className="text-slate-200 mt-1">{selected.input_summary}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                  <div className="font-mono text-[10px] text-cyan-300 uppercase">2 & 3. Source & Trust Level</div>
                  <p className="text-white font-medium mt-1">{selected.information_source}</p>
                  <span className="inline-block mt-1.5 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 font-mono text-[10px] text-amber-300">
                    Trust: {selected.source_trust_level}
                  </span>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                  <div className="font-mono text-[10px] text-purple-300 uppercase">4. Applicable Written Policy</div>
                  <p className="text-slate-200 mt-1 font-mono text-[11px]">{selected.applicable_policy}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                  <div className="font-mono text-[10px] text-purple-300 uppercase">5. Gateway Tools Executed</div>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {(selected.tools_used || []).map((tl) => (
                      <span key={tl} className="px-2 py-0.5 rounded bg-slate-950 border border-slate-700 font-mono text-[10px] text-cyan-300">
                        {tl}()
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                  <div className="font-mono text-[10px] text-cyan-300 uppercase mb-2">6. Agents Consulted</div>
                  {(selected.consulted_agents || []).length === 0 ? (
                    <p className="text-slate-400">Direct specialist check within assigned authority.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {selected.consulted_agents.map((c, idx) => (
                        <div key={idx} className="p-2 rounded-lg bg-slate-950 border border-slate-800">
                          <span className="font-mono font-bold text-purple-300">{c.agent}</span>
                          <span className="font-mono text-emerald-300 ml-2">[{c.verdict}]</span>
                          {c.note && <p className="text-[11px] text-slate-300 mt-0.5">{c.note}</p>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800">
                  <div className="font-mono text-[10px] text-cyan-300 uppercase mb-2">7. Alternatives Considered</div>
                  <div className="space-y-1.5">
                    {(selected.alternatives_considered || []).map((alt, idx) => (
                      <div
                        key={idx}
                        className={`p-2 rounded-lg border ${
                          alt.selected
                            ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                            : 'bg-slate-950 border border-slate-800 text-slate-400'
                        }`}
                      >
                        <div className="font-semibold">
                          {alt.selected ? '✓ Selected: ' : '✕ Rejected: '}
                          {alt.option}
                        </div>
                        {alt.reason && <div className="text-[11px] opacity-85 mt-0.5">{alt.reason}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-gradient-to-r from-cyan-950/35 to-purple-950/30 border border-cyan-500/30 space-y-2 text-xs">
                <div>
                  <span className="font-mono text-[10px] uppercase text-cyan-300 block">8. Decision Made</span>
                  <span className="text-sm font-bold text-white">{selected.decision_made}</span>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase text-purple-300 block">9. Why Decision Was Made</span>
                  <span className="text-slate-200">{selected.reason}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
                  <div>
                    <span className="font-mono text-[10px] uppercase text-slate-400 block">10. Expected Result</span>
                    <span className="text-slate-300">{selected.expected_result}</span>
                  </div>
                  <div>
                    <span className="font-mono text-[10px] uppercase text-emerald-300 block">11. Actual Recorded Outcome</span>
                    <span className="text-emerald-200 font-medium">{selected.actual_outcome}</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="autoget-card rounded-2xl p-8 text-center text-xs text-slate-400">
              No decision traces match the selected filters.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
