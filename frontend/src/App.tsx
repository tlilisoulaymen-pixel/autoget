import React, { useCallback, useEffect, useState } from 'react';
import {
  apiFetch,
  clearStoredAuth,
  getStoredToken,
  getStoredUser,
} from './api/client';
import { Agent, AlertItem, ApprovalRequest, FinancialSummary, PageKey, PipelineStageSummary, User } from './types';
import { LoginPage } from './pages/LoginPage';
import { LandingPage } from './components/landing/LandingPage';
import { AgentMapPage } from './pages/AgentMapPage';
import { TrackingCenterPage } from './pages/TrackingCenterPage';
import { Workflow3DPage } from './pages/Workflow3DPage';
import { TopHeader } from './components/TopHeader';
import { LeftSidebar } from './components/LeftSidebar';
import { RightAgentPanel } from './components/RightAgentPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AgentProfileModal } from './components/AgentProfileModal';
import { FloatingChatbot } from './components/FloatingChatbot';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OnboardingWizard } from './components/OnboardingWizard';
import { LinkBusinessPanel } from './components/LinkBusinessPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { OverviewPage } from './pages/OverviewPage';
import { OrderIntakePage } from './pages/OrderIntakePage';
import { GrowthPage } from './pages/GrowthPage';
import { CalendarPage } from './pages/CalendarPage';
import { PartnersPage } from './pages/PartnersPage';
import { WorkPage } from './pages/WorkPage';
import { NeedsPage } from './pages/NeedsPage';
import { InventoryPage } from './pages/InventoryPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { RevenuePage } from './pages/RevenuePage';
import { MultiAgentNetworkPage } from './pages/MultiAgentNetworkPage';
import { IoTCommandPage } from './pages/IoTCommandPage';
import { DecisionExplorerPage } from './pages/DecisionExplorerPage';
import { GovernancePage } from './pages/GovernancePage';
import { ScenarioDemoLabPage } from './pages/ScenarioDemoLabPage';

export const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(() =>
    getStoredToken() ? getStoredUser() : null
  );
  const [activePage, setActivePage] = useState<PageKey>('overview');
  // Signed-out visitors see the landing page first; "Sign in" opens LoginPage.
  const [showLogin, setShowLogin] = useState(false);
  const [financial, setFinancial] = useState<FinancialSummary | null>(null);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [pipeline, setPipeline] = useState<PipelineStageSummary | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<ApprovalRequest[]>([]);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  // App mode + business state
  const [appMode, setAppMode] = useState<string>('PRODUCTION');
  const [activeBizId, setActiveBizId] = useState<string>('BIZ-ECOM');
  const [activeBizName, setActiveBizName] = useState<string>('');
  const [userProfile, setUserProfile] = useState<{ full_name?: string; role_title?: string; business_name?: string; onboarding_completed?: boolean } | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [linkBizOpen, setLinkBizOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [rightPanelOpen, setRightPanelOpen] = useState<boolean>(() => {
    // Small screens show the panel as a drawer, so it always starts closed there.
    if (typeof window !== 'undefined' && window.innerWidth < 1280) return false;
    try {
      const saved = localStorage.getItem('autoget_agents_panel');
      if (saved !== null) return saved === '1';
    } catch { /* storage unavailable */ }
    return typeof window !== 'undefined' && window.innerWidth >= 1600;
  });
  useEffect(() => {
    try { localStorage.setItem('autoget_agents_panel', rightPanelOpen ? '1' : '0'); } catch { /* storage unavailable */ }
  }, [rightPanelOpen]);

  // New page: back to the top, and a tab title that says where you are.
  const pageLabel = (() => { const l = activePage.replace(/-/g, ' '); return l.charAt(0).toUpperCase() + l.slice(1); })();
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = user ? `${pageLabel} · AUTOGET` : 'AUTOGET · Autonomous company OS';
  }, [activePage, pageLabel, user]);

  const [simAutoPlaying, setSimAutoPlaying] = useState(false);
  const [simSpeedMs, setSimSpeedMs] = useState(4000);

  const loadShell = useCallback(async () => {
    if (!getStoredToken()) return;
    try {
      const res = await apiFetch('/api/shell');
      setFinancial(res.financial);
      setAgents(res.agents || []);
      setPipeline(res.pipeline || null);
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

  const loadAppContext = useCallback(async () => {
    if (!getStoredToken()) return;
    const [meRes, modeRes, profileRes, bizRes] = await Promise.all([
      apiFetch('/api/auth/me').catch(() => null),
      apiFetch('/api/app/mode').catch(() => null),
      apiFetch('/api/app/profile').catch(() => null),
      apiFetch('/api/app/businesses').catch(() => null),
    ]);
    if (meRes?.user) {
      setUser(meRes.user);
    }
    if (modeRes) {
      setAppMode(modeRes.mode || 'PRODUCTION');
      setActiveBizId(modeRes.active_business_id || 'BIZ-ECOM');
    }
    if (profileRes?.profile) {
      setUserProfile(profileRes.profile);
      if (!profileRes.profile.onboarding_completed) {
        setShowOnboarding(true);
      }
      if (profileRes.profile.business_name) {
        setActiveBizName(profileRes.profile.business_name);
      }
    }
    if (bizRes?.businesses) {
      const active = bizRes.businesses.find((b: { id: string; is_active: number }) => b.is_active);
      if (active?.business_name) {
        setActiveBizName(active.business_name);
      }
    }
  }, []);

  // Load app mode + business + profile after login
  useEffect(() => {
    if (!user) return;
    loadAppContext();
  }, [user?.id, loadAppContext]);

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

  const handleModeChange = async (nextMode: string) => {
    if (nextMode === 'PRODUCTION') setSimAutoPlaying(false);
    await apiFetch('/api/app/mode', {
      method: 'POST',
      body: JSON.stringify({ mode: nextMode }),
    });
    setAppMode(nextMode);
    triggerRefresh();
  };

  const handleRunSimulationMode = async () => {
    await apiFetch('/api/app/simulation/run?initial_days=1', { method: 'POST' });
    setAppMode('SIMULATION');
    setSimAutoPlaying(true);
    triggerRefresh();
  };

  const handleLogout = async () => {
    setSimAutoPlaying(false);
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    clearStoredAuth();
    setUser(null);
  };

  if (!user) {
    if (!showLogin) return <LandingPage onSignIn={() => { setShowLogin(true); window.scrollTo(0, 0); }} />;
    return <LoginPage onAuthenticated={(u) => setUser(u)} onBack={() => setShowLogin(false)} />;
  }

  const canManage = user.role === 'OWNER';
  const openAlerts = alerts.filter((a) => a.resolution_status !== 'RESOLVED');
  const criticalAlerts = openAlerts.filter((a) => a.severity === 'RED');
  const iotAlertActive = openAlerts.some((a) => a.module === 'IOT' && a.severity === 'RED');

  return (
    <div className="min-h-screen flex bg-[#0B0D10] text-slate-100">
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
          agents={agents}
          pipeline={pipeline}
          openAlertsCount={openAlerts.length}
          criticalAlertsCount={criticalAlerts.length}
          pendingApprovalsCount={pendingApprovals.length}
          simAutoPlaying={simAutoPlaying}
          simSpeedMs={simSpeedMs}
          agentsPanelOpen={rightPanelOpen}
          guideOpen={guideOpen}
          settingsOpen={settingsOpen}
          activeBizName={activeBizName}
          activeMode={appMode}
          profileName={userProfile?.full_name}
          profileRoleTitle={userProfile?.role_title}
          onToggleAutoPlay={() => setSimAutoPlaying((p) => !p)}
          onChangeSimSpeed={setSimSpeedMs}
          onStepDay={handleStepDay}
          onResetSim={handleResetSim}
          onRunSimulationMode={handleRunSimulationMode}
          onOpenNotifications={() => setNotifOpen(true)}
          onNavigate={setActivePage}
          onSelectAgent={(id) => setSelectedAgentId(id)}
          onLogout={handleLogout}
          onToggleMobileMenu={() => setMobileMenuOpen((o) => !o)}
          onToggleRightPanel={() => setRightPanelOpen((o) => !o)}
          onToggleGuide={() => setGuideOpen((o) => !o)}
          onToggleSettings={() => setSettingsOpen((o) => !o)}
          onOpenLinkBusiness={() => setLinkBizOpen(true)}
        />

        <main id="main" className="flex-1 p-4 sm:p-6 autoget-grid-bg overflow-x-hidden pb-24">
          <ErrorBoundary key={activePage} label={pageLabel}>
          {activePage === 'overview' && (
            <OverviewPage
              refreshTick={refreshTick}
              onNavigate={setActivePage}
              appMode={appMode}
              onOpenLinkBusiness={() => setLinkBizOpen(true)}
              onRunSimulationMode={handleRunSimulationMode}
            />
          )}
          {activePage === 'order-intake' && (
            <OrderIntakePage
              refreshTick={refreshTick}
              canManage={canManage}
              onRefreshShell={triggerRefresh}
              onNavigate={setActivePage}
            />
          )}
          {activePage === 'growth' && (
            <GrowthPage
              refreshTick={refreshTick}
              canManage={canManage}
              onRefreshShell={triggerRefresh}
              onNavigate={setActivePage}
              onSelectAgent={(id) => setSelectedAgentId(id)}
            />
          )}
          {activePage === 'calendar' && (
            <CalendarPage
              refreshTick={refreshTick}
              canManage={canManage}
              appMode={appMode}
              onRefreshShell={triggerRefresh}
            />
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
          {activePage === 'decisions' && <DecisionExplorerPage refreshTick={refreshTick} />}
          {activePage === 'governance' && (
            <GovernancePage
              refreshTick={refreshTick}
              canManage={canManage}
              onRefreshShell={triggerRefresh}
            />
          )}
          {activePage === 'agent-map' && (
            <AgentMapPage
              refreshTick={refreshTick}
              canManage={canManage}
              onRefreshShell={triggerRefresh}
              onSelectAgent={(id) => setSelectedAgentId(id)}
              onNavigate={setActivePage}
              appMode={appMode}
              onOpenLinkBusiness={() => setLinkBizOpen(true)}
              onRunSimulationMode={handleRunSimulationMode}
            />
          )}
          {activePage === 'tracking' && (
            <TrackingCenterPage refreshTick={refreshTick} onNavigate={setActivePage} />
          )}
          {activePage === 'workflow-3d' && (
            <Workflow3DPage refreshTick={refreshTick} agents={agents} onSelectAgent={(id) => setSelectedAgentId(id)} />
          )}
          {activePage === 'demo-lab' && (
            <ScenarioDemoLabPage
              refreshTick={refreshTick}
              canManage={canManage}
              onRefreshShell={triggerRefresh}
              onNavigate={setActivePage}
            />
          )}
          </ErrorBoundary>
        </main>
      </div>

      <RightAgentPanel
        agents={agents}
        pipeline={pipeline}
        alerts={alerts}
        pendingApprovals={pendingApprovals}
        aiSpendMtd={financial?.ai_spend_mtd ?? 0}
        aiBudgetMonthly={financial?.monthly_ai_budget ?? 2500}
        onSelectAgent={(id) => setSelectedAgentId(id)}
        onNavigate={setActivePage}
        open={rightPanelOpen}
        onClose={() => setRightPanelOpen(false)}
      />

      <AgentProfileModal agentId={selectedAgentId} onClose={() => setSelectedAgentId(null)} />

      <NotificationsDrawer
        open={notifOpen}
        alerts={alerts}
        canManage={canManage}
        onClose={() => setNotifOpen(false)}
        onRefresh={triggerRefresh}
      />

      <FloatingChatbot
        currentPage={activePage}
        onNavigate={setActivePage}
        open={guideOpen}
        onOpenChange={setGuideOpen}
      />

      {/* Onboarding wizard — shown after login if profile not completed */}
      {showOnboarding && (
        <OnboardingWizard
          onComplete={(res) => {
            setShowOnboarding(false);
            if (res?.user) setUser(res.user);
            if (res?.profile) {
              setUserProfile(res.profile);
              if (res.profile.business_name) setActiveBizName(res.profile.business_name);
            }
            if (res?.active_business_id) setActiveBizId(res.active_business_id);
            loadAppContext();
            triggerRefresh();
          }}
          onOpenLinkBusiness={() => { setShowOnboarding(false); setLinkBizOpen(true); }}
        />
      )}

      {/* Link Business slide-in panel */}
      <LinkBusinessPanel
        open={linkBizOpen}
        onClose={() => setLinkBizOpen(false)}
        activeBizId={activeBizId}
        mode={appMode}
        onModeChange={handleModeChange}
        onRunSimulationMode={handleRunSimulationMode}
        onActivate={(bizId) => {
          setActiveBizId(bizId);
          loadAppContext();
          triggerRefresh();
        }}
        onTrigger={triggerRefresh}
      />

      {/* Collapsible Settings Panel */}
      <SettingsPanel
        open={settingsOpen}
        onToggleOpen={() => setSettingsOpen((o) => !o)}
        user={user}
        appMode={appMode}
        onModeChange={handleModeChange}
        onRunSimulationMode={() => { setSettingsOpen(false); handleRunSimulationMode(); }}
        onRefreshShell={triggerRefresh}
      />
    </div>
  );
};
export default App;
