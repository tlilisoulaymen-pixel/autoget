// AUTOGET · 3D workflow model — the whole operating loop as one machine:
// intake → eight agent pods → gateway → audit ledger → outputs, with the owner queue and the blocked tray.
// Pods are the real agents (from the shell); outcome mix and counters come from /api/decisions.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Boxes, Layers, Pause, Play, Route } from 'lucide-react';
import { apiFetch } from '../api/client';
import type { Agent, DecisionTrace } from '../types';
import { createModelEngine, type ModelEngine } from '../components/workflow3d/engine';
import { shortAgentName } from '../lib/systems';

type Mode = 'assembled' | 'layers' | 'follow';
type Cam = 'overview' | 'side' | 'top' | 'station' | 'follow';

const STATIC_INFO: Record<string, [string, string, string, string]> = {
  trigger: ['INPUT', 'Intake', 'Customer needs, synthetic emails and IoT telemetry arrive here. Outside content is evidence, never an instruction.', '#FF7A45'],
  gate: ['GATEWAY', 'Governance gateway', 'Every tool call is checked against the permission matrix and the written policies before anything executes.', '#F2C14E'],
  ledger: ['HARD LAYER', 'Audit ledger', 'Every step is appended to the SHA-256 hash-chained ledger. The top slab flashes on every write.', '#FFC700'],
  invoice: ['OUTPUT', 'Invoices', 'Issued and validated for tax before they leave.', '#FFC700'],
  journal: ['OUTPUT', 'Books', 'Double-entry records reconciled by the Financial agent.', '#FFC700'],
  email: ['OUTPUT', 'Customers', 'Quotations and customer communication, sent only after approval.', '#FFC700'],
  bank: ['OUTPUT', 'Bank', 'Payments after bank-detail verification and AML scans.', '#FFC700'],
  board: ['OWNER', 'Owner queue', 'Actions above an agent’s limit wait here for the owner to approve or reject.', '#F2C14E'],
  reject: ['BLOCKED', 'Blocked', 'A policy said no. The reason is stored in the trace and the ledger.', '#FF6B8B'],
};
const hud = 'pointer-events-auto rounded-xl border border-slate-800 bg-[#0D0F13]/90 backdrop-blur-md';

export const Workflow3DPage: React.FC<{ refreshTick: number; agents: Agent[]; onSelectAgent: (id: string) => void }> = ({ refreshTick, agents, onSelectAgent }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const engine = useRef<ModelEngine | null>(null);
  const selRef = useRef('gate');
  const [traces, setTraces] = useState<DecisionTrace[]>([]);
  const [mode, setMode] = useState<Mode>('assembled');
  const [cam, setCam] = useState<Cam>('overview');
  const [playing, setPlaying] = useState(true);
  const [sel, setSel] = useState('gate');
  const [live, setLive] = useState({ posted: 0, held: 0, blocked: 0 });
  const [journey, setJourney] = useState<[string, number]>(['Waiting for the next event', 0]);
  const [err, setErr] = useState('');

  useEffect(() => { apiFetch('/api/decisions').then((r) => setTraces(r.traces || [])).catch(() => setTraces([])); }, [refreshTick]);

  const real = useMemo(() => {
    const c = { posted: 0, held: 0, blocked: 0 };
    traces.forEach((t) => { if (t.status === 'BLOCKED' || t.status === 'FAILED') c.blocked++; else if (t.status === 'ESCALATED') c.held++; else c.posted++; });
    return c;
  }, [traces]);
  const total = real.posted + real.held + real.blocked;
  useEffect(() => { setLive({ posted: 0, held: 0, blocked: 0 }); }, [traces]);
  const mix = total ? { post: real.posted / total, held: real.held / total } : undefined;

  const pods = useMemo(() => agents.map((a) => ({ id: a.id, name: shortAgentName(a), sub: a.codename })), [agents]);
  const podKey = pods.map((p) => p.id).join('|') + (mix ? `${mix.post.toFixed(2)}${mix.held.toFixed(2)}` : '');

  useEffect(() => {
    if (!canvas.current || !overlay.current || !box.current || pods.length === 0) return;
    try {
      engine.current = createModelEngine({
        canvas: canvas.current, overlay: overlay.current, box: box.current, agents: pods, mix, followLabel: traces[0]?.trace_code,
        getSelected: () => selRef.current,
        onPick: (id) => { selRef.current = id; setSel(id); setCam('station'); setMode((m) => (m === 'follow' ? 'assembled' : m)); },
        onCount: (k) => setLive((c) => ({ ...c, [k]: c[k] + 1 })),
        onJourney: (text, step) => setJourney([text, step]),
        onPlaying: setPlaying,
        onError: setErr,
      });
    } catch (e: any) {
      setErr(e?.message || String(e));
    }
    return () => { engine.current?.dispose(); engine.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [podKey]);

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const E = engine.current; if (!E) return;
    E.drag = { x: e.clientX, y: e.clientY, moved: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    E.idle = 0;
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const E = engine.current; if (!E || !E.drag) return;
    const dx = e.clientX - E.drag.x, dy = e.clientY - E.drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) E.drag.moved = true;
    E.drag.x = e.clientX; E.drag.y = e.clientY;
    E.goal.th -= dx * 0.006; E.goal.ph = Math.min(1.45, Math.max(0.14, E.goal.ph - dy * 0.005));
    E.cur.th = E.goal.th; E.cur.ph = E.goal.ph; E.idle = 0;
  };
  const up = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const E = engine.current; if (!E || !E.drag) return;
    const moved = E.drag.moved; E.drag = null;
    if (!moved && overlay.current) {
      const r = overlay.current.getBoundingClientRect();
      const k = overlay.current.clientWidth / (r.width || 1);
      E.pick((e.clientX - r.left) * k, (e.clientY - r.top) * k);
    }
  };

  const agent = agents.find((a) => a.id === sel);
  const info: [string, string, string, string] = agent
    ? [`AGENT · ${agent.codename}`, shortAgentName(agent), agent.mission, '#FF7A45']
    : STATIC_INFO[sel] || STATIC_INFO.gate;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold leading-tight text-white">Workflow model</h1>
                  </div>
        <div className="flex gap-3 font-mono text-[11px] text-slate-400">
          <span>recorded decisions: <b className="text-emerald-400">{real.posted}</b> executed · <b className="text-amber-400">{real.held}</b> escalated · <b className="text-red-400">{real.blocked}</b> blocked</span>
          <span className="hidden text-slate-500 md:inline">· animated this session: {live.posted + live.held + live.blocked} packets</span>
        </div>
      </div>

      <div ref={box} className="autoget-card relative h-[calc(100vh-13rem)] min-h-[560px] overflow-hidden rounded-2xl" aria-label="3D model of the AUTOGET workflow">
        <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 block h-full w-full" />
        <canvas ref={overlay} role="img" aria-label="Drag to orbit, scroll to zoom, click a station to inspect it." onPointerDown={down} onPointerMove={move} onPointerUp={up}
          className="absolute inset-0 block h-full w-full cursor-grab touch-none" />

        <div className="pointer-events-none absolute inset-0">
          <div className="absolute left-4 top-4 flex items-center gap-2 font-mono text-[11px] tracking-[0.12em] text-slate-400">
            <span className="ag-pulse size-[7px] rounded-full" style={{ background: playing ? '#FF7A45' : '#6F7780' }} />WORKFLOW MODEL · {playing ? 'RUNNING' : 'PAUSED'}
          </div>

          <div className={hud + ' absolute right-4 top-4 flex flex-col gap-1.5 px-3 py-2.5 text-[11px] text-slate-300'}>
            {[['#FF7A45', 'agents propose'], ['#F2C14E', 'gateway decides'], ['#FFC700', 'ledger remembers'], ['#FF6B8B', 'blocked']].map(([c, l]) => (
              <span key={l} className="flex items-center gap-2"><span className="size-2.5 rounded-[3px]" style={{ background: c }} />{l}</span>
            ))}
          </div>

          <div className={hud + ' absolute left-4 top-12 hidden w-[250px] flex-col gap-2 p-4 xl:flex'}>
            <span className="font-mono text-[10px] tracking-[0.12em]" style={{ color: info[3] }}>{info[0]}</span>
            <span className="text-lg font-bold text-white">{info[1]}</span>
            <span className="text-xs leading-relaxed text-slate-300">{info[2]}</span>
            {agent && (
              <button onClick={() => onSelectAgent(agent.id)} className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] mt-1 self-start border border-cyan-400/40 bg-cyan-500/10 px-2.5 text-[11px] font-semibold text-cyan-200 gap-1.5 transition-colors">Open agent profile</button>
            )}
          </div>

          {mode === 'follow' && (
            <div className={hud + ' absolute left-1/2 top-4 flex w-[420px] max-w-[calc(100%-40px)] -translate-x-1/2 flex-col gap-2 px-3.5 py-3'}>
              <div className="flex justify-between gap-2 text-sm"><span className="font-semibold text-slate-100">{journey[0]}</span><span className="font-mono text-[11px] text-slate-400">{journey[1]} / 5</span></div>
              <div className="h-[3px] rounded bg-slate-800"><div className="h-[3px] rounded bg-gradient-to-r from-cyan-400 to-purple-500 transition-[width] duration-500" style={{ width: `${(journey[1] / 5) * 100}%` }} /></div>
            </div>
          )}

          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
            <div className={hud + ' flex gap-0.5 p-1'} role="group" aria-label="Model view">
              {([['assembled', 'Assembled', Boxes], ['layers', 'Layers', Layers], ['follow', 'Follow one', Route]] as const).map(([id, label, Icon]) => (
                <button key={id} aria-pressed={mode === id} onClick={() => { engine.current?.setMode(id); setMode(id); setCam(id === 'follow' ? 'follow' : 'overview'); }}
                  className={'inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-semibold ' + (mode === id ? 'bg-cyan-500 hover:bg-cyan-400 text-slate-950' : 'text-slate-400 hover:text-white')}>
                  <Icon className="size-3.5" />{label}
                </button>
              ))}
            </div>
            <div className={hud + ' flex items-center gap-0.5 px-1.5 py-0.5'} role="group" aria-label="Camera">
              <span className="mx-1.5 font-mono text-[10px] tracking-[0.12em] text-slate-500">VIEW</span>
              {(['overview', 'side', 'top'] as const).map((c) => (
                <button key={c} aria-pressed={cam === c} onClick={() => { engine.current?.setCam(c); setCam(c); if (mode === 'follow') setMode('assembled'); }}
                  className={'h-8 rounded-lg px-2.5 text-[11px] font-medium capitalize ' + (cam === c ? 'text-cyan-300' : 'text-slate-400')}>{c}</button>
              ))}
              <span aria-hidden="true" className="mx-1 h-4 w-px bg-slate-800" />
              <button aria-label={playing ? 'Pause the model' : 'Play the model'} className="inline-flex size-8 items-center justify-center rounded-lg text-slate-200"
                onClick={() => { if (engine.current) engine.current.playing = !playing; setPlaying(!playing); }}>
                {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
              </button>
            </div>
          </div>

          {err && (
            <div role="alert" className={hud + ' absolute left-1/2 top-[45%] flex w-[380px] -translate-x-1/2 -translate-y-1/2 flex-col gap-2 p-5'}>
              <span className="font-semibold text-cyan-300">The 3D view could not start</span><span className="text-xs leading-relaxed text-slate-300">{err}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
