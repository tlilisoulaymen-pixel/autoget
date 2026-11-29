import React from 'react';
import {
  LayoutDashboard,
  Users,
  Briefcase,
  Compass,
  Package,
  CreditCard,
  TrendingUp,
  Network,
  Cpu,
  Box,
  BrainCircuit,
  Scale,
  FlaskConical,
  X,
} from 'lucide-react';
import { PageKey } from '../types';
import { BrandLogo } from './BrandLogo';

interface LeftSidebarProps {
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
  pendingApprovalsCount: number;
  iotAlertActive: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const COMPANY_ITEMS: Array<{ key: PageKey; label: string; icon: React.ComponentType<any> }> = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'partners', label: 'Partners', icon: Users },
  { key: 'work', label: 'Work', icon: Briefcase },
  { key: 'needs', label: 'Needs', icon: Compass },
  { key: 'inventory', label: 'What I Have', icon: Package },
  { key: 'payments', label: 'Payments', icon: CreditCard },
  { key: 'revenue', label: 'Revenue', icon: TrendingUp },
];

const SYSTEM_ITEMS: Array<{ key: PageKey; label: string; icon: React.ComponentType<any>; badge?: string }> = [
  { key: 'agent-network', label: 'Multi-Agent Network', icon: Network, badge: 'SYS 1' },
  { key: 'iot', label: 'AI + IoT Command', icon: Cpu, badge: 'SYS 2' },
  { key: 'digital-twin', label: 'AI + 3D Digital Twin', icon: Box, badge: 'SYS 3' },
  { key: 'decisions', label: 'Decision Explorer', icon: BrainCircuit, badge: 'XAI' },
  { key: 'governance', label: 'Board Governance', icon: Scale },
  { key: 'demo-lab', label: 'Demo & Scenario Lab', icon: FlaskConical },
];

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  activePage,
  onNavigate,
  pendingApprovalsCount,
  iotAlertActive,
  mobileOpen,
  onCloseMobile,
}) => {
  const renderButton = (
    key: PageKey,
    label: string,
    Icon: React.ComponentType<any>,
    extraBadge?: React.ReactNode
  ) => {
    const active = activePage === key;
    return (
      <button
        key={key}
        onClick={() => {
          onNavigate(key);
          onCloseMobile();
        }}
        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
          active
            ? 'bg-gradient-to-r from-cyan-500/20 to-blue-600/10 text-cyan-300 border border-cyan-400/35 shadow-[0_0_16px_rgba(6,182,212,0.14)]'
            : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/80 border border-transparent'
        }`}
      >
        <span className="flex items-center gap-2.5">
          <Icon className={`w-4 h-4 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
          <span>{label}</span>
        </span>
        {extraBadge}
      </button>
    );
  };

  const content = (
    <div className="flex flex-col h-full bg-[#070b16] border-r border-slate-800/90 w-60 shrink-0 select-none">
      <div className="flex items-center justify-between px-4 py-4 border-b border-slate-800/80">
        <BrandLogo size="md" showTagline />
        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1 rounded-lg text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <div className="px-2 mb-2 text-[10px] font-mono uppercase tracking-[0.16em] text-slate-500">
            Company Management
          </div>
          <div className="space-y-1">
            {COMPANY_ITEMS.map((item) => renderButton(item.key, item.label, item.icon))}
          </div>
        </div>

        <div>
          <div className="px-2 mb-2 text-[10px] font-mono uppercase tracking-[0.16em] text-purple-400/80">
            Autonomous Systems
          </div>
          <div className="space-y-1">
            {SYSTEM_ITEMS.map((item) => {
              let badgeNode: React.ReactNode = item.badge ? (
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                  {item.badge}
                </span>
              ) : null;

              if (item.key === 'governance' && pendingApprovalsCount > 0) {
                badgeNode = (
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950">
                    {pendingApprovalsCount}
                  </span>
                );
              } else if ((item.key === 'iot' || item.key === 'digital-twin') && iotAlertActive) {
                badgeNode = (
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" title="Active OT Intrusion" />
                );
              }

              return renderButton(item.key, item.label, item.icon, badgeNode);
            })}
          </div>
        </div>
      </div>

      <div className="p-3 border-t border-slate-800/80 bg-[#050811]">
        <div className="rounded-xl border border-slate-800/90 bg-slate-900/50 p-2.5 text-[11px] text-slate-400">
          <div className="font-semibold text-slate-200 flex items-center justify-between">
            <span>Offline Synthetic Mode</span>
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
            Agents run the company. Human board governs permissions & escalations.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block h-screen sticky top-0">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
