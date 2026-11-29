import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Scale, Sliders, XCircle } from 'lucide-react';
import { apiFetch, fmtUsd } from '../api/client';
import { ApprovalRequest } from '../types';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';

interface GovernancePageProps {
  refreshTick: number;
  canManage: boolean;
  onRefreshShell: () => void;
}

export const GovernancePage: React.FC<GovernancePageProps> = ({
  refreshTick,
  canManage,
  onRefreshShell,
}) => {
  const [budget, setBudget] = useState<{ used: number; limit: number; remaining: number }>({
    used: 1,
    limit: 5,
    remaining: 4,
  });
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [policies, setPolicies] = useState<any[]>([]);
  const [permMatrix, setPermMatrix] = useState<any[]>([]);
  const [commentMap, setCommentMap] = useState<Record<string, string>>({});
  const [policyEdits, setPolicyEdits] = useState<Record<string, any>>({});
  const [msg, setMsg] = useState('');

  const load = () => {
    apiFetch('/api/governance').then((res) => {
      setBudget(res.escalation_budget);
      setApprovals(res.approvals || []);
      setPolicies(res.policies || []);
      setPermMatrix(res.permission_matrix || []);
      const initEdits: Record<string, any> = {};
      (res.policies || []).forEach((p: any) => {
        initEdits[p.policy_key] = p.value;
      });
      setPolicyEdits(initEdits);
    });
  };

  useEffect(() => {
    load();
  }, [refreshTick]);

  const handleDecision = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setMsg('');
    const res = await apiFetch(`/api/governance/approvals/${id}/decide`, {
      method: 'POST',
      body: JSON.stringify({
        decision,
        comment: commentMap[id] || `Owner board ${decision.toLowerCase()} action.`,
      }),
    });
    setMsg(
      `Recorded signed Owner decision (${decision}) • Signature sha256:${res.signature_hash?.slice(0, 14)}…`
    );
    load();
    onRefreshShell();
  };

  const savePolicy = async (key: string) => {
    setMsg('');
    await apiFetch(`/api/governance/policies/${key}`, {
      method: 'PATCH',
      body: JSON.stringify({ value: policyEdits[key] }),
    });
    setMsg(`Updated written company policy ${key} in governance handbook.`);
    load();
    onRefreshShell();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-cyan-400">
            Human-in-the-Loop Board Charter, Permission Matrix & Policy Engine
          </span>
          <h1 className="text-xl font-extrabold text-white mt-0.5">
            Board Governance, Escalations & 8-Agent Authority Matrix
          </h1>
        </div>
        <PageReportHistoryBar moduleKey="GOVERNANCE" pageTitle="Board Governance" />
      </div>

      {msg && (
        <div className="p-3 rounded-xl border border-emerald-400/40 bg-emerald-500/10 text-xs font-mono text-emerald-200">
          {msg}
        </div>
      )}

      {/* 5 Escalations / Month Rule Gauge */}
      <div className="autoget-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <Scale className="w-4 h-4 text-cyan-400" />
            <span>Monthly Human Board Escalation Budget ({budget.used} / {budget.limit} Used)</span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Humans may only approve/deny escalations or amend written policies (never execute operational work directly), budgeted at 5 escalations per simulated month.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {Array.from({ length: budget.limit }).map((_, i) => (
            <div
              key={i}
              className={`w-9 h-9 rounded-xl flex items-center justify-center font-mono text-xs font-bold border ${
                i < budget.used
                  ? budget.used >= budget.limit
                    ? 'bg-red-500/25 border-red-400 text-red-200'
                    : 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900 border-slate-800 text-slate-500'
              }`}
            >
              {i + 1}
            </div>
          ))}
        </div>
      </div>

      {/* Approval Queue */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-white">Owner Approval Queue & Signed Decision Record</h2>
        {approvals.map((ap) => (
          <div
            key={ap.id}
            className={`autoget-card rounded-2xl p-5 border ${
              ap.status === 'PENDING' ? 'border-amber-500/50' : 'border-slate-800'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="font-bold text-cyan-300">
                {ap.request_code} • Day {ap.sim_day} • Requested by {ap.requesting_agent_id}
              </span>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-300">
                  Impact: {fmtUsd(ap.financial_impact_usd)}
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-bold ${
                    ap.status === 'PENDING'
                      ? 'bg-amber-500/20 text-amber-300'
                      : ap.status === 'APPROVED'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-red-500/20 text-red-300'
                  }`}
                >
                  {ap.status}
                </span>
              </div>
            </div>

            <h3 className="text-base font-bold text-white mt-2">{ap.proposed_action}</h3>
            <p className="text-xs text-slate-300 mt-1">{ap.reason}</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="font-mono text-[10px] uppercase text-slate-400 mb-1">Supporting Evidence</div>
                <ul className="space-y-1 text-slate-300">
                  {(ap.evidence || []).map((ev, idx) => (
                    <li key={idx}>• {ev}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                <div className="font-mono text-[10px] uppercase text-purple-300 mb-1">
                  Recommended Decision ({ap.risk_level} RISK)
                </div>
                <p className="text-slate-200">{ap.recommended_decision}</p>
                {ap.signature_hash && (
                  <div className="mt-2 font-mono text-[10px] text-emerald-400">
                    Signed by {ap.decided_by} • sha256:{ap.signature_hash}
                  </div>
                )}
              </div>
            </div>

            {ap.status === 'PENDING' && canManage && (
              <div className="flex flex-wrap items-center gap-2.5 mt-4 pt-3 border-t border-slate-800">
                <input
                  type="text"
                  value={commentMap[ap.id] || ''}
                  onChange={(e) => setCommentMap({ ...commentMap, [ap.id]: e.target.value })}
                  placeholder="Optional board directive note..."
                  className="flex-1 min-w-[220px] rounded-xl bg-slate-900 border border-slate-800 px-3 py-2 text-xs text-white"
                />
                <button
                  onClick={() => handleDecision(ap.id, 'APPROVED')}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs"
                >
                  <CheckCircle2 className="w-4 h-4" /> Approve
                </button>
                <button
                  onClick={() => handleDecision(ap.id, 'REJECTED')}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-200 font-bold text-xs"
                >
                  <XCircle className="w-4 h-4" /> Reject
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Section 11: 8-Agent Role & Action Permission Matrix */}
      <div className="autoget-card rounded-2xl p-5 overflow-x-auto space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Lock className="w-4 h-4 text-cyan-400" />
          <span>8-Agent Role-Based & Tool-Based Permission Matrix (Database Enforced)</span>
        </div>
        <table className="w-full text-left text-xs font-mono border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-[10px] uppercase text-slate-400">
              <th className="p-2.5">Action</th>
              <th className="p-2.5">CEO-001</th>
              <th className="p-2.5">GROWTH-001</th>
              <th className="p-2.5">DELIVERY-001</th>
              <th className="p-2.5">RESOURCE-001</th>
              <th className="p-2.5">FINANCE-001</th>
              <th className="p-2.5">SECURITY-001</th>
              <th className="p-2.5">INTEL-001</th>
              <th className="p-2.5">TAX-001</th>
              <th className="p-2.5">Owner Gate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {permMatrix.map((pm) => (
              <tr key={pm.action_key} className="hover:bg-slate-900/50">
                <td className="p-2.5 font-sans font-semibold text-white">{pm.action_label}</td>
                <td className="p-2.5 text-purple-300">{pm.ceo_perm}</td>
                <td className="p-2.5 text-cyan-300">{pm.growth_perm}</td>
                <td className="p-2.5 text-blue-300">{pm.delivery_perm}</td>
                <td className="p-2.5 text-amber-300">{pm.resource_perm}</td>
                <td className="p-2.5 text-emerald-300">{pm.finance_perm}</td>
                <td className="p-2.5 text-red-300">{pm.security_perm}</td>
                <td className="p-2.5 text-yellow-200">{pm.intelligence_perm}</td>
                <td className="p-2.5 text-teal-300">{pm.tax_perm}</td>
                <td className="p-2.5">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] ${
                      pm.owner_required
                        ? 'bg-amber-500/20 text-amber-300 font-bold'
                        : 'bg-slate-900 text-slate-400'
                    }`}
                  >
                    {pm.owner_required ? 'OWNER REQUIRED' : 'Policy'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Written Policy Handbook Editor */}
      <div className="autoget-card rounded-2xl p-5 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-purple-400" /> Written Company Policy Handbook (Live Editable by Owner)
          </h2>
          <p className="text-xs text-slate-400">
            All 8 agents query these database policy values dynamically on every ToolGateway invocation.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {policies.map((pol) => {
            const val = policyEdits[pol.policy_key];
            const isBool = typeof pol.value === 'boolean';
            return (
              <div key={pol.policy_key} className="p-4 rounded-xl bg-slate-900/70 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-cyan-300">{pol.policy_key}</span>
                  <span className="text-slate-400">{pol.category}</span>
                </div>
                <div className="text-xs font-bold text-white">{pol.title}</div>
                <p className="text-[11px] text-slate-400">{pol.description}</p>

                <div className="flex items-center justify-between gap-2 pt-2">
                  {isBool ? (
                    <select
                      disabled={!canManage}
                      value={String(val)}
                      onChange={(e) =>
                        setPolicyEdits({ ...policyEdits, [pol.policy_key]: e.target.value === 'true' })
                      }
                      className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-white"
                    >
                      <option value="true">ENABLED (true)</option>
                      <option value="false">DISABLED (false)</option>
                    </select>
                  ) : (
                    <input
                      type="number"
                      step="0.5"
                      disabled={!canManage}
                      value={val ?? ''}
                      onChange={(e) =>
                        setPolicyEdits({ ...policyEdits, [pol.policy_key]: Number(e.target.value) })
                      }
                      className="w-36 rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-white"
                    />
                  )}
                  {canManage && (
                    <button
                      onClick={() => savePolicy(pol.policy_key)}
                      className="px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/40 text-xs font-semibold text-purple-200"
                    >
                      Save Policy
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
