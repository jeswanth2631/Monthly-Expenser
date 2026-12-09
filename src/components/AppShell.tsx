import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Bell,
  Bot,
  CalendarClock,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Settings,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { SUPPORTED_CURRENCIES } from '../lib/constants';
import type { CategoryItem, TransactionItem } from '../lib/types';
import { DashboardView } from './DashboardView';
import { TransactionsView } from './TransactionsView';
import { BudgetsView } from './BudgetsView';
import { AnalyticsView } from './AnalyticsView';
import { AiAssistantView } from './AiAssistantView';
import { GoalsView } from './GoalsView';
import { RecurringView } from './RecurringView';
import { NotificationsView } from './NotificationsView';
import { SettingsView } from './SettingsView';
import { TransactionModal } from './TransactionModal';

type NavTab =
  | 'dashboard'
  | 'income'
  | 'expenses'
  | 'budgets'
  | 'analytics'
  | 'ai'
  | 'goals'
  | 'recurring'
  | 'notifications'
  | 'settings';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'income', label: 'Income', icon: ArrowDownLeft },
  { id: 'expenses', label: 'Expenses', icon: ArrowUpRight },
  { id: 'budgets', label: 'Budgets', icon: SlidersHorizontal },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'ai', label: 'AI Assistant', icon: Bot },
  { id: 'goals', label: 'Savings Goals', icon: PiggyBank },
  { id: 'recurring', label: 'Recurring', icon: CalendarClock },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const { profile, themeMode, setThemePreference, setProfile, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);

  // Shared Transaction Modal state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txModalType, setTxModalType] = useState<'income' | 'expense'>('expense');
  const [editingTx, setEditingTx] = useState<TransactionItem | null>(null);

  const loadCategories = useCallback(async () => {
    try {
      const rows = await apiFetch<CategoryItem[]>('/api/categories');
      setCategories(rows);
    } catch {
      // fallback constants used
    }
  }, []);

  const loadUnreadCount = useCallback(async () => {
    try {
      const res = await apiFetch<{ unreadCount: number }>('/api/notifications');
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadCategories();
    loadUnreadCount();
  }, [loadCategories, loadUnreadCount, refreshKey]);

  if (!profile) return null;

  const currencySymbol =
    SUPPORTED_CURRENCIES.find((c) => c.code === profile.currency)?.symbol || '₹';

  const triggerRefresh = () => {
    setRefreshKey((k) => k + 1);
  };

  const openAddTransaction = (type: 'income' | 'expense') => {
    setEditingTx(null);
    setTxModalType(type);
    setTxModalOpen(true);
  };

  const openEditTransaction = (tx: TransactionItem) => {
    setEditingTx(tx);
    setTxModalType(tx.type);
    setTxModalOpen(true);
  };

  const handleToggleTheme = async () => {
    const next = themeMode === 'dark' ? 'light' : 'dark';
    setThemePreference(next);
    try {
      const res = await apiFetch<{ profile: typeof profile }>('/api/settings/profile', {
        method: 'PUT',
        body: JSON.stringify({ theme: next }),
      });
      setProfile(res.profile);
    } catch {
      // local preference already applied
    }
  };

  const handleLogout = async () => {
    await logout();
    toast.success('Signed out safely');
  };

  const currentNav = NAV_ITEMS.find((i) => i.id === activeTab);

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0b1221] text-slate-300">
      <div>
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-800/80">
          <span className="font-display text-lg font-bold tracking-tight text-white">
            SpendWise
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="lg:hidden rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'notifications' && unreadCount > 0 && (
                  <span className="font-mono text-xs font-semibold text-indigo-200 tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-800/80 p-4">
        <div className="flex items-center gap-3 px-2 mb-3">
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.fullName}
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg object-cover shrink-0"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600/30 font-display text-sm font-bold text-indigo-200">
              {profile.fullName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">{profile.fullName}</p>
            <p className="truncate text-xs text-slate-400">{profile.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f8fafc] text-slate-900 dark:bg-[#070b14] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-slate-950/60 backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div className="w-68 max-w-[85vw] h-full" onClick={(e) => e.stopPropagation()}>
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200/90 bg-white/90 px-5 py-3.5 backdrop-blur-md dark:border-slate-800 dark:bg-[#070b14]/90 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                SpendWise / {currentNav?.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Toggle color theme"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              {themeMode === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              aria-label="Notifications"
              className="relative flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="font-mono text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 p-5 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              profile={profile}
              refreshKey={refreshKey}
              onOpenAddTransaction={openAddTransaction}
              onEditTransaction={openEditTransaction}
              onNavigate={(tab) => setActiveTab(tab as NavTab)}
              onDataMutated={triggerRefresh}
            />
          )}

          {activeTab === 'income' && (
            <TransactionsView
              mode="income"
              profile={profile}
              categories={categories}
              refreshKey={refreshKey}
              onOpenAdd={openAddTransaction}
              onEdit={openEditTransaction}
              onDataMutated={triggerRefresh}
              onCategoriesChanged={loadCategories}
            />
          )}

          {activeTab === 'expenses' && (
            <TransactionsView
              mode="expense"
              profile={profile}
              categories={categories}
              refreshKey={refreshKey}
              onOpenAdd={openAddTransaction}
              onEdit={openEditTransaction}
              onDataMutated={triggerRefresh}
              onCategoriesChanged={loadCategories}
            />
          )}

          {activeTab === 'budgets' && (
            <BudgetsView
              profile={profile}
              categories={categories}
              refreshKey={refreshKey}
              onDataMutated={triggerRefresh}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView profile={profile} refreshKey={refreshKey} />
          )}

          {activeTab === 'ai' && <AiAssistantView profile={profile} />}

          {activeTab === 'goals' && (
            <GoalsView
              profile={profile}
              refreshKey={refreshKey}
              onDataMutated={triggerRefresh}
            />
          )}

          {activeTab === 'recurring' && (
            <RecurringView
              profile={profile}
              categories={categories}
              refreshKey={refreshKey}
              onDataMutated={triggerRefresh}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              refreshKey={refreshKey}
              onNotificationsChanged={loadUnreadCount}
            />
          )}

          {activeTab === 'settings' && <SettingsView profile={profile} />}
        </main>
      </div>

      <TransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        onSaved={triggerRefresh}
        initialType={txModalType}
        editingItem={editingTx}
        categories={categories}
        currencySymbol={currencySymbol}
      />
    </div>
  );
}
