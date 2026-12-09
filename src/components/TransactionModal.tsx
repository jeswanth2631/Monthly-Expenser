import React, { useEffect, useState } from 'react';
import { z } from 'zod';
import { toast } from 'sonner';
import { Button, Input, Label, Modal, Select, Textarea } from './ui/primitives';
import { apiFetch } from '../lib/api';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  getTodayISO,
} from '../lib/constants';
import type { CategoryItem, TransactionItem } from '../lib/types';

const txFormSchema = z.object({
  title: z.string().trim().min(1, 'Transaction title is required').max(120),
  amount: z.coerce.number().positive('Amount must be greater than zero'),
  type: z.enum(['income', 'expense']),
  category: z.string().trim().min(1, 'Category is required'),
  paymentMethod: z.string().trim().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Please pick a valid date'),
  description: z.string().max(500).optional(),
});

export function TransactionModal({
  open,
  onClose,
  onSaved,
  initialType = 'expense',
  editingItem,
  categories,
  currencySymbol,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  initialType?: 'income' | 'expense';
  editingItem?: TransactionItem | null;
  categories: CategoryItem[];
  currencySymbol: string;
}) {
  const [type, setType] = useState<'income' | 'expense'>(initialType);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<string>('UPI');
  const [date, setDate] = useState(getTodayISO());
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availableCategories = React.useMemo(() => {
    const fromDb = categories.filter((c) => c.type === type).map((c) => c.name);
    if (fromDb.length > 0) return fromDb;
    return type === 'income'
      ? INCOME_CATEGORIES.map((c) => c.name)
      : EXPENSE_CATEGORIES.map((c) => c.name);
  }, [categories, type]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingItem) {
      setType(editingItem.type);
      setTitle(editingItem.title);
      setAmount(String(editingItem.amount));
      setCategory(editingItem.category);
      setPaymentMethod(editingItem.paymentMethod);
      setDate(editingItem.date);
      setDescription(editingItem.description || '');
    } else {
      setType(initialType);
      setTitle('');
      setAmount('');
      const fallback =
        initialType === 'income'
          ? INCOME_CATEGORIES[0].name
          : EXPENSE_CATEGORIES[0].name;
      setCategory(fallback);
      setPaymentMethod(initialType === 'income' ? 'Bank Transfer' : 'UPI');
      setDate(getTodayISO());
      setDescription('');
    }
  }, [open, editingItem, initialType]);

  useEffect(() => {
    if (!availableCategories.includes(category)) {
      setCategory(availableCategories[0] || '');
    }
  }, [availableCategories, category]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = txFormSchema.safeParse({
      title,
      amount,
      type,
      category,
      paymentMethod,
      date,
      description,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Please check the form fields.');
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        await apiFetch(`/api/transactions/${editingItem.id}`, {
          method: 'PUT',
          body: JSON.stringify(parsed.data),
        });
        toast.success('Transaction updated');
      } else {
        await apiFetch('/api/transactions', {
          method: 'POST',
          body: JSON.stringify(parsed.data),
        });
        toast.success(type === 'income' ? 'Income recorded' : 'Expense recorded');
      }
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not save transaction.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingItem ? 'Edit Transaction' : type === 'income' ? 'Add Income' : 'Add Expense'}
      description="All dashboard balances, charts, and monthly budgets update immediately."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Segmented Type Control */}
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setType('expense')}
            className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
              type === 'expense'
                ? 'bg-white text-slate-950 shadow-2xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            Expense
          </button>
          <button
            type="button"
            onClick={() => setType('income')}
            className={`rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
              type === 'income'
                ? 'bg-white text-slate-950 shadow-2xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            Income
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
            {error}
          </div>
        )}

        <div>
          <Label htmlFor="tx-title">Title</Label>
          <Input
            id="tx-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={type === 'income' ? 'e.g. Monthly Salary' : 'e.g. Weekly Groceries'}
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="tx-amount">Amount ({currencySymbol})</Label>
            <Input
              id="tx-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="font-mono tabular-nums"
              required
            />
          </div>
          <div>
            <Label htmlFor="tx-date">Date</Label>
            <Input
              id="tx-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="tx-category">Category</Label>
            <Select
              id="tx-category"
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
            <Label htmlFor="tx-payment">Payment Method</Label>
            <Select
              id="tx-payment"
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
          <Label htmlFor="tx-notes">Notes (Optional)</Label>
          <Textarea
            id="tx-notes"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add receipt details, merchant, or memo..."
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Transaction'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
