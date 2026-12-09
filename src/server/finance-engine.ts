import { and, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  budgets,
  categories,
  notifications,
  pricingPlans,
  profiles,
  recurringTransactions,
  savingsGoals,
  transactions,
} from '../db/schema.ts';
import {
  DEFAULT_PRICING_PLANS,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  formatCurrency,
  getTodayISO,
} from '../lib/constants.ts';

export async function ensureUserCategories(userId: number): Promise<void> {
  try {
    const defaultRows = [
      ...INCOME_CATEGORIES.map((c) => ({
        userId,
        name: c.name,
        type: 'income',
        color: c.color,
        isDefault: true,
      })),
      ...EXPENSE_CATEGORIES.map((c) => ({
        userId,
        name: c.name,
        type: 'expense',
        color: c.color,
        isDefault: true,
      })),
    ];

    await db.insert(categories).values(defaultRows).onConflictDoNothing();
  } catch (error) {
    console.error('Error seeding user categories:', error);
    throw new Error('Could not initialize categories.', { cause: error });
  }
}

export async function ensureDefaultPricingPlans(): Promise<void> {
  try {
    const existing = await db.select().from(pricingPlans);
    if (existing.length > 0) return;

    await db
      .insert(pricingPlans)
      .values(
        DEFAULT_PRICING_PLANS.map((p) => ({
          slug: p.slug,
          name: p.name,
          tagline: p.tagline,
          monthlyPriceInr: p.monthlyPriceInr.toFixed(2),
          yearlyPriceInr: p.yearlyPriceInr.toFixed(2),
          featuresJson: JSON.stringify(p.features),
          isPopular: p.isPopular,
          sortOrder: p.sortOrder,
        }))
      )
      .onConflictDoNothing();
  } catch (error) {
    console.error('Error seeding pricing plans:', error);
    throw new Error('Could not initialize pricing plans.', { cause: error });
  }
}

export function advanceDateByFrequency(isoDate: string, frequency: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));

  if (frequency === 'daily') {
    dt.setUTCDate(dt.getUTCDate() + 1);
  } else if (frequency === 'weekly') {
    dt.setUTCDate(dt.getUTCDate() + 7);
  } else if (frequency === 'monthly') {
    const targetMonth = dt.getUTCMonth() + 1;
    dt.setUTCMonth(targetMonth);
    // Handle month-end clamping (e.g. Jan 31 -> Feb 28)
    if (dt.getUTCMonth() !== targetMonth % 12) {
      dt.setUTCDate(0);
    }
  } else if (frequency === 'yearly') {
    dt.setUTCFullYear(dt.getUTCFullYear() + 1);
  }

  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export async function createNotificationSafe(params: {
  userId: number;
  type: string;
  title: string;
  message: string;
  dedupKey: string;
}): Promise<void> {
  try {
    await db
      .insert(notifications)
      .values({
        userId: params.userId,
        type: params.type,
        title: params.title,
        message: params.message,
        dedupKey: params.dedupKey,
      })
      .onConflictDoNothing();
  } catch (error) {
    console.error('Failed to insert notification:', error);
  }
}

export async function processDueRecurringTransactions(userId?: number): Promise<number> {
  const today = getTodayISO();
  const soonDate = addDaysISO(today, 3);
  let generatedCount = 0;

  try {
    const conditions = [eq(recurringTransactions.isActive, true)];
    if (userId !== undefined) {
      conditions.push(eq(recurringTransactions.userId, userId));
    }

    const activeRules = await db
      .select()
      .from(recurringTransactions)
      .where(and(...conditions));

    const touchedMonths = new Set<string>();

    for (const rule of activeRules) {
      let cursor = rule.nextRunDate;
      let iterations = 0;
      const maxCatchup = 12; // Safeguard against runaway loops
      let lastGen = rule.lastGeneratedDate;

      while (cursor <= today && iterations < maxCatchup) {
        const occurrenceKey = `rec_${rule.id}_${cursor}`;
        const inserted = await db
          .insert(transactions)
          .values({
            userId: rule.userId,
            title: rule.title,
            amount: rule.amount,
            type: rule.type,
            category: rule.category,
            paymentMethod: rule.paymentMethod,
            date: cursor,
            description: rule.description || `Auto-generated (${rule.frequency} recurring)`,
            recurringId: rule.id,
            occurrenceKey,
          })
          .onConflictDoNothing()
          .returning();

        if (inserted.length > 0) {
          generatedCount += 1;
          touchedMonths.add(`${rule.userId}:${cursor.slice(0, 7)}`);
        }
        lastGen = cursor;
        cursor = advanceDateByFrequency(cursor, rule.frequency);
        iterations += 1;
      }

      if (cursor !== rule.nextRunDate) {
        await db
          .update(recurringTransactions)
          .set({
            nextRunDate: cursor,
            lastGeneratedDate: lastGen,
            updatedAt: new Date(),
          })
          .where(eq(recurringTransactions.id, rule.id));
      }

      // Upcoming recurring expense alert within 3 days
      if (rule.type === 'expense' && cursor > today && cursor <= soonDate) {
        const userRows = await db
          .select()
          .from(profiles)
          .where(eq(profiles.id, rule.userId))
          .limit(1);
        const user = userRows[0];
        if (user && user.notifyRecurring) {
          await createNotificationSafe({
            userId: rule.userId,
            type: 'recurring_upcoming',
            title: `Upcoming bill: ${rule.title}`,
            message: `${formatCurrency(rule.amount, user.currency)} scheduled on ${cursor} (${rule.category}).`,
            dedupKey: `upcoming_${rule.id}_${cursor}`,
          });
        }
      }
    }

    for (const entry of touchedMonths) {
      const [uidStr, month] = entry.split(':');
      await evaluateBudgetAlerts(Number(uidStr), month);
    }

    return generatedCount;
  } catch (error) {
    console.error('Error processing recurring transactions:', error);
    throw new Error('Failed to process recurring transactions.', { cause: error });
  }
}

export async function evaluateBudgetAlerts(userId: number, month: string): Promise<void> {
  try {
    const userRows = await db.select().from(profiles).where(eq(profiles.id, userId)).limit(1);
    const user = userRows[0];
    if (!user) return;

    const monthBudgets = await db
      .select()
      .from(budgets)
      .where(and(eq(budgets.userId, userId), eq(budgets.month, month)));

    if (monthBudgets.length === 0) return;

    const startDate = `${month}-01`;
    const endDate = `${month}-31`;

    const expenseRows = await db
      .select({
        category: transactions.category,
        total: sql<string>`COALESCE(SUM(${transactions.amount}), 0)`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.type, 'expense'),
          gte(transactions.date, startDate),
          lte(transactions.date, endDate)
        )
      )
      .groupBy(transactions.category);

    const byCategory = new Map<string, number>();
    let totalSpent = 0;
    for (const row of expenseRows) {
      const val = parseFloat(row.total) || 0;
      byCategory.set(row.category, val);
      totalSpent += val;
    }

    for (const b of monthBudgets) {
      const limit = parseFloat(b.amount) || 0;
      if (limit <= 0) continue;
      const spent = b.category === 'Overall' ? totalSpent : byCategory.get(b.category) ?? 0;
      const pct = (spent / limit) * 100;
      const label = b.category === 'Overall' ? 'Overall monthly budget' : `${b.category} budget`;

      const updates: Partial<typeof budgets.$inferInsert> = {};

      if (pct >= 100 && !b.alert100Sent && user.notifyBudget100) {
        await createNotificationSafe({
          userId,
          type: 'budget_exceeded',
          title: `${label} exceeded (${Math.round(pct)}%)`,
          message: `You have spent ${formatCurrency(spent, user.currency)} of your ${formatCurrency(limit, user.currency)} ${month} limit.`,
          dedupKey: `budget_100_${b.id}_${month}`,
        });
        updates.alert100Sent = true;
        updates.alert90Sent = true;
        updates.alert80Sent = true;
      } else if (pct >= 90 && !b.alert90Sent && user.notifyBudget90) {
        await createNotificationSafe({
          userId,
          type: 'budget_warning',
          title: `${label} at ${Math.round(pct)}%`,
          message: `Only ${formatCurrency(Math.max(0, limit - spent), user.currency)} remaining for ${month}.`,
          dedupKey: `budget_90_${b.id}_${month}`,
        });
        updates.alert90Sent = true;
        updates.alert80Sent = true;
      } else if (pct >= 80 && !b.alert80Sent && user.notifyBudget80) {
        await createNotificationSafe({
          userId,
          type: 'budget_warning',
          title: `${label} reached ${Math.round(pct)}%`,
          message: `You have used ${formatCurrency(spent, user.currency)} out of ${formatCurrency(limit, user.currency)} for ${month}.`,
          dedupKey: `budget_80_${b.id}_${month}`,
        });
        updates.alert80Sent = true;
      }

      if (Object.keys(updates).length > 0) {
        await db.update(budgets).set(updates).where(eq(budgets.id, b.id));
      }
    }
  } catch (error) {
    console.error('Error evaluating budget alerts:', error);
  }
}

export async function evaluateGoalMilestones(userId: number, goalId: number): Promise<void> {
  try {
    const [user] = await db.select().from(profiles).where(eq(profiles.id, userId)).limit(1);
    const [goal] = await db
      .select()
      .from(savingsGoals)
      .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, userId)))
      .limit(1);

    if (!user || !goal || !user.notifyGoalMilestones) return;

    const target = parseFloat(goal.targetAmount) || 0;
    const current = parseFloat(goal.currentAmount) || 0;
    if (target <= 0) return;

    const pct = (current / target) * 100;
    const updates: Partial<typeof savingsGoals.$inferInsert> = {};

    if (pct >= 100 && !goal.milestone100Sent) {
      await createNotificationSafe({
        userId,
        type: 'goal_milestone',
        title: `Goal achieved: ${goal.name}`,
        message: `You reached ${formatCurrency(current, user.currency)} of your ${formatCurrency(target, user.currency)} target.`,
        dedupKey: `goal_100_${goal.id}`,
      });
      updates.milestone100Sent = true;
      updates.milestone50Sent = true;
    } else if (pct >= 50 && !goal.milestone50Sent) {
      await createNotificationSafe({
        userId,
        type: 'goal_milestone',
        title: `Halfway to ${goal.name}`,
        message: `You have saved ${formatCurrency(current, user.currency)} (${Math.round(pct)}%) towards ${formatCurrency(target, user.currency)}.`,
        dedupKey: `goal_50_${goal.id}`,
      });
      updates.milestone50Sent = true;
    }

    if (Object.keys(updates).length > 0) {
      await db.update(savingsGoals).set(updates).where(eq(savingsGoals.id, goal.id));
    }
  } catch (error) {
    console.error('Error evaluating goal milestones:', error);
  }
}

export async function ensureMonthlySummaryNotification(userId: number): Promise<void> {
  try {
    const [user] = await db.select().from(profiles).where(eq(profiles.id, userId)).limit(1);
    if (!user || !user.notifyMonthlySummary) return;

    const now = new Date();
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

    const rows = await db
      .select({
        type: transactions.type,
        total: sql<string>`COALESCE(SUM(${transactions.amount}), 0)`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          gte(transactions.date, `${prevMonth}-01`),
          lte(transactions.date, `${prevMonth}-31`)
        )
      )
      .groupBy(transactions.type);

    if (rows.length === 0) return;

    let income = 0;
    let expense = 0;
    for (const r of rows) {
      if (r.type === 'income') income = parseFloat(r.total) || 0;
      if (r.type === 'expense') expense = parseFloat(r.total) || 0;
    }
    const saved = income - expense;

    await createNotificationSafe({
      userId,
      type: 'monthly_summary',
      title: `Monthly Summary (${prevMonth})`,
      message: `Income: ${formatCurrency(income, user.currency)} · Expenses: ${formatCurrency(expense, user.currency)} · Net savings: ${formatCurrency(saved, user.currency)}.`,
      dedupKey: `monthly_summary_${prevMonth}`,
    });
  } catch (error) {
    console.error('Error creating monthly summary notification:', error);
  }
}
