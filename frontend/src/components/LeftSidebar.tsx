import React from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  Rocket,
  CalendarDays,
  Users,
  Briefcase,
  Compass,
  Package,
  CreditCard,
  TrendingUp,
  Network,
  Cpu,
  BrainCircuit,
  Scale,
  FlaskConical,
  Map as MapIcon,
  Route,
  Boxes,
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

type NavItem = { key: PageKey; label: string; icon: React.ComponentType<any>; badge?: string };

const COMPANY_ITEMS: NavItem[] = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'order-intake', label: 'Order intake', icon: ClipboardList, badge: 'FLOW' },
  { key: 'growth', label: 'Growth engine', icon: Rocket, badge: 'GEN' },
  { key: 'calendar', label: 'Task calendar', icon: CalendarDays },
  { key: 'partners', label: 'Partners', icon: Users },
  { key: 'work', label: 'Work', icon: Briefcase },
  { key: 'needs', label: 'Needs', icon: Compass },
  { key: 'inventory', label: 'Inventory', icon: Package },
  { key: 'payments', label: 'Payments', icon: CreditCard },
  { key: 'revenue', label: 'Revenue', icon: TrendingUp },
];

const SYSTEM_ITEMS: NavItem[] = [
  { key: 'agent-network', label: 'Agent architecture', icon: Network, badge: 'SYS 1' },
  { key: 'agent-map', label: 'Agent map', icon: MapIcon },
  { key: 'iot', label: 'IoT command', icon: Cpu, badge: 'SYS 2' },
  { key: 'workflow-3d', label: 'Workflow model', icon: Boxes },
];

const OVERSIGHT_ITEMS: NavItem[] = [
  { key: 'governance', label: 'Governance', icon: Scale },
  { key: 'decisions', label: 'Decisions', icon: BrainCircuit },
  { key: 'tracking', label: 'Tracking center', icon: Route },
  { key: 'demo-lab', label: 'Scenario lab', icon: FlaskConical },
];

const GROUPS: Array<{ title: string; items: NavItem[] }> = [
  { title: 'Company', items: COMPANY_ITEMS },
  { title: 'Systems', items: SYSTEM_ITEMS },
  { title: 'Oversight', items: OVERSIGHT_ITEMS },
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
        aria-current={active ? 'page' : undefined}
        className={`w-full flex items-center justify-between min-h-9 px-2.5 rounded-[9px] text-[13px] font-medium transition-colors ${
          active
            ? 'bg-[#22180F] text-slate-100 shadow-[inset_0_0_0_1px_#4A2D1C]'
            : 'text-slate-300 hover:text-slate-100 hover:bg-[#161A20]'
        }`}
      >
        <span className="flex items-center gap-2.5">
          <Icon className={`size-4 ${active ? 'text-cyan-500' : 'text-slate-500'}`} strokeWidth={1.75} aria-hidden="true" />
          <span>{label}</span>
        </span>
        {extraBadge}
      </button>
    );
  };

  const content = (
    <div className="flex flex-col h-full bg-[#0D0F13] border-r border-slate-800/90 w-62 shrink-0 select-none">
      <div className="flex items-center justify-between mx-4 px-2 pt-5 pb-4 border-b border-slate-800">
        <BrandLogo size="md" showTagline />
        <button
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <X className="size-4" strokeWidth={1.75} />
        </button>
      </div>

      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {GROUPS.map((g) => (
          <div key={g.title}>
            <div className="px-2.5 mb-1.5 text-[11px] font-mono uppercase tracking-[0.12em] text-slate-500">{g.title}</div>
            <div className="space-y-0.5">
              {g.items.map((item) => {
                let badgeNode: React.ReactNode = item.badge ? (
                  <span className="text-[10px] font-mono text-slate-500">{item.badge}</span>
                ) : null;
                if (item.key === 'governance' && pendingApprovalsCount > 0) {
                  badgeNode = (
                    <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[10px] font-bold text-[#1A1408]"
                      aria-label={`${pendingApprovalsCount} waiting`}>
                      {pendingApprovalsCount}
                    </span>
                  );
                } else if (item.key === 'iot' && iotAlertActive) {
                  badgeNode = <span className="size-2 rounded-full bg-red-400 animate-pulse" title="OT intrusion active" />;
                }
                return renderButton(item.key, item.label, item.icon, badgeNode);
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="mx-4 border-t border-slate-800 px-1 py-3.5">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="size-2 rounded-full bg-emerald-400" aria-hidden="true" />
          Offline · synthetic data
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
