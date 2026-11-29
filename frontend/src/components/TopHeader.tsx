import React, { useEffect, useRef, useState } from 'react';
import { Activity, ArrowRight, Bell, Bot, Building2, ChevronDown, ChevronLeft, ChevronRight, FastForward, LogOut, Menu, Mic, Pause, Play, RotateCcw, Scale, Settings } from 'lucide-react';
import { Agent, FinancialSummary, PageKey, PipelineStageSummary, User } from '../types';
import { fmtUsd } from '../api/client';
import { PIPELINE_STAGE_META, WORKFLOW_AGENT_ORDER, shortAgentName } from '@/lib/systems';
import { Button, IconButton } from '@/components/ui/kit';
import { cn } from '@/lib/utils';

interface TopHeaderProps {
  user: User;
  financial: FinancialSummary | null;
  agents?: Agent[];
  pipeline?: PipelineStageSummary | null;
  openAlertsCount: number;
  criticalAlertsCount: number;
  pendingApprovalsCount: number;
  simAutoPlaying: boolean;
  simSpeedMs: number;
  agentsPanelOpen: boolean;
  guideOpen?: boolean;
  settingsOpen: boolean;
  activeBizName?: string;
  activeMode?: string;
  profileName?: string;
  profileRoleTitle?: string;
  onToggleAutoPlay: () => void;
  onChangeSimSpeed: (ms: number) => void;
  onStepDay: (days: number) => void;
  onResetSim: () => void;
  onRunSimulationMode: () => void;
  onOpenNotifications: () => void;
  onNavigate: (page: PageKey) => void;
  onSelectAgent?: (agentId: string) => void;
  onLogout: () => void;
  onToggleMobileMenu: () => void;
  onToggleRightPanel: () => void;
  onToggleGuide?: () => void;
  onToggleSettings: () => void;
  onOpenLinkBusiness: () => void;
}

const SPEEDS = [
  { ms: 4000, label: '1×' },
  { ms: 1800, label: '5×' },
  { ms: 800, label: '15×' },
];

const STATUS: Record<string, { label: string; dot: string; text: string }> = {
  OPERATIONAL: { label: 'All systems normal', dot: 'bg-emerald-400', text: 'text-emerald-300' },
  ELEVATED_RISK: { label: 'Elevated risk', dot: 'bg-amber-400', text: 'text-amber-300' },
  INCIDENT_ACTIVE: { label: 'Incident active', dot: 'bg-red-400', text: 'text-red-300' },
};

function initials(u: User) {
  const n = (u.full_name || u.honorific_name || u.email || '?').replace(/^(Mr|Mrs|Ms|Dr)\.?\s+/i, '');
  return n.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
}

const UserMenu: React.FC<{ user: User; profileName?: string; profileRoleTitle?: string; onLogout: () => void }> = ({ user, profileName, profileRoleTitle, onLogout }) => {
  const displayName = profileName || user.honorific_name || user.full_name;
  const displayFull = profileName || user.full_name;
  const displayRole = profileRoleTitle || (user.role === 'OWNER' ? 'Owner' : 'Observer');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
        className="flex h-9 items-center gap-2 rounded-[10px] border border-slate-800 bg-slate-900 pl-1 pr-2 transition-colors hover:border-slate-600">
        <span className="flex size-7 items-center justify-center rounded-lg bg-cyan-500 font-mono text-[11px] font-bold text-[#141414]">{initials({ ...user, full_name: displayFull })}</span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block text-xs font-semibold text-slate-100">{displayName}</span>
          <span className="block text-[10px] text-slate-500">{displayRole}</span>
        </span>
        <ChevronDown className="hidden size-3.5 text-slate-500 sm:block" strokeWidth={1.75} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-11 z-40 w-60 rounded-xl border border-slate-700 bg-[#12151A] p-1.5 shadow-2xl">
          <div className="px-2.5 py-2">
            <div className="text-sm font-semibold text-slate-100">{displayFull}</div>
            <div className="truncate text-xs text-slate-500">{user.email}</div>
          </div>
          <div className="my-1 h-px bg-slate-800" />
          <button role="menuitem" onClick={onLogout}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-slate-200 hover:bg-red-400/10 hover:text-red-300">
            <LogOut className="size-4" strokeWidth={1.75} aria-hidden="true" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
};

export const TopHeader: React.FC<TopHeaderProps> = ({
  user, financial, agents = [], pipeline = null, openAlertsCount, criticalAlertsCount, pendingApprovalsCount, simAutoPlaying, simSpeedMs, agentsPanelOpen, guideOpen = false, settingsOpen,
  activeBizName, activeMode, profileName, profileRoleTitle,
  onToggleAutoPlay, onChangeSimSpeed, onStepDay, onResetSim, onRunSimulationMode, onOpenNotifications, onNavigate, onSelectAgent, onLogout, onToggleMobileMenu, onToggleRightPanel, onToggleGuide, onToggleSettings,
  onOpenLinkBusiness,
}) => {
  const isOwner = user.role === 'OWNER';
  const day = financial?.current_day ?? 8;
  const status = STATUS[financial?.system_status || 'OPERATIONAL'] || STATUS.OPERATIONAL;
  const escUsed = financial?.escalations_used_month ?? 0;
  const escLimit = financial?.escalation_monthly_limit ?? 5;
  const profit = financial?.net_profit ?? 0;

  const agentById = new Map(agents.map((a) => [a.id, a]));
  const orderedAgents: Agent[] = WORKFLOW_AGENT_ORDER
    .map((id) => agentById.get(id))
    .filter((a): a is Agent => Boolean(a));
  const displayAgents = orderedAgents.length > 0 ? orderedAgents : agents;

  const stageKey = pipeline?.current_stage || null;
  const stageMeta = stageKey ? PIPELINE_STAGE_META[stageKey] : null;
  const stageNum = pipeline && pipeline.stage_index >= 0 ? pipeline.stage_index + 1 : 0;
  const totalStages = pipeline?.total_stages || 10;
  const workingAgents = displayAgents.filter((a) => a.status === 'WORKING');
  const blockedAgents = displayAgents.filter((a) => a.status === 'BLOCKED');
  const activeStageAgentIds = new Set<string>(stageMeta?.agents || []);
  const latestHandoff = pipeline?.recent_handoffs?.[0] || null;
  const activeProject = pipeline?.active_project || null;

  const kpis: Array<{ label: string; value: string; tone?: string }> = [
    { label: 'Available cash', value: fmtUsd(financial?.available_cash) },
    { label: 'Reserved', value: fmtUsd(financial?.reserved_cash) },
    { label: 'Receivables', value: fmtUsd(financial?.pending_receivables) },
    { label: 'Liabilities', value: fmtUsd(financial?.outstanding_liabilities) },
    { label: 'Revenue', value: fmtUsd(financial?.total_revenue) },
    { label: 'Expenses', value: fmtUsd(financial?.total_expenses) },
    { label: 'Net profit', value: `${fmtUsd(profit)} · ${financial?.profit_margin_pct ?? 0}%`, tone: profit === 0 ? 'text-slate-300' : profit > 0 ? 'text-emerald-400' : 'text-red-400' },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#0D0F13]/95 backdrop-blur-md">
      <div className="flex items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-6">
        <IconButton icon={Menu} label="Open navigation" className="lg:hidden" onClick={onToggleMobileMenu} />

        {/* Mode / Simulation */}
        {activeMode === 'SIMULATION' ? (
          <div className="flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/5 p-1">
            <div className="flex items-center gap-2 px-2" title={`Simulated day ${day} of 30`}>
              <span className="whitespace-nowrap font-mono text-xs font-semibold text-amber-200">Sim Day {day}<span className="text-slate-500">/30</span></span>
              <span className="hidden h-1 w-14 overflow-hidden rounded-full bg-slate-800 md:block" aria-hidden="true">
                <span className="block h-full rounded-full bg-amber-400" style={{ width: `${Math.min(100, (day / 30) * 100)}%` }} />
              </span>
            </div>
            {isOwner && (
              <>
                <Button size="sm" variant={simAutoPlaying ? 'secondary' : 'primary'} icon={simAutoPlaying ? Pause : Play} onClick={onToggleAutoPlay}
                  title={simAutoPlaying ? 'Pause the simulation' : 'Run the 30-day simulation'}>
                  <span className="hidden sm:inline">{simAutoPlaying ? 'Pause' : 'Run'}</span>
                </Button>
                <div role="group" aria-label="Simulation speed" className="hidden items-center rounded-lg bg-slate-950/60 p-0.5 md:flex">
                  {SPEEDS.map((s) => (
                    <button key={s.ms} type="button" aria-pressed={simSpeedMs === s.ms} onClick={() => onChangeSimSpeed(s.ms)}
                      className={cn('h-7 rounded-md px-2 font-mono text-[11px] font-semibold transition-colors',
                        simSpeedMs === s.ms ? 'bg-slate-800 text-slate-100' : 'text-slate-500 hover:text-slate-200')}>
                      {s.label}
                    </button>
                  ))}
                </div>
                <IconButton icon={FastForward} label="Advance one day" size="sm" onClick={() => onStepDay(1)} className="border-transparent bg-transparent" />
                <IconButton icon={RotateCcw} label="Reset to day 8" size="sm" onClick={onResetSim} className="hidden border-transparent bg-transparent sm:inline-flex" />
              </>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 p-1">
            <span className="flex items-center gap-1.5 px-2.5 text-xs font-semibold text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              Production
            </span>
            {isOwner && (
              <Button size="sm" variant="secondary" icon={Play} onClick={onRunSimulationMode}
                title="Switch to Simulation Mode and stream 30-day dynamic flow">
                <span className="hidden sm:inline">Run Simulation</span>
              </Button>
            )}
          </div>
        )}

        <div className="flex-1" />

        {/* Status */}
        <div className={cn('hidden items-center gap-2 whitespace-nowrap text-xs font-medium', agentsPanelOpen ? '2xl:flex' : 'lg:flex', status.text)} role="status">
          <span className={cn('size-2 rounded-full', status.dot, status.dot !== 'bg-emerald-400' && 'animate-pulse')} />
          {status.label}
        </div>

        <button type="button" onClick={() => onNavigate('governance')} title="Owner escalations used this month (limit 5)"
          className={cn('hidden h-9 items-center gap-2 whitespace-nowrap rounded-[10px] border px-3 text-xs font-semibold transition-colors md:flex',
            pendingApprovalsCount > 0 ? 'border-amber-400/40 bg-amber-400/10 text-amber-200 hover:border-amber-400/70' : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600')}>
          <Scale className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>{pendingApprovalsCount > 0 ? `${pendingApprovalsCount} to approve` : 'Board'}</span>
          <span className={cn('font-mono', escUsed >= escLimit ? 'text-red-300' : 'text-slate-500')}>{escUsed}/{escLimit}</span>
        </button>

        {/* Connect Business button */}
        <button
          type="button"
          onClick={onOpenLinkBusiness}
          className="hidden h-9 items-center gap-2 whitespace-nowrap rounded-[10px] border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-300 transition-colors hover:border-slate-500 hover:text-slate-100 md:flex"
          title="Connect or switch your linked business"
        >
          <Building2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span className="hidden lg:inline">{activeBizName || 'Connect Business'}</span>
          <span
            className={cn('size-2 rounded-full', activeMode === 'SIMULATION' ? 'bg-amber-400' : 'bg-emerald-400')}
            title={activeMode || 'PRODUCTION'}
          />
        </button>

        {onToggleGuide && (
          <button
            type="button"
            onClick={onToggleGuide}
            aria-pressed={guideOpen}
            title="Toggle 3D Talking Voice Guide Assistant"
            className={cn(
              'hidden h-9 items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-2.5 text-xs font-semibold transition-colors sm:flex',
              guideOpen
                ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-cyan-500/40 hover:text-cyan-200',
            )}
          >
            <Mic className="size-3.5 text-cyan-400" strokeWidth={1.85} aria-hidden="true" />
            <span className="hidden xl:inline">3D Guide</span>
          </button>
        )}
        <IconButton icon={Bell} label="Alerts" badge={openAlertsCount} badgeTone={criticalAlertsCount > 0 ? 'red' : 'amber'} onClick={onOpenNotifications} />
        <IconButton icon={Bot} label={agentsPanelOpen ? 'Hide agents panel' : 'Show agents panel'} active={agentsPanelOpen} onClick={onToggleRightPanel} />
        <button
          type="button"
          onClick={onToggleSettings}
          aria-expanded={settingsOpen}
          title={settingsOpen ? 'Close settings panel' : 'Open settings panel'}
          className={cn(
            'flex h-9 items-center gap-1 rounded-[10px] border px-2.5 text-xs font-semibold transition-colors',
            settingsOpen
              ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300'
              : 'border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600 hover:text-slate-100',
          )}
        >
          <Settings className="size-4" strokeWidth={1.75} aria-hidden="true" />
          {settingsOpen ? <ChevronRight className="size-3.5" /> : <ChevronLeft className="size-3.5" />}
        </button>
        <UserMenu user={user} profileName={profileName} profileRoleTitle={profileRoleTitle} onLogout={onLogout} />
      </div>

      {/* Company finances (always visible) */}
      <dl className="flex gap-x-7 overflow-x-auto border-t border-slate-800/80 px-4 py-2 sm:px-6">
        {kpis.map((k) => (
          <div key={k.label} className="shrink-0">
            <dt className="text-[11px] text-slate-500">{k.label}</dt>
            <dd className={cn('font-mono text-[13px] font-semibold', k.tone || 'text-slate-100')}>{k.value}</dd>
          </div>
        ))}
      </dl>

      {/* Fluent Agent Workflow & Live System Stage Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/70 bg-[#0A0C10]/90 px-4 py-1.5 sm:px-6">
        {/* Current System Stage Indicator */}
        <button
          type="button"
          onClick={() => onNavigate('agent-map')}
          title={activeProject ? `Active: ${activeProject.title} (${activeProject.progress_pct}%) — Click to view Agent Map` : 'Open Agent Workflow Map'}
          className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1 text-left transition-colors hover:border-cyan-500/40"
        >
          <span className="flex items-center gap-1.5">
            <Activity
              className={cn(
                'size-3.5 shrink-0',
                blockedAgents.length > 0
                  ? 'text-red-400 animate-pulse'
                  : workingAgents.length > 0 || simAutoPlaying
                  ? 'text-cyan-400 animate-pulse'
                  : stageKey
                  ? 'text-emerald-400'
                  : 'text-slate-500',
              )}
            />
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
              {stageNum > 0 ? `Stage ${stageNum}/${totalStages}` : activeMode === 'PRODUCTION' ? 'Standby' : 'Ready'}
            </span>
          </span>

          <span className="text-xs font-semibold text-slate-100">
            {stageMeta ? stageMeta.label : activeMode === 'PRODUCTION' ? 'Awaiting Live Trigger' : 'Pipeline Idle'}
          </span>

          {/* 10-step micro pipeline progress bar */}
          <span className="hidden items-center gap-0.5 sm:flex" aria-hidden="true">
            {Array.from({ length: totalStages }).map((_, i) => {
              const stepNum = i + 1;
              const isDone = stageNum > 0 && stepNum < stageNum;
              const isCurrent = stageNum > 0 && stepNum === stageNum;
              return (
                <span
                  key={i}
                  className={cn(
                    'h-1.5 w-2.5 rounded-xs transition-all',
                    isCurrent
                      ? 'bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.8)]'
                      : isDone
                      ? 'bg-emerald-500/80'
                      : 'bg-slate-800',
                  )}
                />
              );
            })}
          </span>

          {activeProject && (
            <span className="hidden max-w-[160px] truncate font-mono text-[10px] text-slate-400 xl:inline">
              · {activeProject.title} ({activeProject.progress_pct}%)
            </span>
          )}
        </button>

        {/* Fluent 8-Agent Workflow Chain */}
        {displayAgents.length > 0 && (
          <div className="flex flex-1 items-center gap-1 overflow-x-auto py-0.5" aria-label="Agent workflow pipeline">
            {displayAgents.map((ag, idx) => {
              const isWorking = ag.status === 'WORKING';
              const isBlocked = ag.status === 'BLOCKED';
              const isStageLead = activeStageAgentIds.has(ag.id);
              const isOnline = ag.status === 'ONLINE';
              return (
                <React.Fragment key={ag.id}>
                  <button
                    type="button"
                    onClick={() => (onSelectAgent ? onSelectAgent(ag.id) : onToggleRightPanel())}
                    title={`${shortAgentName(ag)} (${ag.status}) — ${ag.current_task || 'Standing by'}`}
                    className={cn(
                      'group flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-all',
                      isBlocked
                        ? 'border-red-500/50 bg-red-500/10 text-red-200'
                        : isWorking
                        ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200 shadow-[0_0_10px_rgba(34,211,238,0.18)]'
                        : isStageLead
                        ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200'
                        : isOnline
                        ? 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600 hover:text-white'
                        : 'border-slate-800/70 bg-slate-950/60 text-slate-500 hover:border-slate-700 hover:text-slate-300',
                    )}
                  >
                    <span
                      className={cn(
                        'size-1.5 shrink-0 rounded-full',
                        isBlocked
                          ? 'bg-red-400 animate-pulse'
                          : isWorking
                          ? 'bg-cyan-400 animate-ping'
                          : isStageLead || isOnline
                          ? 'bg-emerald-400'
                          : 'bg-slate-600',
                      )}
                    />
                    <span className="whitespace-nowrap">{shortAgentName(ag)}</span>
                    {isWorking && (
                      <span className="hidden font-mono text-[9px] uppercase text-cyan-300 2xl:inline">Active</span>
                    )}
                  </button>
                  {idx < displayAgents.length - 1 && (
                    <ChevronRight
                      className={cn(
                        'size-3 shrink-0',
                        isWorking || isStageLead ? 'text-cyan-400/80' : 'text-slate-700',
                      )}
                      aria-hidden="true"
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}

        {/* Right Quick Handoff / Panel Trigger */}
        <button
          type="button"
          onClick={onToggleRightPanel}
          title={latestHandoff ? `Latest handoff: ${latestHandoff.from_agent_id} → ${latestHandoff.to_agent_id} (${latestHandoff.subject})` : 'Toggle live agent details panel'}
          className="hidden shrink-0 items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-300 transition-colors hover:border-slate-600 hover:text-white lg:flex"
        >
          {latestHandoff ? (
            <>
              <span className="font-mono text-[10px] text-cyan-300">{latestHandoff.from_agent_id.replace('-001', '')}</span>
              <ArrowRight className="size-3 text-slate-500" aria-hidden="true" />
              <span className="font-mono text-[10px] text-emerald-300">{latestHandoff.to_agent_id.replace('-001', '')}</span>
            </>
          ) : (
            <span className="font-mono text-[10px] text-slate-400">
              {workingAgents.length > 0 ? `${workingAgents.length} Active` : `${displayAgents.length} Agents Ready`}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
