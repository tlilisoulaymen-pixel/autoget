// Live pipeline for one decision trace: source → agent → gateway → ledger → outcome.
// Views: Pipeline · Isometric · Cutaway (written policies) · Follow one (the trace step by step).
import React, { useEffect, useRef, useState } from 'react';
import { Box, Layers, Play, Workflow } from 'lucide-react';
import type { DecisionTrace } from '../../types';

const C = '#FF7A45', G = '#F2C14E', P = '#FFC700';
type Mode = 'pipeline' | 'iso' | 'cutaway' | 'follow';
export interface LedgerEntry { id: number; action_id: string; entry_hash: string; prev_hash: string; sim_day: number; module: string; actor: string; action: string; entity_id?: string | null; input_references?: string; reason: string; outcome: string; permission_check: string; policy_reference: string; cost_usd: number; created_at: string }
export interface PolicyRow { policy_key: string; title: string; value: any; category: string }

const PATHS = ['M140,172 L190,172', 'M330,172 L380,172', 'M510,172 L560,172', 'M680,172 C695,172 695,92 710,92', 'M680,172 L710,172', 'M680,172 C695,172 695,252 710,252', 'M445,234 L445,290'];
const DOTS: Array<[number, string, number, number, number, number]> = [
  [0, C, 1.05, 0, 6, 1], [0, C, 1.05, 0.35, 4, 0.6], [1, C, 0.9, 0.2, 6, 1], [1, C, 0.9, 0.65, 4, 0.6], [2, G, 1.3, 0.1, 6, 1], [2, G, 1.3, 0.75, 4, 0.55],
  [3, P, 1.3, 0.1, 5, 0.9], [4, P, 1.15, 0.3, 5, 0.9], [5, P, 1.4, 0.5, 5, 0.9], [6, G, 2.4, 0.4, 5, 0.8],
];
const MODES: Array<{ id: Mode; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'pipeline', label: 'Pipeline', Icon: Workflow }, { id: 'iso', label: 'Isometric', Icon: Box }, { id: 'cutaway', label: 'Cutaway', Icon: Layers }, { id: 'follow', label: 'Follow one', Icon: Play },
];
const STATUS_C: Record<string, string> = { SUCCESS: '#4CC38A', NEGOTIATED: C, ESCALATED: G, BLOCKED: '#FF6B8B', FAILED: '#FF6B8B' };

const clip = (s: string | null | undefined, n: number) => (!s ? '—' : s.length > n ? s.slice(0, n - 1) + '…' : s);
// "AML_STRUCTURING_THRESHOLD_USD ($10,000)" → "Aml structuring threshold usd ($10,000)" so it can wrap inside the node.
const humanizePolicy = (s?: string | null) => (s ? s.replace(/_/g, ' ').replace(/\b([A-Z]{2,})\b/g, (w) => (w.length <= 4 ? w : w.charAt(0) + w.slice(1).toLowerCase())) : s);

export const TracePipeline: React.FC<{ trace: DecisionTrace | null; ledger: LedgerEntry[]; policies: PolicyRow[]; pending: number }> = ({ trace, ledger, policies, pending }) => {
  const [mode, setMode] = useState<Mode>('pipeline');
  const [step, setStep] = useState(0);
  const [tick, setTick] = useState(0);
  const fit = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);

  useEffect(() => {
    const el = fit.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setK(Math.min(1, (el.clientWidth - 32) / 850)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 2600);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (mode !== 'follow') return;
    const t = setInterval(() => setStep((s) => (s + 1) % 5), 1800);
    return () => clearInterval(t);
  }, [mode]);

  const iso = mode === 'iso', cut = mode === 'cutaway', fol = mode === 'follow';
  const lift = iso ? 34 : 0, low = iso ? 16 : 0;
  const status = trace?.status || 'SUCCESS';
  const sc = STATUS_C[status] || C;
  const steps = trace ? [
    { title: 'Source', detail: `${trace.information_source} · ${trace.source_trust_level}`, x: 80, c: C },
    { title: `${trace.agent_name}`, detail: `tools: ${(trace.tools_used || []).join(', ') || '—'}`, x: 260, c: C },
    { title: 'Peer consultation', detail: (trace.consulted_agents || []).map((a) => `${a.agent}: ${a.verdict}`).join(' · ') || 'no consultation needed', x: 260, c: C },
    { title: 'Gateway · policy', detail: trace.applicable_policy, x: 445, c: G },
    { title: `Outcome · ${status}`, detail: trace.actual_outcome || trace.decision_made, x: status === 'ESCALATED' ? 445 : 620, c: sc },
  ] : [];
  const s = steps[step % Math.max(1, steps.length)];
  const latest = ledger.length ? ledger[tick % Math.min(ledger.length, 20)] : null;
  const node = 'absolute flex flex-col justify-center gap-1.5 rounded-xl border px-3 text-left transition-[transform,box-shadow,opacity] duration-700';
  const shadow = iso ? '-10px 14px 0 rgba(0,0,0,.55)' : 'none';

  return (
    <section aria-label="Live pipeline" className="autoget-card flex min-w-0 flex-col overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2 font-mono text-[11px] tracking-[0.1em] text-slate-400">
          <span className="ag-pulse size-1.5 rounded-full bg-cyan-400" />DECISION PIPELINE<span className="text-slate-600">· {trace?.trace_code || '—'}</span>
        </div>
        <div role="group" aria-label="View" className="flex flex-wrap gap-0.5 rounded-xl border border-slate-800 bg-slate-950/60 p-1">
          {MODES.map(({ id, label, Icon }) => (
            <button key={id} aria-pressed={mode === id} onClick={() => { setMode(id); setStep(0); }}
              className={'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium ' + (mode === id ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950' : 'text-slate-400 hover:text-white')}>
              <Icon className="size-3.5" />{label}
            </button>
          ))}
        </div>
      </div>

      <div ref={fit} className="overflow-hidden px-4 pb-2 pt-6" style={{ perspective: 1700, height: 340 * k + 32 }}>
        <div className="relative left-1/2 h-[340px] w-[820px] transition-transform duration-[900ms] [transform-style:preserve-3d]"
          style={{ marginLeft: -410, transformOrigin: '50% 0', transform: `scale(${k})` + (iso ? ' rotateX(54deg) rotateZ(-32deg) scale(.78) translateY(-40px)' : '') }}>
          <div aria-hidden="true" className="absolute -inset-3.5 rounded-[18px] border transition-colors duration-[900ms]" style={{ background: iso ? '#12151A' : 'transparent', borderColor: iso ? '#232830' : 'transparent' }} />
          <svg aria-hidden="true" width="820" height="340" viewBox="0 0 820 340" className="absolute left-0 top-0" fill="none" strokeWidth="1.5" strokeDasharray="3 5">
            {PATHS.map((d, i) => <path key={d} d={d} stroke={i < 2 ? 'rgba(255,122,69,.45)' : i === 2 || i === 6 ? 'rgba(242,193,78,.5)' : 'rgba(255,199,0,.5)'} />)}
          </svg>
          {!fol && DOTS.map(([p, c, dur, delay, sz, op], i) => (
            <span key={i} className="ag-travel" style={{ width: sz, height: sz, background: c, opacity: op, offsetPath: `path('${PATHS[p]}')`, animation: `ag-travel ${dur}s linear ${delay}s infinite` } as React.CSSProperties} />
          ))}

          <div className={node} style={{ left: 20, top: 132, width: 120, height: 80, background: '#12151A', borderColor: '#232830', transform: `translateZ(${low}px)`, boxShadow: shadow, opacity: cut ? 0.3 : 1 }}>
            <span className="font-mono text-[10px] tracking-[0.1em] text-slate-400">01 SOURCE</span>
            <span className="text-[12px] font-semibold leading-tight text-slate-100">{clip(trace?.information_source, 34)}</span>
          </div>
          <div className={node} style={{ left: 190, top: 120, width: 140, height: 104, background: '#22180F', borderColor: C, transform: `translateZ(${lift}px)`, boxShadow: shadow, opacity: cut ? 0.3 : 1 }}>
            <span className="font-mono text-[10px] tracking-[0.1em] text-cyan-300">02 AGENT</span>
            <span className="text-[13px] font-semibold leading-tight text-slate-50">{clip(trace?.agent_name?.replace(/^AUTOGET\s+/i, ''), 26)}</span>
            <span className="flex gap-1.5">{[0, 0.4, 0.8].map((d) => <span key={d} className="ag-pulse size-1.5 rounded-full bg-cyan-400" style={{ animationDelay: `${d}s` }} />)}</span>
            <span className="font-mono text-[10px] text-slate-400">{trace?.agent_id}</span>
          </div>
          <div className={node} style={{ left: 380, top: 110, width: 130, height: 124, background: '#1f1606', borderColor: G, transform: `translateZ(${lift}px)`, boxShadow: shadow }}>
            <span className="font-mono text-[10px] tracking-[0.1em] text-amber-300">03 GATEWAY</span>
            <span className="text-[12px] font-semibold leading-tight text-slate-50">{clip(humanizePolicy(trace?.applicable_policy), 40)}</span>
            <span className="font-mono text-[10px] text-slate-400">permission matrix</span>
          </div>
          <div className={node} style={{ left: 560, top: 120, width: 120, height: 104, background: '#1A1508', borderColor: P, transform: `translateZ(${lift}px)`, boxShadow: shadow, opacity: cut ? 0.3 : 1 }}>
            <span className="font-mono text-[10px] tracking-[0.1em] text-purple-300">04 LEDGER</span>
            <span className="font-mono text-[13px] font-medium text-slate-50">SHA-256 chain</span>
            <span className="font-mono text-[10px] text-slate-400">{ledger.length} recent entries</span>
          </div>
          {[[status, 70, sc], [clip(trace?.project_id || 'no project', 12), 150, P], [`$${(trace?.cost_usd ?? 0).toFixed(4)}`, 230, P]].map(([label, y, c]) => (
            <div key={String(y)} className="absolute flex h-11 w-[104px] items-center justify-between rounded-lg border border-slate-800 bg-[#12151A] px-2.5 font-mono text-[11px] text-slate-300 transition-[transform,opacity] duration-700"
              style={{ left: 710, top: y as number, transform: `translateZ(${low}px)`, opacity: cut ? 0.3 : 1 }}>
              {label as string}<span className="size-[7px] rounded-full" style={{ background: c as string }} />
            </div>
          ))}
          <div className="absolute flex h-10 w-[120px] items-center justify-center rounded-lg border border-dashed border-amber-400 font-mono text-[11px] text-amber-300 transition-[transform,opacity] duration-700"
            style={{ left: 385, top: 290, transform: `translateZ(${low}px)`, opacity: cut ? 0.3 : 1 }}>owner · {pending} pending</div>
          {fol && s && (
            <span aria-hidden="true" className="absolute top-[172px] -ml-2.5 -mt-2.5 size-5 rounded-full border-4 bg-[#0B0D10] transition-[left,border-color,box-shadow] duration-[1100ms]"
              style={{ left: s.x, borderColor: s.c, boxShadow: `0 0 0 8px ${s.c}33` }} />
          )}
        </div>
      </div>

      {cut && (
        <div className="mx-4 mb-3.5 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-2">
          {policies.map((p) => (
            <div key={p.policy_key} className="flex flex-col gap-1 rounded-[10px] border border-amber-500/25 bg-amber-500/5 px-3 py-2.5">
              <span className="text-[12px] font-semibold text-slate-100">{p.title}</span>
              <span className="font-mono text-[11px] text-amber-200">{String(p.value)} · {p.category.toLowerCase()}</span>
            </div>
          ))}
        </div>
      )}

      {fol && s && (
        <div className="mx-4 mb-3.5 flex items-center gap-3.5 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-3">
          <span className="size-2.5 flex-none rounded-full" style={{ background: s.c, boxShadow: `0 0 10px ${s.c}` }} />
          <div className="flex min-w-0 flex-auto flex-col gap-0.5"><span className="text-sm font-semibold text-slate-100">{s.title}</span><span className="truncate text-xs text-slate-400">{s.detail}</span></div>
          <div className="h-[3px] flex-[0_1_220px] rounded bg-slate-800"><div className="h-[3px] rounded transition-[width] duration-[1100ms]" style={{ width: `${((step % 5) + 1) * 20}%`, background: s.c }} /></div>
          <span className="font-mono text-[11px] text-slate-400">{(step % 5) + 1} / 5</span>
        </div>
      )}

      <div aria-live="polite" className="flex min-h-12 items-center gap-2.5 border-t border-slate-800 px-4 py-3 font-mono text-[11px] text-slate-400">
        <span className="text-cyan-400">›</span>
        {latest ? (
          <span key={latest.action_id + tick} className="ag-tick truncate">
            day {latest.sim_day} · {latest.actor}: {latest.action} → <span className={latest.permission_check.includes('OK') ? 'text-emerald-400' : 'text-amber-300'}>{latest.outcome}</span> · {latest.reason}
          </span>
        ) : <span>Waiting for the first ledger entry…</span>}
      </div>
    </section>
  );
};
