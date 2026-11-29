import React from 'react';
import { Activity, AlertTriangle, ArrowRight, ShieldAlert, X } from 'lucide-react';
import { Agent, AlertItem, ApprovalRequest, PageKey, PipelineStageSummary } from '../types';
import { fmtUsd } from '../api/client';
import { PIPELINE_STAGE_META, shortAgentName } from '@/lib/systems';
import { Button, IconButton } from '@/components/ui/kit';
import { cn } from '@/lib/utils';

interface RightAgentPanelProps {
  agents: Agent[];
  pipeline?: PipelineStageSummary | null;
  alerts: AlertItem[];
  pendingApprovals: ApprovalRequest[];
  aiSpendMtd: number;
  aiBudgetMonthly: number;
  onSelectAgent: (agentId: string) => void;
  onNavigate: (page: PageKey) => void;
  /** Shown when true: docked beside the page on wide screens, as a drawer on smaller ones. */
  open: boolean;
  onClose: () => void;
}

const STATUS_DOT: Record<Agent['status'], string> = {
  WORKING: 'bg-cyan-400 animate-pulse',
  ONLINE: 'bg-emerald-400',
  BLOCKED: 'bg-red-400 animate-pulse',
  IDLE: 'bg-slate-500',
};
const STATUS_BADGE: Record<Agent['status'], string> = {
  WORKING: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
  ONLINE: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  BLOCKED: 'border-red-500/40 bg-red-500/15 text-red-300',
  IDLE: 'border-slate-700 bg-slate-800/80 text-slate-400',
};
const STATUS_LABEL: Record<Agent['status'], string> = { WORKING: 'Working', ONLINE: 'Online', BLOCKED: 'Blocked', IDLE: 'Idle' };

export const RightAgentPanel: React.FC<RightAgentPanelProps> = ({
  agents, pipeline = null, alerts, pendingApprovals, aiSpendMtd, aiBudgetMonthly, onSelectAgent, onNavigate, open, onClose,
}) => {
  const openAlerts = alerts.filter((a) => a.resolution_status !== 'RESOLVED');
  const working = agents.filter((a) => a.status === 'WORKING').length;
  const budgetPct = aiBudgetMonthly > 0 ? Math.min(100, (aiSpendMtd / aiBudgetMonthly) * 100) : 0;

  const stageKey = pipeline?.current_stage || null;
  const stageMeta = stageKey ? PIPELINE_STAGE_META[stageKey] : null;
  const stageNum = pipeline && pipeline.stage_index >= 0 ? pipeline.stage_index + 1 : 0;
  const totalStages = pipeline?.total_stages || 10;
  const stageAgentIds = new Set<string>(stageMeta?.agents || []);
  const activeProject = pipeline?.active_project || null;
  const latestHandoff = pipeline?.recent_handoffs?.[0] || null;

  const go = (p: PageKey) => { onNavigate(p); if (window.innerWidth < 1280) onClose(); };

  const body = (
    <div className="flex h-full w-[300px] shrink-0 flex-col border-l border-slate-800 bg-[#0D0F13]">
      <div className="flex items-center justify-between gap-2 px-4 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-white">Agents & Pipeline</h2>
          <p className="text-xs text-slate-500">{working} of {agents.length} working</p>
        </div>
        <IconButton icon={X} label="Close agents panel" size="sm" onClick={onClose} />
      </div>

      {/* Current Pipeline Stage Banner */}
      <button
        type="button"
        onClick={() => go('agent-map')}
        className="mx-4 mb-3 rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-left transition-colors hover:border-cyan-500/40"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
            <Activity className={cn('size-3.5', working > 0 ? 'animate-pulse text-cyan-400' : 'text-emerald-400')} />
            {stageNum > 0 ? `Stage ${stageNum} of ${totalStages}` : 'Standby'}
          </span>
          {activeProject && (
            <span className="font-mono text-[10px] text-slate-400">{activeProject.progress_pct}%</span>
          )}
        </div>
        <div className="mt-1 truncate text-xs font-semibold text-slate-100">
          {stageMeta ? stageMeta.label : 'Awaiting trigger'}
        </div>
        {activeProject && (
          <div className="mt-0.5 truncate text-[11px] text-slate-400" title={activeProject.title}>
            {activeProject.title}
          </div>
        )}
        <div className="mt-2 flex items-center gap-1" aria-hidden="true">
          {Array.from({ length: totalStages }).map((_, i) => {
            const stepNum = i + 1;
            const isDone = stageNum > 0 && stepNum < stageNum;
            const isCurrent = stageNum > 0 && stepNum === stageNum;
            return (
              <span
                key={i}
                className={cn(
                  'h-1 flex-1 rounded-full',
                  isCurrent ? 'bg-cyan-400' : isDone ? 'bg-emerald-500/80' : 'bg-slate-800',
                )}
              />
            );
          })}
        </div>
        {latestHandoff && (
          <div className="mt-2 flex items-center gap-1.5 truncate border-t border-slate-800/80 pt-1.5 text-[10px] text-slate-400">
            <span className="font-mono text-cyan-300">{latestHandoff.from_agent_id.replace('-001', '')}</span>
            <ArrowRight className="size-2.5 shrink-0 text-slate-600" />
            <span className="font-mono text-emerald-300">{latestHandoff.to_agent_id.replace('-001', '')}</span>
            <span className="truncate text-slate-500">· {latestHandoff.subject}</span>
          </div>
        )}
      </button>

      {/* AI spend this month */}
      <div className="mx-4 mb-3">
        <div className="flex items-baseline justify-between text-xs">
          <span className="text-slate-400">AI spend this month</span>
          <span className="font-mono text-slate-200">{fmtUsd(aiSpendMtd)} <span className="text-slate-500">/ {fmtUsd(aiBudgetMonthly, 0)}</span></span>
        </div>
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-800" role="progressbar" aria-label="AI budget used" aria-valuenow={Math.round(budgetPct)} aria-valuemin={0} aria-valuemax={100}>
          <div className={'h-full rounded-full ' + (budgetPct > 85 ? 'bg-red-400' : budgetPct > 60 ? 'bg-amber-400' : 'bg-cyan-500')} style={{ width: budgetPct + '%' }} />
        </div>
      </div>

      {pendingApprovals.length > 0 && (
        <button onClick={() => go('governance')}
          className="mx-4 mb-3 flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-400/10 p-3 text-left transition-colors hover:border-amber-400/60">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-300" strokeWidth={1.75} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold text-amber-200">
              {pendingApprovals.length === 1 ? '1 decision waits for you' : `${pendingApprovals.length} decisions wait for you`}
            </span>
            <span className="mt-0.5 block truncate text-xs text-slate-300">{pendingApprovals[0].proposed_action}</span>
          </span>
          <ArrowRight className="mt-0.5 size-4 shrink-0 text-amber-300" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}

      <ul className="flex-1 space-y-1 overflow-y-auto px-2 pb-3">
        {agents.map((ag) => {
          const isLead = stageAgentIds.has(ag.id);
          return (
            <li key={ag.id}>
              <button onClick={() => onSelectAgent(ag.id)}
                className={cn(
                  'group w-full rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-[#161A20]',
                  ag.status === 'WORKING' && 'bg-cyan-500/5 ring-1 ring-cyan-500/25',
                  isLead && ag.status !== 'WORKING' && 'bg-emerald-500/5 ring-1 ring-emerald-500/20',
                )}>
                <span className="flex items-center gap-2">
                  <span className={'size-2 shrink-0 rounded-full ' + STATUS_DOT[ag.status]} title={STATUS_LABEL[ag.status]} />
                  <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-100">{shortAgentName(ag)}</span>
                  <span className={cn('rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase', STATUS_BADGE[ag.status])}>
                    {STATUS_LABEL[ag.status]}
                  </span>
                </span>
                <span className="mt-1 block truncate pl-[16px] text-xs text-slate-300" title={ag.current_task}>
                  {ag.current_task || 'Standing by'}
                </span>
                {(ag.last_decision || ag.last_action) && (
                  <span className="mt-0.5 block truncate pl-[16px] text-[11px] text-slate-500" title={ag.last_decision || ag.last_action}>
                    {ag.last_decision || ag.last_action}
                  </span>
                )}
              </button>
            </li>
          );
        })}

        {openAlerts.length > 0 && (
          <li className="px-2.5 pt-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <ShieldAlert className="size-3.5 text-red-400" strokeWidth={1.75} aria-hidden="true" /> Open alerts
            </div>
            <ul className="space-y-1.5">
              {openAlerts.slice(0, 3).map((al) => (
                <li key={al.id} className="flex items-start gap-2 text-xs">
                  <span className={'mt-1.5 size-1.5 shrink-0 rounded-full ' + (al.severity === 'RED' ? 'bg-red-400' : 'bg-amber-400')} />
                  <span className="line-clamp-2 text-slate-300">{al.title}</span>
                </li>
              ))}
            </ul>
          </li>
        )}
      </ul>

      <div className="border-t border-slate-800 p-3">
        <Button variant="secondary" size="sm" className="w-full" iconRight={ArrowRight} onClick={() => go('decisions')}>
          Explore decisions
        </Button>
      </div>
    </div>
  );

  if (!open) return null;
  return (
    <>
      <aside className="sticky top-0 hidden h-screen xl:block" aria-label="Agents">{body}</aside>
      <div className="fixed inset-0 z-50 flex justify-end xl:hidden">
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onClose} />
        <aside className="relative z-10 h-full" aria-label="Agents">{body}</aside>
      </div>
    </>
  );
};
