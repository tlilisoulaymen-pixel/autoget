import React from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  ChevronRight,
  Cpu,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { Agent, AlertItem, ApprovalRequest, PageKey } from '../types';
import { fmtUsd } from '../api/client';

interface RightAgentPanelProps {
  agents: Agent[];
  alerts: AlertItem[];
  pendingApprovals: ApprovalRequest[];
  aiSpendMtd: number;
  aiBudgetMonthly: number;
  onSelectAgent: (agentId: string) => void;
  onNavigate: (page: PageKey) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const RightAgentPanel: React.FC<RightAgentPanelProps> = ({
  agents,
  alerts,
  pendingApprovals,
  aiSpendMtd,
  aiBudgetMonthly,
  onSelectAgent,
  onNavigate,
  mobileOpen,
  onCloseMobile,
}) => {
  const totalTokens = agents.reduce((acc, a) => acc + (a.tokens_used || 0), 0);
  const openAlerts = alerts.filter((a) => a.resolution_status !== 'RESOLVED');

  const statusBadge = (st: Agent['status']) => {
    switch (st) {
      case 'WORKING':
        return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35';
      case 'ONLINE':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
      case 'BLOCKED':
        return 'bg-red-500/15 text-red-300 border-red-500/35';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  const panelBody = (
    <div className="flex flex-col h-full w-80 bg-[#070b16] border-l border-slate-800/90 shrink-0">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800/80">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-purple-500/15 border border-purple-500/30">
            <Bot className="w-4 h-4 text-purple-300" />
          </div>
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-white">AI Operations</h2>
            <p className="text-[10px] font-mono text-slate-400">{agents.length} Autonomous Specialists</p>
          </div>
        </div>
        <button
          onClick={onCloseMobile}
          className="xl:hidden p-1 rounded-lg text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Token & AI Operating Cost Telemetry */}
      <div className="grid grid-cols-2 gap-2 p-3 border-b border-slate-800/80 bg-[#090f1f]">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2">
          <div className="text-[10px] text-slate-400 flex items-center gap-1">
            <Cpu className="w-3 h-3 text-purple-400" /> Tokens Used
          </div>
          <div className="text-xs font-mono font-bold text-slate-100 mt-0.5">
            {totalTokens.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2">
          <div className="text-[10px] text-slate-400 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-cyan-400" /> AI Cost MTD
          </div>
          <div className="text-xs font-mono font-bold text-cyan-300 mt-0.5">
            {fmtUsd(aiSpendMtd)} <span className="text-[10px] text-slate-500">/ {fmtUsd(aiBudgetMonthly, 0)}</span>
          </div>
        </div>
      </div>

      {/* Pending Escalations Banner */}
      {pendingApprovals.length > 0 && (
        <div className="mx-3 mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              {pendingApprovals.length} Owner Escalation(s)
            </span>
            <button
              onClick={() => onNavigate('governance')}
              className="text-[10px] font-mono underline text-amber-200 hover:text-white"
            >
              Review
            </button>
          </div>
          <p className="text-[11px] text-slate-300 mt-1 line-clamp-2">
            {pendingApprovals[0].proposed_action}
          </p>
        </div>
      )}

      {/* Active Fleet Cards */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {agents.map((ag) => (
          <button
            key={ag.id}
            onClick={() => onSelectAgent(ag.id)}
            className="w-full text-left rounded-xl border border-slate-800/90 bg-slate-900/60 hover:bg-slate-900 hover:border-cyan-500/40 p-2.5 transition group"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[11px] font-mono font-bold text-purple-300 shrink-0">{ag.id}</span>
                <span className="text-xs font-semibold text-slate-100 truncate">{ag.name}</span>
              </div>
              <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${statusBadge(ag.status)}`}>
                {ag.status}
              </span>
            </div>

            {ag.niche_domain && (
              <div className="mt-1 inline-block text-[9px] font-mono px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/25">
                NICHE: {ag.niche_domain}
              </div>
            )}

            <div className="mt-1.5 text-[11px] text-slate-300 line-clamp-2 leading-snug">
              <span className="text-slate-500 font-mono">Task: </span>
              {ag.current_task}
            </div>
            <div className="mt-1 text-[10px] text-cyan-300/90 line-clamp-1 font-mono">
              ↳ {ag.last_decision}
            </div>

            <div className="mt-2 pt-1.5 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span>{ag.tokens_used.toLocaleString()} tok</span>
              <span>{fmtUsd(ag.operating_cost_usd)}</span>
              <span className="text-emerald-400">{ag.success_rate}% Pass</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 transition" />
            </div>
          </button>
        ))}

        {/* Critical Alerts Feed */}
        {openAlerts.length > 0 && (
          <div className="pt-2">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-red-400" /> Active Critical Alerts
            </div>
            <div className="space-y-1.5">
              {openAlerts.slice(0, 3).map((al) => (
                <div
                  key={al.id}
                  className={`rounded-lg border p-2 text-[11px] ${
                    al.severity === 'RED'
                      ? 'border-red-500/35 bg-red-500/10 text-red-200'
                      : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="font-bold">{al.severity}</span>
                    <span>{al.detecting_agent_id}</span>
                  </div>
                  <div className="font-medium mt-0.5 line-clamp-2">{al.title}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="p-2.5 border-t border-slate-800/80 bg-[#050811]">
        <button
          onClick={() => onNavigate('decisions')}
          className="w-full py-1.5 px-3 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/35 text-purple-200 text-xs font-medium flex items-center justify-center gap-1.5 transition"
        >
          <Activity className="w-3.5 h-3.5" />
          <span>Open Decision Explorer</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden xl:block h-screen sticky top-0">{panelBody}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 xl:hidden flex justify-end">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{panelBody}</div>
        </div>
      )}
    </>
  );
};
