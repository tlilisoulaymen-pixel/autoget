import React from 'react';

export type LiveAgentStatus =
  | 'ONLINE'
  | 'WORKING'
  | 'IDLE'
  | 'WAITING FOR APPROVAL'
  | 'BLOCKED'
  | 'ERROR'
  | string;

interface AgentStatusIndicatorProps {
  status: LiveAgentStatus;
  size?: 'sm' | 'md';
}

export const AgentStatusIndicator: React.FC<AgentStatusIndicatorProps> = ({
  status,
  size = 'sm',
}) => {
  const norm = (status || 'IDLE').toUpperCase();

  let badgeClass = 'bg-slate-800/90 text-slate-300 border-slate-700';
  let dotClass = 'bg-slate-400';
  let pulse = false;

  if (norm === 'ONLINE') {
    badgeClass = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    dotClass = 'bg-emerald-400';
  } else if (norm === 'WORKING') {
    badgeClass = 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40';
    dotClass = 'bg-cyan-400';
    pulse = true;
  } else if (norm === 'WAITING FOR APPROVAL') {
    badgeClass = 'bg-amber-500/15 text-amber-300 border-amber-500/45';
    dotClass = 'bg-amber-400';
    pulse = true;
  } else if (norm === 'BLOCKED') {
    badgeClass = 'bg-red-500/15 text-red-300 border-red-500/45';
    dotClass = 'bg-red-400';
  } else if (norm === 'ERROR') {
    badgeClass = 'bg-rose-600/20 text-rose-200 border-rose-500/50';
    dotClass = 'bg-rose-500';
    pulse = true;
  }

  const textSize = size === 'md' ? 'text-[11px] px-2.5 py-1' : 'text-[10px] px-2 py-0.5';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-mono font-semibold tracking-wide shrink-0 ${badgeClass} ${textSize}`}
    >
      <span className="relative flex h-2 w-2">
        {pulse && (
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${dotClass}`}
          />
        )}
        <span className={`relative inline-flex rounded-full h-2 w-2 ${dotClass}`} />
      </span>
      <span>{norm}</span>
    </span>
  );
};
