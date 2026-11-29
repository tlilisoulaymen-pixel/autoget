import React from 'react';
import {
  Activity,
  Bot,
  CheckSquare,
  MessagesSquare,
  Scale,
  ShieldAlert,
} from 'lucide-react';

export interface ArchitectureStatsData {
  total_agents: number;
  specialized_agents: number;
  orchestrator_count: number;
  active_agents: number;
  running_tasks: number;
  pending_communications: number;
  pending_approvals: number;
  critical_incidents: number;
}

interface ArchitectureStatisticsProps {
  stats: ArchitectureStatsData;
}

export const ArchitectureStatistics: React.FC<ArchitectureStatisticsProps> = ({ stats }) => {
  const items = [
    {
      label: 'Total Agents',
      value: `${stats.specialized_agents} Specialized + ${stats.orchestrator_count} CEO`,
      sub: `${stats.total_agents} Autonomous Units`,
      icon: Bot,
      color: 'text-purple-300',
      border: 'border-slate-800/90',
    },
    {
      label: 'Active Agents',
      value: `${stats.active_agents} / ${stats.total_agents}`,
      sub: 'Online or Executing',
      icon: Activity,
      color: 'text-emerald-300',
      border: 'border-slate-800/90',
    },
    {
      label: 'Running Tasks',
      value: String(stats.running_tasks),
      sub: 'Delegated Queue',
      icon: CheckSquare,
      color: 'text-cyan-300',
      border: 'border-slate-800/90',
    },
    {
      label: 'Active Comms',
      value: String(stats.pending_communications),
      sub: 'Current-Day Bus Events',
      icon: MessagesSquare,
      color: 'text-blue-300',
      border: 'border-slate-800/90',
    },
    {
      label: 'Pending Approvals',
      value: String(stats.pending_approvals),
      sub: 'Owner HITL Queue',
      icon: Scale,
      color: stats.pending_approvals > 0 ? 'text-amber-300' : 'text-slate-200',
      border: stats.pending_approvals > 0 ? 'border-amber-500/35' : 'border-slate-800/90',
    },
    {
      label: 'Critical Incidents',
      value: String(stats.critical_incidents),
      sub: 'Open High/Critical Threats',
      icon: ShieldAlert,
      color: stats.critical_incidents > 0 ? 'text-red-400' : 'text-emerald-400',
      border: stats.critical_incidents > 0 ? 'border-red-500/35' : 'border-slate-800/90',
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
      {items.map((it, idx) => {
        const Icon = it.icon;
        return (
          <div
            key={idx}
            className={`rounded-2xl bg-[#0b1222]/90 border ${it.border} p-3.5 transition hover:border-slate-700`}
          >
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>{it.label}</span>
              <Icon className={`w-3.5 h-3.5 ${it.color}`} />
            </div>
            <div className={`text-sm font-mono font-bold mt-1.5 ${it.color}`}>{it.value}</div>
            <div className="text-[10px] font-mono text-slate-500 mt-0.5">{it.sub}</div>
          </div>
        );
      })}
    </div>
  );
};
