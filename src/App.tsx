import React, { useState } from 'react';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LandingPage } from './components/LandingPage';
import { AuthView } from './components/AuthView';
import { AppShell } from './components/AppShell';

function SpendWiseRouter() {
  const { profile, loading, themeMode } = useAuth();
  const [unauthView, setUnauthView] = useState<'landing' | 'login' | 'register'>('landing');

  return (
    <>
      <Toaster position="top-right" richColors theme={themeMode} />
      {loading ? (
        <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] dark:bg-[#070b14]">
          <div className="text-center">
            <p className="font-display text-lg font-bold text-slate-950 dark:text-white">
              SpendWise
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Loading your workspace...
            </p>
          </div>
        </div>
      ) : profile ? (
        <AppShell />
      ) : unauthView === 'landing' ? (
        <LandingPage
          onGetStarted={() => setUnauthView('register')}
          onSignIn={() => setUnauthView('login')}
        />
      ) : (
        <AuthView
          initialMode={unauthView}
          onBack={() => setUnauthView('landing')}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <SpendWiseRouter />
    </AuthProvider>
  );
}
