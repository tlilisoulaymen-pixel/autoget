import React from 'react';
import { Crown, ChevronRight, Radio } from 'lucide-react';
import { Agent } from '../../types';
import { fmtUsd } from '../../api/client';
import { AgentStatusIndicator } from './AgentStatusIndicator';

interface OrchestratorCardProps {
  agent: (Agent & { display_status?: string; status_reason?: string }) | undefined;
  activeCommCount: number;
  selected: boolean;
  onSelect: () => void;
}

export const OrchestratorCard: React.FC<OrchestratorCardProps> = ({
  agent,
  activeCommCount,
  selected,
  onSelect,
}) => {
  const status = agent?.display_status || agent?.status || 'ONLINE';
  const isOrchestrating = status === 'ONLINE' || status === 'WORKING' || activeCommCount > 0;

  return (
    <div className="flex flex-col items-center">
      <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-purple-300/90 mb-2.5 flex items-center gap-2">
        <span className="h-px w-8 bg-purple-500/40" />
        <span>LEVEL 1 — CENTRAL ORCHESTRATION</span>
        <span className="h-px w-8 bg-purple-500/40" />
      </div>

      <button
        type="button"
        onClick={onSelect}
        className={`w-full max-w-2xl text-left rounded-2xl bg-[#0c1326] border transition-all p-5 relative overflow-hidden group ${
          selected
            ? 'border-purple-400 shadow-[0_0_32px_rgba(168,85,247,0.28)]'
            : 'border-purple-500/40 hover:border-purple-400/75 shadow-[0_12px_32px_-12px_rgba(168,85,247,0.22)]'
        }`}
      >
        {/* Top subtle purple accent bar */}
        <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-purple-400 to-transparent" />

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="relative flex items-center justify-center w-12 h-12 rounded-2xl bg-purple-500/15 border border-purple-400/40 shrink-0">
              {isOrchestrating && (
                <span className="absolute inset-0 rounded-2xl border border-purple-400/40 animate-ping opacity-30" />
              )}
              <Crown className="w-6 h-6 text-purple-300" />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-white">
                  CEO — MASTER ORCHESTRATOR
                </h2>
                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-200 border border-purple-400/35">
                  {agent?.id || 'CEO-001'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {agent?.name || 'AUTOGEt Executive Intelligence'} • Coordinates all 7 specialized agents
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <AgentStatusIndicator status={status} size="md" />
          </div>
        </div>

        {/* Core Responsibilities Pills */}
        <div className="flex flex-wrap items-center gap-2 mt-4">
          {['Delegation', 'Coordination', 'Governance'].map((resp) => (
            <span
              key={resp}
              className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-slate-950/90 border border-purple-500/25 text-purple-200"
            >
              • {resp}
            </span>
          ))}
          <span className="ml-auto flex items-center gap-1.5 text-[11px] font-mono text-cyan-300">
            <Radio className={`w-3.5 h-3.5 ${isOrchestrating ? 'text-purple-400 animate-pulse' : 'text-slate-500'}`} />
            <span>
              {activeCommCount > 0
                ? `${activeCommCount} active bus stream(s)`
                : 'Orchestration bus nominal'}
            </span>
          </span>
        </div>

        {/* Live Task & Telemetry Footer */}
        <div className="mt-3.5 pt-3 border-t border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-slate-300 truncate max-w-md">
            <span className="font-mono text-slate-500 mr-1.5">Active Directive:</span>
            <span>{agent?.status_reason || agent?.current_task || 'Monitoring company operations'}</span>
          </div>
          <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
            <span>{agent?.decisions_count ?? 0} decisions</span>
            <span className="text-purple-300 font-semibold">{fmtUsd(agent?.operating_cost_usd ?? 0)}</span>
            <span className="inline-flex items-center gap-0.5 text-cyan-300 group-hover:translate-x-0.5 transition">
              Inspect <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      </button>
    </div>
  );
};
