import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Pause, Pencil, Play, Plus, RefreshCw, Trash2 } from 'lucide-react';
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
  Textarea,
} from './ui/primitives';
import { apiFetch } from '../lib/api';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  RECURRENCE_FREQUENCIES,
  formatCurrency,
  formatDisplayDate,
  getTodayISO,
} from '../lib/constants';
import type { CategoryItem, RecurringItem, UserProfile } from '../lib/types';

export function RecurringView({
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
  const [rules, setRules] = useState<RecurringItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<RecurringItem | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [category, setCategory] = useState('Rent');
  const [paymentMethod, setPaymentMethod] = useState('Bank Transfer');
  const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [startDate, setStartDate] = useState(getTodayISO());
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deletingRule, setDeletingRule] = useState<RecurringItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadRules = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<RecurringItem[]>('/api/recurring');
      setRules(data);
    } catch (err: any) {
      toast.error(err?.message || 'Could not load recurring transactions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules, refreshKey]);

  const availableCategories = React.useMemo(() => {
    const dbCats = categories.filter((c) => c.type === type).map((c) => c.name);
    if (dbCats.length > 0) return dbCats;
    return type === 'income'
      ? INCOME_CATEGORIES.map((c) => c.name)
      : EXPENSE_CATEGORIES.map((c) => c.name);
  }, [categories, type]);

  useEffect(() => {
    if (!availableCategories.includes(category)) {
      setCategory(availableCategories[0] || '');
    }
  }, [availableCategories, category]);

  const openCreate = () => {
    setEditingRule(null);
    setTitle('');
    setAmount('');
    setType('expense');
    setCategory('Rent');
    setPaymentMethod('Bank Transfer');
    setFrequency('monthly');
    setStartDate(getTodayISO());
    setDescription('');
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (r: RecurringItem) => {
    setEditingRule(r);
    setTitle(r.title);
    setAmount(String(r.amount));
    setType(r.type);
    setCategory(r.category);
    setPaymentMethod(r.paymentMethod);
    setFrequency(r.frequency);
    setStartDate(r.startDate);
    setDescription(r.description || '');
    setIsActive(r.isActive);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!Number.isFinite(num) || num <= 0) {
      toast.error('Amount must be greater than zero.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        amount: num,
        type,
        category,
        paymentMethod,
        frequency,
        startDate,
        description,
        isActive,
      };
      if (editingRule) {
        await apiFetch(`/api/recurring/${editingRule.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success('Recurring rule updated');
      } else {
        await apiFetch('/api/recurring', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Recurring rule created');
      }
      setModalOpen(false);
      onDataMutated();
      loadRules();
    } catch (err: any) {
      toast.error(err?.message || 'Could not save recurring rule.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (r: RecurringItem) => {
    try {
      await apiFetch(`/api/recurring/${r.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: r.title,
          amount: r.amount,
          type: r.type,
          category: r.category,
          paymentMethod: r.paymentMethod,
          frequency: r.frequency,
          startDate: r.startDate,
          description: r.description,
          isActive: !r.isActive,
        }),
      });
      toast.success(r.isActive ? 'Recurring rule paused' : 'Recurring rule resumed');
      loadRules();
    } catch (err: any) {
      toast.error(err?.message || 'Could not update recurring status.');
    }
  };

  const handleProcessNow = async () => {
    setProcessing(true);
    try {
      const res = await apiFetch<{ generated: number }>('/api/recurring/process', {
        method: 'POST',
      });
      if (res.generated > 0) {
        toast.success(`Posted ${res.generated} due recurring transaction(s)`);
        onDataMutated();
      } else {
        toast.info('All due recurring transactions are already up to date.');
      }
      loadRules();
    } catch (err: any) {
      toast.error(err?.message || 'Could not run recurring processor.');
    } finally {
      setProcessing(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingRule) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/recurring/${deletingRule.id}`, { method: 'DELETE' });
      toast.success('Recurring rule deleted');
      setDeletingRule(null);
      loadRules();
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete recurring rule.');
    } finally {
      setDeleting(false);
    }
  };

  const currency = profile.currency || 'INR';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            Recurring Transactions
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Automate salary, rent, utilities, and subscriptions with built-in duplicate prevention.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={handleProcessNow} disabled={processing}>
            <RefreshCw className={`h-4 w-4 ${processing ? 'animate-spin' : ''}`} />
            {processing ? 'Checking...' : 'Process Due Now'}
          </Button>
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Recurring
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : rules.length === 0 ? (
        <Card className="p-14 text-center">
          <CalendarClock className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-700 mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No recurring rules scheduled
          </h3>
          <p className="mt-1.5 max-w-md mx-auto text-sm text-slate-500 dark:text-slate-400">
            Schedule monthly salary, house rent, electricity bills, or internet subscriptions to automatically post on time without duplicate entries.
          </p>
          <Button size="sm" className="mt-5" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Create First Recurring Rule
          </Button>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                  <th className="px-6 py-3">Schedule</th>
                  <th className="px-4 py-3">Cadence</th>
                  <th className="px-4 py-3">Next Run</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {rules.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{r.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {r.category} · {r.paymentMethod}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs capitalize text-slate-600 dark:text-slate-300">
                      {r.frequency}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      {formatDisplayDate(r.nextRunDate, profile.dateFormat)}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <span
                        className={
                          r.isActive
                            ? 'font-medium text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-400'
                        }
                      >
                        {r.isActive ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td
                      className={`px-6 py-3.5 text-right font-mono text-sm font-semibold tabular-nums ${
                        r.type === 'income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {r.type === 'income' ? '+' : '-'}
                      {formatCurrency(r.amount, currency)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleActive(r)}
                          aria-label={r.isActive ? 'Pause rule' : 'Resume rule'}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {r.isActive ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          aria-label="Edit recurring rule"
                          className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingRule(r)}
                          aria-label="Delete recurring rule"
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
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
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRule ? 'Edit Recurring Transaction' : 'Add Recurring Transaction'}
        description="Scheduled rules post automatically on their due date with duplicate safeguards."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setType('expense')}
              className={`rounded-md py-2 text-xs font-medium cursor-pointer ${
                type === 'expense'
                  ? 'bg-white text-slate-950 shadow-2xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Recurring Expense
            </button>
            <button
              type="button"
              onClick={() => setType('income')}
              className={`rounded-md py-2 text-xs font-medium cursor-pointer ${
                type === 'income'
                  ? 'bg-white text-slate-950 shadow-2xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Recurring Income
            </button>
          </div>

          <div>
            <Label htmlFor="rec-title">Title</Label>
            <Input
              id="rec-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={type === 'income' ? 'e.g. Monthly Salary' : 'e.g. House Rent or Fiber Internet'}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="rec-amount">Amount ({currency})</Label>
              <Input
                id="rec-amount"
                type="number"
                step="0.01"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="font-mono tabular-nums"
              />
            </div>
            <div>
              <Label htmlFor="rec-freq">Frequency</Label>
              <Select
                id="rec-freq"
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value as 'daily' | 'weekly' | 'monthly' | 'yearly')
                }
              >
                {RECURRENCE_FREQUENCIES.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="rec-cat">Category</Label>
              <Select
                id="rec-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="rec-method">Payment Method</Label>
              <Select
                id="rec-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <Label htmlFor="rec-start">Start Date</Label>
            <Input
              id="rec-start"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="rec-desc">Notes (Optional)</Label>
            <Textarea
              id="rec-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Account or billing reference..."
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingRule ? 'Save Changes' : 'Create Rule'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingRule)}
        onClose={() => setDeletingRule(null)}
        onConfirm={handleDelete}
        title="Delete Recurring Rule"
        description={
          deletingRule
            ? `Delete recurring rule "${deletingRule.title}"? Previously generated transactions will remain in your ledger.`
            : ''
        }
        loading={deleting}
      />
    </div>
  );
}
