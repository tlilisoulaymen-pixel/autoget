// AUTOGET · Agent Map canvas: the gateway → eight agents → the systems they reach.
// Edges are measured from the DOM, so they follow any layout, filter or zoom level.
import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Scale } from 'lucide-react';
import type { Agent } from '../../types';
import { AppLogo } from '../AppLogo';
import { RISK_COLOR, SYSTEMS, agentRisk, shortAgentName, systemsForTools, type JourneyStepId, JOURNEY } from '../../lib/systems';

type Box = { x: number; y: number; w: number; h: number };
export type MapSelection = { type: 'agent' | 'gate' | 'system'; id: string } | null;

export interface GateStats {
  policies: number;
  blocked: number;
  pending: number;
  escalationsUsed: number;
  escalationsLimit: number;
}

interface Props {
  agents: Agent[];
  gate: GateStats;
  query: string;
  activeStep: JourneyStepId | null;
  focusAgent: string | null;
  selected: MapSelection;
  scale: number;
  onHoverAgent: (id: string | null) => void;
  onSelect: (sel: MapSelection) => void;
}

const STATUS_COLOR: Record<string, string> = { ONLINE: '#4CC38A', WORKING: '#FF7A45', IDLE: '#6F7780', BLOCKED: '#FF6B8B' };

export const MapCanvas: React.FC<Props> = ({ agents, gate, query, activeStep, focusAgent, selected, scale, onHoverAgent, onSelect }) => {
  const wrap = useRef<HTMLDivElement>(null);
  const outer = useRef<HTMLDivElement>(null);
  const [fitK, setFitK] = useState(1);
  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFitK(Math.min(1, Math.max(0.55, (el.clientWidth - 100) / 1010))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const nodes = useRef(new Map<string, HTMLElement>());
  const [geo, setGeo] = useState<{ w: number; h: number; b: Record<string, Box> }>({ w: 0, h: 0, b: {} });

  const reg = useCallback((id: string) => (el: HTMLElement | null) => {
    if (el) nodes.current.set(id, el);
    else nodes.current.delete(id);
  }, []);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const wr = el.getBoundingClientRect();
      const k = el.offsetWidth ? wr.width / el.offsetWidth : 1;
      const b: Record<string, Box> = {};
      nodes.current.forEach((n, id) => {
        const r = n.getBoundingClientRect();
        b[id] = { x: (r.left - wr.left) / k, y: (r.top - wr.top) / k, w: r.width / k, h: r.height / k };
      });
      setGeo({ w: el.offsetWidth, h: el.offsetHeight, b });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [agents]);

  const agentSystems = useMemo(() => {
    const m: Record<string, string[]> = {};
    agents.forEach((a) => (m[a.id] = systemsForTools(a.tools)));
    return m;
  }, [agents]);

  const connected = useMemo(() => {
    const c: Record<string, number> = {};
    SYSTEMS.forEach((s) => (c[s.id] = 0));
    agents.forEach((a) => agentSystems[a.id].forEach((s) => (c[s] = (c[s] || 0) + 1)));
    return c;
  }, [agents, agentSystems]);

  const lit = useMemo(() => {
    let ids: string[] | null = null;
    if (focusAgent) ids = [focusAgent];
    else if (activeStep) ids = JOURNEY.find((j) => j.id === activeStep)?.agents || [];
    if (!ids) return null;
    const sys = new Set<string>();
    ids.forEach((id) => (agentSystems[id] || []).forEach((s) => sys.add(s)));
    return { agents: new Set(ids), systems: sys };
  }, [focusAgent, activeStep, agentSystems]);

  const q = query.trim().toLowerCase();
  const hit = (t: string) => q !== '' && t.toLowerCase().includes(q);

  const curve = (a: Box, b: Box) => {
    const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2;
    const dx = Math.max(40, (x2 - x1) * 0.5);
    return `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
  };

  const edges: Array<{ id: string; d: string; on: boolean; color: string }> = [];
  const hub = geo.b.gate;
  agents.forEach((a) => {
    const ab = geo.b['agent:' + a.id];
    if (!ab) return;
    const on = !!lit && lit.agents.has(a.id);
    if (hub) edges.push({ id: 'g-' + a.id, d: curve(hub, ab), on, color: '#F2C14E' });
    agentSystems[a.id].forEach((s) => {
      const sb = geo.b['sys:' + s];
      if (sb) edges.push({ id: a.id + '-' + s, d: curve(ab, sb), on, color: '#FF7A45' });
    });
  });

  const sel = selected?.id;

  return (
    <div ref={outer} className="absolute inset-0 overflow-auto px-5 pb-28 pl-20 pt-6">
      <div className="w-max origin-top-left transition-transform duration-200" style={{ transform: `scale(${scale * fitK})` }}>
        <div ref={wrap} className="relative grid min-w-[1010px] grid-cols-[240px_340px_250px] items-start justify-between gap-x-[90px]">
          <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={geo.w} height={geo.h} aria-hidden="true">
            {edges.map((e) => (
              <path key={e.id} d={e.d} fill="none" strokeWidth={e.on ? 1.8 : 1.3}
                stroke={e.on ? e.color : '#2E343D'} opacity={lit ? (e.on ? 1 : 0.2) : 0.9} style={{ transition: 'stroke .2s, opacity .2s' }} />
            ))}
            {edges.filter((e) => e.on).map((e, i) => (
              <circle key={'dot-' + e.id} r={3} fill={e.color}>
                <animateMotion dur={`${1.4 + (i % 4) * 0.25}s`} repeatCount="indefinite" path={e.d} />
              </circle>
            ))}
          </svg>

          {/* the gateway */}
          <div className="relative self-center">
            <button ref={reg('gate')} onClick={() => onSelect({ type: 'gate', id: 'gate' })}
              className={'relative mt-11 flex w-full flex-col items-center gap-1 rounded-2xl border bg-slate-900/80 px-4 pb-4 pt-14 text-center transition ' +
                (sel === 'gate' ? 'border-amber-400 shadow-[0_0_0_3px_rgba(242,193,78,0.15)]' : 'border-slate-800 hover:border-amber-500/40')}>
              <span className="absolute -top-10 left-1/2 flex size-20 -translate-x-1/2 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 shadow-[0_0_0_8px_#0B0D10,0_0_40px_rgba(242,193,78,0.35)]">
                <Scale className="size-8" />
              </span>
              <span className="text-lg font-bold">Governance gateway</span>
              <span className="mb-2 font-mono text-[11px] text-slate-400">permission matrix · policies</span>
              {[
                ['Written policies', gate.policies, ''],
                ['Blocked decisions', gate.blocked, 'text-red-400'],
                ['Waiting for owner', gate.pending, 'text-amber-400'],
                ['Escalations this month', `${gate.escalationsUsed} / ${gate.escalationsLimit}`, ''],
              ].map(([k, v, c]) => (
                <span key={k as string} className="flex w-full justify-between border-t border-slate-800 py-2 text-xs">
                  <span className="text-slate-300">{k}</span><b className={'font-mono ' + c}>{v}</b>
                </span>
              ))}
            </button>
          </div>

          {/* agents */}
          <div className="flex flex-col gap-4">
            {agents.length === 0 && <div className="rounded-xl border border-dashed border-slate-700 p-5 text-sm text-slate-400">No agents match these filters.</div>}
            {agents.map((a) => {
              const risk = agentRisk(a);
              const dim = lit && !lit.agents.has(a.id);
              return (
                <div key={a.id} className={'flex flex-col gap-2 transition-opacity ' + (dim ? 'opacity-35' : '')}>
                  <div className="flex items-center gap-2 pl-0.5 text-xs text-slate-300">
                    <span className="size-1.5 rounded-full" style={{ background: RISK_COLOR[risk] }} />
                    {shortAgentName(a)} agent
                    {a.niche_domain && <span className="rounded-full border border-purple-500/40 px-1.5 font-mono text-[10px] text-purple-300">niche</span>}
                    <span className="flex-1" />
                    <Maximize2 className="size-3 text-slate-500" />
                  </div>
                  <button ref={reg('agent:' + a.id)}
                    onMouseEnter={() => onHoverAgent(a.id)} onMouseLeave={() => onHoverAgent(null)}
                    onFocus={() => onHoverAgent(a.id)} onBlur={() => onHoverAgent(null)}
                    onClick={() => onSelect({ type: 'agent', id: a.id })}
                    className={'flex w-full items-center gap-3 rounded-xl border bg-slate-900/80 px-3.5 py-3 text-left transition ' +
                      (sel === a.id ? 'border-cyan-400 shadow-[0_0_0_3px_rgba(255,122,69,0.15)]' : hit(a.name + ' ' + a.role + ' ' + a.codename) ? 'border-cyan-500/60' : 'border-slate-800 hover:border-slate-600')}>
                    <span className="flex size-9 flex-none items-center justify-center rounded-full bg-gradient-to-br from-cyan-500/30 to-purple-600/30 font-mono text-[11px] font-bold text-cyan-200 ring-1 ring-cyan-400/30">
                      {a.codename.slice(0, 2)}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate text-[13px] font-semibold">{a.role}</span>
                      <span className="font-mono text-[11px] text-slate-400">{risk} risk · {agentSystems[a.id].length} systems · {a.status.toLowerCase()}</span>
                    </span>
                    <span className="size-2 flex-none rounded-full" style={{ background: STATUS_COLOR[a.status] || '#6F7780' }} />
                  </button>
                </div>
              );
            })}
          </div>

          {/* systems */}
          <div className="flex flex-col gap-4">
            {SYSTEMS.map((s) => {
              const n = connected[s.id] || 0;
              const dim = (lit && !lit.systems.has(s.id)) || n === 0;
              return (
                <div key={s.id} className={'flex flex-col gap-2 transition-opacity ' + (dim ? 'opacity-35' : '')}>
                  <div className="flex items-center gap-2 pl-0.5 text-xs text-slate-300">
                    <span className="size-1.5 rounded-full" style={{ background: s.trust === 'trusted' ? '#FFC700' : '#F2C14E' }} />
                    {s.app ? s.app.name : s.name}
                  </div>
                  <button ref={reg('sys:' + s.id)} onClick={() => onSelect({ type: 'system', id: s.id })}
                    className={'flex w-full items-center gap-3 rounded-xl border bg-slate-900/80 px-3.5 py-3 text-left transition ' +
                      (sel === s.id ? 'border-cyan-400' : hit(s.name + ' ' + (s.app?.name || '')) ? 'border-cyan-500/60' : 'border-slate-800 hover:border-slate-600')}>
                    <span className="flex size-8 flex-none items-center justify-center rounded-lg border border-slate-800 bg-slate-950">
                      <AppLogo app={s.app?.id} system={s.id} size={16} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-[13px] font-semibold">{n} agent{n === 1 ? '' : 's'} connected</span>
                      <span className="truncate font-mono text-[11px] text-slate-400">{s.name} · {s.trust === 'untrusted' ? 'untrusted input' : 'system of record'}</span>
                    </span>
                    <span className="size-2 flex-none rounded-full" style={{ background: n ? '#4CC38A' : '#4A515B' }} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
