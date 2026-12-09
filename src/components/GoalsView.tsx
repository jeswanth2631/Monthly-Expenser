import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Pencil, PiggyBank, Plus, PlusCircle, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button,
  Card,
  ConfirmDialog,
  Input,
  Label,
  Modal,
  Skeleton,
  Textarea,
} from './ui/primitives';
import { apiFetch } from '../lib/api';
import { formatCurrency, formatDisplayDate } from '../lib/constants';
import type { SavingsGoalItem, UserProfile } from '../lib/types';

export function GoalsView({
  profile,
  refreshKey,
  onDataMutated,
}: {
  profile: UserProfile;
  refreshKey: number;
  onDataMutated: () => void;
}) {
  const [goals, setGoals] = useState<SavingsGoalItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoalItem | null>(null);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [targetDate, setTargetDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [contributingGoal, setContributingGoal] = useState<SavingsGoalItem | null>(null);
  const [contributionAmount, setContributionAmount] = useState('');
  const [contributing, setContributing] = useState(false);

  const [deletingGoal, setDeletingGoal] = useState<SavingsGoalItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadGoals = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<SavingsGoalItem[]>('/api/goals');
      setGoals(data);
    } catch (err: any) {
      toast.error(err?.message || 'Could not load savings goals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGoals();
  }, [loadGoals, refreshKey]);

  const openNewGoal = () => {
    setEditingGoal(null);
    setName('');
    setTargetAmount('');
    setCurrentAmount('0');
    const future = new Date();
    future.setMonth(future.getMonth() + 6);
    setTargetDate(future.toISOString().slice(0, 10));
    setNotes('');
    setModalOpen(true);
  };

  const openEditGoal = (g: SavingsGoalItem) => {
    setEditingGoal(g);
    setName(g.name);
    setTargetAmount(String(g.targetAmount));
    setCurrentAmount(String(g.currentAmount));
    setTargetDate(g.targetDate);
    setNotes(g.notes || '');
    setModalOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(targetAmount);
    const current = parseFloat(currentAmount || '0');
    if (!Number.isFinite(target) || target <= 0) {
      toast.error('Target amount must be greater than zero.');
      return;
    }
    if (!Number.isFinite(current) || current < 0) {
      toast.error('Saved amount cannot be negative.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        targetAmount: target,
        currentAmount: current,
        targetDate,
        notes,
      };
      if (editingGoal) {
        await apiFetch(`/api/goals/${editingGoal.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success('Savings goal updated');
      } else {
        await apiFetch('/api/goals', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Savings goal created');
      }
      setModalOpen(false);
      onDataMutated();
      loadGoals();
    } catch (err: any) {
      toast.error(err?.message || 'Could not save goal.');
    } finally {
      setSaving(false);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributingGoal) return;
    const amt = parseFloat(contributionAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Contribution must be greater than zero.');
      return;
    }

    setContributing(true);
    try {
      await apiFetch(`/api/goals/${contributingGoal.id}/contribute`, {
        method: 'POST',
        body: JSON.stringify({ amount: amt }),
      });
      toast.success(
        `Added ${formatCurrency(amt, profile.currency)} to ${contributingGoal.name}`
      );
      setContributingGoal(null);
      setContributionAmount('');
      onDataMutated();
      loadGoals();
    } catch (err: any) {
      toast.error(err?.message || 'Could not add money to goal.');
    } finally {
      setContributing(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingGoal) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/goals/${deletingGoal.id}`, { method: 'DELETE' });
      toast.success('Savings goal deleted');
      setDeletingGoal(null);
      onDataMutated();
      loadGoals();
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete goal.');
    } finally {
      setDeleting(false);
    }
  };

  const currency = profile.currency || 'INR';
  const totalSaved = goals.reduce((s, g) => s + g.currentAmount, 0);
  const totalTarget = goals.reduce((s, g) => s + g.targetAmount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            Savings Goals
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Dedicated targets for emergency funds, hardware upgrades, travel, and education.
          </p>
        </div>
        <Button size="sm" onClick={openNewGoal}>
          <Plus className="h-4 w-4" />
          New Goal
        </Button>
      </div>

      {/* Overview Strip */}
      {goals.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Saved Across Goals</p>
            <p className="mt-2 font-mono text-2xl font-bold text-indigo-700 dark:text-indigo-400 tabular-nums">
              {formatCurrency(totalSaved, currency)}
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Combined Target</p>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
              {formatCurrency(totalTarget, currency)}
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Overall Completion</p>
            <p className="mt-2 font-mono text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
              {totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0}%
            </p>
          </Card>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2].map((i) => (
            <Card key={i} className="p-6">
              <Skeleton className="h-5 w-40 mb-3" />
              <Skeleton className="h-8 w-36 mb-4" />
              <Skeleton className="h-2.5 w-full" />
            </Card>
          ))}
        </div>
      ) : goals.length === 0 ? (
        <Card className="p-14 text-center">
          <PiggyBank className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-700 mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No savings goals yet
          </h3>
          <p className="mt-1.5 max-w-md mx-auto text-sm text-slate-500 dark:text-slate-400">
            Create your first goal—such as an Emergency Fund, Laptop, or Vacation—and add money toward it over time.
          </p>
          <Button size="sm" className="mt-5" onClick={openNewGoal}>
            <Plus className="h-4 w-4" />
            Create First Savings Goal
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {goals.map((g) => {
            const remaining = Math.max(0, g.targetAmount - g.currentAmount);
            return (
              <Card key={g.id} className="p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                        {g.name}
                      </h3>
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <Calendar className="h-3.5 w-3.5" />
                        Target: {formatDisplayDate(g.targetDate, profile.dateFormat)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditGoal(g)}
                        aria-label="Edit goal"
                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingGoal(g)}
                        aria-label="Delete goal"
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {g.notes && (
                    <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">{g.notes}</p>
                  )}

                  <div className="mt-5 flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-xl font-bold text-slate-950 dark:text-white">
                      {formatCurrency(g.currentAmount, currency)}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      of {formatCurrency(g.targetAmount, currency)} ({g.progress}%)
                    </span>
                  </div>

                  <div className="mt-2.5 h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        g.progress >= 100 ? 'bg-emerald-600' : 'bg-violet-600'
                      }`}
                      style={{ width: `${Math.min(100, g.progress)}%` }}
                    />
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {remaining > 0
                      ? `${formatCurrency(remaining, currency)} to go`
                      : 'Target achieved'}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setContributingGoal(g);
                      setContributionAmount('');
                    }}
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    Add Money
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create/Edit Goal Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGoal ? 'Edit Savings Goal' : 'Create Savings Goal'}
        description="Set a realistic target amount and timeline."
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <div>
            <Label htmlFor="goal-name">Goal Name</Label>
            <Input
              id="goal-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Emergency Fund, Buy a Laptop, Vacation"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="goal-target">Target Amount ({currency})</Label>
              <Input
                id="goal-target"
                type="number"
                step="0.01"
                min="1"
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                className="font-mono tabular-nums"
              />
            </div>
            <div>
              <Label htmlFor="goal-saved">Current Saved ({currency})</Label>
              <Input
                id="goal-saved"
                type="number"
                step="0.01"
                min="0"
                required
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
                className="font-mono tabular-nums"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="goal-date">Target Date</Label>
            <Input
              id="goal-date"
              type="date"
              required
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="goal-notes">Notes (Optional)</Label>
            <Textarea
              id="goal-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Monthly contribution strategy or account reference..."
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingGoal ? 'Update Goal' : 'Create Goal'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Add Money Modal */}
      <Modal
        open={Boolean(contributingGoal)}
        onClose={() => setContributingGoal(null)}
        title={contributingGoal ? `Add Money to ${contributingGoal.name}` : 'Add Money'}
        description="Record a new deposit toward this savings target."
        maxWidth="max-w-md"
      >
        <form onSubmit={handleContribute} className="space-y-4">
          <div>
            <Label htmlFor="contrib-amount">Contribution Amount ({currency})</Label>
            <Input
              id="contrib-amount"
              type="number"
              step="0.01"
              min="1"
              required
              value={contributionAmount}
              onChange={(e) => setContributionAmount(e.target.value)}
              placeholder="e.g. 5000"
              className="font-mono tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setContributingGoal(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={contributing}>
              {contributing ? 'Adding...' : 'Add Funds'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingGoal)}
        onClose={() => setDeletingGoal(null)}
        onConfirm={handleDelete}
        title="Delete Savings Goal"
        description={
          deletingGoal
            ? `Are you sure you want to delete "${deletingGoal.name}"? This action cannot be undone.`
            : ''
        }
        loading={deleting}
      />
    </div>
  );
}
