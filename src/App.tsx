import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthScreen } from './app/(auth)/AuthScreen';
import { ManagerLayout } from './app/(manager)/ManagerLayout';
import { OverviewPage } from './app/(manager)/OverviewPage';
import { CompanyProfilePage } from './app/(manager)/CompanyProfilePage';
import { FleetPage } from './app/(manager)/FleetPage';
import { DriversPage } from './app/(manager)/DriversPage';
import { JourneysPage } from './app/(manager)/JourneysPage';
import { ChargingStationsPage } from './app/(manager)/ChargingStationsPage';
import { OptimizationPage } from './app/(manager)/OptimizationPage';
import { AnalyticsPage } from './app/(manager)/AnalyticsPage';
import { SettingsPage } from './app/(manager)/SettingsPage';
import { DriverApp } from './app/(driver)/DriverApp';
import { ToastContainer } from './components/common/ToastContainer';
import { ManagerRoute } from './types';

const AppRouter: React.FC = () => {
  const { auth } = useApp();
  const [managerRoute, setManagerRoute] = useState<ManagerRoute>('dashboard');

  if (!auth.isAuthenticated) {
    return <AuthScreen />;
  }

  if (auth.role === 'driver') {
    return <DriverApp />;
  }

  const renderManagerPage = () => {
    switch (managerRoute) {
      case 'dashboard':
        return <OverviewPage onNavigate={setManagerRoute} />;
      case 'company':
        return <CompanyProfilePage />;
      case 'fleet':
        return <FleetPage />;
      case 'drivers':
        return <DriversPage />;
      case 'journeys':
        return <JourneysPage />;
      case 'charging':
        return <ChargingStationsPage />;
      case 'optimization':
        return <OptimizationPage />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <OverviewPage onNavigate={setManagerRoute} />;
    }
  };

  return (
    <ManagerLayout activeRoute={managerRoute} onNavigate={setManagerRoute}>
      {renderManagerPage()}
    </ManagerLayout>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <AppRouter />
      <ToastContainer />
    </AppProvider>
  );
};

export default App;
