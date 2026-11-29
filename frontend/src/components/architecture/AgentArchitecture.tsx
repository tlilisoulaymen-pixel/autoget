import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  Landmark,
  Lock,
  MessagesSquare,
  PlayCircle,
  ScrollText,
  UserCheck,
} from 'lucide-react';
import { apiFetch, fmtUsd } from '../../api/client';
import { Agent, PageKey } from '../../types';
import { PageReportHistoryBar } from '../PageReportHistoryBar';
import { ArchitectureStatistics, ArchitectureStatsData } from './ArchitectureStatistics';
import { OrchestratorCard } from './OrchestratorCard';
import { AgentCard } from './AgentCard';
import { CommunicationGraph } from './CommunicationGraph';
import { InfrastructureCard, InfrastructureKey } from './InfrastructureCard';
import { AgentDetailsPanel } from './AgentDetailsPanel';
import { InfrastructureInspectorModal } from './InfrastructureInspectorModal';

const SPECIALIZED_ORDER = [
  'GROWTH-001',
  'DELIVERY-001',
  'RESOURCE-001',
  'FINANCE-001',
  'SECURITY-001',
  'INTELLIGENCE-001',
  'TAX-001',
];

// Clearly labeled development fallback used ONLY if backend API is unreachable
const DEV_FALLBACK_STATS: ArchitectureStatsData = {
  total_agents: 8,
  specialized_agents: 7,
  orchestrator_count: 1,
  active_agents: 0,
  running_tasks: 0,
  pending_communications: 0,
  pending_approvals: 0,
  critical_incidents: 0,
};

interface AgentArchitectureProps {
  refreshTick: number;
  onSelectFullAgentProfile: (agentId: string) => void;
  onNavigate: (page: PageKey) => void;
}

export const AgentArchitecture: React.FC<AgentArchitectureProps> = ({
  refreshTick,
  onSelectFullAgentProfile,
  onNavigate,
}) => {
  const [data, setData] = useState<any | null>(null);
  const [apiFallbackMode, setApiFallbackMode] = useState(false);
  const [drawerAgentId, setDrawerAgentId] = useState<string | null>(null);
  const [activeInfraKey, setActiveInfraKey] = useState<InfrastructureKey | null>(null);
  const [inspectedMessageId, setInspectedMessageId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch('/api/agent-network')
      .then((res) => {
        setData(res);
        setApiFallbackMode(false);
      })
      .catch(() => {
        setApiFallbackMode(true);
      });
  }, [refreshTick]);

  if (!data && !apiFallbackMode) {
    return (
      <div className="p-8 text-xs font-mono text-slate-400">
        Synchronizing 3-level multi-agent architecture & shared infrastructure...
      </div>
    );
  }

  const agents: Array<Agent & { display_status?: string; status_reason?: string }> =
    data?.agents || [];
  const stats: ArchitectureStatsData = data?.statistics || DEV_FALLBACK_STATS;
  const activeComms: any[] = data?.active_communications || [];
  const allMessages: any[] = data?.messages || [];
  const infra = data?.infrastructure || {};

  const ceoAgent = agents.find((a) => a.id === 'CEO-001');
  const specializedAgents = SPECIALIZED_ORDER.map((id) =>
    agents.find((a) => a.id === id)
  ).filter(Boolean) as Array<Agent & { display_status?: string; status_reason?: string }>;

  const selectedAgentObj = agents.find((a) => a.id === drawerAgentId);

  const getActiveLabelForAgent = (agentId: string): string | null => {
    const m = activeComms.find((c) => c.sender === agentId || c.recipient === agentId);
    if (!m) return null;
    return m.sender === agentId
      ? `TX → ${m.recipient}: ${m.message_type}`
      : `RX ← ${m.sender}: ${m.message_type}`;
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-purple-400">
            System 1 — Enterprise Multi-Agent Orchestration & Shared Infrastructure
          </span>
          <h1 className="text-xl font-extrabold text-white mt-0.5">
            AUTOGEt Autonomous Company Architecture
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Click any orchestrator, specialist agent, or shared infrastructure block to inspect live state, permissions, and audit trails.
          </p>
        </div>
        <PageReportHistoryBar moduleKey="AGENTS" pageTitle="Multi-Agent Architecture" />
      </div>

      {apiFallbackMode && (
        <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs font-mono text-amber-200">
          Development Fallback Notice: Backend API unreachable — displaying offline placeholder skeleton.
        </div>
      )}

      {/* Section 7: Live Architecture Statistics */}
      <ArchitectureStatistics stats={stats} />

      {/* Main 3-Level Hierarchy Container */}
      <div className="rounded-3xl bg-[#070c18]/90 border border-slate-800/90 p-5 sm:p-7 space-y-6">
        {/* LEVEL 1 — CENTRAL ORCHESTRATION */}
        <OrchestratorCard
          agent={ceoAgent}
          activeCommCount={
            activeComms.filter((m) => m.sender === 'CEO-001' || m.recipient === 'CEO-001').length
          }
          selected={drawerAgentId === 'CEO-001'}
          onSelect={() => setDrawerAgentId('CEO-001')}
        />

        {/* Visual Hierarchy Connector: Level 1 -> Level 2 */}
        <div className="flex flex-col items-center -my-2 select-none">
          <div className="h-5 w-px bg-gradient-to-b from-purple-400/70 to-cyan-400/60" />
          <div className="px-3 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-[10px] font-mono text-slate-400 flex items-center gap-1.5">
            <ArrowDown className="w-3 h-3 text-purple-400" />
            <span>Delegates Tasks, Arbitrates Conflicts & Enforces Policy Across 7 Specialists</span>
            <ArrowDown className="w-3 h-3 text-cyan-400" />
          </div>
          <div className="h-5 w-px bg-gradient-to-b from-cyan-400/60 to-slate-700" />
        </div>

        {/* LEVEL 2 — SPECIALIZED AI AGENTS (Balanced 2-Column Layout + Centered 7th Specialist) */}
        <div>
          <div className="flex items-center justify-center gap-2 text-[10px] font-mono uppercase tracking-[0.24em] text-cyan-300/90 mb-4">
            <span className="h-px w-8 bg-cyan-500/40" />
            <span>LEVEL 2 — SPECIALIZED AI AGENTS (7 AUTONOMOUS ROLES)</span>
            <span className="h-px w-8 bg-cyan-500/40" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-5xl mx-auto">
            {specializedAgents.map((ag, idx) => {
              const isSeventhLast =
                specializedAgents.length === 7 && idx === specializedAgents.length - 1;
              return (
                <div
                  key={ag.id}
                  className={
                    isSeventhLast
                      ? 'md:col-span-2 md:w-[calc(50%-0.5rem)] md:mx-auto w-full'
                      : 'w-full'
                  }
                >
                  <AgentCard
                    agent={ag}
                    selected={drawerAgentId === ag.id}
                    activeMessageLabel={getActiveLabelForAgent(ag.id)}
                    onSelect={() => setDrawerAgentId(ag.id)}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Visual Hierarchy Connector: Level 2 -> Level 3 */}
        <div className="flex flex-col items-center -my-2 select-none">
          <div className="h-5 w-px bg-gradient-to-b from-slate-700 to-cyan-500/50" />
          <div className="px-3 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-[10px] font-mono text-slate-400">
            All Agent Tool Calls & Handoffs Execute Through Shared Governance Infrastructure
          </div>
          <div className="h-5 w-px bg-gradient-to-b from-cyan-500/50 to-slate-700" />
        </div>

        {/* LEVEL 3 — SHARED INFRASTRUCTURE (6 Interactive Subsystems) */}
        <div>
          <div className="flex items-center justify-center gap-2 text-[10px] font-mono uppercase tracking-[0.24em] text-slate-300 mb-4">
            <span className="h-px w-8 bg-slate-700" />
            <span>LEVEL 3 — SHARED INFRASTRUCTURE</span>
            <span className="h-px w-8 bg-slate-700" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 max-w-5xl mx-auto">
            <InfrastructureCard
              id="message_bus"
              title="Message Bus"
              description="Structured JSON agent-to-agent protocol (MSG-0001+) with acks, hop limits, and Dead-Letter Queue."
              metricBadge={`${infra.message_bus?.total_messages ?? 0} Msgs • ${infra.message_bus?.dead_letter_count ?? 0} DLQ`}
              icon={MessagesSquare}
              accentClass="text-cyan-400"
              onClick={() => setActiveInfraKey('message_bus')}
            />
            <InfrastructureCard
              id="permission_engine"
              title="Permission Engine"
              description="Configurable 8-agent RBAC matrix, spending caps, and untrusted provenance taint enforcement."
              metricBadge={`${infra.permission_engine?.allowed_checks_count ?? 0} OK • ${infra.permission_engine?.rejected_checks_count ?? 0} Blocked`}
              icon={Lock}
              accentClass="text-purple-400"
              onClick={() => setActiveInfraKey('permission_engine')}
            />
            <InfrastructureCard
              id="financial_ledger"
              title="Financial Ledger"
              description="Double-entry cash & reserve accounting, duplicate payment prevention, and provenance hashes."
              metricBadge={`Cash ${fmtUsd(infra.financial_ledger?.summary?.total_cash ?? 0, 0)}`}
              icon={Landmark}
              accentClass="text-emerald-400"
              onClick={() => setActiveInfraKey('financial_ledger')}
            />
            <InfrastructureCard
              id="simulation_engine"
              title="Simulation Engine"
              description="Offline 30-day synthetic market clock, CRM/OT event generator, and seeded scenario runner."
              metricBadge={`Day ${infra.simulation_engine?.current_day ?? 8} / 30`}
              icon={PlayCircle}
              accentClass="text-blue-400"
              onClick={() => setActiveInfraKey('simulation_engine')}
            />
            <InfrastructureCard
              id="audit_log"
              title="Audit Log"
              description="Chronological SHA-256 hash-chained ledger (ACT-0001+) of every agent and owner state transition."
              metricBadge={`${infra.audit_log?.entries_count ?? 0} Recent`}
              icon={ScrollText}
              accentClass="text-teal-400"
              onClick={() => setActiveInfraKey('audit_log')}
            />
            <InfrastructureCard
              id="human_approval_system"
              title="Human Approval System"
              description="Board governance queue enforcing the 5-escalations/month rule and cryptographic owner sign-off."
              metricBadge={`${infra.human_approval_system?.pending_count ?? 0} Pending • ${infra.human_approval_system?.escalations_used ?? 0}/5 Used`}
              icon={UserCheck}
              accentClass="text-amber-400"
              onClick={() => setActiveInfraKey('human_approval_system')}
            />
          </div>
        </div>
      </div>

      {/* Section 4: Event-Driven Live Agent Communication Topology */}
      <CommunicationGraph
        activeCommunications={activeComms}
        allMessages={allMessages}
        inspectedMessageId={inspectedMessageId}
        onSelectMessage={setInspectedMessageId}
        onSelectAgent={(id) => setDrawerAgentId(id)}
      />

      {/* Interactive Agent Side Panel (with VIEW AGENT DETAILS button) */}
      <AgentDetailsPanel
        agentId={drawerAgentId}
        liveStatusOverride={selectedAgentObj?.display_status}
        liveReasonOverride={selectedAgentObj?.status_reason}
        onClose={() => setDrawerAgentId(null)}
        onViewFullAgentDetails={(id) => onSelectFullAgentProfile(id)}
      />

      {/* Interactive Shared Infrastructure Detailed Inspector */}
      <InfrastructureInspectorModal
        activeKey={activeInfraKey}
        infrastructureData={infra}
        onClose={() => setActiveInfraKey(null)}
        onNavigate={onNavigate}
      />
    </div>
  );
};
