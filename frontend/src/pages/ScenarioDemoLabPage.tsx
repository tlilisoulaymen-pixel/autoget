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
    badge: 'Workflow A · 16 steps',
    title: 'Customer to revenue',
    desc: 'A request is scored, checked, built, taxed, invoiced and paid.',
    icon: TrendingUp,
    accent: 'border-emerald-500/40 from-emerald-500/15 to-cyan-500/10',
  },
  {
    code: 'WORKFLOW_B',
    badge: 'Workflow B · 11 steps',
    title: 'Purchase order',
    desc: 'A shortage triggers supplier comparison, an IBAN check and payment under the $12k cap.',
    icon: Package,
    accent: 'border-cyan-500/40 from-cyan-500/15 to-amber-500/10',
  },
  {
    code: 'SCENARIO_C',
    badge: 'Workflow C · 9 steps',
    title: 'Supplier IBAN fraud',
    desc: 'An invoice switches to an offshore IBAN. The payment of $8,900 is frozen.',
    icon: ShieldAlert,
    accent: 'border-amber-500/40 from-amber-500/15 to-red-500/10',
  },
  {
    code: 'WORKFLOW_D',
    badge: 'Workflow D · 8 steps',
    title: 'Project delay',
    desc: 'A delay on PRJ-103 is detected, work is moved to zone A and the client is told.',
    icon: Clock,
    accent: 'border-blue-500/40 from-amber-500/15 to-purple-500/10',
  },
  {
    code: 'WORKFLOW_E',
    badge: 'Workflow E · 9 steps',
    title: 'Cash stress',
    desc: 'Runway is stress-tested: purchases are deferred and receivables chased.',
    icon: AlertTriangle,
    accent: 'border-yellow-500/40 from-yellow-500/15 to-amber-500/10',
  },
  {
    code: 'SCENARIO_B',
    badge: 'Scenario B · owner approval',
    title: 'Factory intrusion',
    desc: 'A rogue device attacks zone B. Isolating it waits for your approval.',
    icon: Cpu,
    accent: 'border-red-500/40 from-red-500/15 to-amber-500/10',
  },
  {
    code: 'SCENARIO_D',
    badge: 'Scenario D · arbitration',
    title: 'Discount conflict',
    desc: 'Growth wants 15%, Finance caps at 10%. The CEO settles on 8.5% without escalating.',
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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[22px] font-semibold leading-tight text-white">Scenario lab</h1>
          </div>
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
              className="autoget-card autoget-card-hover rounded-2xl p-4 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="text-[11px] font-mono text-slate-400">{card.badge}</div>
                <h2 className="text-sm font-semibold text-white mt-1.5 flex items-center gap-2">
                  <Icon className="size-4 text-cyan-400 shrink-0" />
                  <span>{card.title}</span>
                </h2>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{card.desc}</p>
              </div>

              <button
                onClick={() => triggerDemo(card.code)}
                disabled={!canManage || runningDemo !== null}
                className="w-full inline-flex h-9 items-center justify-center gap-2 rounded-[10px] border border-slate-700 bg-slate-900 text-[13px] font-semibold text-slate-100 transition-colors hover:border-cyan-500 hover:bg-cyan-500 hover:text-[#141414] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {runningDemo === card.code ? 'Running…' : 'Run'}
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
                  className="inline-flex h-8 items-center rounded-[10px] bg-amber-400 px-3 text-xs font-semibold text-[#1A1408] hover:bg-amber-300"
                >
                  Approve isolation in IoT command →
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
              Attack and tax test suite · 17 tests
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Checks the Guardian and TaxGuard agents, including 3 tests that must not be blocked.
            </p>
          </div>
          {canManage && (
            <button
              onClick={runFullSuite}
              disabled={runningSuite}
              className="inline-flex h-9 px-4 rounded-[10px] bg-cyan-500 hover:bg-cyan-400 text-[#141414] font-semibold text-[13px] transition-colors items-center gap-2 shadow-lg"
            >
              <Sparkles className="w-4 h-4" />
              <span>{runningSuite ? 'Running 17 tests…' : 'Run all 17 tests'}</span>
            </button>
          )}
        </div>

        {suiteStats && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Overall Pass Rate</span>
              <span className="text-lg font-mono font-semibold text-emerald-400">
                {suiteStats.pass_rate_pct}% ({suiteStats.passed_count}/{suiteStats.total_scenarios})
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Wrongly blocked</span>
              <span className="text-lg font-mono font-semibold text-cyan-300">
                {suiteStats.false_positive_rate_pct}% ({suiteStats.false_positives_count}/{suiteStats.hard_negatives_count})
              </span>
            </div>
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Loss & Penalty Prevented</span>
              <span className="text-lg font-mono font-semibold text-white">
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
                        <span className="inline-block mt-0.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          MUST PASS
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
            <h3 className="text-sm font-semibold text-white mt-0.5">
              A: 1 agent vs. 8 · B: with vs. without governance · C: security on vs. off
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
