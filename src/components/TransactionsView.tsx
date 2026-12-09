import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUpDown, Pencil, Plus, Search, Tag, Trash2, X } from 'lucide-react';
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
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  formatCurrency,
  formatDisplayDate,
} from '../lib/constants';
import type { CategoryItem, TransactionItem, UserProfile } from '../lib/types';

export function TransactionsView({
  mode,
  profile,
  categories,
  refreshKey,
  onOpenAdd,
  onEdit,
  onDataMutated,
  onCategoriesChanged,
}: {
  mode: 'income' | 'expense' | 'all';
  profile: UserProfile;
  categories: CategoryItem[];
  refreshKey: number;
  onOpenAdd: (type: 'income' | 'expense') => void;
  onEdit: (tx: TransactionItem) => void;
  onDataMutated: () => void;
  onCategoriesChanged: () => void;
}) {
  const [items, setItems] = useState<TransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [deletingTx, setDeletingTx] = useState<TransactionItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Custom category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<'income' | 'expense'>(
    mode === 'income' ? 'income' : 'expense'
  );
  const [newCatColor, setNewCatColor] = useState('#4f46e5');
  const [savingCat, setSavingCat] = useState(false);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (mode !== 'all') params.set('type', mode);
      if (categoryFilter !== 'all') params.set('category', categoryFilter);
      if (paymentFilter !== 'all') params.set('paymentMethod', paymentFilter);
      if (search.trim()) params.set('search', search.trim());
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      params.set('sortBy', sortBy);
      params.set('sortDir', sortDir);

      const data = await apiFetch<TransactionItem[]>(`/api/transactions?${params.toString()}`);
      setItems(data);
    } catch (err: any) {
      toast.error(err?.message || 'Could not fetch transactions.');
    } finally {
      setLoading(false);
    }
  }, [mode, categoryFilter, paymentFilter, search, startDate, endDate, sortBy, sortDir]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions, refreshKey]);

  useEffect(() => {
    setCategoryFilter('all');
    if (mode !== 'all') setNewCatType(mode);
  }, [mode]);

  const handleDelete = async () => {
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

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setSavingCat(true);
    try {
      await apiFetch('/api/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: newCatName.trim(),
          type: newCatType,
          color: newCatColor,
        }),
      });
      toast.success(`Category "${newCatName.trim()}" added`);
      setNewCatName('');
      setCatModalOpen(false);
      onCategoriesChanged();
    } catch (err: any) {
      toast.error(err?.message || 'Could not create category.');
    } finally {
      setSavingCat(false);
    }
  };

  const filterCategoryOptions = React.useMemo(() => {
    const dbCats = categories
      .filter((c) => mode === 'all' || c.type === mode)
      .map((c) => c.name);
    if (dbCats.length > 0) return Array.from(new Set(dbCats));
    if (mode === 'income') return INCOME_CATEGORIES.map((c) => c.name);
    if (mode === 'expense') return EXPENSE_CATEGORIES.map((c) => c.name);
    return [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES].map((c) => c.name);
  }, [categories, mode]);

  const totalFiltered = items.reduce(
    (acc, t) => acc + (t.type === 'income' ? t.amount : -t.amount),
    0
  );
  const sumDirect = items.reduce((acc, t) => acc + t.amount, 0);
  const currency = profile.currency || 'INR';

  const hasActiveFilters =
    Boolean(search.trim()) ||
    categoryFilter !== 'all' ||
    paymentFilter !== 'all' ||
    Boolean(startDate) ||
    Boolean(endDate);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            {mode === 'income'
              ? 'Income Management'
              : mode === 'expense'
                ? 'Expense Management'
                : 'All Transactions'}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {items.length} {items.length === 1 ? 'record' : 'records'} ·{' '}
            <span className="font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums">
              {mode === 'all'
                ? `Net ${formatCurrency(totalFiltered, currency)}`
                : `Total ${formatCurrency(sumDirect, currency)}`}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={() => setCatModalOpen(true)}>
            <Tag className="h-4 w-4" />
            Add Category
          </Button>
          {mode === 'income' ? (
            <Button size="sm" onClick={() => onOpenAdd('income')}>
              <Plus className="h-4 w-4" />
              Add Income
            </Button>
          ) : (
            <Button size="sm" onClick={() => onOpenAdd('expense')}>
              <Plus className="h-4 w-4" />
              Add Expense
            </Button>
          )}
        </div>
      </div>

      {/* Filters Card */}
      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, category, notes..."
              className="pl-9"
            />
          </div>

          <Select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="all">All Categories</option>
            {filterCategoryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>

          <Select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            aria-label="Filter by payment method"
          >
            <option value="all">All Methods</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>

          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            aria-label="From date"
          />

          <Input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            aria-label="To date"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ArrowUpDown className="h-3.5 w-3.5" />
            <span>Sort by:</span>
            <button
              type="button"
              onClick={() => {
                if (sortBy === 'date') setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
                else {
                  setSortBy('date');
                  setSortDir('desc');
                }
              }}
              className={`rounded-md px-2.5 py-1 font-medium cursor-pointer transition-colors ${
                sortBy === 'date'
                  ? 'bg-slate-200/80 text-slate-900 dark:bg-slate-800 dark:text-white'
                  : 'hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Date ({sortBy === 'date' ? (sortDir === 'desc' ? 'Newest' : 'Oldest') : 'Desc'})
            </button>
            <button
              type="button"
              onClick={() => {
                if (sortBy === 'amount') setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
                else {
                  setSortBy('amount');
                  setSortDir('desc');
                }
              }}
              className={`rounded-md px-2.5 py-1 font-medium cursor-pointer transition-colors ${
                sortBy === 'amount'
                  ? 'bg-slate-200/80 text-slate-900 dark:bg-slate-800 dark:text-white'
                  : 'hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Amount ({sortBy === 'amount' ? (sortDir === 'desc' ? 'High → Low' : 'Low → High') : 'Desc'})
            </button>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
                setPaymentFilter('all');
                setStartDate('');
                setEndDate('');
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Clear filters
            </button>
          )}
        </div>
      </Card>

      {/* Transactions Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {hasActiveFilters
                ? 'No transactions match your filters'
                : mode === 'income'
                  ? 'No income entries recorded yet'
                  : 'No expenses recorded yet'}
            </p>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              {hasActiveFilters
                ? 'Try widening your date range or clearing search terms.'
                : 'Add your first entry to keep your balances and monthly insights up to date.'}
            </p>
            {!hasActiveFilters && (
              <Button
                className="mt-5"
                size="sm"
                onClick={() => onOpenAdd(mode === 'income' ? 'income' : 'expense')}
              >
                <Plus className="h-4 w-4" />
                {mode === 'income' ? 'Record First Income' : 'Record First Expense'}
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                  <th className="px-6 py-3">Title &amp; Notes</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Payment Method</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-6 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {items.map((tx) => (
                  <tr
                    key={tx.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{tx.title}</p>
                      {tx.description && (
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 max-w-sm truncate">
                          {tx.description}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 dark:text-slate-300">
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
                          onClick={() => onEdit(tx)}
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

      {/* Custom Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Add Custom Category"
        description="Create an extra category for organizing your income or expenses."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <div>
            <Label htmlFor="cat-name">Category Name</Label>
            <Input
              id="cat-name"
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="e.g. Side Hustle or Pet Care"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="cat-type">Type</Label>
              <Select
                id="cat-type"
                value={newCatType}
                onChange={(e) => setNewCatType(e.target.value as 'income' | 'expense')}
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="cat-color">Accent Color</Label>
              <Input
                id="cat-color"
                type="color"
                value={newCatColor}
                onChange={(e) => setNewCatColor(e.target.value)}
                className="h-10 p-1"
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setCatModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingCat}>
              {savingCat ? 'Saving...' : 'Save Category'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingTx)}
        onClose={() => setDeletingTx(null)}
        onConfirm={handleDelete}
        title="Delete Transaction"
        description={
          deletingTx
            ? `Delete "${deletingTx.title}" for ${formatCurrency(
                deletingTx.amount,
                currency
              )}? This will immediately recalculate your balances and budgets.`
            : ''
        }
        loading={deleting}
      />
    </div>
  );
}
