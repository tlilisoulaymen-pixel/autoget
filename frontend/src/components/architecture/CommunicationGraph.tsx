import React from 'react';
import { ArrowRight, Radio } from 'lucide-react';

interface CommunicationGraphProps {
  activeCommunications: any[];
  allMessages: any[];
  inspectedMessageId: string | null;
  onSelectMessage: (msgId: string | null) => void;
  onSelectAgent: (agentId: string) => void;
}

const GRAPH_COORDS: Record<string, { x: number; y: number; short: string; color: string }> = {
  'CEO-001': { x: 450, y: 48, short: 'CEO-001', color: '#a855f7' },
  'GROWTH-001': { x: 180, y: 138, short: 'GROWTH-001', color: '#22d3ee' },
  'DELIVERY-001': { x: 720, y: 138, short: 'DELIVERY-001', color: '#3b82f6' },
  'RESOURCE-001': { x: 180, y: 226, short: 'RESOURCE-001', color: '#f59e0b' },
  'FINANCE-001': { x: 720, y: 226, short: 'FINANCE-001', color: '#10b981' },
  'SECURITY-001': { x: 180, y: 314, short: 'SECURITY-001', color: '#f43f5e' },
  'INTELLIGENCE-001': { x: 720, y: 314, short: 'INTEL-001', color: '#818cf8' },
  'TAX-001': { x: 450, y: 374, short: 'TAX-001', color: '#14b8a6' },
};

const STRUCTURAL_LINKS: Array<{ from: string; to: string; kind: 'CEO' | 'PEER'; defaultLabel: string }> = [
  // CEO <-> All 7 Specialized Agents
  { from: 'CEO-001', to: 'GROWTH-001', kind: 'CEO', defaultLabel: 'DELEGATION' },
  { from: 'CEO-001', to: 'DELIVERY-001', kind: 'CEO', defaultLabel: 'ORCHESTRATION' },
  { from: 'CEO-001', to: 'RESOURCE-001', kind: 'CEO', defaultLabel: 'PROCUREMENT GATE' },
  { from: 'CEO-001', to: 'FINANCE-001', kind: 'CEO', defaultLabel: 'BUDGET & MARGIN' },
  { from: 'CEO-001', to: 'SECURITY-001', kind: 'CEO', defaultLabel: 'CRITICAL SECURITY ALERT' },
  { from: 'CEO-001', to: 'INTELLIGENCE-001', kind: 'CEO', defaultLabel: 'CASH FLOW PREDICTION' },
  { from: 'CEO-001', to: 'TAX-001', kind: 'CEO', defaultLabel: 'COMPLIANCE OVERSIGHT' },
  // Canonical Peer-to-Peer Operational Links
  { from: 'GROWTH-001', to: 'DELIVERY-001', kind: 'PEER', defaultLabel: 'FEASIBILITY REQUEST' },
  { from: 'DELIVERY-001', to: 'RESOURCE-001', kind: 'PEER', defaultLabel: 'RESOURCE AVAILABILITY CHECK' },
  { from: 'DELIVERY-001', to: 'FINANCE-001', kind: 'PEER', defaultLabel: 'PROJECT COST ESTIMATE' },
  { from: 'FINANCE-001', to: 'SECURITY-001', kind: 'PEER', defaultLabel: 'PAYMENT VALIDATION' },
  { from: 'FINANCE-001', to: 'TAX-001', kind: 'PEER', defaultLabel: 'TAX COMPLIANCE CHECK' },
  { from: 'INTELLIGENCE-001', to: 'RESOURCE-001', kind: 'PEER', defaultLabel: 'STOCK FORECAST' },
];

export const CommunicationGraph: React.FC<CommunicationGraphProps> = ({
  activeCommunications,
  allMessages,
  inspectedMessageId,
  onSelectMessage,
  onSelectAgent,
}) => {
  const inspectedMsg = inspectedMessageId
    ? allMessages.find((m) => m.message_id === inspectedMessageId)
    : null;

  // Driven strictly by actual backend events (current-day active comms, or single user-inspected event)
  const effectiveActive = inspectedMsg ? [inspectedMsg] : activeCommunications;

  const findActiveMatch = (a: string, b: string) =>
    effectiveActive.find(
      (m) =>
        (m.sender === a && m.recipient === b) ||
        (m.sender === b && m.recipient === a)
    );

  return (
    <div className="rounded-2xl bg-[#080d1a] border border-slate-800/90 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <Radio
              className={`w-4 h-4 ${
                effectiveActive.length > 0 ? 'text-cyan-400 animate-pulse' : 'text-slate-500'
              }`}
            />
            <span>Live Inter-Agent Communication Bus Topology</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {effectiveActive.length > 0
              ? `Animating ${effectiveActive.length} real backend bus event(s). Idle channels remain neutral.`
              : 'No active transmissions at this exact tick — displaying neutral structural bus topology.'}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <select
            value={inspectedMessageId || ''}
            onChange={(e) => onSelectMessage(e.target.value || null)}
            className="rounded-xl bg-slate-900 border border-slate-800 px-3 py-1.5 text-[11px] font-mono text-slate-200 focus:outline-none focus:border-cyan-400"
          >
            <option value="">Live Current-Day State ({activeCommunications.length} active)</option>
            {allMessages.slice(0, 20).map((m) => (
              <option key={m.message_id} value={m.message_id}>
                Inspect {m.message_id}: {m.sender} → {m.recipient} ({m.message_type})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Responsive Vector Bus Canvas */}
      <div className="w-full overflow-x-auto rounded-xl bg-[#050811] border border-slate-800/80 p-2">
        <svg viewBox="0 0 900 420" className="w-full h-[300px] sm:h-[340px] select-none">
          <defs>
            <marker
              id="arrow-active"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#22d3ee" />
            </marker>
            <marker
              id="arrow-ceo"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#a855f7" />
            </marker>
          </defs>

          {/* Connection Lines */}
          {STRUCTURAL_LINKS.map((lnk, idx) => {
            const pA = GRAPH_COORDS[lnk.from];
            const pB = GRAPH_COORDS[lnk.to];
            if (!pA || !pB) return null;

            const activeMatch = findActiveMatch(lnk.from, lnk.to);
            const isReversed = activeMatch && activeMatch.sender === lnk.to;
            const start = isReversed ? pB : pA;
            const end = isReversed ? pA : pB;
            const pathId = `comm-path-${idx}`;
            const midX = (start.x + end.x) / 2;
            const midY = (start.y + end.y) / 2;
            const strokeColor = activeMatch
              ? lnk.kind === 'CEO'
                ? '#a855f7'
                : '#22d3ee'
              : lnk.kind === 'CEO'
              ? '#1e1b38'
              : '#162033';

            return (
              <g key={idx}>
                <path
                  id={pathId}
                  d={`M ${start.x} ${start.y} L ${end.x} ${end.y}`}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={activeMatch ? 2.4 : 1.2}
                  strokeDasharray={activeMatch ? undefined : '4 4'}
                  markerEnd={
                    activeMatch
                      ? lnk.kind === 'CEO'
                        ? 'url(#arrow-ceo)'
                        : 'url(#arrow-active)'
                      : undefined
                  }
                />

                {/* Real Event-Driven Particle Animation (ONLY when activeMatch exists!) */}
                {activeMatch && (
                  <>
                    <circle r="4" fill={lnk.kind === 'CEO' ? '#c084fc' : '#22d3ee'}>
                      <animateMotion dur="2.1s" repeatCount="indefinite">
                        <mpath href={`#${pathId}`} />
                      </animateMotion>
                    </circle>
                    <rect
                      x={midX - 74}
                      y={midY - 10}
                      width="148"
                      height="19"
                      rx="6"
                      fill="#091122"
                      stroke={lnk.kind === 'CEO' ? '#a855f7' : '#22d3ee'}
                      strokeWidth="1"
                    />
                    <text
                      x={midX}
                      y={midY + 3}
                      textAnchor="middle"
                      fill="#e2e8f0"
                      fontSize="8.5"
                      fontFamily="JetBrains Mono"
                      fontWeight="700"
                    >
                      {activeMatch.message_type.slice(0, 22)}
                    </text>
                  </>
                )}
              </g>
            );
          })}

          {/* Compact Clickable Node Pills */}
          {Object.entries(GRAPH_COORDS).map(([id, cfg]) => {
            const involved = effectiveActive.some((m) => m.sender === id || m.recipient === id);
            const isCeo = id === 'CEO-001';
            return (
              <g
                key={id}
                transform={`translate(${cfg.x}, ${cfg.y})`}
                onClick={() => onSelectAgent(id)}
                className="cursor-pointer"
              >
                <rect
                  x={isCeo ? -78 : -68}
                  y="-18"
                  width={isCeo ? 156 : 136}
                  height="36"
                  rx="10"
                  fill="#0d162c"
                  stroke={involved ? cfg.color : '#334155'}
                  strokeWidth={involved ? 2.2 : 1.2}
                />
                <text
                  x="0"
                  y="4"
                  textAnchor="middle"
                  fill={involved ? '#ffffff' : '#cbd5e1'}
                  fontSize="10"
                  fontFamily="JetBrains Mono"
                  fontWeight="700"
                >
                  {cfg.short}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Active Event Readout Strip */}
      {effectiveActive.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {effectiveActive.slice(0, 4).map((m: any) => (
            <div
              key={m.message_id}
              className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-mono text-[10px] text-cyan-300 font-bold flex items-center gap-1">
                  <span>{m.message_id}:</span>
                  <span>{m.sender}</span>
                  <ArrowRight className="w-3 h-3" />
                  <span>{m.recipient}</span>
                </div>
                <div className="text-slate-200 font-medium truncate mt-0.5">{m.subject}</div>
              </div>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-purple-300 shrink-0">
                {m.message_type}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
