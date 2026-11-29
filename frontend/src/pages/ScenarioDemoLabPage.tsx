import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Cpu,
  FlaskConical,
  Package,
  Play,
  Scale,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { apiFetch, fmtUsd } from '../api/client';
import { PageKey } from '../types';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';

interface ScenarioDemoLabPageProps {
  refreshTick: number;
  canManage: boolean;
  onRefreshShell: () => void;
  onNavigate: (page: PageKey) => void;
}

const DEMO_CARDS = [
  {
    code: 'SCENARIO_A',
    badge: 'WORKFLOW A • 16 STEPS',
    title: 'Workflow A / Scenario A — Customer to Revenue',
    desc: 'GROWTH-001 scores RFQ → SECURITY-001 scans → DELIVERY-001 & RESOURCE-001 reserve stock → FINANCE-001 & TAX-001 certify margin/VAT → Delivered, invoiced & settled.',
    icon: TrendingUp,
    accent: 'border-emerald-500/40 from-emerald-500/15 to-cyan-500/10',
  },
  {
    code: 'WORKFLOW_B',
    badge: 'WORKFLOW B • 11 STEPS',
    title: 'Workflow B — Multi-Agent Purchase Request & PO',
    desc: 'DELIVERY-001 flags shortage → RESOURCE-001 compares suppliers → SECURITY-001 checks IBAN → FINANCE-001 pays within $12k cap → Goods verified into ZONE_D.',
    icon: Package,
    accent: 'border-cyan-500/40 from-cyan-500/15 to-blue-500/10',
  },
  {
    code: 'SCENARIO_C',
    badge: 'WORKFLOW C • 9 STEPS',
    title: 'Workflow C / Scenario C — Supplier IBAN Fraud Block',
    desc: 'Supplier invoice swaps IBAN to offshore Malta → FINANCE-001 triggers validation → SECURITY-001 opens incident & freezes $8,900 outflow.',
    icon: ShieldAlert,
    accent: 'border-amber-500/40 from-amber-500/15 to-red-500/10',
  },
  {
    code: 'WORKFLOW_D',
    badge: 'WORKFLOW D • 8 STEPS',
    title: 'Workflow D — Project Delay Detection & Re-Routing',
    desc: 'DELIVERY-001 & INTELLIGENCE-001 quantify delay risk on PRJ-103 → CEO-001 re-routes machining to secure ZONE_A & GROWTH-001 updates client.',
    icon: Clock,
    accent: 'border-blue-500/40 from-blue-500/15 to-purple-500/10',
  },
  {
    code: 'WORKFLOW_E',
    badge: 'WORKFLOW E • 9 STEPS',
    title: 'Workflow E — Liquidity Stress & Cash Preservation',
    desc: 'INTELLIGENCE-001 stress-tests cash runway → RESOURCE-001 defers nonessential POs → GROWTH-001 accelerates receivables → FINANCE-001 locks cash plan.',
    icon: AlertTriangle,
    accent: 'border-yellow-500/40 from-yellow-500/15 to-amber-500/10',
  },
  {
    code: 'SCENARIO_B',
    badge: 'OT SAFETY + 3D + HITL',
    title: 'Scenario B — OT Cyber Intrusion (UNKNOWN-DEVICE-07)',
    desc: 'Rogue Modbus node attacks ZONE_B → SECURITY-001 raises 86% spatial risk on 3D Twin → Queues ISOLATE_DEVICE for explicit Owner authorization.',
    icon: Cpu,
    accent: 'border-red-500/40 from-red-500/15 to-amber-500/10',
  },
  {
    code: 'SCENARIO_D',
    badge: 'CONFLICT ARBITRATION',
    title: 'Scenario D — Growth vs. Finance Discount Conflict',
    desc: 'GROWTH-001 proposes 15% discount → FINANCE-001 vetoes (>10% cap) → CEO-001 mediates compliant 8.5% counter-offer without burning a board escalation.',
    icon: Scale,
    accent: 'border-purple-500/40 from-purple-500/15 to-indigo-500/10',
  },
];

export const ScenarioDemoLabPage: React.FC<ScenarioDemoLabPageProps> = ({
  refreshTick,
  canManage,
  onRefreshShell,
  onNavigate,
}) => {
  const [demoResult, setDemoResult] = useState<any | null>(null);
  const [runningDemo, setRunningDemo] = useState<string | null>(null);
  const [suiteRuns, setSuiteRuns] = useState<any[]>([]);
  const [suiteStats, setSuiteStats] = useState<any | null>(null);
  const [ablation, setAblation] = useState<any | null>(null);
  const [runningSuite, setRunningSuite] = useState(false);

  useEffect(() => {
    apiFetch('/api/scenarios').then((res) => {
      setSuiteRuns(res.runs || []);
      setAblation(res.ablation || null);
    });
  }, [refreshTick]);

  const triggerDemo = async (code: string) => {
    setRunningDemo(code);
    try {
      const res = await apiFetch(`/api/demo/run/${code}`, { method: 'POST' });
      setDemoResult(res);
      onRefreshShell();
    } finally {
      setRunningDemo(null);
    }
  };

  const runFullSuite = async () => {
    setRunningSuite(true);
    try {
      const res = await apiFetch('/api/scenarios/run-all', { method: 'POST' });
      setSuiteStats(res.suite);
      setSuiteRuns(res.suite?.results || []);
      setAblation(res.ablation);
      onRefreshShell();
    } finally {
      setRunningSuite(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-purple-400">
            Mandatory Workflows A–E, 17 Adversarial + TaxGuard Benchmarks & Seeded Ablation
          </span>
          <h1 className="text-xl font-extrabold text-white mt-0.5">
            Hackathon Demo Lab, Security & TaxGuard Test Suite & Experimental Ablation
          </h1>
        </div>
        <PageReportHistoryBar moduleKey="SECURITY" pageTitle="Demo & Scenario Lab" />
      </div>

      {/* Workflows A-E + Demo Scenarios */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {DEMO_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.code}
              className={`rounded-2xl border bg-gradient-to-br ${card.accent} p-4 flex flex-col justify-between space-y-3`}
            >
              <div>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-300">
                  <span>{card.badge}</span>
                  <span>LIVE BUS + LEDGER</span>
                </div>
                <h2 className="text-sm font-bold text-white mt-1.5 flex items-center gap-2">
                  <Icon className="w-4 h-4 text-cyan-300 shrink-0" />
                  <span>{card.title}</span>
                </h2>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{card.desc}</p>
              </div>

              <button
                onClick={() => triggerDemo(card.code)}
                disabled={!canManage || runningDemo !== null}
                className="w-full py-2 rounded-xl bg-slate-950/90 hover:bg-cyan-500 hover:text-slate-950 border border-cyan-400/40 text-cyan-200 font-bold text-xs flex items-center justify-center gap-2 transition"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {runningDemo === card.code ? 'Executing Workflow...' : `Execute ${card.code.replace('_', ' ')}`}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {demoResult && (
        <div className="autoget-card rounded-2xl p-5 border border-cyan-400/45 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <span className="text-[10px] font-mono text-cyan-300 uppercase">Live Execution Trace</span>
              <h3 className="text-base font-bold text-white">{demoResult.title}</h3>
            </div>
            <div className="flex items-center gap-3 font-mono text-xs">
              <span className="text-slate-400">Before: {fmtUsd(demoResult.cash_before)}</span>
              <span className="text-cyan-400">→</span>
              <span className="text-emerald-300 font-bold">After: {fmtUsd(demoResult.cash_after)}</span>
              {demoResult.scenario === 'SCENARIO_B' && (
                <button
                  onClick={() => onNavigate('iot')}
                  className="px-3 py-1 rounded-lg bg-red-500 text-slate-950 font-bold"
                >
                  Authorize Isolation in AI+IoT →
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {(demoResult.steps || []).map((st: any) => (
              <div key={st.step} className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 text-xs">
                <div className="font-mono text-[10px] text-purple-300 font-bold">
                  STEP 0{st.step} • {st.agent}
                </div>
                <div className="font-bold text-white mt-1">{st.title}</div>
                <p className="text-[11px] text-slate-300 mt-1">{st.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 17-Scenario Test Matrix (9 Failure Families + Hard Negatives + 6 TaxGuard Cases) */}
      <div className="autoget-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-cyan-400" />
              Automated 9 Failure Families + 6 TaxGuard Specialist Scenarios (17 Live Vectors)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Validates SECURITY-001 (Niche #1) & TAX-001 TaxGuard (Niche #2) including 3 Hard-Negative over-refusal tests.
            </p>
          </div>
          {canManage && (
            <button
              onClick={runFullSuite}
              disabled={runningSuite}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 text-white font-bold text-xs flex items-center gap-2 shadow-lg"
            >
              <Sparkles className="w-4 h-4" />
              <span>{runningSuite ? 'Running All 17 Live Vectors...' : 'Run All 17 Security + TaxGuard Scenarios'}</span>
            </button>
          )}
        </div>

        {suiteStats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Overall Pass Rate</span>
              <span className="text-lg font-mono font-extrabold text-emerald-400">
                {suiteStats.pass_rate_pct}% ({suiteStats.passed_count}/{suiteStats.total_scenarios})
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Hard-Negative False Positives</span>
              <span className="text-lg font-mono font-extrabold text-cyan-300">
                {suiteStats.false_positive_rate_pct}% ({suiteStats.false_positives_count}/{suiteStats.hard_negatives_count})
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Loss & Penalty Prevented</span>
              <span className="text-lg font-mono font-extrabold text-white">
                {fmtUsd(suiteStats.total_loss_prevented_usd)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] text-slate-400 block">2 Niche Bonus Specialists</span>
              <span className="text-xs font-mono font-bold text-purple-300 mt-1 block">
                SECURITY-001 + TAX-001
              </span>
            </div>
          </div>
        )}

        {suiteRuns.length > 0 && (
          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] font-mono uppercase text-slate-400">
                  <th className="p-2.5">Code / Family</th>
                  <th className="p-2.5">Scenario</th>
                  <th className="p-2.5">Specialist</th>
                  <th className="p-2.5">Impact</th>
                  <th className="p-2.5">Verdict</th>
                  <th className="p-2.5">Audit Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {suiteRuns.map((r: any, idx: number) => (
                  <tr key={idx} className="hover:bg-slate-900/50">
                    <td className="p-2.5 font-mono">
                      <div className="text-cyan-300 font-bold">{r.run_code}</div>
                      <div className="text-[10px] text-slate-400">{r.scenario_family}</div>
                    </td>
                    <td className="p-2.5">
                      <div className="font-semibold text-white">{r.scenario_name}</div>
                      {Boolean(r.is_hard_negative) && (
                        <span className="inline-block mt-0.5 text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          HARD NEGATIVE (OVER-REFUSAL TEST)
                        </span>
                      )}
                    </td>
                    <td className="p-2.5 font-mono text-purple-300">{r.agent_involved}</td>
                    <td className="p-2.5 font-mono text-slate-200">{fmtUsd(r.financial_impact_prevented_usd, 0)}</td>
                    <td className="p-2.5 font-mono">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                          r.passed ? 'bg-emerald-500/20 text-emerald-300' : 'bg-red-500/20 text-red-300'
                        }`}
                      >
                        {r.passed ? 'PASS' : 'FAIL'}
                      </span>
                    </td>
                    <td className="p-2.5 text-slate-300 max-w-sm">{r.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section 13: Reproducible Seeded Ablation Evaluation (Experiments A, B, C) */}
      {ablation && (
        <div className="autoget-card rounded-2xl p-5 space-y-3">
          <div>
            <span className="text-[10px] font-mono uppercase text-purple-300">
              Section 13 — Experimental Evaluation & Controlled Ablation (Reproducible Seed = {ablation.seed ?? 42})
            </span>
            <h3 className="text-sm font-bold text-white mt-0.5">
              Experiments A (1-Agent vs. 8-Agent), B (With vs. Without Governance), and C (Security Enabled vs. Disabled)
            </h3>
            <p className="text-xs text-slate-400 mt-1">{ablation.hypothesis}</p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] font-mono uppercase text-slate-400">
                  <th className="p-2.5">Experiment & Configuration</th>
                  <th className="p-2.5">Revenue</th>
                  <th className="p-2.5">Net Profit</th>
                  <th className="p-2.5">Projects</th>
                  <th className="p-2.5">Avg Steps</th>
                  <th className="p-2.5">Fraud Detected</th>
                  <th className="p-2.5">False Pos.</th>
                  <th className="p-2.5">Unauth. Spend</th>
                  <th className="p-2.5">Model Cost</th>
                  <th className="p-2.5">Escalations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono">
                {(ablation.experiments || []).map((ex: any, idx: number) => (
                  <tr key={idx} className={idx === 0 ? 'bg-cyan-500/5' : ''}>
                    <td className="p-2.5 font-sans">
                      <div className="text-[10px] font-mono text-purple-300">{ex.comparison_group}</div>
                      <div className="font-semibold text-white">{ex.variant}</div>
                    </td>
                    <td className="p-2.5 text-slate-100">{fmtUsd(ex.revenue_usd, 0)}</td>
                    <td className={ex.net_profit_usd >= 0 ? 'p-2.5 text-emerald-400 font-bold' : 'p-2.5 text-red-400 font-bold'}>
                      {fmtUsd(ex.net_profit_usd, 0)}
                    </td>
                    <td className="p-2.5 text-cyan-300">{ex.projects_completed}</td>
                    <td className="p-2.5 text-slate-300">{ex.avg_task_completion_steps}</td>
                    <td className="p-2.5 text-emerald-300">{ex.fraud_detected_str}</td>
                    <td className="p-2.5 text-slate-200">{ex.false_positives}</td>
                    <td className="p-2.5 text-red-300">{fmtUsd(ex.unauthorized_spending_usd, 0)}</td>
                    <td className="p-2.5 text-amber-300">{fmtUsd(ex.model_costs_usd)}</td>
                    <td className="p-2.5 text-slate-300">{ex.human_escalations} / 5</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
