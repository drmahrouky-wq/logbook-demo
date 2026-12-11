import { useEffect, useState } from 'react';
import { AppShell, NavTabId } from './components/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CbdGraderPage } from './pages/CbdGraderPage';
import { ChairmanOverviewPage } from './pages/ChairmanOverviewPage';
import { ConsultantApprovalsPage } from './pages/ConsultantApprovalsPage';
import { LoginPage } from './pages/LoginPage';
import { LogOperationPage } from './pages/LogOperationPage';
import { PackManagerPage } from './pages/PackManagerPage';
import { TraineeDashboardPage } from './pages/TraineeDashboardPage';

function defaultTabForRole(role: string): NavTabId {
  if (role === 'trainee') return 'log_operation';
  if (role === 'consultant') return 'consultant_approvals';
  return 'chairman_overview';
}

function AuthenticatedApp() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTabId>('log_operation');

  useEffect(() => {
    if (user) {
      setActiveTab(defaultTabForRole(user.role));
    }
  }, [user?.id, user?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm font-semibold text-slate-600">
        Initializing Kasralainy eLogbook...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'log_operation' && (
        <LogOperationPage onOperationSubmitted={() => setActiveTab('trainee_dashboard')} />
      )}
      {activeTab === 'trainee_dashboard' && (
        <TraineeDashboardPage onGoToLogOperation={() => setActiveTab('log_operation')} />
      )}
      {activeTab === 'consultant_approvals' && <ConsultantApprovalsPage />}
      {activeTab === 'cbd_grader' && <CbdGraderPage />}
      {activeTab === 'chairman_overview' && <ChairmanOverviewPage />}
      {activeTab === 'pack_manager' && <PackManagerPage />}
    </AppShell>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  );
}

export default App;
