import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { Button, Card, ConfirmDialog, Input, Skeleton } from './ui/primitives';
import { apiFetch } from '../lib/api';
import {
  formatCurrency,
  formatDisplayDate,
  getCategoryColor,
  getTodayISO,
} from '../lib/constants';
import type { DashboardData, TransactionItem, UserProfile } from '../lib/types';

type DatePreset = 'today' | 'week' | 'month' | 'last_month' | 'custom';

export function DashboardView({
  profile,
  refreshKey,
  onOpenAddTransaction,
  onEditTransaction,
  onNavigate,
  onDataMutated,
}: {
  profile: UserProfile;
  refreshKey: number;
  onOpenAddTransaction: (type: 'income' | 'expense') => void;
  onEditTransaction: (tx: TransactionItem) => void;
  onNavigate: (tab: string) => void;
  onDataMutated: () => void;
}) {
  const [preset, setPreset] = useState<DatePreset>('month');
  const [customStart, setCustomStart] = useState(() => {
    const today = getTodayISO();
    return `${today.slice(0, 7)}-01`;
  });
  const [customEnd, setCustomEnd] = useState(() => getTodayISO());
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingTx, setDeletingTx] = useState<TransactionItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ preset });
      if (preset === 'custom') {
        params.set('startDate', customStart);
        params.set('endDate', customEnd);
      }
      const res = await apiFetch<DashboardData>(`/api/dashboard?${params.toString()}`);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Could not load dashboard metrics.');
    } finally {
      setLoading(false);
    }
  }, [preset, customStart, customEnd]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard, refreshKey]);

  const handleDeleteTx = async () => {
    if (!deletingTx) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/transactions/${deletingTx.id}`, { method: 'DELETE' });
      toast.success('Transaction deleted');
      setDeletingTx(null);
      onDataMutated();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete transaction.');
    } finally {
      setDeleting(false);
    }
  };

  const currency = profile.currency || 'INR';

  return (
    <div className="space-y-6">
      {/* Toolbar: Date Filter + Quick Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'week', label: 'This Week' },
                { id: 'month', label: 'This Month' },
                { id: 'last_month', label: 'Last Month' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreset(item.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  preset === item.id
                    ? 'bg-white text-slate-950 shadow-2xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-9 w-36 text-xs"
                aria-label="Start date"
              />
              <span className="text-xs text-slate-400">to</span>
              <Input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-9 w-36 text-xs"
                aria-label="End date"
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={() => onOpenAddTransaction('income')}>
            <Plus className="h-4 w-4" />
            Add Income
          </Button>
          <Button size="sm" onClick={() => onOpenAddTransaction('expense')}>
            <Plus className="h-4 w-4" />
            Add Expense
          </Button>
        </div>
      </div>

      {error && (
        <Card className="p-4 border-red-200 bg-red-50 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 flex items-center justify-between gap-4">
          <span>{error}</span>
          <Button size="sm" variant="outline" onClick={loadDashboard}>
            Retry
          </Button>
        </Card>
      )}

      {/* Top 4 Summary Cards */}
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="p-5">
              <Skeleton className="h-4 w-24 mb-3" />
              <Skeleton className="h-8 w-36 mb-2" />
              <Skeleton className="h-3 w-28" />
            </Card>
          ))}
        </div>
      ) : (
        data && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Total Balance</span>
                  <Wallet className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                </div>
                <p className="mt-3 font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
                  {formatCurrency(data.summary.totalBalance, currency)}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  All-time net · {data.summary.totalTransactionsCount} entries
                </p>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Total Income ({data.range.label})</span>
                  <ArrowDownLeft className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <p className="mt-3 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {formatCurrency(data.summary.periodIncome, currency)}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  This month: {formatCurrency(data.summary.currentMonthIncome, currency)}
                </p>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Total Expenses ({data.range.label})</span>
                  <ArrowUpRight className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                </div>
                <p className="mt-3 font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
                  {formatCurrency(data.summary.periodExpenses, currency)}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  This month: {formatCurrency(data.summary.currentMonthExpenses, currency)}
                </p>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Monthly Savings</span>
                  <TrendingUp className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                </div>
                <p
                  className={`mt-3 font-mono text-2xl font-bold tabular-nums ${
                    data.summary.monthlySavings >= 0
                      ? 'text-indigo-700 dark:text-indigo-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatCurrency(data.summary.monthlySavings, currency)}
                </p>
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Savings rate: {data.summary.savingsPercentage}% of monthly income
                </p>
              </Card>
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <Card className="p-6 lg:col-span-7">
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                      Monthly Cash Flow
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      6-month income vs expenses trend
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('analytics')}
                    className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    Full Analytics
                  </button>
                </div>

                {data.summary.totalTransactionsCount === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center text-center">
                    <Calendar className="h-8 w-8 text-slate-300 dark:text-slate-700 mb-3" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      No cash-flow history yet
                    </p>
                    <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">
                      Add your first income or expense entry to visualize monthly cash-flow trends.
                    </p>
                  </div>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.monthlyChart} barGap={6}>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="rgba(148,163,184,0.2)"
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 12, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          axisLine={false}
                          tickLine={false}
                          width={54}
                        />
                        <Tooltip
                          formatter={(value: any) => formatCurrency(Number(value), currency)}
                          contentStyle={{
                            borderRadius: '10px',
                            border: '1px solid #e2e8f0',
                            fontSize: '12px',
                          }}
                        />
                        <Bar dataKey="income" name="Income" fill="#2563eb" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="expenses" name="Expenses" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>

              <Card className="p-6 lg:col-span-5">
                <div className="mb-5">
                  <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                    Expense Breakdown
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Spending by category ({data.range.label})
                  </p>
                </div>

                {data.categoryBreakdown.length === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center text-center">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      No expenses in this period
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Record an expense or switch the date filter to view category shares.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-center">
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={data.categoryBreakdown}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={48}
                            outerRadius={78}
                            paddingAngle={2}
                          >
                            {data.categoryBreakdown.map((entry) => (
                              <Cell key={entry.name} fill={getCategoryColor(entry.name)} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(value: any) => formatCurrency(Number(value), currency)}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
                      {data.categoryBreakdown.slice(0, 6).map((item) => (
                        <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-xs"
                              style={{ backgroundColor: getCategoryColor(item.name) }}
                            />
                            <span className="truncate text-slate-700 dark:text-slate-300">
                              {item.name}
                            </span>
                          </div>
                          <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                            {item.percentage}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </Card>
            </div>

            {/* Budgets & Goals Row */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card className="p-6">
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                      Budget Progress
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Current month limits and utilization
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('budgets')}
                    className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    Manage Budgets
                  </button>
                </div>

                {data.budgetProgress.length === 0 ? (
                  <div className="py-8 text-center">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      No monthly budgets configured yet.
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-3"
                      onClick={() => onNavigate('budgets')}
                    >
                      Create Monthly Budget
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {data.budgetProgress.slice(0, 5).map((b) => {
                      const barColor =
                        b.percentage >= 100
                          ? 'bg-red-600'
                          : b.percentage >= 90
                            ? 'bg-orange-500'
                            : b.percentage >= 80
                              ? 'bg-amber-500'
                              : 'bg-indigo-600';
                      const statusText =
                        b.percentage >= 100
                          ? 'Exceeded'
                          : b.percentage >= 90
                            ? 'Critical (90%+)'
                            : b.percentage >= 80
                              ? 'Warning (80%+)'
                              : 'On track';
                      return (
                        <div key={b.id}>
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {b.category === 'Overall' ? 'Overall Monthly Budget' : b.category}
                            </span>
                            <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                              {formatCurrency(b.spent, currency)} / {formatCurrency(b.limit, currency)} · {statusText}
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${barColor}`}
                              style={{ width: `${Math.min(100, b.percentage)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>

              <Card className="p-6">
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                      Financial Goals
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Active savings targets
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('goals')}
                    className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                  >
                    Manage Goals
                  </button>
                </div>

                {data.savingsGoals.length === 0 ? (
                  <div className="py-8 text-center">
                    <PiggyBank className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-700 mb-2" />
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      No savings goals created yet.
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-3"
                      onClick={() => onNavigate('goals')}
                    >
                      Set First Goal
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {data.savingsGoals.map((g) => (
                      <div key={g.id}>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {g.name}
                          </span>
                          <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                            {formatCurrency(g.currentAmount, currency)} /{' '}
                            {formatCurrency(g.targetAmount, currency)} ({g.progress}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-violet-600 transition-all"
                            style={{ width: `${Math.min(100, g.progress)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>

            {/* Recent Transactions */}
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                    Recent Transactions
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Entries recorded during {data.range.label}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('expenses')}
                  className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
                >
                  View All
                </button>
              </div>

              {data.recentTransactions.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    No transactions in {data.range.label}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Start recording your income and daily expenses to see live balances and insights.
                  </p>
                  <div className="mt-4 flex items-center justify-center gap-3">
                    <Button size="sm" variant="outline" onClick={() => onOpenAddTransaction('income')}>
                      Add Income
                    </Button>
                    <Button size="sm" onClick={() => onOpenAddTransaction('expense')}>
                      Add Expense
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                        <th className="px-6 py-3">Transaction</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Method</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-6 py-3 text-right">Amount</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {data.recentTransactions.map((tx) => (
                        <tr
                          key={tx.id}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="px-6 py-3.5">
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {tx.title}
                            </p>
                            {tx.description && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs">
                                {tx.description}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                            {tx.category}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-500 dark:text-slate-400">
                            {tx.paymentMethod}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatDisplayDate(tx.date, profile.dateFormat)}
                          </td>
                          <td
                            className={`px-6 py-3.5 text-right font-mono text-sm font-semibold tabular-nums ${
                              tx.type === 'income'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : '-'}
                            {formatCurrency(tx.amount, currency)}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditTransaction(tx)}
                                aria-label="Edit transaction"
                                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingTx(tx)}
                                aria-label="Delete transaction"
                                className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )
      )}

      <ConfirmDialog
        open={Boolean(deletingTx)}
        onClose={() => setDeletingTx(null)}
        onConfirm={handleDeleteTx}
        title="Delete Transaction"
        description={
          deletingTx
            ? `Are you sure you want to delete "${deletingTx.title}" (${formatCurrency(
                deletingTx.amount,
                currency
              )})? This cannot be undone.`
            : ''
        }
        loading={deleting}
      />
    </div>
  );
}
