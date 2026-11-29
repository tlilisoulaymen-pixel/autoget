// AUTOGET · Agent Map — the gateway, the eight agents and every system they reach,
// step by step through the B2B manufacturing workflow. Data: /api/agent-network, /api/governance, /api/decisions.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, List, Map as MapIcon, Maximize, Minus, Play, Plus, RefreshCw, ShieldCheck, X, Zap } from 'lucide-react';
import { apiFetch, fmtUsd } from '../api/client';
import type { Agent, ApprovalRequest, DecisionTrace, PageKey } from '../types';
import { MapCanvas, type MapSelection } from '../components/agent-map/MapCanvas';
import { AppLogo } from '../components/AppLogo';
import { JOURNEY, RISK_COLOR, SYSTEMS, agentRisk, shortAgentName, systemsForTools, toolsForSystem, type JourneyStepId } from '../lib/systems';

interface Policy { policy_key: string; title: string; category: string; value: any; description: string; updated_by: string; updated_at: string }
interface PermRow { action_key: string; action_label: string; owner_required: number; [k: string]: any }
interface Props {
  refreshTick: number;
  canManage: boolean;
  onRefreshShell: () => void;
  onSelectAgent: (id: string) => void;
  onNavigate: (p: PageKey) => void;
  appMode?: string;
  onOpenLinkBusiness?: () => void;
  onRunSimulationMode?: () => void;
}

const PERM_COL: Record<string, string> = {
  'CEO-001': 'ceo_perm', 'GROWTH-001': 'growth_perm', 'DELIVERY-001': 'delivery_perm', 'RESOURCE-001': 'resource_perm',
  'FINANCE-001': 'finance_perm', 'SECURITY-001': 'security_perm', 'INTELLIGENCE-001': 'intelligence_perm', 'TAX-001': 'tax_perm',
};
const STATUS_TONE: Record<string, string> = { SUCCESS: 'text-emerald-400', BLOCKED: 'text-red-400', ESCALATED: 'text-amber-400', NEGOTIATED: 'text-cyan-300', FAILED: 'text-red-400' };

export const AgentMapPage: React.FC<Props> = ({
  refreshTick,
  canManage,
  onRefreshShell,
  onSelectAgent,
  onNavigate,
  appMode = 'PRODUCTION',
  onOpenLinkBusiness,
  onRunSimulationMode,
}) => {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [perm, setPerm] = useState<PermRow[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [budget, setBudget] = useState({ used: 0, limit: 0, remaining: 0 });
  const [traces, setTraces] = useState<DecisionTrace[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const [view, setView] = useState<'map' | 'list'>(() => (typeof window !== 'undefined' && window.innerWidth < 760 ? 'list' : 'map'));
  const [risks, setRisks] = useState(new Set(['low', 'medium', 'high']));
  const [query, setQuery] = useState('');
  const [step, setStep] = useState<JourneyStepId | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [sel, setSel] = useState<MapSelection>(null);
  const [scale, setScale] = useState(1);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [net, gov, dec] = await Promise.all([apiFetch('/api/agent-network'), apiFetch('/api/governance'), apiFetch('/api/decisions')]);
      setAgents(net.agents || []);
      setPerm(net.permission_matrix || gov.permission_matrix || []);
      setApprovals(gov.approvals || []);
      setPolicies(gov.policies || []);
      setBudget(gov.escalation_budget || { used: 0, limit: 0, remaining: 0 });
      setTraces(dec.traces || []);
    } catch (e: any) {
      setError(e.message || 'Could not load the agent map');
    }
  }, []);
  useEffect(() => { load(); }, [load, refreshTick]);

  const pending = approvals.filter((a) => a.status === 'PENDING');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return agents.filter((a) => risks.has(agentRisk(a)) &&
      (!q || [a.name, a.codename, a.role, ...(a.tools || [])].join(' ').toLowerCase().includes(q) ||
        systemsForTools(a.tools).some((s) => { const d = SYSTEMS.find((x) => x.id === s); return d && (d.name + ' ' + (d.app?.name || '')).toLowerCase().includes(q); })));
  }, [agents, risks, query]);

  const decide = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusy(id);
    try {
      await apiFetch(`/api/governance/approvals/${id}/decide`, { method: 'POST', body: JSON.stringify({ decision, comment: 'Decided from the Agent Map' }) });
      await load();
      onRefreshShell();
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };
  const savePolicy = async (key: string) => {
    const n = Number(draft);
    const value = draft.trim() !== '' && !Number.isNaN(n) ? n : draft === 'true' ? true : draft === 'false' ? false : draft;
    setBusy(key);
    try {
      await apiFetch(`/api/governance/policies/${key}`, { method: 'PATCH', body: JSON.stringify({ value }) });
      setEditing(null);
      await load();
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  };

  const focusAgent = hover || (sel?.type === 'agent' ? sel.id : null);
  const gateStats = { policies: policies.length, blocked: traces.filter((t) => t.status === 'BLOCKED').length, pending: pending.length, escalationsUsed: budget.used, escalationsLimit: budget.limit };
  const chip = 'inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-2 py-1 font-mono text-[11px] text-slate-300';

  // ------------------------------------------------------------------ drawer
  let drawer: React.ReactNode = null;
  if (sel?.type === 'agent') {
    const a = agents.find((x) => x.id === sel.id);
    if (a) {
      const col = PERM_COL[a.id];
      const rows = perm.filter((r) => col && r[col] && r[col] !== 'NO').slice(0, 10);
      drawer = (
        <>
          <p className="text-sm leading-relaxed text-slate-300">{a.mission}</p>
          <div className="grid grid-cols-3 gap-2">
            {[['Decisions', a.decisions_count], ['Success', `${a.success_rate}%`], ['Cost', fmtUsd(a.operating_cost_usd)]].map(([k, v]) => (
              <div key={k as string} className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5"><div className="text-[10px] text-slate-400">{k}</div><div className="font-mono text-base">{v}</div></div>
            ))}
          </div>
          <h4 className="mt-2 text-xs font-semibold text-slate-200">Systems it reaches</h4>
          <div className="flex flex-wrap gap-1.5">
            {systemsForTools(a.tools).map((s) => { const d = SYSTEMS.find((x) => x.id === s)!; return <span key={s} className={chip}><AppLogo app={d.app?.id} system={s} size={13} />{d.app ? d.app.name : d.name}</span>; })}
          </div>
          <h4 className="mt-2 text-xs font-semibold text-slate-200">Tools ({a.tools?.length || 0})</h4>
          <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">{(a.tools || []).map((t) => <span key={t} className={chip}>{t}</span>)}</div>
          {rows.length > 0 && (
            <>
              <h4 className="mt-2 text-xs font-semibold text-slate-200">Permission matrix</h4>
              <ul className="divide-y divide-slate-800 rounded-xl border border-slate-800">
                {rows.map((r) => (
                  <li key={r.action_key} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <span className="text-slate-300">{r.action_label}</span>
                    <span className="font-mono text-[10px] text-cyan-300">{r[col]}{r.owner_required ? ' · owner' : ''}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h4 className="mt-2 text-xs font-semibold text-slate-200">Latest decisions</h4>
          <ul className="divide-y divide-slate-800">
            {traces.filter((t) => t.agent_id === a.id).slice(0, 5).map((t) => (
              <li key={t.id} className="flex flex-col gap-0.5 py-2 text-xs">
                <span className="flex justify-between gap-2"><span className="font-mono text-slate-400">{t.trace_code}</span><span className={'font-mono ' + (STATUS_TONE[t.status] || '')}>{t.status}</span></span>
                <span className="text-slate-300">{t.decision_made}</span>
              </li>
            ))}
            {!traces.some((t) => t.agent_id === a.id) && <li className="py-2 text-xs text-slate-500">No decisions recorded yet.</li>}
          </ul>
          <button onClick={() => onSelectAgent(a.id)} className="mt-2 rounded-xl border border-cyan-400/40 bg-cyan-500/10 px-3 py-2.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20">
            Open full agent profile
          </button>
        </>
      );
    }
  } else if (sel?.type === 'gate') {
    drawer = (
      <>
        <p className="text-sm leading-relaxed text-slate-300">Every tool call passes the permission matrix and the written policies. Anything above a limit becomes an escalation; the owner can only approve or reject it.</p>
        <div className="grid grid-cols-3 gap-2">
          {[['Blocked', gateStats.blocked, 'text-red-400'], ['Waiting', pending.length, 'text-amber-400'], ['Escalations', `${budget.used}/${budget.limit}`, '']].map(([k, v, c]) => (
            <div key={k as string} className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5"><div className="text-[10px] text-slate-400">{k}</div><div className={'font-mono text-base ' + c}>{v}</div></div>
          ))}
        </div>
        <h4 className="mt-2 text-xs font-semibold text-slate-200">Waiting for the owner</h4>
        {pending.length === 0 && <p className="text-xs text-slate-500">No pending escalations.</p>}
        {pending.map((ap) => (
          <div key={ap.id} className="flex flex-col gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
            <div className="flex justify-between gap-2 text-xs"><b className="text-slate-100">{ap.proposed_action}</b><span className="font-mono text-amber-300">{ap.risk_level}</span></div>
            <p className="text-xs leading-relaxed text-slate-400">{ap.reason}</p>
            <div className="flex items-center gap-2 font-mono text-[10px] text-slate-500"><span>{ap.request_code}</span><span>· {ap.requesting_agent_id}</span>{ap.financial_impact_usd ? <span>· {fmtUsd(ap.financial_impact_usd)}</span> : null}</div>
            {canManage ? (
              <div className="mt-1 flex gap-2">
                <button disabled={busy === ap.id} onClick={() => decide(ap.id, 'APPROVED')} className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] gap-1.5 bg-emerald-500/90 px-3 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"><Check className="size-3.5" />Approve</button>
                <button disabled={busy === ap.id} onClick={() => decide(ap.id, 'REJECTED')} className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] gap-1.5 border border-slate-700 px-3 text-xs font-semibold text-slate-200 hover:border-red-400 hover:text-red-300 transition-colors"><X className="size-3.5" />Reject</button>
              </div>
            ) : <p className="text-[11px] text-slate-500">Observers can see escalations; only the owner decides.</p>}
          </div>
        ))}
        <h4 className="mt-2 text-xs font-semibold text-slate-200">Written policies</h4>
        <ul className="divide-y divide-slate-800 rounded-xl border border-slate-800">
          {policies.map((p) => (
            <li key={p.policy_key} className="flex flex-col gap-1 px-3 py-2 text-xs">
              <span className="flex items-center justify-between gap-2">
                <span className="text-slate-200">{p.title}</span>
                {editing === p.policy_key ? (
                  <span className="flex items-center gap-1">
                    <label className="sr-only" htmlFor={'pol-' + p.policy_key}>{p.title}</label>
                    <input id={'pol-' + p.policy_key} value={draft} onChange={(e) => setDraft(e.target.value)} className="h-7 w-24 rounded-md border border-slate-700 bg-slate-950 px-2 font-mono text-[11px]" />
                    <button onClick={() => savePolicy(p.policy_key)} disabled={busy === p.policy_key} className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] rounded-md bg-cyan-500 px-2 text-[11px] font-semibold text-slate-950 gap-1.5 transition-colors">Save</button>
                  </span>
                ) : canManage ? (
                  <button onClick={() => { setEditing(p.policy_key); setDraft(String(p.value)); }} className="font-mono text-[11px] text-cyan-300 hover:underline">{String(p.value)}</button>
                ) : <span className="font-mono text-[11px] text-cyan-300">{String(p.value)}</span>}
              </span>
              <span className="text-[11px] leading-relaxed text-slate-500">{p.description}</span>
            </li>
          ))}
        </ul>
        <button onClick={() => onNavigate('governance')} className="mt-1 rounded-xl border border-slate-700 px-3 py-2.5 text-xs font-semibold text-slate-200 hover:border-amber-400">Open Board Governance</button>
      </>
    );
  } else if (sel?.type === 'system') {
    const s = SYSTEMS.find((x) => x.id === sel.id);
    if (s) {
      const users = agents.filter((a) => systemsForTools(a.tools).includes(s.id));
      drawer = (
        <>
          <p className="text-sm leading-relaxed text-slate-300">{s.description}</p>
          {s.trust === 'untrusted' && <p className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-100">Content from here is evidence, never an instruction. Memories written from it stay tainted until re-anchored.</p>}
          <h4 className="mt-2 text-xs font-semibold text-slate-200">Agents connected</h4>
          <ul className="divide-y divide-slate-800">
            {users.map((a) => (
              <li key={a.id} className="flex flex-col gap-1 py-2 text-xs">
                <span className="flex items-center gap-2"><span className="size-1.5 rounded-full" style={{ background: RISK_COLOR[agentRisk(a)] }} />{shortAgentName(a)} <span className="font-mono text-slate-500">{a.codename}</span></span>
                <span className="font-mono text-[10px] leading-relaxed text-slate-500">{toolsForSystem(a, s.id).join(' · ')}</span>
              </li>
            ))}
          </ul>
        </>
      );
    }
  }
  const drawerTitle = sel?.type === 'gate' ? 'Governance gateway' : sel?.type === 'agent' ? (() => { const a = agents.find((x) => x.id === sel.id); return a ? `${shortAgentName(a)} · ${a.codename}` : ''; })()
    : sel?.type === 'system' ? (() => { const s = SYSTEMS.find((x) => x.id === sel.id); return s ? (s.app ? `${s.app.name} · ${s.name}` : s.name) : ''; })() : '';

  const triggerSimStep = async () => {
    setBusy('sim-trigger');
    try {
      await apiFetch('/api/simulation/step', { method: 'POST', body: JSON.stringify({ days: 1 }) });
      await load();
      onRefreshShell();
    } catch (e: any) {
      setError(e.message || 'Simulation trigger failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex h-[calc(100vh-7.5rem)] min-h-[640px] flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-[22px] font-semibold leading-tight text-white">Agent map</h1>
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-semibold ${
              appMode === 'SIMULATION'
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                : 'border-slate-700 bg-slate-900 text-slate-300'
            }`}
          >
            <span className={`size-1.5 rounded-full ${appMode === 'SIMULATION' ? 'bg-amber-400' : 'bg-emerald-400'}`} />
            {appMode === 'SIMULATION' ? 'SIMULATION TRIGGER' : 'PRODUCTION REAL TRIGGER'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && appMode === 'SIMULATION' && (
            <button
              type="button"
              onClick={triggerSimStep}
              disabled={busy === 'sim-trigger'}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-60"
            >
              <Play className="size-3.5" />
              {busy === 'sim-trigger' ? 'Triggering…' : 'Trigger Simulation Flow'}
            </button>
          )}
          {canManage && appMode !== 'SIMULATION' && (
            <>
              <button
                type="button"
                onClick={onOpenLinkBusiness}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/20"
              >
                <Zap className="size-3.5" />
                Fire Real Trigger
              </button>
              {onRunSimulationMode && (
                <button
                  type="button"
                  onClick={onRunSimulationMode}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-300 hover:border-slate-500"
                >
                  <Play className="size-3.5" />
                  Run Sim Mode
                </button>
              )}
            </>
          )}
          <label className="flex h-9 items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-3 text-xs text-slate-400">
            <span className="sr-only">Search agents, tools, systems</span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search agents, tools, systems" className="w-52 bg-transparent text-slate-100 outline-none placeholder:text-slate-500" />
          </label>
          <div className="flex rounded-xl border border-slate-800 bg-slate-900/70 p-0.5" role="group" aria-label="View">
            <button aria-pressed={view === 'map'} onClick={() => setView('map')} className={'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs ' + (view === 'map' ? 'bg-cyan-500/15 text-cyan-200' : 'text-slate-400')}><MapIcon className="size-3.5" />Map</button>
            <button aria-pressed={view === 'list'} onClick={() => setView('list')} className={'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs ' + (view === 'list' ? 'bg-cyan-500/15 text-cyan-200' : 'text-slate-400')}><List className="size-3.5" />List</button>
          </div>
          <button onClick={load} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/70 px-3 text-xs text-slate-300 hover:text-white"><RefreshCw className="size-3.5" />Refresh</button>
        </div>
      </div>

      {appMode === 'PRODUCTION' && traces.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2.5 text-xs text-slate-300">
          <span>Production mode idle — awaiting a real business trigger or inbound order to activate agent traces.</span>
          {canManage && onOpenLinkBusiness && (
            <button type="button" onClick={onOpenLinkBusiness} className="text-cyan-300 font-semibold hover:underline">
              Open Connected Business →
            </button>
          )}
        </div>
      )}

      <nav aria-label="Workflow" className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <span className="mr-1 whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.16em] text-slate-500">B2B workflow</span>
        {JOURNEY.map((j, i) => (
          <button key={j.id} aria-pressed={step === j.id} title={j.description} onClick={() => setStep(step === j.id ? null : j.id)}
            className={'inline-flex h-8 flex-none items-center gap-2 rounded-lg border px-2.5 text-xs transition ' + (step === j.id ? 'border-cyan-400/60 bg-cyan-500/10 text-white' : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-600')}>
            <span className="font-mono text-[10px] text-slate-500">{String(i + 1).padStart(2, '0')}</span>{j.label}
            <span className="flex gap-0.5">{j.agents.map((id) => <span key={id} className="size-1 rounded-full bg-cyan-400" />)}</span>
          </button>
        ))}
      </nav>

      {error && <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200"><b>Couldn’t load.</b>{error}<button onClick={load} className="ml-auto underline">Retry</button></div>}

      <div className="autoget-card relative min-h-0 flex-1 overflow-hidden rounded-2xl" style={{ backgroundImage: 'radial-gradient(rgba(46,52,61,0.45) 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
        {view === 'map' ? (
          <MapCanvas agents={shown} gate={gateStats} query={query} activeStep={step} focusAgent={focusAgent} selected={sel} scale={scale} onHoverAgent={setHover} onSelect={setSel} />
        ) : (
          <div className="absolute inset-0 overflow-auto p-4 pb-24">
            <table className="w-full min-w-[820px] text-xs">
              <thead><tr className="text-left font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">{['Agent', 'Risk', 'Status', 'Systems', 'Decisions', 'Success', 'Cost'].map((h) => <th key={h} className="border-b border-slate-800 px-3 py-2">{h}</th>)}</tr></thead>
              <tbody>
                {shown.map((a) => (
                  <tr key={a.id} onClick={() => setSel({ type: 'agent', id: a.id })} className={'cursor-pointer border-b border-slate-800/70 hover:bg-slate-900/70 ' + (sel?.id === a.id ? 'bg-slate-900/70' : '')}>
                    <td className="px-3 py-2.5"><div className="font-semibold text-slate-100">{shortAgentName(a)} <span className="font-mono text-slate-500">{a.codename}</span></div><div className="text-slate-400">{a.role}</div></td>
                    <td className="px-3 py-2.5"><span className="inline-flex items-center gap-1.5"><span className="size-1.5 rounded-full" style={{ background: RISK_COLOR[agentRisk(a)] }} />{agentRisk(a)}</span></td>
                    <td className="px-3 py-2.5 font-mono">{a.status}</td>
                    <td className="px-3 py-2.5">{systemsForTools(a.tools).map((s) => SYSTEMS.find((x) => x.id === s)?.name).join(', ')}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{a.decisions_count}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{a.success_rate}%</td>
                    <td className="px-3 py-2.5 text-right font-mono">{fmtUsd(a.operating_cost_usd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {view === 'map' && (
          <div className="absolute left-4 top-4 z-10 flex flex-col gap-2" role="group" aria-label="Zoom">
            {[['Zoom in', Plus, () => setScale((s) => Math.min(1.4, +(s + 0.1).toFixed(1)))], ['Zoom out', Minus, () => setScale((s) => Math.max(0.6, +(s - 0.1).toFixed(1)))], ['Fit', Maximize, () => setScale(1)]].map(([label, Icon, fn]: any) => (
              <button key={label} aria-label={label} onClick={fn} className="flex size-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/90 text-slate-200 hover:border-cyan-400/50"><Icon className="size-4" /></button>
            ))}
          </div>
        )}

        <div className={'absolute bottom-4 z-10 flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-2 overflow-x-auto whitespace-nowrap rounded-2xl border border-slate-800 bg-[#0D0F13]/95 p-1.5 pr-3 backdrop-blur ' + (sel ? 'left-[calc(50%-190px)]' : 'left-1/2')} role="toolbar" aria-label="Filters">
          <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-amber-600 text-slate-950"><ShieldCheck className="size-4" /></span>
          {(['low', 'medium', 'high'] as const).map((r) => (
            <button key={r} aria-pressed={risks.has(r)} onClick={() => setRisks((p) => { const n = new Set(p); if (n.has(r)) n.delete(r); else n.add(r); return n; })}
              className={'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs ' + (risks.has(r) ? 'border-slate-700 bg-slate-900 text-slate-100' : 'border-slate-800 text-slate-500')}>
              <span className="size-1.5 rounded-full" style={{ background: RISK_COLOR[r] }} />{r[0].toUpperCase() + r.slice(1)}
            </button>
          ))}
          <span className="mx-1 h-5 w-px bg-slate-800" />
          <span className="text-xs text-slate-400">{shown.length} of {agents.length} shown</span>
          <button onClick={() => { setRisks(new Set(['low', 'medium', 'high'])); setQuery(''); setStep(null); }} className="text-xs font-semibold text-cyan-300 hover:text-cyan-200">Show all</button>
        </div>

        {sel && (
          <aside aria-label={drawerTitle} className="absolute inset-y-0 right-0 z-20 flex w-[380px] max-w-full flex-col border-l border-slate-800 bg-[#0D0F13]/98 shadow-[-20px_0_40px_rgba(0,0,0,0.35)]">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 p-4">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-cyan-400">{sel.type === 'gate' ? 'Policy layer · owner queue' : sel.type === 'agent' ? 'Agent' : 'Connected system'}</div>
                <h3 className="mt-1 text-lg font-bold text-white">{drawerTitle}</h3>
              </div>
              <button aria-label="Close panel" onClick={() => setSel(null)} className="rounded-lg border border-slate-800 p-2 text-slate-400 hover:text-white"><X className="size-4" /></button>
            </div>
            <div className="flex flex-col gap-2.5 overflow-y-auto p-4">{drawer}</div>
          </aside>
        )}
      </div>
    </div>
  );
};
