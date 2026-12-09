import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button,
  Card,
  ConfirmDialog,
  Input,
  Label,
  Modal,
  Select,
  Skeleton,
} from './ui/primitives';
import { apiFetch } from '../lib/api';
import {
  EXPENSE_CATEGORIES,
  formatCurrency,
  getCurrentMonthKey,
} from '../lib/constants';
import type { BudgetItem, CategoryItem, UserProfile } from '../lib/types';

export function BudgetsView({
  profile,
  categories,
  refreshKey,
  onDataMutated,
}: {
  profile: UserProfile;
  categories: CategoryItem[];
  refreshKey: number;
  onDataMutated: () => void;
}) {
  const [month, setMonth] = useState(getCurrentMonthKey());
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [totalMonthlyExpenses, setTotalMonthlyExpenses] = useState(0);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [category, setCategory] = useState('Overall');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);

  const [deletingBudget, setDeletingBudget] = useState<BudgetItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadBudgets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        month: string;
        totalMonthlyExpenses: number;
        budgets: BudgetItem[];
      }>(`/api/budgets?month=${encodeURIComponent(month)}`);
      setBudgets(res.budgets);
      setTotalMonthlyExpenses(res.totalMonthlyExpenses);
    } catch (err: any) {
      toast.error(err?.message || 'Could not load budgets.');
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    loadBudgets();
  }, [loadBudgets, refreshKey]);

  const expenseCategoryNames = React.useMemo(() => {
    const dbCats = categories.filter((c) => c.type === 'expense').map((c) => c.name);
    return dbCats.length > 0 ? dbCats : EXPENSE_CATEGORIES.map((c) => c.name);
  }, [categories]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!Number.isFinite(num) || num <= 0) {
      toast.error('Budget limit must be greater than zero.');
      return;
    }

    setSaving(true);
    try {
      await apiFetch('/api/budgets', {
        method: 'POST',
        body: JSON.stringify({ month, category, amount: num }),
      });
      toast.success(`Budget saved for ${category === 'Overall' ? 'Overall Monthly' : category}`);
      setModalOpen(false);
      setAmount('');
      onDataMutated();
      loadBudgets();
    } catch (err: any) {
      toast.error(err?.message || 'Could not save budget.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingBudget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/budgets/${deletingBudget.id}`, { method: 'DELETE' });
      toast.success('Budget removed');
      setDeletingBudget(null);
      onDataMutated();
      loadBudgets();
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete budget.');
    } finally {
      setDeleting(false);
    }
  };

  const openEdit = (item?: BudgetItem) => {
    if (item) {
      setCategory(item.category);
      setAmount(String(item.amount));
    } else {
      setCategory('Overall');
      setAmount('');
    }
    setModalOpen(true);
  };

  const currency = profile.currency || 'INR';
  const overall = budgets.find((b) => b.category === 'Overall');
  const categoryBudgets = budgets.filter((b) => b.category !== 'Overall');
  const alertedBudgets = budgets.filter((b) => b.percentage >= 80);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            Budget Management
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Track monthly limits with automatic alerts at 80%, 90%, and 100% usage.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-40"
            aria-label="Select budget month"
          />
          <Button size="sm" onClick={() => openEdit()}>
            <Plus className="h-4 w-4" />
            Set Budget
          </Button>
        </div>
      </div>

      {/* Active Threshold Alert Banner */}
      {alertedBudgets.length > 0 && (
        <Card className="p-4 border-amber-300 bg-amber-50/80 dark:border-amber-900/60 dark:bg-amber-950/30">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-amber-950 dark:text-amber-200">
                Budget threshold alerts active for {month}
              </p>
              <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
                {alertedBudgets
                  .map(
                    (b) =>
                      `${b.category === 'Overall' ? 'Overall Budget' : b.category}: ${b.percentage}% used`
                  )
                  .join(' · ')}
              </p>
            </div>
          </div>
        </Card>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="p-6">
              <Skeleton className="h-5 w-40 mb-3" />
              <Skeleton className="h-8 w-32 mb-4" />
              <Skeleton className="h-2.5 w-full" />
            </Card>
          ))}
        </div>
      ) : (
        <>
          {/* Overall Monthly Budget Card */}
          <Card className="p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  Overall Monthly Ceiling · {month}
                </p>
                <h3 className="mt-1 font-display text-lg font-bold text-slate-950 dark:text-white">
                  {overall
                    ? `${formatCurrency(overall.spent, currency)} spent of ${formatCurrency(
                        overall.amount,
                        currency
                      )}`
                    : `${formatCurrency(totalMonthlyExpenses, currency)} spent (No overall cap set)`}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => openEdit(overall)}>
                  {overall ? 'Edit Overall Limit' : 'Set Overall Budget'}
                </Button>
                {overall && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Delete overall budget"
                    onClick={() => setDeletingBudget(overall)}
                  >
                    <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
                  </Button>
                )}
              </div>
            </div>

            {overall && (
              <div className="mt-5">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    {overall.percentage >= 80 ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    )}
                    {overall.status === 'exceeded'
                      ? 'Limit Exceeded (100%+)'
                      : overall.status === 'critical'
                        ? 'Critical Threshold (90%+)'
                        : overall.status === 'warning'
                          ? 'Approaching Limit (80%+)'
                          : 'Within Healthy Range'}
                  </span>
                  <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                    {overall.percentage}% ·{' '}
                    {overall.remaining >= 0
                      ? `${formatCurrency(overall.remaining, currency)} remaining`
                      : `${formatCurrency(Math.abs(overall.remaining), currency)} over budget`}
                  </span>
                </div>
                <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      overall.percentage >= 100
                        ? 'bg-red-600'
                        : overall.percentage >= 90
                          ? 'bg-orange-500'
                          : overall.percentage >= 80
                            ? 'bg-amber-500'
                            : 'bg-indigo-600'
                    }`}
                    style={{ width: `${Math.min(100, overall.percentage)}%` }}
                  />
                </div>
              </div>
            )}
          </Card>

          {/* Category-wise Budgets */}
          <div>
            <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white mb-4">
              Category Budgets
            </h3>
            {categoryBudgets.length === 0 ? (
              <Card className="p-10 text-center">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  No category budgets for {month}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Create category caps like Food, Shopping, or Bills to catch overspending early.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-4"
                  onClick={() => {
                    setCategory(expenseCategoryNames[0] || 'Food');
                    setAmount('');
                    setModalOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Add Category Budget
                </Button>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {categoryBudgets.map((b) => {
                  const barColor =
                    b.percentage >= 100
                      ? 'bg-red-600'
                      : b.percentage >= 90
                        ? 'bg-orange-500'
                        : b.percentage >= 80
                          ? 'bg-amber-500'
                          : 'bg-blue-600';
                  const statusLabel =
                    b.status === 'exceeded'
                      ? 'Exceeded'
                      : b.status === 'critical'
                        ? '90% Alert'
                        : b.status === 'warning'
                          ? '80% Alert'
                          : 'Healthy';

                  return (
                    <Card key={b.id} className="p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                            {b.category}
                          </h4>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {statusLabel} · {b.percentage}% spent
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(b)}
                            className="rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40 cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingBudget(b)}
                            aria-label="Delete budget"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-4 flex items-baseline justify-between font-mono text-sm tabular-nums">
                        <span className="font-semibold text-slate-950 dark:text-white">
                          {formatCurrency(b.spent, currency)}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Limit: {formatCurrency(b.amount, currency)}
                        </span>
                      </div>

                      <div className="mt-2 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${barColor}`}
                          style={{ width: `${Math.min(100, b.percentage)}%` }}
                        />
                      </div>

                      <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {b.remaining >= 0
                          ? `Remaining: ${formatCurrency(b.remaining, currency)}`
                          : `Over by: ${formatCurrency(Math.abs(b.remaining), currency)}`}
                      </p>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Configure Monthly Budget"
        description={`Set a spending ceiling for ${month}. SpendWise alerts you at 80%, 90%, and 100%.`}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <Label htmlFor="budget-category">Budget Scope</Label>
            <Select
              id="budget-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="Overall">Overall Monthly Budget</option>
              {expenseCategoryNames.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="budget-amount">Monthly Limit ({currency})</Label>
            <Input
              id="budget-amount"
              type="number"
              step="0.01"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 15000"
              className="font-mono tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Budget'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingBudget)}
        onClose={() => setDeletingBudget(null)}
        onConfirm={handleDelete}
        title="Remove Budget"
        description={
          deletingBudget
            ? `Remove the ${deletingBudget.category} budget for ${deletingBudget.month}? Your transactions will not be deleted.`
            : ''
        }
        loading={deleting}
      />
    </div>
  );
}
