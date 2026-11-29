// AUTOGET · Tracking Center — traceability for every decision: lineage, decision path,
// "why", and the SHA-256 hash-chained audit ledger with an in-browser link check.
// Data: /api/decisions, /api/decisions/{id}/why, /api/history/OVERVIEW, /api/governance, /api/ledger/jsonl.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, BookLock, Bot, Check, Download, FileSearch, Link2, Scale, Search, ShieldAlert, Users, X } from 'lucide-react';
import { apiFetch, downloadWithToken, fmtUsd } from '../api/client';
import type { DecisionTrace, PageKey } from '../types';
import { TracePipeline, type LedgerEntry, type PolicyRow } from '../components/tracking/TracePipeline';

const STATUS_TONE: Record<string, string> = { SUCCESS: 'text-emerald-400', NEGOTIATED: 'text-cyan-300', ESCALATED: 'text-amber-400', BLOCKED: 'text-red-400', FAILED: 'text-red-400' };
const STATUS_BORDER: Record<string, string> = { SUCCESS: 'border-emerald-500/30', NEGOTIATED: 'border-cyan-500/30', ESCALATED: 'border-amber-500/30', BLOCKED: 'border-red-500/30', FAILED: 'border-red-500/30' };

interface Why { why_summary: string; disclosure_note: string; governing_policy: string; evidence_observed?: Record<string, any>; verdict_and_outcome?: Record<string, any> }

export const TrackingCenterPage: React.FC<{ refreshTick: number; onNavigate: (p: PageKey) => void }> = ({ refreshTick, onNavigate }) => {
  const [traces, setTraces] = useState<DecisionTrace[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [policies, setPolicies] = useState<PolicyRow[]>([]);
  const [pending, setPending] = useState(0);
  const [selId, setSelId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [why, setWhy] = useState<Why | null>(null);
  const [whyBusy, setWhyBusy] = useState(false);
  const [checked, setChecked] = useState<{ ok: number; total: number; at: string } | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [dec, hist, gov] = await Promise.all([apiFetch('/api/decisions'), apiFetch('/api/history/OVERVIEW?include_global=true'), apiFetch('/api/governance')]);
      setTraces(dec.traces || []);
      setLedger(hist.entries || []);
      setPolicies(gov.policies || []);
      setPending((gov.approvals || []).filter((a: any) => a.status === 'PENDING').length);
    } catch (e: any) {
      setError(e.message || 'Could not load the tracking data');
    }
  }, []);
  useEffect(() => { load(); }, [load, refreshTick]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return traces;
    return traces.filter((t) => [t.trace_code, t.id, t.agent_id, t.agent_name, t.action_type, t.project_id, t.decision_made, t.applicable_policy].join(' ').toLowerCase().includes(s));
  }, [traces, q]);
  const ledgerHits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return new Set<string>();
    return new Set(ledger.filter((e) => [e.action_id, e.entry_hash, e.prev_hash, e.entity_id, e.actor, e.action].join(' ').toLowerCase().includes(s)).map((e) => e.action_id));
  }, [ledger, q]);

  const trace = traces.find((t) => t.id === selId) || filtered[0] || null;
  useEffect(() => { setWhy(null); }, [trace?.id]);

  // Each ledger entry stores the hash of the one before it: check every link we have loaded.
  const links = useMemo(() => ledger.map((e, i) => (i === ledger.length - 1 ? null : e.prev_hash === ledger[i + 1].entry_hash)), [ledger]);
  const linkOk = links.filter((x) => x === true).length;
  const linkTotal = links.filter((x) => x !== null).length;
  const verify = () => setChecked({ ok: linkOk, total: linkTotal, at: new Date().toLocaleTimeString() });

  const related = useMemo(() => (trace?.project_id ? ledger.filter((e) => e.entity_id === trace.project_id || (e.input_references as any)?.includes?.(trace.project_id)).slice(0, 3) : ledger.filter((e) => e.actor === trace?.agent_id).slice(0, 2)), [ledger, trace]);

  const explain = async () => {
    if (!trace) return;
    setWhyBusy(true);
    try { setWhy(await apiFetch(`/api/decisions/${trace.id}/why`)); } catch (e: any) { setError(e.message); } finally { setWhyBusy(false); }
  };

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    traces.forEach((t) => (c[t.status] = (c[t.status] || 0) + 1));
    return c;
  }, [traces]);
  const cost = traces.reduce((s, t) => s + (t.cost_usd || 0), 0);
  const tile = 'autoget-card flex flex-col gap-1 rounded-xl p-3.5';

  const lineage: Array<{ id: string; kind: string; Icon: React.ComponentType<{ className?: string }>; tone: string }> = trace ? [
    { id: trace.information_source, kind: trace.source_trust_level.toLowerCase().replace(/_/g, ' '), Icon: FileSearch, tone: trace.source_trust_level.includes('UNTRUSTED') ? 'border-amber-500/40' : 'border-slate-700' },
    { id: trace.agent_id, kind: trace.action_type.toLowerCase().replace(/_/g, ' '), Icon: Bot, tone: 'border-cyan-500/40' },
    ...(trace.consulted_agents || []).map((c) => ({ id: c.agent, kind: `consulted · ${c.verdict.toLowerCase().replace(/_/g, ' ')}`, Icon: Users, tone: 'border-cyan-500/25' })),
    { id: trace.applicable_policy, kind: 'governing policy', Icon: Scale, tone: 'border-amber-500/40' },
    { id: trace.status, kind: 'decision', Icon: trace.status === 'BLOCKED' ? ShieldAlert : Check, tone: STATUS_BORDER[trace.status] || 'border-slate-700' },
    ...related.map((e) => ({ id: e.action_id, kind: `ledger · ${e.outcome.toLowerCase()}`, Icon: BookLock, tone: 'border-purple-500/40' })),
  ] : [];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold leading-tight text-white">Tracking center</h1>
                  </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => onNavigate('decisions')} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 text-xs text-slate-300 hover:text-white">Decision Explorer <ArrowRight className="size-3.5" /></button>
          <button onClick={() => downloadWithToken('/api/ledger/jsonl', 'autoget_audit_ledger.jsonl')} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20"><Download className="size-3.5" />Export ledger (JSONL)</button>
        </div>
      </div>

      {error && <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200"><b>Couldn’t load.</b>{error}<button onClick={() => setError('')} className="ml-auto"><X className="size-3.5" /></button></div>}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch">
        <div className="lg:w-[360px] lg:flex-none">
          <label className="flex h-11 items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 text-slate-400">
            <Search className="size-4" />
            <span className="sr-only">Search traces, projects, ledger IDs or hashes</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Trace code, project, ACT- id or hash" className="min-w-0 flex-1 bg-transparent font-mono text-xs text-slate-100 outline-none placeholder:text-slate-500" />
          </label>
        </div>
        <div className="min-w-0 flex-1">
          <div className="grid grid-cols-2 gap-2.5 2xl:grid-cols-4">
            <div className={tile}><span className="text-[11px] text-slate-400">Ledger links verified</span><span className="font-mono text-xl text-purple-300">{linkOk} / {linkTotal}</span><span className="text-[10px] text-slate-500">prev_hash → entry_hash</span></div>
            <div className={tile}><span className="text-[11px] text-slate-400">Decisions traced</span><span className="font-mono text-xl text-cyan-300">{traces.length}</span><span className="text-[10px] text-slate-500">{counts.SUCCESS || 0} succeeded</span></div>
            <div className={tile}><span className="text-[11px] text-slate-400">Blocked by policy</span><span className="font-mono text-xl text-red-400">{counts.BLOCKED || 0}</span><span className="text-[10px] text-slate-500">{counts.ESCALATED || 0} escalated · {counts.NEGOTIATED || 0} negotiated</span></div>
            <div className={tile}><span className="text-[11px] text-slate-400">Cost of these decisions</span><span className="font-mono text-xl text-slate-100">{fmtUsd(cost)}</span><span className="text-[10px] text-slate-500">model + tool calls</span></div>
          </div>
        </div>
      </div>

      <TracePipeline trace={trace} ledger={ledger} policies={policies} pending={pending} />

      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
          <div className="autoget-card overflow-hidden rounded-xl">
            <div className="border-b border-slate-800 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">{filtered.length} decision traces</div>
            <ul className="max-h-[300px] divide-y divide-slate-800/80 overflow-y-auto">
              {filtered.slice(0, 40).map((t) => (
                <li key={t.id}>
                  <button onClick={() => setSelId(t.id)} className={'flex w-full flex-col gap-0.5 px-3 py-2 text-left text-xs hover:bg-slate-900/70 ' + (trace?.id === t.id ? 'bg-cyan-500/10' : '')}>
                    <span className="flex justify-between gap-2"><span className="font-mono text-slate-300">{t.trace_code} · day {t.sim_day}</span><span className={'font-mono ' + (STATUS_TONE[t.status] || '')}>{t.status}</span></span>
                    <span className="truncate text-slate-400">{t.agent_id} · {t.action_type.toLowerCase().replace(/_/g, ' ')}</span>
                  </button>
                </li>
              ))}
              {filtered.length === 0 && <li className="px-3 py-3 text-xs text-slate-500">No trace matches “{q}”.</li>}
            </ul>
          </div>
        <div className="flex min-w-0 flex-col gap-5">
      {trace && (
        <section aria-label="Lineage" className="flex flex-col gap-2.5">
          <div className="flex flex-wrap justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate-500">
            <span>Lineage · {trace.trace_code}</span><span>← why does this entry exist? · what did this input cause? →</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {lineage.map((l, i) => (
              <div key={l.id + i} className="flex items-center gap-2">
                <div className={'flex max-w-[260px] items-center gap-2.5 rounded-xl border bg-slate-900/80 px-3 py-2 ' + l.tone}>
                  <l.Icon className="size-4 flex-none text-slate-300" />
                  <div className="flex min-w-0 flex-col"><span className="truncate font-mono text-[11px] text-slate-100">{l.id}</span><span className="truncate text-[10px] text-slate-400">{l.kind}</span></div>
                </div>
                {i < lineage.length - 1 && <ArrowRight className="size-3.5 text-slate-600" />}
              </div>
            ))}
          </div>
        </section>
      )}

      {trace && (
        <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_340px]">
          <section aria-label="Decision path" className="autoget-card flex flex-col gap-3 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white">Decision path</h2>
              <span className="font-mono text-[11px] text-slate-500">{trace.tokens_used.toLocaleString('en-US')} tokens · {fmtUsd(trace.cost_usd, 4)} · risk {trace.risk_level}</span>
            </div>
            <dl className="grid gap-x-6 gap-y-3 text-xs sm:grid-cols-2">
              <div><dt className="text-slate-500">Input</dt><dd className="mt-0.5 text-slate-200">{trace.input_summary}</dd></div>
              <div><dt className="text-slate-500">Decision</dt><dd className="mt-0.5 text-slate-200">{trace.decision_made}</dd></div>
              <div><dt className="text-slate-500">Expected</dt><dd className="mt-0.5 text-slate-300">{trace.expected_result}</dd></div>
              <div><dt className="text-slate-500">Actual</dt><dd className={'mt-0.5 ' + (STATUS_TONE[trace.status] || 'text-slate-300')}>{trace.actual_outcome}</dd></div>
            </dl>
            <div>
              <div className="text-xs text-slate-500">Tools called through the gateway</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">{(trace.tools_used || []).map((t) => <span key={t} className="rounded-lg border border-slate-800 bg-slate-950/60 px-2 py-1 font-mono text-[11px] text-cyan-200">{t}</span>)}</div>
            </div>
            {(trace.alternatives_considered || []).length > 0 && (
              <div>
                <div className="text-xs text-slate-500">Options considered</div>
                <ul className="mt-1.5 flex flex-col gap-1.5">
                  {trace.alternatives_considered.map((a) => (
                    <li key={a.option} className={'flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs ' + (a.selected ? 'border-emerald-500/30 bg-emerald-500/5 text-slate-100' : 'border-slate-800 text-slate-400')}>
                      {a.selected ? <Check className="mt-0.5 size-3.5 flex-none text-emerald-400" /> : <X className="mt-0.5 size-3.5 flex-none text-slate-600" />}
                      <span>{a.option}{a.reason ? ` · ${a.reason}` : ''}{a.margin_pct != null ? ` · margin ${a.margin_pct}%` : ''}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section aria-label="Why" className="autoget-card flex flex-col gap-3 rounded-2xl p-5">
            <h2 className="text-base font-bold text-white">Why did this happen?</h2>
            <p className="text-xs leading-relaxed text-slate-400">{trace.reason}</p>
            {why ? (
              <div className="flex flex-col gap-2 rounded-xl border border-purple-500/30 bg-purple-500/5 p-3 text-xs">
                <span className="text-slate-100">{why.why_summary}</span>
                <span className="font-mono text-[11px] text-purple-200">policy · {why.governing_policy}</span>
                <span className="text-[11px] leading-relaxed text-slate-500">{why.disclosure_note}</span>
              </div>
            ) : (
              <button onClick={explain} disabled={whyBusy} className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] self-start bg-cyan-500 hover:bg-cyan-400 px-3.5 text-xs font-semibold text-slate-950 disabled:opacity-60 gap-1.5 transition-colors">{whyBusy ? 'Explaining…' : 'Explain this decision'}</button>
            )}
          </section>
        </div>
      )}

        </div>
      </div>

      <section id="chain" aria-label="Custody chain" className="autoget-card flex flex-col gap-3 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-white"><Link2 className="size-4 text-purple-300" />Custody chain</h2>
            <p className="mt-0.5 text-xs text-slate-400">Each entry stores the hash of the one before it. Change one byte anywhere and every later link breaks.</p>
          </div>
          <div className="flex items-center gap-3">
            {checked && <span className={'font-mono text-[11px] ' + (checked.ok === checked.total ? 'text-emerald-400' : 'text-red-400')}>{checked.ok === checked.total ? '✓' : '✗'} {checked.ok}/{checked.total} links · {checked.at}</span>}
            <button onClick={verify} className="h-9 rounded-xl border border-purple-500/40 bg-purple-500/10 px-3.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/20">Verify links</button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-xs">
            <thead><tr className="text-left font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">{['Entry', 'Day', 'Actor', 'Action', 'Outcome', 'Prev hash', 'Hash', 'Link'].map((h) => <th key={h} className="border-b border-slate-800 px-2.5 py-2">{h}</th>)}</tr></thead>
            <tbody className="font-mono">
              {ledger.slice(0, 14).map((e, i) => (
                <tr key={e.action_id} className={'border-b border-slate-800/70 ' + (ledgerHits.has(e.action_id) ? 'bg-cyan-500/10' : '')}>
                  <td className="px-2.5 py-2 text-slate-300">{e.action_id}</td>
                  <td className="px-2.5 py-2 text-slate-400">{e.sim_day}</td>
                  <td className="px-2.5 py-2 text-cyan-300">{e.actor}</td>
                  <td className="max-w-[260px] truncate px-2.5 py-2 text-slate-300">{e.action}</td>
                  <td className="px-2.5 py-2 text-slate-400">{e.outcome}</td>
                  <td className="px-2.5 py-2 text-slate-500">{e.prev_hash.slice(0, 8)}…</td>
                  <td className="px-2.5 py-2 text-purple-200">{e.entry_hash.slice(0, 8)}…</td>
                  <td className="px-2.5 py-2">{links[i] === null ? <span className="text-slate-600">—</span> : links[i] ? <Check className="size-3.5 text-emerald-400" /> : <X className="size-3.5 text-red-400" />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
