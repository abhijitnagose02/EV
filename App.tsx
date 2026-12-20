import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { AppProvider, useApp } from './src/context/AppContext';
import { AuthScreen } from './src/rn/AuthScreen';
import { ManagerApp } from './src/rn/ManagerApp';
import { DriverApp } from './src/rn/DriverApp';
import { ToastBanner } from './src/rn/components';

const RootRouter: React.FC = () => {
  const { auth } = useApp();

  if (!auth.isAuthenticated) {
    return (
      <>
        <StatusBar style="light" />
        <AuthScreen />
        <ToastBanner />
      </>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      {auth.role === 'driver' ? <DriverApp /> : <ManagerApp />}
      <ToastBanner />
    </>
  );
};

export default function App() {
  return (
    <AppProvider>
      <RootRouter />
    </AppProvider>
  );
}
