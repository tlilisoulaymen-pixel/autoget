import React, { useEffect, useState } from 'react';
import { ArrowRight, Layers, Network, Play, RotateCcw } from 'lucide-react';
import { apiFetch } from '../api/client';
import { PageKey } from '../types';
import { PageReportHistoryBar } from '../components/PageReportHistoryBar';
import { AgentArchitecture } from '../components/architecture/AgentArchitecture';
import { PageSkeleton, Segmented } from '@/components/ui/kit';

interface MultiAgentNetworkPageProps {
  refreshTick: number;
  onSelectAgent: (id: string) => void;
  onNavigate: (page: PageKey) => void;
}

const NODE_POSITIONS: Record<string, { x: number; y: number; color: string }> = {
  'CEO-001': { x: 420, y: 62, color: '#FFC700' },
  'GROWTH-001': { x: 135, y: 155, color: '#FF7A45' },
  'DELIVERY-001': { x: 420, y: 195, color: '#6EA8FF' },
  'FINANCE-001': { x: 705, y: 155, color: '#4CC38A' },
  'RESOURCE-001': { x: 135, y: 295, color: '#F2C14E' },
  'TAX-001': { x: 705, y: 295, color: '#C3A6FF' },
  'SECURITY-001': { x: 280, y: 395, color: '#FF6B8B' },
  'INTELLIGENCE-001': { x: 560, y: 395, color: '#FFB088' },
};

export const MultiAgentNetworkPage: React.FC<MultiAgentNetworkPageProps> = ({
  refreshTick,
  onSelectAgent,
  onNavigate,
}) => {
  const [viewMode, setViewMode] = useState<'architecture' | 'replay'>('architecture');
  const [data, setData] = useState<any | null>(null);
  const [replayIdx, setReplayIdx] = useState<number>(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    apiFetch('/api/agent-network').then((res) => {
      setData(res);
      setReplayIdx(0);
    });
  }, [refreshTick]);

  useEffect(() => {
    if (!playing || !data?.messages?.length) return;
    const timer = setInterval(() => {
      setReplayIdx((prev) => (prev + 1) % data.messages.length);
    }, 1500);
    return () => clearInterval(timer);
  }, [playing, data]);

  if (viewMode === 'architecture') {
    return (
      <div className="space-y-4">
        <div className="flex justify-end">
          <Segmented
            size="sm"
            label="Agent network view"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: 'architecture', label: '3-Level Architecture', icon: Layers },
              { value: 'replay', label: 'Bus Replay Graph', icon: Network },
            ]}
          />
        </div>
        <AgentArchitecture
          refreshTick={refreshTick}
          onSelectFullAgentProfile={onSelectAgent}
          onNavigate={onNavigate}
        />
      </div>
    );
  }

  if (!data) {
    return <PageSkeleton label="Loading the agent network…" />;
  }

  const messages = [...(data.messages || [])].reverse();
  const activeMsg = messages[replayIdx] || messages[messages.length - 1];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[22px] font-semibold leading-tight text-white">Agent network</h1>
          </div>
                  </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            size="sm"
            label="Agent network view"
            value={viewMode}
            onChange={setViewMode}
            options={[
              { value: 'architecture', label: '3-Level Architecture', icon: Layers },
              { value: 'replay', label: 'Bus Replay Graph', icon: Network },
            ]}
          />
          <PageReportHistoryBar moduleKey="AGENTS" pageTitle="8-Agent Network & Message Bus" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 autoget-card rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="text-sm font-semibold text-white flex items-center gap-2">
              <Network className="w-4 h-4 text-cyan-400" /> Agents · click one for its profile
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono px-2 py-1 rounded bg-slate-900 border border-slate-800 text-emerald-300">
                DLQ: {(data.dead_letter_queue || []).length}
              </span>
              <button
                onClick={() => setPlaying(!playing)}
                className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-[10px] px-3 bg-purple-500/20 border border-purple-400/40 text-xs font-mono text-purple-200 gap-1 font-semibold transition-colors"
              >
                <Play className="w-3 h-3" /> {playing ? 'Pause' : 'Replay'}
              </button>
              <button
                onClick={() => setReplayIdx(Math.max(0, messages.length - 1))}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="w-full overflow-x-auto bg-[#08090B] rounded-2xl border border-slate-800/90 p-2">
            <svg viewBox="0 0 840 455" className="w-full h-[380px]">
              {[
                ['CEO-001', 'GROWTH-001'],
                ['CEO-001', 'DELIVERY-001'],
                ['CEO-001', 'FINANCE-001'],
                ['CEO-001', 'SECURITY-001'],
                ['CEO-001', 'INTELLIGENCE-001'],
                ['GROWTH-001', 'DELIVERY-001'],
                ['DELIVERY-001', 'RESOURCE-001'],
                ['DELIVERY-001', 'FINANCE-001'],
                ['FINANCE-001', 'TAX-001'],
                ['FINANCE-001', 'SECURITY-001'],
                ['INTELLIGENCE-001', 'RESOURCE-001'],
                ['SECURITY-001', 'DELIVERY-001'],
              ].map(([a, b], idx) => {
                const pa = NODE_POSITIONS[a];
                const pb = NODE_POSITIONS[b];
                if (!pa || !pb) return null;
                const isHighlighted =
                  activeMsg &&
                  ((activeMsg.sender === a && activeMsg.recipient === b) ||
                    (activeMsg.sender === b && activeMsg.recipient === a));
                return (
                  <line
                    key={idx}
                    x1={pa.x}
                    y1={pa.y}
                    x2={pb.x}
                    y2={pb.y}
                    stroke={isHighlighted ? '#FF7A45' : '#232830'}
                    strokeWidth={isHighlighted ? 3.2 : 1.4}
                    strokeDasharray={isHighlighted ? undefined : '5 5'}
                  />
                );
              })}

              {(data.agents || []).map((ag: any) => {
                const pos = NODE_POSITIONS[ag.id] || { x: 420, y: 220, color: '#FF9466' };
                const isSender = activeMsg?.sender === ag.id;
                const isReceiver = activeMsg?.recipient === ag.id;
                return (
                  <g
                    key={ag.id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onClick={() => onSelectAgent(ag.id)}
                    className="cursor-pointer"
                  >
                    {(isSender || isReceiver) && (
                      <circle r="44" fill="none" stroke={isSender ? '#FF7A45' : '#FFC700'} strokeWidth="2" opacity="0.7" />
                    )}
                    <rect
                      x="-84"
                      y="-28"
                      width="168"
                      height="56"
                      rx="12"
                      fill="#0c1427"
                      stroke={pos.color}
                      strokeWidth={isSender || isReceiver ? 2.5 : 1.4}
                    />
                    <text x="0" y="-8" textAnchor="middle" fill={pos.color} fontSize="10.5" fontWeight="700" fontFamily="JetBrains Mono">
                      {ag.id} • {ag.status}
                    </text>
                    <text x="0" y="7" textAnchor="middle" fill="#F3F1EA" fontSize="9.8" fontWeight="600">
                      {ag.name.replace(/^AUTOGET\s+/i, '')}
                    </text>
                    <text x="0" y="20" textAnchor="middle" fill="#9AA3AD" fontSize="9" fontFamily="JetBrains Mono">
                      {ag.decisions_count} dec • ${ag.operating_cost_usd.toFixed(2)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {activeMsg && (
            <div className="mt-3 p-3.5 rounded-xl bg-slate-900/90 border border-cyan-500/30">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <span className="text-cyan-300 font-bold">
                  {activeMsg.message_id}: {activeMsg.sender} → {activeMsg.recipient} [{activeMsg.message_type}]
                </span>
                <span className="text-slate-400">
                  Priority {activeMsg.priority} • Status {activeMsg.status} • Corr {activeMsg.correlation_id}
                </span>
              </div>
              <div className="text-xs font-semibold text-white mt-1">{activeMsg.subject}</div>
              <div className="text-xs text-slate-300 mt-0.5">{activeMsg.content}</div>
              <input
                type="range"
                min={0}
                max={Math.max(0, messages.length - 1)}
                value={replayIdx}
                onChange={(e) => {
                  setPlaying(false);
                  setReplayIdx(Number(e.target.value));
                }}
                className="w-full mt-2 accent-cyan-400"
              />
            </div>
          )}
        </div>

        {/* Message Bus Stream & Active Tasks */}
        <div className="lg:col-span-4 space-y-4">
          <div className="autoget-card rounded-2xl p-4">
            <h2 className="text-sm font-semibold text-white mb-2.5">
              Delegated Task Queue ({(data.tasks || []).length})
            </h2>
            <div className="space-y-2 max-h-44 overflow-y-auto">
              {(data.tasks || []).map((t: any) => (
                <div key={t.id} className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 text-xs">
                  <div className="flex justify-between font-mono text-[10px] text-purple-300">
                    <span>{t.task_code} → {t.assigned_agent_id}</span>
                    <span>{t.priority} • {t.status}</span>
                  </div>
                  <div className="font-semibold text-white mt-0.5">{t.title}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="autoget-card rounded-2xl p-4">
            <h2 className="text-sm font-semibold text-white mb-2.5">
              Message log
            </h2>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {(data.messages || []).map((m: any) => (
                <div key={m.id} className="p-2.5 rounded-xl border border-slate-800 bg-slate-900/70 text-xs">
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="text-cyan-300 font-bold">
                      {m.message_id}: {m.sender} <ArrowRight className="w-2.5 h-2.5 inline" /> {m.recipient}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-950 text-emerald-300">{m.status}</span>
                  </div>
                  <div className="font-mono text-[10px] text-purple-300 mt-0.5">{m.message_type}</div>
                  <div className="font-semibold text-white mt-0.5">{m.subject}</div>
                  <p className="text-[11px] text-slate-300 mt-0.5">{m.content}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
