import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiFetch, setMemorySessionToken } from '../lib/api';
import type { UserProfile } from '../lib/types';

interface AuthContextValue {
  profile: UserProfile | null;
  loading: boolean;
  themeMode: 'light' | 'dark';
  setThemePreference: (theme: 'light' | 'dark' | 'system') => void;
  signInWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  setProfile: React.Dispatch<React.SetStateAction<UserProfile | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function applyThemeToHtml(themePref: string): 'light' | 'dark' {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved: 'light' | 'dark' =
    themePref === 'dark' || (themePref === 'system' && prefersDark) ? 'dark' : 'light';

  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', resolved === 'dark');
  }
  return resolved;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [themePref, setThemePref] = useState<string>(() => {
    try {
      return localStorage.getItem('spendwise_theme') || 'light';
    } catch {
      return 'light';
    }
  });
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => applyThemeToHtml(themePref));

  const setThemePreference = useCallback((next: 'light' | 'dark' | 'system') => {
    setThemePref(next);
    try {
      localStorage.setItem('spendwise_theme', next);
    } catch {
      // ignore storage failure
    }
    setThemeMode(applyThemeToHtml(next));
  }, []);

  useEffect(() => {
    setThemeMode(applyThemeToHtml(themePref));
  }, [themePref]);

  const fetchCurrentProfile = useCallback(async () => {
    try {
      const data = await apiFetch<{ profile: UserProfile }>('/api/auth/me');
      setProfile(data.profile);
      if (data.profile?.theme) {
        setThemePreference(data.profile.theme as 'light' | 'dark' | 'system');
      }
    } catch {
      setProfile(null);
    }
  }, [setThemePreference]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        setMemorySessionToken(null);
        await fetchCurrentProfile();
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [fetchCurrentProfile]);

  const signInWithGoogle = useCallback(async () => {
    setMemorySessionToken(null);
    await signInWithPopup(auth, googleAuthProvider);
    await fetchCurrentProfile();
  }, [fetchCurrentProfile]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      const data = await apiFetch<{ token: string; profile: UserProfile }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        },
        false
      );
      setMemorySessionToken(data.token);
      setProfile(data.profile);
      if (data.profile?.theme) {
        setThemePreference(data.profile.theme as 'light' | 'dark' | 'system');
      }
      // Run background sync for recurring transactions & notifications
      apiFetch('/api/auth/me').catch(() => {});
    },
    [setThemePreference]
  );

  const registerWithEmail = useCallback(
    async (fullName: string, email: string, password: string) => {
      const data = await apiFetch<{ token: string; profile: UserProfile }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({ fullName, email, password }),
        },
        false
      );
      setMemorySessionToken(data.token);
      setProfile(data.profile);
      if (data.profile?.theme) {
        setThemePreference(data.profile.theme as 'light' | 'dark' | 'system');
      }
    },
    [setThemePreference]
  );

  const logout = useCallback(async () => {
    setMemorySessionToken(null);
    try {
      if (auth.currentUser) {
        await firebaseSignOut(auth);
      }
    } catch {
      // ignore firebase signout error if email-auth user
    }
    setProfile(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        themeMode,
        setThemePreference,
        signInWithGoogle,
        loginWithEmail,
        registerWithEmail,
        logout,
        refreshProfile: fetchCurrentProfile,
        setProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
