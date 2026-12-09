import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Lock, Mail, User } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, Input, Label } from './ui/primitives';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export function AuthView({
  initialMode = 'login',
  onBack,
}: {
  initialMode?: 'login' | 'register';
  onBack: () => void;
}) {
  const { signInWithGoogle, loginWithEmail, registerWithEmail } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [generatedCodeNotice, setGeneratedCodeNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      toast.success('Signed in with Google');
    } catch (err: any) {
      const msg = err?.message || 'Google sign-in was cancelled or failed.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
        toast.success('Welcome back to SpendWise');
      } else if (mode === 'register') {
        if (fullName.trim().length < 2) {
          throw new Error('Please enter your full name (at least 2 characters).');
        }
        if (password.length < 8) {
          throw new Error('Password must be at least 8 characters.');
        }
        await registerWithEmail(fullName.trim(), email, password);
        toast.success('Account created! Welcome to SpendWise.');
      } else if (mode === 'forgot') {
        const res = await apiFetch<{ message: string; devResetCode?: string }>(
          '/api/auth/forgot-password',
          {
            method: 'POST',
            body: JSON.stringify({ email }),
          },
          false
        );
        toast.success(res.message);
        if (res.devResetCode) {
          setGeneratedCodeNotice(res.devResetCode);
          setResetCode(res.devResetCode);
        } else {
          setGeneratedCodeNotice(null);
        }
        setMode('reset');
      } else if (mode === 'reset') {
        if (newPassword.length < 8) {
          throw new Error('New password must be at least 8 characters.');
        }
        const res = await apiFetch<{ message: string }>(
          '/api/auth/reset-password',
          {
            method: 'POST',
            body: JSON.stringify({
              email,
              token: resetCode,
              newPassword,
            }),
          },
          false
        );
        toast.success(res.message);
        setGeneratedCodeNotice(null);
        setPassword('');
        setNewPassword('');
        setMode('login');
      }
    } catch (err: any) {
      const msg = err?.message || 'Authentication request failed.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#f8fafc] dark:bg-[#070b14]">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#0b1221] p-12 text-white">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to SpendWise
          </button>
          <p className="mt-10 font-display text-2xl font-bold tracking-tight">SpendWise</p>
          <h1 className="mt-6 font-display text-3xl font-bold leading-tight text-white">
            Private, structured personal finance.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            Track daily spending, enforce monthly budgets with threshold notifications, monitor
            savings goals, and query your own ledger with AI assistance.
          </p>
        </div>

        <div className="space-y-3 border-t border-slate-800 pt-6 text-xs text-slate-400">
          <p>Protected account isolation — only you can access your financial records.</p>
          <p>Supports Google Sign-In and email/password authentication with password reset.</p>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-7 flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
            <span className="font-display text-base font-bold text-slate-950 dark:text-white">
              SpendWise
            </span>
          </div>

          <Card className="p-7 sm:p-8">
            <div className="mb-6">
              <h2 className="font-display text-2xl font-bold text-slate-950 dark:text-white">
                {mode === 'login' && 'Sign in to SpendWise'}
                {mode === 'register' && 'Create your account'}
                {mode === 'forgot' && 'Reset your password'}
                {mode === 'reset' && 'Enter reset code'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                {mode === 'login' && 'Access your personal ledger, budgets, and savings goals.'}
                {mode === 'register' && 'Start tracking your finances in less than a minute.'}
                {mode === 'forgot' && 'Enter your email address to generate a 15-minute reset code.'}
                {mode === 'reset' && 'Set a new secure password for your SpendWise account.'}
              </p>
            </div>

            {(mode === 'login' || mode === 'register') && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={handleGoogleSignIn}
                  disabled={googleLoading || submitting}
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.615 24 12.255 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.64 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                  {googleLoading ? 'Connecting to Google...' : 'Continue with Google'}
                </Button>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  <span className="text-xs text-slate-400">or with email</span>
                  <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                </div>
              </>
            )}

            {errorMsg && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            {generatedCodeNotice && mode === 'reset' && (
              <div className="mb-4 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-xs text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-200">
                Your 15-minute reset code: <span className="font-mono font-bold">{generatedCodeNotice}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <Label htmlFor="auth-fullname">Full Name</Label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="auth-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="pl-9"
                    />
                  </div>
                </div>
              )}

              <div>
                <Label htmlFor="auth-email">Email Address</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="pl-9"
                  />
                </div>
              </div>

              {(mode === 'login' || mode === 'register') && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <Label htmlFor="auth-password" className="mb-0">
                      Password
                    </Label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null);
                          setMode('forgot');
                        }}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="auth-password"
                      type="password"
                      required
                      minLength={mode === 'register' ? 8 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                      className="pl-9"
                    />
                  </div>
                </div>
              )}

              {mode === 'reset' && (
                <>
                  <div>
                    <Label htmlFor="auth-reset-code">Reset Code</Label>
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <Input
                        id="auth-reset-code"
                        type="text"
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        placeholder="8-character code"
                        className="pl-9 font-mono uppercase"
                      />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="auth-new-password">New Password</Label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <Input
                        id="auth-new-password"
                        type="password"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="pl-9"
                      />
                    </div>
                  </div>
                </>
              )}

              <Button type="submit" className="w-full" disabled={submitting || googleLoading}>
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign In'
                    : mode === 'register'
                      ? 'Create Free Account'
                      : mode === 'forgot'
                        ? 'Generate Reset Code'
                        : 'Update Password'}
              </Button>
            </form>

            <div className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {mode === 'login' && (
                <>
                  New to SpendWise?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setMode('register');
                    }}
                    className="font-medium text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    Create an account
                  </button>
                </>
              )}
              {mode === 'register' && (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setMode('login');
                    }}
                    className="font-medium text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    Sign in
                  </button>
                </>
              )}
              {(mode === 'forgot' || mode === 'reset') && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setMode('login');
                  }}
                  className="font-medium text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                >
                  Back to sign in
                </button>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
