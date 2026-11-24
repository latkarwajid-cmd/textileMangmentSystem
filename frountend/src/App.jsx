import React, { useEffect, useState, useCallback } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import ErrorBoundary from './components/ErrorBoundary';
import { ToastContainer } from './components/Toast';

import { DashboardView } from './views/DashboardView';
import { PartiesView } from './views/PartiesView';
import { FabricOrdersView } from './views/FabricOrdersView';
import { TickitsView } from './views/TickitsView';
import { YarnCountsView } from './views/YarnCountsView';
import { SizingUnitsView } from './views/SizingUnitsView';
import { YarnInwardView } from './views/YarnInwardView';
import { YarnBookingView } from './views/YarnBookingView';
import { SizingYarnInwardView } from './views/SizingYarnInwardView';
import { SizingSetsView } from './views/SizingSetsView';
import { YarnOutDyeingView } from './views/YarnOutDyeingView';
import { YarnReceiveDyeingView } from './views/YarnReceiveDyeingView';
import { BeamInwardView } from './views/BeamInwardView';
import { RewindingIssueView } from './views/RewindingIssueView';
import { RewindingYarnView } from './views/RewindingYarnView';
import { WeftDispatchView } from './views/WeftDispatchView';
import { YarnFromWeavingView } from './views/YarnFromWeavingView';
import { FabricInwardFromWeaverView } from './views/FabricInwardFromWeaverView';
import { FabricProcessingIssueView } from './views/FabricProcessingIssueView';
import { FabricInwardFromProcessView } from './views/FabricInwardFromProcessView';
import { YarnInwardReportView } from './views/YarnInwardReportView';
import { SizingSetReportView } from './views/SizingSetReportView';
import { PendingSizingSetsReportView } from './views/PendingSizingSetsReportView';
import { ReconciliationReportView } from './views/ReconciliationReportView';
import { FabricDispatchView } from './views/FabricDispatchView';
import { InwardBillsView } from './views/InwardBillsView';
import { LoginView } from './views/LoginView';
import { api } from './services/api';

const MainContent = ({ onLogout }) => {
  const { currentTab } = useApp();
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const saved = Number(localStorage.getItem('sidebarWidth'));
    return Number.isFinite(saved) && saved >= 200 && saved <= 380 ? saved : 260;
  });
  const [isCollapsed, setIsCollapsed] = useState(() => localStorage.getItem('sidebarCollapsed') === 'true');
  const [isOpen, setIsOpen] = useState(() => localStorage.getItem('sidebarOpen') !== 'false');

  useEffect(() => {
    localStorage.setItem('sidebarWidth', String(sidebarWidth));
    localStorage.setItem('sidebarCollapsed', String(isCollapsed));
    localStorage.setItem('sidebarOpen', String(isOpen));
  }, [sidebarWidth, isCollapsed, isOpen]);

  const toggleSidebar = useCallback(() => {
    setIsOpen(open => !open);
  }, []);

  useEffect(() => {
    const handleShortcut = event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [toggleSidebar]);

  const preventNegativeNumberInput = event => {
    if (event.target.matches('input[type="number"]') && ['-', 'e', 'E'].includes(event.key)) {
      event.preventDefault();
    }
  };

  const preventNegativeNumberPaste = event => {
    if (event.target.matches('input[type="number"]') && event.clipboardData.getData('text').includes('-')) {
      event.preventDefault();
    }
  };

  const views = [
    ['dashboard', <DashboardView />],
    ['parties', <PartiesView />],
    ['fabric-orders', <FabricOrdersView />],
    ['open-fabric-orders', <FabricOrdersView openOrdersOnly />],
    ['tickits', <TickitsView />],
    ['yarn-counts', <YarnCountsView />],
    ['sizing-units', <SizingUnitsView />],
    ['sizing-sets', <SizingSetsView />],
    ['beam-inward', <BeamInwardView />],
    ['yarn-inward', <YarnInwardView />],
    ['yarn-booking', <YarnBookingView key="yarn-booking" />],
    ['yarn-out-dyeing', <YarnOutDyeingView />],
    ['yarn-receive-dyeing', <YarnReceiveDyeingView />],
    ['sizing-yarn-inward', <SizingYarnInwardView />],
    ['rewinding-issue', <RewindingIssueView />],
    ['rewinding-yarn', <RewindingYarnView />],
    ['weft-dispatch', <WeftDispatchView />],
    ['yarn-from-weaving', <YarnFromWeavingView />],
    ['fabric-inward-from-weaver', <FabricInwardFromWeaverView />],
    ['fabric-processing-issue', <FabricProcessingIssueView />],
    ['fabric-inward-from-process', <FabricInwardFromProcessView />],
    ['yarn-inward-report', <YarnInwardReportView />],
    ['sizing-set-report', <SizingSetReportView />],
    ['pending-sizing-sets-report', <PendingSizingSetsReportView />],
    ['reconciliation-report', <ReconciliationReportView />],
    ['fabric-dispatch', <FabricDispatchView />],
    ['bills', <InwardBillsView />],
  ];
  const activeView = views.find(([tab]) => tab === currentTab)?.[1] || null;

  return (
    <div className="app-layout">
      <Sidebar
        onLogout={onLogout}
        sidebarWidth={sidebarWidth}
        isCollapsed={isCollapsed}
        isOpen={isOpen}
        setSidebarWidth={setSidebarWidth}
        setIsCollapsed={setIsCollapsed}
        setIsOpen={setIsOpen}
      />
      <div
        className="main-wrapper"
        style={{ marginLeft: isOpen ? `${isCollapsed ? 72 : sidebarWidth}px` : 0 }}
      >
        <Header onToggleSidebar={toggleSidebar} isSidebarOpen={isOpen} />
        <ErrorBoundary>
          <div
            className="view-panel view-panel-active"
            onKeyDownCapture={preventNegativeNumberInput}
            onPasteCapture={preventNegativeNumberPaste}
          >
            {activeView}
          </div>
        </ErrorBoundary>
      </div>
      <ToastContainer />
    </div>
  );
};

export function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => Boolean(sessionStorage.getItem('textile_access_token'))
  );

  useEffect(() => {
    const handleExpiredToken = () => setIsAuthenticated(false);
    window.addEventListener('textile-auth-expired', handleExpiredToken);
    return () => window.removeEventListener('textile-auth-expired', handleExpiredToken);
  }, []);

  const handleLogin = async (email, password) => {
    const result = await api.auth.login(email, password);
    if (!result?.accessToken) throw new Error('Login did not return an access token.');
    sessionStorage.setItem('textile_access_token', result.accessToken);
    setIsAuthenticated(true);
  };

  const handleLogout = () => {
    sessionStorage.removeItem('textile_access_token');
    setIsAuthenticated(false);
  };

  if (!isAuthenticated) return <LoginView onLogin={handleLogin} />;

  return (
    <AppProvider>
      <MainContent onLogout={handleLogout} />
    </AppProvider>
  );
}

export default App;
