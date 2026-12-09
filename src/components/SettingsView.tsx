import React, { useEffect, useState } from 'react';
import { Bell, Lock, Palette, Save, Sliders, Trash2, User } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button,
  Card,
  ConfirmDialog,
  Input,
  Label,
  Select,
} from './ui/primitives';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { DATE_FORMATS, SUPPORTED_CURRENCIES } from '../lib/constants';
import type { PricingPlanItem, UserProfile } from '../lib/types';

export function SettingsView({ profile }: { profile: UserProfile }) {
  const { setProfile, setThemePreference, logout } = useAuth();

  // Profile & Preferences state
  const [fullName, setFullName] = useState(profile.fullName);
  const [currency, setCurrency] = useState(profile.currency);
  const [dateFormat, setDateFormat] = useState(profile.dateFormat);
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(
    (profile.theme as 'light' | 'dark' | 'system') || 'light'
  );
  const [plan, setPlan] = useState(profile.plan || 'free');

  // Notifications prefs
  const [notifyBudget80, setNotifyBudget80] = useState(profile.notifyBudget80);
  const [notifyBudget90, setNotifyBudget90] = useState(profile.notifyBudget90);
  const [notifyBudget100, setNotifyBudget100] = useState(profile.notifyBudget100);
  const [notifyRecurring, setNotifyRecurring] = useState(profile.notifyRecurring);
  const [notifyGoalMilestones, setNotifyGoalMilestones] = useState(profile.notifyGoalMilestones);
  const [notifyMonthlySummary, setNotifyMonthlySummary] = useState(profile.notifyMonthlySummary);
  const [savingProfile, setSavingProfile] = useState(false);

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Configurable SaaS pricing plans
  const [plans, setPlans] = useState<PricingPlanItem[]>([]);
  const [savingPlanSlug, setSavingPlanSlug] = useState<string | null>(null);

  // Account deletion
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    apiFetch<PricingPlanItem[]>('/api/pricing', {}, false)
      .then(setPlans)
      .catch(() => {});
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiFetch<{ profile: UserProfile }>('/api/settings/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName: fullName.trim(),
          currency,
          dateFormat,
          theme,
          plan,
          notifyBudget80,
          notifyBudget90,
          notifyBudget100,
          notifyRecurring,
          notifyGoalMilestones,
          notifyMonthlySummary,
        }),
      });
      setProfile(res.profile);
      setThemePreference(theme);
      toast.success('Settings saved');
    } catch (err: any) {
      toast.error(err?.message || 'Could not save settings.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: currentPassword || undefined,
          newPassword,
        }),
      });
      toast.success(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      toast.error(err?.message || 'Could not change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSavePricingPlan = async (p: PricingPlanItem) => {
    setSavingPlanSlug(p.slug);
    try {
      const updated = await apiFetch<PricingPlanItem>(`/api/pricing/${p.slug}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: p.name,
          tagline: p.tagline,
          monthlyPriceInr: p.monthlyPriceInr,
          yearlyPriceInr: p.yearlyPriceInr,
          features: p.features,
          isPopular: p.isPopular,
        }),
      });
      setPlans((prev) => prev.map((item) => (item.slug === updated.slug ? updated : item)));
      toast.success(`${updated.name} plan pricing updated`);
    } catch (err: any) {
      toast.error(err?.message || 'Could not update pricing plan.');
    } finally {
      setSavingPlanSlug(null);
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      await apiFetch('/api/auth/account', { method: 'DELETE' });
      toast.success('Account permanently deleted');
      await logout();
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete account.');
      setDeletingAccount(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
          Settings
        </h2>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Manage your profile, currency, display preferences, alerts, security, and SaaS pricing configuration.
        </p>
      </div>

      {/* Profile, Display & Notification Preferences */}
      <form onSubmit={handleSaveSettings} className="space-y-6">
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-5">
            <User className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Profile &amp; Workspace Preferences
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="set-name">Full Name</Label>
              <Input
                id="set-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="set-email">Email Address</Label>
              <Input id="set-email" value={profile.email} disabled />
            </div>

            <div>
              <Label htmlFor="set-currency">Default Currency</Label>
              <Select
                id="set-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) — {c.name}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label htmlFor="set-datefmt">Date Format</Label>
              <Select
                id="set-datefmt"
                value={dateFormat}
                onChange={(e) => setDateFormat(e.target.value)}
              >
                {DATE_FORMATS.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label htmlFor="set-theme">Appearance Theme</Label>
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-slate-400 shrink-0" />
                <Select
                  id="set-theme"
                  value={theme}
                  onChange={(e) => {
                    const next = e.target.value as 'light' | 'dark' | 'system';
                    setTheme(next);
                    setThemePreference(next);
                  }}
                >
                  <option value="light">Light Mode</option>
                  <option value="dark">Dark Mode</option>
                  <option value="system">Match System</option>
                </Select>
              </div>
            </div>

            <div>
              <Label htmlFor="set-plan">Workspace Plan Tier</Label>
              <Select
                id="set-plan"
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
              >
                <option value="free">Free Plan</option>
                <option value="pro">Pro Plan (Preview)</option>
                <option value="premium">Premium Plan (Preview)</option>
              </Select>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-2 mb-5">
            <Bell className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Notification Preferences
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {[
              {
                label: 'Budget reaches 80% threshold',
                checked: notifyBudget80,
                onChange: setNotifyBudget80,
              },
              {
                label: 'Budget reaches 90% threshold',
                checked: notifyBudget90,
                onChange: setNotifyBudget90,
              },
              {
                label: 'Budget exceeded (100%)',
                checked: notifyBudget100,
                onChange: setNotifyBudget100,
              },
              {
                label: 'Upcoming recurring expenses (3 days ahead)',
                checked: notifyRecurring,
                onChange: setNotifyRecurring,
              },
              {
                label: 'Savings goal milestones (50% & 100%)',
                checked: notifyGoalMilestones,
                onChange: setNotifyGoalMilestones,
              },
              {
                label: 'Monthly financial summary report',
                checked: notifyMonthlySummary,
                onChange: setNotifyMonthlySummary,
              },
            ].map((item) => (
              <label
                key={item.label}
                className="flex items-center gap-3 rounded-lg border border-slate-200 px-3.5 py-3 text-sm text-slate-700 dark:border-slate-800 dark:text-slate-300 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => item.onChange(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
                />
                <span>{item.label}</span>
              </label>
            ))}
          </div>

          <div className="mt-5 flex justify-end">
            <Button type="submit" disabled={savingProfile}>
              <Save className="h-4 w-4" />
              {savingProfile ? 'Saving...' : 'Save Preferences'}
            </Button>
          </div>
        </Card>
      </form>

      {/* Configurable SaaS Pricing Plans */}
      {plans.length > 0 && (
        <Card className="p-6">
          <div className="flex items-center gap-2 mb-1">
            <Sliders className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              SaaS Pricing Configuration
            </h3>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Customize public landing page plan prices (INR). Payment processing remains disabled until a payment provider is connected.
          </p>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {plans.map((p) => (
              <div
                key={p.slug}
                className="rounded-lg border border-slate-200 p-4 space-y-3 dark:border-slate-800"
              >
                <p className="font-display text-sm font-semibold text-slate-950 dark:text-white">
                  {p.name}
                </p>
                <div>
                  <Label>Monthly Price (INR)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={p.monthlyPriceInr}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setPlans((prev) =>
                        prev.map((x) => (x.slug === p.slug ? { ...x, monthlyPriceInr: val } : x))
                      );
                    }}
                    className="font-mono tabular-nums"
                  />
                </div>
                <div>
                  <Label>Yearly Price (INR)</Label>
                  <Input
                    type="number"
                    min="0"
                    value={p.yearlyPriceInr}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setPlans((prev) =>
                        prev.map((x) => (x.slug === p.slug ? { ...x, yearlyPriceInr: val } : x))
                      );
                    }}
                    className="font-mono tabular-nums"
                  />
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="w-full"
                  disabled={savingPlanSlug === p.slug}
                  onClick={() => handleSavePricingPlan(p)}
                >
                  {savingPlanSlug === p.slug ? 'Updating...' : `Update ${p.name}`}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Security: Password Change */}
      <Card className="p-6">
        <div className="flex items-center gap-2 mb-5">
          <Lock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
            Password &amp; Security
          </h3>
        </div>

        <form onSubmit={handleChangePassword} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="pw-current">Current Password</Label>
            <Input
              id="pw-current"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder={profile.authProvider === 'google' ? 'Optional for Google users' : 'Current password'}
            />
          </div>
          <div>
            <Label htmlFor="pw-new">New Password</Label>
            <Input
              id="pw-new"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />
          </div>
          <div>
            <Label htmlFor="pw-confirm">Confirm New Password</Label>
            <Input
              id="pw-confirm"
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat new password"
            />
          </div>
          <div className="sm:col-span-3 flex justify-end">
            <Button type="submit" variant="outline" disabled={savingPassword}>
              {savingPassword ? 'Updating...' : 'Change Password'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Danger Zone: Account Deletion */}
      <Card className="p-6 border-red-200 dark:border-red-900/60">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-red-700 dark:text-red-400">
              Delete Account
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Permanently erase your SpendWise profile, transactions, budgets, savings goals, and recurring rules.
            </p>
          </div>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => setDeleteDialogOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            Delete Account
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        onConfirm={handleDeleteAccount}
        title="Permanently Delete Account?"
        description="All of your income, expense, budget, goal, and notification records will be permanently removed from the database. This action cannot be undone."
        confirmLabel="Yes, Delete My Account"
        loading={deletingAccount}
      />
    </div>
  );
}
