import React, { useEffect, useState } from 'react';
import {
  Bell,
  Clock,
  FastForward,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wallet,
  Menu,
  Bot,
} from 'lucide-react';
import { FinancialSummary, PageKey, User } from '../types';
import { fmtUsd } from '../api/client';

interface TopHeaderProps {
  user: User;
  financial: FinancialSummary | null;
  openAlertsCount: number;
  criticalAlertsCount: number;
  pendingApprovalsCount: number;
  simAutoPlaying: boolean;
  simSpeedMs: number;
  onToggleAutoPlay: () => void;
  onChangeSimSpeed: (ms: number) => void;
  onStepDay: (days: number) => void;
  onResetSim: () => void;
  onOpenNotifications: () => void;
  onNavigate: (page: PageKey) => void;
  onLogout: () => void;
  onToggleMobileMenu: () => void;
  onToggleRightPanel: () => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  user,
  financial,
  openAlertsCount,
  criticalAlertsCount,
  pendingApprovalsCount,
  simAutoPlaying,
  simSpeedMs,
  onToggleAutoPlay,
  onChangeSimSpeed,
  onStepDay,
  onResetSim,
  onOpenNotifications,
  onNavigate,
  onLogout,
  onToggleMobileMenu,
  onToggleRightPanel,
}) => {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const sysStatus = financial?.system_status || 'OPERATIONAL';
  const escUsed = financial?.escalations_used_month ?? 0;
  const escLimit = financial?.escalation_monthly_limit ?? 5;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#070b16]/95 backdrop-blur-md">
      {/* Row 1: Identity, Simulation Controls, System Status, Notifications & Profile */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <button
            onClick={onToggleMobileMenu}
            className="lg:hidden p-1.5 rounded-lg border border-slate-800 text-slate-300 hover:bg-slate-800/60"
            title="Toggle Navigation"
          >
            <Menu className="w-4 h-4" />
          </button>

          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-white">
                Welcome, <span className="text-cyan-400">{user.honorific_name}</span>
              </span>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                  user.role === 'OWNER'
                    ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
              >
                {user.role}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
              <Clock className="w-3 h-3 text-cyan-400" />
              <span>{now.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })}</span>
              <span>•</span>
              <span>{now.toLocaleTimeString('en-US', { hour12: false })}</span>
            </div>
          </div>
        </div>

        {/* Simulation Engine Bar */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-900/90 border border-slate-800 rounded-xl px-2.5 py-1">
          <span className="text-xs font-mono font-semibold text-cyan-300 px-1.5">
            DAY {financial?.current_day ?? 8} / 30
          </span>
          {user.role === 'OWNER' && (
            <>
              <button
                onClick={onToggleAutoPlay}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium transition ${
                  simAutoPlaying
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/25'
                }`}
                title="Run 30-Day Autonomous Simulation"
              >
                {simAutoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{simAutoPlaying ? 'Pause' : 'Run Sim'}</span>
              </button>
              <select
                value={simSpeedMs}
                onChange={(e) => onChangeSimSpeed(Number(e.target.value))}
                className="bg-slate-950 border border-slate-800 rounded-lg px-1.5 py-1 text-[11px] font-mono text-slate-300 focus:outline-none"
                title="Simulation Speed"
              >
                <option value={4000}>1x</option>
                <option value={1800}>5x</option>
                <option value={800}>15x</option>
              </select>
              <button
                onClick={() => onStepDay(1)}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs bg-slate-800/80 hover:bg-slate-700 text-slate-200 transition"
                title="Advance +1 Simulated Business Day"
              >
                <FastForward className="w-3.5 h-3.5 text-cyan-400" />
                <span>+1d</span>
              </button>
              <button
                onClick={onResetSim}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                title="Reset Simulation to Day 8 Seed"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button
            onClick={() => onNavigate('demo-lab')}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-gradient-to-r from-purple-600/30 to-cyan-600/30 border border-purple-400/40 text-purple-200 hover:border-cyan-400/60 transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-purple-300" />
            <span>DEMO MODE</span>
          </button>
        </div>

        {/* Status Pills, Approvals, Alerts, Logout */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigate('governance')}
            className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-mono transition ${
              escUsed >= escLimit
                ? 'bg-red-500/15 border-red-500/40 text-red-300'
                : escUsed >= escLimit - 1
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-cyan-500/40'
            }`}
            title="Monthly Human Board Escalation Budget (Max 5/month)"
          >
            <span>Board Escalations:</span>
            <span className="font-bold">
              {escUsed}/{escLimit}
            </span>
            {pendingApprovalsCount > 0 && (
              <span className="ml-1 px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 font-bold text-[10px]">
                {pendingApprovalsCount} Pending
              </span>
            )}
          </button>

          <div
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-mono ${
              sysStatus === 'INCIDENT_ACTIVE'
                ? 'bg-red-500/15 border-red-500/40 text-red-300'
                : sysStatus === 'ELEVATED_RISK'
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
            }`}
          >
            {sysStatus === 'OPERATIONAL' ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
            )}
            <span>AI OS: {sysStatus.replace('_', ' ')}</span>
          </div>

          <button
            onClick={onOpenNotifications}
            className="relative p-2 rounded-lg border border-slate-800 bg-slate-900/80 hover:border-cyan-500/40 text-slate-200 transition"
            title="Critical Alerts & Predictive Notifications"
          >
            <Bell className="w-4 h-4" />
            {openAlertsCount > 0 && (
              <span
                className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full text-[10px] font-bold ${
                  criticalAlertsCount > 0 ? 'bg-red-500 text-white' : 'bg-amber-400 text-slate-950'
                }`}
              >
                {openAlertsCount}
              </span>
            )}
          </button>

          <button
            onClick={onToggleRightPanel}
            className="xl:hidden p-2 rounded-lg border border-purple-500/30 bg-purple-500/10 text-purple-300 hover:bg-purple-500/20 transition"
            title="Toggle AI Agent Operations Panel"
          >
            <Bot className="w-4 h-4" />
          </button>

          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-800 bg-slate-900/80 hover:bg-red-500/15 hover:border-red-500/40 hover:text-red-300 text-xs text-slate-300 transition"
            title="Sign Out"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* Row 2: Permanent Company Financial Command Center Strip (Section 4) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-px bg-slate-800/60 border-t border-slate-800/80">
        <div className="bg-[#080d1a] px-3 py-1.5 flex flex-col">
          <span className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
            <Wallet className="w-3 h-3 text-cyan-400" /> Available Cash
          </span>
          <span className="text-sm font-mono font-bold text-cyan-300">
            {fmtUsd(financial?.available_cash)}
          </span>
        </div>
        <div className="bg-[#080d1a] px-3 py-1.5 flex flex-col">
          <span className="text-[10px] uppercase tracking-wider text-slate-400">Reserved Cash</span>
          <span className="text-sm font-mono font-semibold text-blue-300">
            {fmtUsd(financial?.reserved_cash)}
          </span>
        </div>
        <div className="bg-[#080d1a] px-3 py-1.5 flex flex-col">
          <span className="text-[10px] uppercase tracking-wider text-slate-400">Pending Receivables</span>
          <span className="text-sm font-mono font-semibold text-emerald-300">
            {fmtUsd(financial?.pending_receivables)}
          </span>
        </div>
        <div className="bg-[#080d1a] px-3 py-1.5 flex flex-col">
          <span className="text-[10px] uppercase tracking-wider text-slate-400">Liabilities</span>
          <span className="text-sm font-mono font-semibold text-amber-300">
            {fmtUsd(financial?.outstanding_liabilities)}
          </span>
        </div>
        <div className="bg-[#080d1a] px-3 py-1.5 flex flex-col">
          <span className="text-[10px] uppercase tracking-wider text-slate-400">Total Revenue</span>
          <span className="text-sm font-mono font-semibold text-slate-100">
            {fmtUsd(financial?.total_revenue)}
          </span>
        </div>
        <div className="bg-[#080d1a] px-3 py-1.5 flex flex-col">
          <span className="text-[10px] uppercase tracking-wider text-slate-400">Total Expenses</span>
          <span className="text-sm font-mono font-semibold text-slate-300">
            {fmtUsd(financial?.total_expenses)}
          </span>
        </div>
        <div className="bg-[#080d1a] px-3 py-1.5 flex flex-col col-span-2 sm:col-span-1">
          <span className="text-[10px] uppercase tracking-wider text-slate-400">Net Profit</span>
          <span
            className={`text-sm font-mono font-bold ${
              (financial?.net_profit ?? 0) >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {fmtUsd(financial?.net_profit)} ({financial?.profit_margin_pct ?? 0}%)
          </span>
        </div>
      </div>
    </header>
  );
};
