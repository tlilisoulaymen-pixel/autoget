import React from 'react';
import { ArrowUpRight } from 'lucide-react';

export type InfrastructureKey =
  | 'message_bus'
  | 'permission_engine'
  | 'financial_ledger'
  | 'simulation_engine'
  | 'audit_log'
  | 'human_approval_system';

interface InfrastructureCardProps {
  id: InfrastructureKey;
  title: string;
  description: string;
  metricBadge: string;
  icon: React.ComponentType<any>;
  accentClass: string;
  onClick: () => void;
}

export const InfrastructureCard: React.FC<InfrastructureCardProps> = ({
  title,
  description,
  metricBadge,
  icon: Icon,
  accentClass,
  onClick,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left rounded-2xl bg-[#0a1020] border border-slate-800/95 hover:border-cyan-400/50 hover:bg-[#0e162b] p-4 transition-all group flex flex-col justify-between"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="p-2 rounded-xl bg-slate-900 border border-slate-800 group-hover:border-cyan-500/35 transition">
            <Icon className={`w-4 h-4 ${accentClass}`} />
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-slate-300">
            {metricBadge}
          </span>
        </div>

        <h4 className="text-xs sm:text-sm font-bold text-white mt-3 flex items-center justify-between">
          <span>{title}</span>
          <ArrowUpRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 transition" />
        </h4>
        <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{description}</p>
      </div>
    </button>
  );
};
