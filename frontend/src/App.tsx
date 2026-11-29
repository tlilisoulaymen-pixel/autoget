import React, { useCallback, useEffect, useState } from 'react';
import {
  apiFetch,
  clearStoredAuth,
  getStoredToken,
  getStoredUser,
} from './api/client';
import { Agent, AlertItem, ApprovalRequest, FinancialSummary, PageKey, User } from './types';
import { LoginPage } from './pages/LoginPage';
import { TopHeader } from './components/TopHeader';
import { LeftSidebar } from './components/LeftSidebar';
import { RightAgentPanel } from './components/RightAgentPanel';
import { AgentProfileModal } from './components/AgentProfileModal';
import { FloatingChatbot } from './components/FloatingChatbot';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OverviewPage } from './pages/OverviewPage';
import { PartnersPage } from './pages/PartnersPage';
import { WorkPage } from './pages/WorkPage';
import { NeedsPage } from './pages/NeedsPage';
import { InventoryPage } from './pages/InventoryPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { RevenuePage } from './pages/RevenuePage';
import { MultiAgentNetworkPage } from './pages/MultiAgentNetworkPage';
import { IoTCommandPage } from './pages/IoTCommandPage';
import { DigitalTwin3DPage } from './pages/DigitalTwin3DPage';
import { DecisionExplorerPage } from './pages/DecisionExplorerPage';
import { GovernancePage } from './pages/GovernancePage';
import { ScenarioDemoLabPage } from './pages/ScenarioDemoLabPage';

export const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(() =>
    getStoredToken() ? getStoredUser() : null
  );
  const [activePage, setActivePage] = useState<PageKey>('overview');
  const [financial, setFinancial] = useState<FinancialSummary | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<ApprovalRequest[]>([]);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState(false);

  const [simAutoPlaying, setSimAutoPlaying] = useState(false);
  const [simSpeedMs, setSimSpeedMs] = useState(4000);

  const loadShell = useCallback(async () => {
    if (!getStoredToken()) return;
    try {
      const res = await apiFetch('/api/shell');
      setFinancial(res.financial);
      setAgents(res.agents || []);
      setAlerts(res.alerts || []);
      setPendingApprovals(res.pending_approvals || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const triggerRefresh = useCallback(() => {
    loadShell();
    setRefreshTick((t) => t + 1);
  }, [loadShell]);

  useEffect(() => {
    const onUnauth = () => {
      setUser(null);
      setSimAutoPlaying(false);
    };
    window.addEventListener('autoget:unauthorized', onUnauth);
    return () => window.removeEventListener('autoget:unauthorized', onUnauth);
  }, []);

  useEffect(() => {
    if (!user) return;
    apiFetch('/api/auth/me')
      .then((res) => {
        setUser(res.user);
        loadShell();
      })
      .catch(() => setUser(null));
  }, [user?.id, loadShell]);

  // 30-Day Autonomous Simulation Auto-Play Loop
  useEffect(() => {
    if (!simAutoPlaying || !user || user.role !== 'OWNER') return;
    const timer = setInterval(async () => {
      try {
        const res = await apiFetch('/api/simulation/step', {
          method: 'POST',
          body: JSON.stringify({ days: 1 }),
        });
        if ((res.current_day ?? 0) >= 30) {
          setSimAutoPlaying(false);
        }
        triggerRefresh();
      } catch {
        setSimAutoPlaying(false);
      }
    }, simSpeedMs);
    return () => clearInterval(timer);
  }, [simAutoPlaying, simSpeedMs, user, triggerRefresh]);

  const handleStepDay = async (days: number) => {
    await apiFetch('/api/simulation/step', {
      method: 'POST',
      body: JSON.stringify({ days }),
    });
    triggerRefresh();
  };

  const handleResetSim = async () => {
    setSimAutoPlaying(false);
    await apiFetch('/api/simulation/reset', { method: 'POST' });
    triggerRefresh();
  };

  const handleLogout = async () => {
    setSimAutoPlaying(false);
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    clearStoredAuth();
    setUser(null);
  };

  if (!user) {
    return <LoginPage onAuthenticated={(u) => setUser(u)} />;
  }

  const canManage = user.role === 'OWNER';
  const openAlerts = alerts.filter((a) => a.resolution_status !== 'RESOLVED');
  const criticalAlerts = openAlerts.filter((a) => a.severity === 'RED');
  const iotAlertActive = openAlerts.some((a) => a.module === 'IOT' && a.severity === 'RED');

  return (
    <div className="min-h-screen flex bg-[#060913] text-slate-100">
      <LeftSidebar
        activePage={activePage}
        onNavigate={setActivePage}
        pendingApprovalsCount={pendingApprovals.length}
        iotAlertActive={iotAlertActive}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopHeader
          user={user}
          financial={financial}
          openAlertsCount={openAlerts.length}
          criticalAlertsCount={criticalAlerts.length}
          pendingApprovalsCount={pendingApprovals.length}
          simAutoPlaying={simAutoPlaying}
          simSpeedMs={simSpeedMs}
          onToggleAutoPlay={() => setSimAutoPlaying((p) => !p)}
          onChangeSimSpeed={setSimSpeedMs}
          onStepDay={handleStepDay}
          onResetSim={handleResetSim}
          onOpenNotifications={() => setNotifOpen(true)}
          onNavigate={setActivePage}
          onLogout={handleLogout}
          onToggleMobileMenu={() => setMobileMenuOpen((o) => !o)}
          onToggleRightPanel={() => setRightPanelOpen((o) => !o)}
        />

        <main className="flex-1 p-4 sm:p-6 autoget-grid-bg overflow-x-hidden pb-24">
          {activePage === 'overview' && (
            <OverviewPage refreshTick={refreshTick} onNavigate={setActivePage} />
          )}
          {activePage === 'partners' && (
            <PartnersPage
              refreshTick={refreshTick}
              canManage={canManage}
              onRefreshShell={triggerRefresh}
            />
          )}
          {activePage === 'work' && (
            <WorkPage
              refreshTick={refreshTick}
              canManage={canManage}
              onRefreshShell={triggerRefresh}
            />
          )}
          {activePage === 'needs' && (
            <NeedsPage
              refreshTick={refreshTick}
              canManage={canManage}
              onRefreshShell={triggerRefresh}
            />
          )}
          {activePage === 'inventory' && (
            <InventoryPage
              refreshTick={refreshTick}
              canManage={canManage}
              onRefreshShell={triggerRefresh}
            />
          )}
          {activePage === 'payments' && (
            <PaymentsPage
              refreshTick={refreshTick}
              canManage={canManage}
              onRefreshShell={triggerRefresh}
            />
          )}
          {activePage === 'revenue' && <RevenuePage refreshTick={refreshTick} />}
          {activePage === 'agent-network' && (
            <MultiAgentNetworkPage
              refreshTick={refreshTick}
              onSelectAgent={(id) => setSelectedAgentId(id)}
              onNavigate={setActivePage}
            />
          )}
          {activePage === 'iot' && (
            <IoTCommandPage
              refreshTick={refreshTick}
              canManage={canManage}
              onRefreshShell={triggerRefresh}
            />
          )}
          {activePage === 'digital-twin' && (
            <DigitalTwin3DPage refreshTick={refreshTick} onNavigate={setActivePage} />
          )}
          {activePage === 'decisions' && <DecisionExplorerPage refreshTick={refreshTick} />}
          {activePage === 'governance' && (
            <GovernancePage
              refreshTick={refreshTick}
              canManage={canManage}
              onRefreshShell={triggerRefresh}
            />
          )}
          {activePage === 'demo-lab' && (
            <ScenarioDemoLabPage
              refreshTick={refreshTick}
              canManage={canManage}
              onRefreshShell={triggerRefresh}
              onNavigate={setActivePage}
            />
          )}
        </main>
      </div>

      <RightAgentPanel
        agents={agents}
        alerts={alerts}
        pendingApprovals={pendingApprovals}
        aiSpendMtd={financial?.ai_spend_mtd ?? 0}
        aiBudgetMonthly={financial?.monthly_ai_budget ?? 2500}
        onSelectAgent={(id) => setSelectedAgentId(id)}
        onNavigate={setActivePage}
        mobileOpen={rightPanelOpen}
        onCloseMobile={() => setRightPanelOpen(false)}
      />

      <AgentProfileModal agentId={selectedAgentId} onClose={() => setSelectedAgentId(null)} />

      <NotificationsDrawer
        open={notifOpen}
        alerts={alerts}
        canManage={canManage}
        onClose={() => setNotifOpen(false)}
        onRefresh={triggerRefresh}
      />

      <FloatingChatbot currentPage={activePage} onNavigate={setActivePage} />
    </div>
  );
};
export default App;
