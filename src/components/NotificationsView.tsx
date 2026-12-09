import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCheck,
  FileBarChart,
  PiggyBank,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, Skeleton } from './ui/primitives';
import { apiFetch } from '../lib/api';
import type { NotificationItem } from '../lib/types';

export function NotificationsView({
  refreshKey,
  onNotificationsChanged,
}: {
  refreshKey: number;
  onNotificationsChanged: () => void;
}) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ notifications: NotificationItem[]; unreadCount: number }>(
        '/api/notifications'
      );
      setItems(res.notifications);
    } catch (err: any) {
      toast.error(err?.message || 'Could not load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications, refreshKey]);

  const markRead = async (id: number) => {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      onNotificationsChanged();
    } catch {
      toast.error('Could not mark notification as read.');
    }
  };

  const markAllRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      toast.success('All notifications marked as read');
      onNotificationsChanged();
    } catch {
      toast.error('Could not mark all notifications as read.');
    }
  };

  const removeNotification = async (id: number) => {
    try {
      await apiFetch(`/api/notifications/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((n) => n.id !== id));
      onNotificationsChanged();
    } catch {
      toast.error('Could not delete notification.');
    }
  };

  const iconForType = (type: string) => {
    if (type === 'budget_exceeded' || type === 'budget_warning') {
      return <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />;
    }
    if (type === 'recurring_upcoming') {
      return <CalendarClock className="h-4 w-4 text-blue-600 dark:text-blue-400" />;
    }
    if (type === 'goal_milestone') {
      return <PiggyBank className="h-4 w-4 text-violet-600 dark:text-violet-400" />;
    }
    return <FileBarChart className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />;
  };

  const unreadCount = items.filter((i) => !i.isRead).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            Notifications
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Budget thresholds, upcoming recurring bills, savings milestones, and monthly summaries.
          </p>
        </div>

        {unreadCount > 0 && (
          <Button size="sm" variant="outline" onClick={markAllRead}>
            <CheckCheck className="h-4 w-4" />
            Mark All Read ({unreadCount})
          </Button>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="p-14 text-center">
          <Bell className="mx-auto h-9 w-9 text-slate-300 dark:text-slate-700 mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            You are all caught up
          </h3>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Alerts appear here automatically when budgets cross 80%/90%/100%, recurring bills approach, or savings milestones are reached.
          </p>
        </Card>
      ) : (
        <Card className="divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden">
          {items.map((n) => (
            <div
              key={n.id}
              className={`flex items-start justify-between gap-4 p-5 transition-colors ${
                n.isRead
                  ? 'bg-white dark:bg-slate-900/60'
                  : 'bg-indigo-50/40 dark:bg-indigo-950/20'
              }`}
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="mt-0.5 shrink-0">{iconForType(n.type)}</div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-950 dark:text-white">
                      {n.title}
                    </p>
                    {!n.isRead && (
                      <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                        · Unread
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{n.message}</p>
                  <p className="mt-1.5 font-mono text-xs text-slate-400">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {!n.isRead && (
                  <Button size="sm" variant="ghost" onClick={() => markRead(n.id)}>
                    Mark read
                  </Button>
                )}
                <button
                  type="button"
                  onClick={() => removeNotification(n.id)}
                  aria-label="Delete notification"
                  className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
