import React from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  ChevronRight,
  FileCheck,
  Lock,
  Package,
  ShieldCheck,
  TrendingUp,
  Wallet,
  Workflow,
  Zap,
} from 'lucide-react';
import { Agent } from '../../types';
import { fmtUsd } from '../../api/client';
import { AgentStatusIndicator } from './AgentStatusIndicator';

export const CANONICAL_AGENT_META: Record<
  string,
  {
    displayTitle: string;
    icon: React.ComponentType<any>;
    accentText: string;
    accentBg: string;
    accentBorder: string;
    summary: string;
  }
> = {
  'GROWTH-001': {
    displayTitle: 'GROWTH & SALES',
    icon: TrendingUp,
    accentText: 'text-cyan-300',
    accentBg: 'bg-cyan-500/12',
    accentBorder: 'border-cyan-500/35',
    summary: 'Lead scoring, RFQ intake, cost-plus quotations & authorized negotiation',
  },
  'DELIVERY-001': {
    displayTitle: 'DELIVERY & OPERATIONS',
    icon: Workflow,
    accentText: 'text-blue-300',
    accentBg: 'bg-blue-500/12',
    accentBorder: 'border-blue-500/35',
    summary: 'Feasibility scoring, 10-stage execution, schedule tracking & CMM QA',
  },
  'RESOURCE-001': {
    displayTitle: 'PROCUREMENT & INVENTORY',
    icon: Package,
    accentText: 'text-amber-300',
    accentBg: 'bg-amber-500/12',
    accentBorder: 'border-amber-500/35',
    summary: 'Stock availability, supplier ranking, purchase orders & goods verification',
  },
  'FINANCE-001': {
    displayTitle: 'FINANCE & ACCOUNTING',
    icon: Wallet,
    accentText: 'text-emerald-300',
    accentBg: 'bg-emerald-500/12',
    accentBorder: 'border-emerald-500/35',
    summary: 'Cash & reserve ledger, invoicing, payment verification & margin enforcement',
  },
  'SECURITY-001': {
    displayTitle: 'CYBERSECURITY & FRAUD',
    icon: ShieldCheck,
    accentText: 'text-rose-300',
    accentBg: 'bg-rose-500/12',
    accentBorder: 'border-rose-500/35',
    summary: 'Prompt-injection defense, KYB bank checks, OT triage & risk scoring',
  },
  'INTELLIGENCE-001': {
    displayTitle: 'BUSINESS INTELLIGENCE',
    icon: BrainCircuit,
    accentText: 'text-indigo-300',
    accentBg: 'bg-indigo-500/12',
    accentBorder: 'border-indigo-500/35',
    summary: 'Confidence-bounded cash/revenue forecasts, delay risk & drift detection',
  },
  'TAX-001': {
    displayTitle: 'TAX & VAT COMPLIANCE',
    icon: FileCheck,
    accentText: 'text-teal-300',
    accentBg: 'bg-teal-500/12',
    accentBorder: 'border-teal-500/35',
    summary: 'Simulation Tax Handbook rules, VAT verification & Day 15/30 declarations',
  },
};

interface AgentCardProps {
  agent: Agent & { display_status?: string; status_reason?: string };
  selected: boolean;
  activeMessageLabel?: string | null;
  onSelect: () => void;
}

export const AgentCard: React.FC<AgentCardProps> = ({
  agent,
  selected,
  activeMessageLabel,
  onSelect,
}) => {
  const meta = CANONICAL_AGENT_META[agent.id] || {
    displayTitle: agent.name.toUpperCase(),
    icon: Workflow,
    accentText: 'text-cyan-300',
    accentBg: 'bg-cyan-500/12',
    accentBorder: 'border-cyan-500/35',
    summary: agent.role,
  };
  const Icon = meta.icon;
  const status = (agent.display_status || agent.status || 'IDLE').toUpperCase();

  const cardBorder = selected
    ? 'border-cyan-400 shadow-[0_0_24px_rgba(6,182,212,0.22)]'
    : status === 'BLOCKED' || status === 'ERROR'
    ? 'border-red-500/45 hover:border-red-400'
    : status === 'WAITING FOR APPROVAL'
    ? 'border-amber-500/50 hover:border-amber-400'
    : 'border-slate-800/95 hover:border-cyan-500/45';

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full text-left rounded-2xl bg-[#0b1222]/95 border ${cardBorder} p-4 transition-all group flex flex-col justify-between`}
    >
      <div>
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl ${meta.accentBg} border ${meta.accentBorder} flex items-center justify-center shrink-0`}
            >
              <Icon className={`w-5 h-5 ${meta.accentText}`} />
            </div>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-extrabold tracking-wide text-white truncate">
                {meta.displayTitle}
              </h3>
              <div className="flex items-center gap-2 mt-0.5">
                <span className={`font-mono text-[11px] font-bold ${meta.accentText}`}>
                  {agent.id}
                </span>
                {agent.niche_domain && (
                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 truncate">
                    SPECIALIST
                  </span>
                )}
              </div>
            </div>
          </div>

          <AgentStatusIndicator status={status} size="sm" />
        </div>

        <p className="text-[11px] text-slate-400 mt-2.5 leading-relaxed">{meta.summary}</p>

        {/* Contextual Live State Readout */}
        {status === 'WAITING FOR APPROVAL' ? (
          <div className="mt-2.5 p-2 rounded-xl bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-200 flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span className="line-clamp-2">{agent.status_reason}</span>
          </div>
        ) : status === 'BLOCKED' || status === 'ERROR' ? (
          <div className="mt-2.5 p-2 rounded-xl bg-red-500/10 border border-red-500/35 text-[11px] text-red-200 flex items-start gap-1.5">
            <Lock className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
            <span className="line-clamp-2">{agent.status_reason}</span>
          </div>
        ) : (
          <div className="mt-2.5 p-2 rounded-xl bg-slate-950/80 border border-slate-800/80 text-[11px] text-slate-300 truncate">
            <span className="font-mono text-slate-500 mr-1">Task:</span>
            {agent.current_task}
          </div>
        )}

        {activeMessageLabel && (
          <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-500/12 border border-cyan-400/35 text-[10px] font-mono text-cyan-200">
            <Zap className="w-3 h-3 text-cyan-400 animate-pulse" />
            <span className="truncate">{activeMessageLabel}</span>
          </div>
        )}
      </div>

      <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono text-slate-400">
        <span>{agent.tools?.length ?? 0} tools</span>
        <span>{agent.decisions_count} decisions</span>
        <span className="text-emerald-400">{agent.success_rate}% pass</span>
        <span className="text-slate-200">{fmtUsd(agent.operating_cost_usd)}</span>
        <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400 group-hover:translate-x-0.5 transition" />
      </div>
    </button>
  );
};
