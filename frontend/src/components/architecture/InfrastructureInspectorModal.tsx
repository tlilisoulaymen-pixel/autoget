import React from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { fmtUsd } from '../../api/client';
import { PageKey } from '../../types';
import { InfrastructureKey } from './InfrastructureCard';

interface InfrastructureInspectorModalProps {
  activeKey: InfrastructureKey | null;
  infrastructureData: any;
  onClose: () => void;
  onNavigate: (page: PageKey) => void;
}

const META_TITLES: Record<
  InfrastructureKey,
  { title: string; subtitle: string; targetPage: PageKey; targetLabel: string }
> = {
  message_bus: {
    title: 'Message Bus — Inter-Agent Protocol & Dead-Letter Queue',
    subtitle: 'Structured JSON messages (MSG-0001+), acknowledgments, hop limits, and deduplication',
    targetPage: 'decisions',
    targetLabel: 'Open Decision Explorer',
  },
  permission_engine: {
    title: 'Permission Engine — RBAC Matrix & Written Policy Gate',
    subtitle: 'Runtime validation of caller identity, allowed tools, spend thresholds, and provenance trust',
    targetPage: 'governance',
    targetLabel: 'Open Board Governance',
  },
  financial_ledger: {
    title: 'Financial Ledger — Double-Entry Treasury & Provenance',
    subtitle: 'Atomic cash & reserve updates, duplicate-payment prevention, and SHA-256 provenance hashes',
    targetPage: 'payments',
    targetLabel: 'Open Payments & Ledger',
  },
  simulation_engine: {
    title: 'Simulation Engine — 30-Day Synthetic Market & Task Clock',
    subtitle: 'Offline business day progression, delegated agent tasks, and adversarial scenario execution',
    targetPage: 'demo-lab',
    targetLabel: 'Open Demo & Scenario Lab',
  },
  audit_log: {
    title: 'Audit Log — Hash-Chained Action History (ACT-0001+)',
    subtitle: 'Tamper-evident chronological record of every autonomous agent tool call and owner decision',
    targetPage: 'overview',
    targetLabel: 'Open Command Overview',
  },
  human_approval_system: {
    title: 'Human Approval System — Board Escalation Queue (5/Month Budget)',
    subtitle: 'Cryptographically signed owner approvals for sensitive OT actuators and high-value exceptions',
    targetPage: 'governance',
    targetLabel: 'Review Approvals in Governance',
  },
};

export const InfrastructureInspectorModal: React.FC<InfrastructureInspectorModalProps> = ({
  activeKey,
  infrastructureData,
  onClose,
  onNavigate,
}) => {
  if (!activeKey || !infrastructureData) return null;

  const meta = META_TITLES[activeKey];
  const section = infrastructureData[activeKey] || {};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
      <div className="autoget-card rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-800">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-400">
              LEVEL 3 — SHARED INFRASTRUCTURE INSPECTOR
            </span>
            <h3 className="text-base font-bold text-white mt-0.5">{meta.title}</h3>
            <p className="text-xs text-slate-400">{meta.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onClose();
                onNavigate(meta.targetPage);
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-semibold text-cyan-200"
            >
              <span>{meta.targetLabel}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {activeKey === 'message_bus' && (
            <>
              <div className="grid grid-cols-3 gap-3 font-mono">
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Recorded Messages</span>
                  <span className="text-base font-bold text-white">{section.total_messages ?? 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Current-Day Active</span>
                  <span className="text-base font-bold text-cyan-300">{section.active_today ?? 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Dead-Letter Queue</span>
                  <span className="text-base font-bold text-emerald-300">{section.dead_letter_count ?? 0}</span>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] font-mono uppercase text-slate-400">
                      <th className="p-2">ID / Sim Time</th>
                      <th className="p-2">Sender → Receiver</th>
                      <th className="p-2">Type</th>
                      <th className="p-2">Subject</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {(section.messages || []).map((m: any) => (
                      <tr key={m.message_id}>
                        <td className="p-2 font-mono">
                          <div className="text-cyan-300 font-bold">{m.message_id}</div>
                          <div className="text-[10px] text-slate-500">{m.timestamp}</div>
                        </td>
                        <td className="p-2 font-mono text-purple-300">
                          {m.sender} → {m.recipient}
                        </td>
                        <td className="p-2 font-mono text-slate-200">{m.message_type}</td>
                        <td className="p-2 text-slate-200">{m.subject}</td>
                        <td className="p-2 font-mono text-emerald-300">{m.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {activeKey === 'permission_engine' && (
            <>
              <div className="grid grid-cols-3 gap-3 font-mono">
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Verified Allowed Calls</span>
                  <span className="text-base font-bold text-emerald-400">{section.allowed_checks_count ?? 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Blocked / Rejected Calls</span>
                  <span className="text-base font-bold text-red-400">{section.rejected_checks_count ?? 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Active Policy Rules</span>
                  <span className="text-base font-bold text-cyan-300">{(section.policies || []).length}</span>
                </div>
              </div>

              <div className="space-y-2">
                {(section.recent_checks || []).slice(0, 12).map((chk: any) => (
                  <div
                    key={chk.id}
                    className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono text-cyan-300 font-bold mr-2">{chk.actor}</span>
                      <span className="font-mono text-white">{chk.action}</span>
                      <span className="text-slate-400 ml-2">({chk.policy_reference})</span>
                    </div>
                    <span
                      className={`font-mono text-[10px] px-2 py-0.5 rounded ${
                        chk.permission_check.includes('FAILED') || chk.outcome.includes('BLOCK')
                          ? 'bg-red-500/20 text-red-300'
                          : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {chk.permission_check} • {chk.outcome}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeKey === 'financial_ledger' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Available Cash</span>
                  <span className="text-sm font-bold text-cyan-300">
                    {fmtUsd(section.summary?.available_cash)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Reserved Cash</span>
                  <span className="text-sm font-bold text-blue-300">
                    {fmtUsd(section.summary?.reserved_cash)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Total Revenue</span>
                  <span className="text-sm font-bold text-emerald-300">
                    {fmtUsd(section.summary?.total_revenue)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Net Profit</span>
                  <span className="text-sm font-bold text-white">
                    {fmtUsd(section.summary?.net_profit)}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                {(section.transactions || []).map((tx: any) => (
                  <div
                    key={tx.id}
                    className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap justify-between gap-2 font-mono"
                  >
                    <div>
                      <span className="text-cyan-300 font-bold mr-2">{tx.tx_code}</span>
                      <span className="font-sans text-slate-200">{tx.description}</span>
                    </div>
                    <div>
                      <span className={tx.cash_delta_usd >= 0 ? 'text-emerald-400' : 'text-amber-300'}>
                        {tx.cash_delta_usd >= 0 ? '+' : ''}
                        {fmtUsd(tx.cash_delta_usd)}
                      </span>
                      <span className="text-slate-500 ml-2">[{tx.status}]</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeKey === 'simulation_engine' && (
            <>
              <div className="grid grid-cols-3 gap-3 font-mono">
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Simulated Day</span>
                  <span className="text-base font-bold text-cyan-300">
                    Day {section.current_day} / {section.target_days}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Active Queued Tasks</span>
                  <span className="text-base font-bold text-purple-300">
                    {(section.running_tasks || []).length}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Scenarios Executed</span>
                  <span className="text-base font-bold text-emerald-300">{section.scenarios_tested ?? 0}</span>
                </div>
              </div>

              <div className="space-y-2">
                {(section.running_tasks || []).map((t: any) => (
                  <div key={t.id} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                    <div className="flex justify-between font-mono text-[10px] text-purple-300">
                      <span>{t.task_code} • Assigned to {t.assigned_agent_id}</span>
                      <span>Deadline Day {t.deadline_day} • {t.status}</span>
                    </div>
                    <div className="font-semibold text-white mt-0.5">{t.title}</div>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeKey === 'audit_log' && (
            <div className="space-y-2">
              {(section.entries || []).map((en: any) => (
                <div key={en.id} className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                  <div className="flex flex-wrap justify-between font-mono text-[10px] text-cyan-300">
                    <span>
                      {en.action_id} • Day {en.sim_day} • {en.actor} → {en.action}
                    </span>
                    <span className="text-slate-500">sha256:{en.entry_hash?.slice(0, 14)}…</span>
                  </div>
                  <div className="text-slate-200 mt-0.5">{en.reason}</div>
                  <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                    {en.previous_state} → <span className="text-emerald-300">{en.new_state}</span> [{en.outcome}]
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeKey === 'human_approval_system' && (
            <>
              <div className="grid grid-cols-3 gap-3 font-mono">
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Monthly Escalations</span>
                  <span className="text-base font-bold text-amber-300">
                    {section.escalations_used} / {section.escalation_limit}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Pending Owner Action</span>
                  <span className="text-base font-bold text-cyan-300">{section.pending_count ?? 0}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
                  <span className="text-[10px] text-slate-400 block">Authority Rule</span>
                  <span className="text-xs font-bold text-emerald-300">Signed Ledger Gate</span>
                </div>
              </div>

              <div className="space-y-2">
                {(section.approvals || []).map((ap: any) => (
                  <div key={ap.id} className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                    <div className="flex justify-between font-mono text-[10px]">
                      <span className="text-cyan-300 font-bold">
                        {ap.request_code} • From {ap.requesting_agent_id}
                      </span>
                      <span
                        className={
                          ap.status === 'PENDING'
                            ? 'text-amber-300 font-bold'
                            : ap.status === 'APPROVED'
                            ? 'text-emerald-300 font-bold'
                            : 'text-red-300 font-bold'
                        }
                      >
                        {ap.status}
                      </span>
                    </div>
                    <div className="font-semibold text-white mt-0.5">{ap.proposed_action}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{ap.reason}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
