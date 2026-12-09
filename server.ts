import 'dotenv/config';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import { and, asc, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  budgets,
  categories,
  notifications,
  pricingPlans,
  profiles,
  recurringTransactions,
  savingsGoals,
  transactions,
} from './src/db/schema.ts';
import {
  createSessionToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from './src/lib/security.ts';
import {
  requireAuth,
  sanitizeProfile,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  ensureDefaultPricingPlans,
  ensureMonthlySummaryNotification,
  ensureUserCategories,
  evaluateBudgetAlerts,
  evaluateGoalMilestones,
  processDueRecurringTransactions,
} from './src/server/finance-engine.ts';
import { isAiConfigured, runFinancialAssistant } from './src/server/ai-assistant.ts';
import { getCurrentMonthKey, getTodayISO } from './src/lib/constants.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

// Validation schemas
const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please enter a valid email address').max(120),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

const resetPasswordSchema = z.object({
  email: z.string().trim().email(),
  token: z.string().trim().min(6),
  newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).optional(),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

const transactionSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  amount: z.coerce.number().positive('Amount must be greater than zero').max(9999999999),
  type: z.enum(['income', 'expense']),
  category: z.string().trim().min(1, 'Category is required').max(60),
  paymentMethod: z.string().trim().min(1).max(40),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  description: z.string().trim().max(500).optional().default(''),
});

const budgetSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, 'Month must be YYYY-MM'),
  category: z.string().trim().min(1).max(60),
  amount: z.coerce.number().positive('Budget amount must be greater than zero').max(9999999999),
});

const goalSchema = z.object({
  name: z.string().trim().min(1, 'Goal name is required').max(100),
  targetAmount: z.coerce.number().positive('Target amount must be greater than zero').max(9999999999),
  currentAmount: z.coerce.number().min(0, 'Saved amount cannot be negative').max(9999999999).default(0),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Target date must be YYYY-MM-DD'),
  notes: z.string().trim().max(400).optional().default(''),
});

const contributeGoalSchema = z.object({
  amount: z.coerce.number().positive('Contribution amount must be greater than zero').max(9999999999),
});

const recurringSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  amount: z.coerce.number().positive('Amount must be greater than zero').max(9999999999),
  type: z.enum(['income', 'expense']),
  category: z.string().trim().min(1).max(60),
  paymentMethod: z.string().trim().min(1).max(40),
  frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD'),
  description: z.string().trim().max(500).optional().default(''),
  isActive: z.boolean().optional().default(true),
});

const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'SGD', 'JPY']).optional(),
  dateFormat: z.enum(['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD']).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  plan: z.enum(['free', 'pro', 'premium']).optional(),
  notifyBudget80: z.boolean().optional(),
  notifyBudget90: z.boolean().optional(),
  notifyBudget100: z.boolean().optional(),
  notifyRecurring: z.boolean().optional(),
  notifyGoalMilestones: z.boolean().optional(),
  notifyMonthlySummary: z.boolean().optional(),
});

const pricingUpdateSchema = z.object({
  name: z.string().trim().min(1).max(50),
  tagline: z.string().trim().min(1).max(160),
  monthlyPriceInr: z.coerce.number().min(0).max(999999),
  yearlyPriceInr: z.coerce.number().min(0).max(9999999),
  features: z.array(z.string().trim().min(1).max(140)).min(1).max(12),
  isPopular: z.boolean().optional(),
});

const categorySchema = z.object({
  name: z.string().trim().min(1).max(50),
  type: z.enum(['income', 'expense']),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#4f46e5'),
});

const aiChatSchema = z.object({
  message: z.string().trim().min(1, 'Please enter a question').max(1200),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .optional()
    .default([]),
});

// Helper for date range filters
function resolveDateRange(
  preset?: string,
  customStart?: string,
  customEnd?: string
): { startDate: string; endDate: string; label: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();

  const fmt = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

  if (preset === 'today') {
    const today = fmt(now);
    return { startDate: today, endDate: today, label: 'Today' };
  }
  if (preset === 'week') {
    const dayOfWeek = now.getDay();
    const diffToMonday = (dayOfWeek + 6) % 7;
    const start = new Date(y, m, d - diffToMonday);
    const end = new Date(y, m, d);
    return { startDate: fmt(start), endDate: fmt(end), label: 'This Week' };
  }
  if (preset === 'last_month') {
    const start = new Date(y, m - 1, 1);
    const end = new Date(y, m, 0);
    return { startDate: fmt(start), endDate: fmt(end), label: 'Last Month' };
  }
  if (preset === 'custom' && customStart && customEnd && /^\d{4}-\d{2}-\d{2}$/.test(customStart) && /^\d{4}-\d{2}-\d{2}$/.test(customEnd)) {
    return { startDate: customStart, endDate: customEnd, label: 'Custom Range' };
  }

  // Default: this month
  const start = new Date(y, m, 1);
  const end = new Date(y, m + 1, 0);
  return { startDate: fmt(start), endDate: fmt(end), label: 'This Month' };
}

// ---------- HEALTH & PUBLIC ROUTES ----------

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'SpendWise' });
});

app.get('/api/pricing', async (_req, res) => {
  try {
    await ensureDefaultPricingPlans();
    const rows = await db.select().from(pricingPlans).orderBy(asc(pricingPlans.sortOrder));
    res.json(
      rows.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        tagline: p.tagline,
        monthlyPriceInr: parseFloat(p.monthlyPriceInr),
        yearlyPriceInr: parseFloat(p.yearlyPriceInr),
        features: JSON.parse(p.featuresJson) as string[],
        isPopular: p.isPopular,
        sortOrder: p.sortOrder,
      }))
    );
  } catch (error: any) {
    console.error('Failed to fetch pricing plans:', error);
    res.status(500).json({ error: 'Unable to load pricing plans right now.' });
  }
});

app.put('/api/pricing/:slug', requireAuth, async (req: AuthRequest, res) => {
  const slug = String(req.params.slug || '').trim();
  const parsed = pricingUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid pricing data' });
    return;
  }

  try {
    const [updated] = await db
      .update(pricingPlans)
      .set({
        name: parsed.data.name,
        tagline: parsed.data.tagline,
        monthlyPriceInr: parsed.data.monthlyPriceInr.toFixed(2),
        yearlyPriceInr: parsed.data.yearlyPriceInr.toFixed(2),
        featuresJson: JSON.stringify(parsed.data.features),
        isPopular: parsed.data.isPopular ?? false,
        updatedAt: new Date(),
      })
      .where(eq(pricingPlans.slug, slug))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Pricing plan not found.' });
      return;
    }

    res.json({
      id: updated.id,
      slug: updated.slug,
      name: updated.name,
      tagline: updated.tagline,
      monthlyPriceInr: parseFloat(updated.monthlyPriceInr),
      yearlyPriceInr: parseFloat(updated.yearlyPriceInr),
      features: JSON.parse(updated.featuresJson) as string[],
      isPopular: updated.isPopular,
      sortOrder: updated.sortOrder,
    });
  } catch (error) {
    console.error('Failed to update pricing plan:', error);
    res.status(500).json({ error: 'Could not update pricing plan.' });
  }
});

// ---------- AUTH ROUTES ----------

app.post('/api/auth/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration details' });
    return;
  }

  const normalizedEmail = parsed.data.email.toLowerCase();

  try {
    const existing = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, normalizedEmail))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const uid = `sw_${crypto.randomUUID()}`;
    const passwordHash = hashPassword(parsed.data.password);

    const [created] = await db
      .insert(profiles)
      .values({
        uid,
        email: normalizedEmail,
        fullName: parsed.data.fullName,
        authProvider: 'email',
        passwordHash,
      })
      .returning();

    await ensureUserCategories(created.id);
    const token = createSessionToken(created.uid, created.email);
    res.status(201).json({ token, profile: sanitizeProfile(created) });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email and password.' });
    return;
  }

  const normalizedEmail = parsed.data.email.toLowerCase();

  try {
    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, normalizedEmail))
      .limit(1);

    const user = rows[0];
    if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = createSessionToken(user.uid, user.email);
    res.json({ token, profile: sanitizeProfile(user) });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Sign in failed. Please try again.' });
  }
});

app.post('/api/auth/forgot-password', async (req, res) => {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid email address.' });
    return;
  }

  const normalizedEmail = parsed.data.email.toLowerCase();

  try {
    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, normalizedEmail))
      .limit(1);

    if (rows.length === 0) {
      // Return generic confirmation without disclosing user enumeration
      res.json({
        message: 'If an email/password account matches that address, a reset code has been generated.',
      });
      return;
    }

    const rawCode = crypto.randomBytes(4).toString('hex').toUpperCase();
    const tokenHash = hashToken(rawCode);
    const expiresAt = new Date(Date.now() + 1000 * 60 * 15); // 15 minutes

    await db
      .update(profiles)
      .set({
        resetTokenHash: tokenHash,
        resetTokenExpiresAt: expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, rows[0].id));

    // No external SMTP configured in preview — return recovery code directly so users can test end-to-end reset
    res.json({
      message: 'A 15-minute password reset code has been generated for your account.',
      devResetCode: rawCode,
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Could not process password reset request.' });
  }
});

app.post('/api/auth/reset-password', async (req, res) => {
  const parsed = resetPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset parameters.' });
    return;
  }

  const normalizedEmail = parsed.data.email.toLowerCase();

  try {
    const rows = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, normalizedEmail))
      .limit(1);

    const user = rows[0];
    if (
      !user ||
      !user.resetTokenHash ||
      !user.resetTokenExpiresAt ||
      user.resetTokenExpiresAt.getTime() < Date.now()
    ) {
      res.status(400).json({ error: 'Reset code is invalid or has expired.' });
      return;
    }

    const providedHash = hashToken(parsed.data.token.toUpperCase());
    if (providedHash !== user.resetTokenHash) {
      res.status(400).json({ error: 'Reset code does not match.' });
      return;
    }

    await db
      .update(profiles)
      .set({
        passwordHash: hashPassword(parsed.data.newPassword),
        resetTokenHash: null,
        resetTokenExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, user.id));

    res.json({ message: 'Your password has been reset. You can now sign in.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Could not reset password.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  try {
    await ensureUserCategories(user.id);
    await processDueRecurringTransactions(user.id);
    await ensureMonthlySummaryNotification(user.id);
    res.json({ profile: sanitizeProfile(user) });
  } catch (error) {
    console.error('Auth/me error:', error);
    res.json({ profile: sanitizeProfile(user) });
  }
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password input.' });
    return;
  }

  try {
    if (user.passwordHash) {
      if (!parsed.data.currentPassword || !verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    await db
      .update(profiles)
      .set({
        passwordHash: hashPassword(parsed.data.newPassword),
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, user.id));

    res.json({ message: 'Password updated successfully.' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Could not update password.' });
  }
});

app.delete('/api/auth/account', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  try {
    await db.delete(profiles).where(eq(profiles.id, user.id));
    res.json({ message: 'Your account and all financial records have been permanently deleted.' });
  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({ error: 'Could not delete account.' });
  }
});

// ---------- SETTINGS ----------

app.put('/api/settings/profile', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings data.' });
    return;
  }

  try {
    const [updated] = await db
      .update(profiles)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, user.id))
      .returning();

    res.json({ profile: sanitizeProfile(updated) });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Could not update settings.' });
  }
});

// ---------- CATEGORIES ----------

app.get('/api/categories', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  try {
    await ensureUserCategories(user.id);
    const rows = await db
      .select()
      .from(categories)
      .where(eq(categories.userId, user.id))
      .orderBy(asc(categories.type), asc(categories.name));
    res.json(rows);
  } catch (error) {
    console.error('Fetch categories error:', error);
    res.status(500).json({ error: 'Could not load categories.' });
  }
});

app.post('/api/categories', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category.' });
    return;
  }

  try {
    const [created] = await db
      .insert(categories)
      .values({
        userId: user.id,
        name: parsed.data.name,
        type: parsed.data.type,
        color: parsed.data.color,
        isDefault: false,
      })
      .onConflictDoNothing()
      .returning();

    if (!created) {
      res.status(409).json({ error: 'Category already exists.' });
      return;
    }
    res.status(201).json(created);
  } catch (error) {
    console.error('Create category error:', error);
    res.status(500).json({ error: 'Could not create category.' });
  }
});

app.delete('/api/categories/:id', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid category ID.' });
    return;
  }

  try {
    const deleted = await db
      .delete(categories)
      .where(and(eq(categories.id, id), eq(categories.userId, user.id), eq(categories.isDefault, false)))
      .returning();

    if (deleted.length === 0) {
      res.status(404).json({ error: 'Custom category not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete category error:', error);
    res.status(500).json({ error: 'Could not delete category.' });
  }
});

// ---------- TRANSACTIONS ----------

app.get('/api/transactions', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const {
    type,
    category,
    paymentMethod,
    search,
    startDate,
    endDate,
    sortBy = 'date',
    sortDir = 'desc',
  } = req.query as Record<string, string | undefined>;

  try {
    const conditions = [eq(transactions.userId, user.id)];

    if (type === 'income' || type === 'expense') {
      conditions.push(eq(transactions.type, type));
    }
    if (category && category !== 'all') {
      conditions.push(eq(transactions.category, category));
    }
    if (paymentMethod && paymentMethod !== 'all') {
      conditions.push(eq(transactions.paymentMethod, paymentMethod));
    }
    if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      conditions.push(gte(transactions.date, startDate));
    }
    if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      conditions.push(lte(transactions.date, endDate));
    }
    if (search && search.trim()) {
      const pattern = `%${search.trim()}%`;
      conditions.push(
        or(
          ilike(transactions.title, pattern),
          ilike(transactions.category, pattern),
          ilike(transactions.description, pattern)
        )!
      );
    }

    const orderColumn = sortBy === 'amount' ? transactions.amount : transactions.date;
    const orderExpr = sortDir === 'asc' ? asc(orderColumn) : desc(orderColumn);

    const rows = await db
      .select()
      .from(transactions)
      .where(and(...conditions))
      .orderBy(orderExpr, desc(transactions.id));

    res.json(
      rows.map((r) => ({
        ...r,
        amount: parseFloat(r.amount),
      }))
    );
  } catch (error) {
    console.error('Fetch transactions error:', error);
    res.status(500).json({ error: 'Could not load transactions.' });
  }
});

app.post('/api/transactions', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const parsed = transactionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transaction data.' });
    return;
  }

  try {
    const [created] = await db
      .insert(transactions)
      .values({
        userId: user.id,
        title: parsed.data.title,
        amount: parsed.data.amount.toFixed(2),
        type: parsed.data.type,
        category: parsed.data.category,
        paymentMethod: parsed.data.paymentMethod,
        date: parsed.data.date,
        description: parsed.data.description || '',
      })
      .returning();

    if (parsed.data.type === 'expense') {
      await evaluateBudgetAlerts(user.id, parsed.data.date.slice(0, 7));
    }

    res.status(201).json({ ...created, amount: parseFloat(created.amount) });
  } catch (error) {
    console.error('Create transaction error:', error);
    res.status(500).json({ error: 'Could not save transaction.' });
  }
});

app.put('/api/transactions/:id', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid transaction ID.' });
    return;
  }

  const parsed = transactionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid transaction data.' });
    return;
  }

  try {
    const [updated] = await db
      .update(transactions)
      .set({
        title: parsed.data.title,
        amount: parsed.data.amount.toFixed(2),
        type: parsed.data.type,
        category: parsed.data.category,
        paymentMethod: parsed.data.paymentMethod,
        date: parsed.data.date,
        description: parsed.data.description || '',
        updatedAt: new Date(),
      })
      .where(and(eq(transactions.id, id), eq(transactions.userId, user.id)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }

    if (parsed.data.type === 'expense') {
      await evaluateBudgetAlerts(user.id, parsed.data.date.slice(0, 7));
    }

    res.json({ ...updated, amount: parseFloat(updated.amount) });
  } catch (error) {
    console.error('Update transaction error:', error);
    res.status(500).json({ error: 'Could not update transaction.' });
  }
});

app.delete('/api/transactions/:id', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid transaction ID.' });
    return;
  }

  try {
    const deleted = await db
      .delete(transactions)
      .where(and(eq(transactions.id, id), eq(transactions.userId, user.id)))
      .returning();

    if (deleted.length === 0) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }

    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete transaction error:', error);
    res.status(500).json({ error: 'Could not delete transaction.' });
  }
});

// ---------- BUDGETS ----------

app.get('/api/budgets', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const month =
    typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
      ? req.query.month
      : getCurrentMonthKey();

  try {
    const [budgetRows, expenseRows] = await Promise.all([
      db
        .select()
        .from(budgets)
        .where(and(eq(budgets.userId, user.id), eq(budgets.month, month)))
        .orderBy(asc(budgets.category)),
      db
        .select({
          category: transactions.category,
          total: sql<string>`COALESCE(SUM(${transactions.amount}), 0)`,
        })
        .from(transactions)
        .where(
          and(
            eq(transactions.userId, user.id),
            eq(transactions.type, 'expense'),
            gte(transactions.date, `${month}-01`),
            lte(transactions.date, `${month}-31`)
          )
        )
        .groupBy(transactions.category),
    ]);

    const spentByCategory = new Map<string, number>();
    let totalSpent = 0;
    for (const row of expenseRows) {
      const val = parseFloat(row.total) || 0;
      spentByCategory.set(row.category, val);
      totalSpent += val;
    }

    const enriched = budgetRows.map((b) => {
      const limit = parseFloat(b.amount) || 0;
      const spent = b.category === 'Overall' ? totalSpent : spentByCategory.get(b.category) ?? 0;
      const remaining = limit - spent;
      const percentage = limit > 0 ? (spent / limit) * 100 : 0;
      const status =
        percentage >= 100
          ? 'exceeded'
          : percentage >= 90
            ? 'critical'
            : percentage >= 80
              ? 'warning'
              : 'healthy';

      return {
        id: b.id,
        month: b.month,
        category: b.category,
        amount: limit,
        spent,
        remaining,
        percentage: Math.round(percentage * 10) / 10,
        status,
      };
    });

    res.json({
      month,
      totalMonthlyExpenses: totalSpent,
      budgets: enriched,
    });
  } catch (error) {
    console.error('Fetch budgets error:', error);
    res.status(500).json({ error: 'Could not load budgets.' });
  }
});

app.post('/api/budgets', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const parsed = budgetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid budget data.' });
    return;
  }

  try {
    const [saved] = await db
      .insert(budgets)
      .values({
        userId: user.id,
        month: parsed.data.month,
        category: parsed.data.category,
        amount: parsed.data.amount.toFixed(2),
        alert80Sent: false,
        alert90Sent: false,
        alert100Sent: false,
      })
      .onConflictDoUpdate({
        target: [budgets.userId, budgets.month, budgets.category],
        set: {
          amount: parsed.data.amount.toFixed(2),
          alert80Sent: false,
          alert90Sent: false,
          alert100Sent: false,
          updatedAt: new Date(),
        },
      })
      .returning();

    await evaluateBudgetAlerts(user.id, parsed.data.month);

    res.status(201).json({ ...saved, amount: parseFloat(saved.amount) });
  } catch (error) {
    console.error('Save budget error:', error);
    res.status(500).json({ error: 'Could not save budget.' });
  }
});

app.delete('/api/budgets/:id', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid budget ID.' });
    return;
  }

  try {
    const deleted = await db
      .delete(budgets)
      .where(and(eq(budgets.id, id), eq(budgets.userId, user.id)))
      .returning();

    if (deleted.length === 0) {
      res.status(404).json({ error: 'Budget not found.' });
      return;
    }

    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete budget error:', error);
    res.status(500).json({ error: 'Could not delete budget.' });
  }
});

// ---------- SAVINGS GOALS ----------

app.get('/api/goals', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  try {
    const rows = await db
      .select()
      .from(savingsGoals)
      .where(eq(savingsGoals.userId, user.id))
      .orderBy(asc(savingsGoals.targetDate));

    res.json(
      rows.map((g) => {
        const target = parseFloat(g.targetAmount) || 0;
        const current = parseFloat(g.currentAmount) || 0;
        const progress = target > 0 ? Math.min(100, Math.round((current / target) * 1000) / 10) : 0;
        return {
          ...g,
          targetAmount: target,
          currentAmount: current,
          progress,
        };
      })
    );
  } catch (error) {
    console.error('Fetch goals error:', error);
    res.status(500).json({ error: 'Could not load savings goals.' });
  }
});

app.post('/api/goals', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const parsed = goalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid savings goal.' });
    return;
  }

  try {
    const [created] = await db
      .insert(savingsGoals)
      .values({
        userId: user.id,
        name: parsed.data.name,
        targetAmount: parsed.data.targetAmount.toFixed(2),
        currentAmount: parsed.data.currentAmount.toFixed(2),
        targetDate: parsed.data.targetDate,
        notes: parsed.data.notes || '',
      })
      .returning();

    await evaluateGoalMilestones(user.id, created.id);

    const target = parseFloat(created.targetAmount);
    const current = parseFloat(created.currentAmount);
    res.status(201).json({
      ...created,
      targetAmount: target,
      currentAmount: current,
      progress: target > 0 ? Math.min(100, Math.round((current / target) * 1000) / 10) : 0,
    });
  } catch (error) {
    console.error('Create goal error:', error);
    res.status(500).json({ error: 'Could not create savings goal.' });
  }
});

app.put('/api/goals/:id', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid goal ID.' });
    return;
  }

  const parsed = goalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid savings goal.' });
    return;
  }

  try {
    const [updated] = await db
      .update(savingsGoals)
      .set({
        name: parsed.data.name,
        targetAmount: parsed.data.targetAmount.toFixed(2),
        currentAmount: parsed.data.currentAmount.toFixed(2),
        targetDate: parsed.data.targetDate,
        notes: parsed.data.notes || '',
        updatedAt: new Date(),
      })
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Savings goal not found.' });
      return;
    }

    await evaluateGoalMilestones(user.id, updated.id);

    const target = parseFloat(updated.targetAmount);
    const current = parseFloat(updated.currentAmount);
    res.json({
      ...updated,
      targetAmount: target,
      currentAmount: current,
      progress: target > 0 ? Math.min(100, Math.round((current / target) * 1000) / 10) : 0,
    });
  } catch (error) {
    console.error('Update goal error:', error);
    res.status(500).json({ error: 'Could not update savings goal.' });
  }
});

app.post('/api/goals/:id/contribute', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid goal ID.' });
    return;
  }

  const parsed = contributeGoalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid contribution amount.' });
    return;
  }

  try {
    const [existing] = await db
      .select()
      .from(savingsGoals)
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Savings goal not found.' });
      return;
    }

    const nextAmount = (parseFloat(existing.currentAmount) || 0) + parsed.data.amount;
    const [updated] = await db
      .update(savingsGoals)
      .set({
        currentAmount: nextAmount.toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(savingsGoals.id, id))
      .returning();

    await evaluateGoalMilestones(user.id, id);

    const target = parseFloat(updated.targetAmount);
    const current = parseFloat(updated.currentAmount);
    res.json({
      ...updated,
      targetAmount: target,
      currentAmount: current,
      progress: target > 0 ? Math.min(100, Math.round((current / target) * 1000) / 10) : 0,
    });
  } catch (error) {
    console.error('Goal contribution error:', error);
    res.status(500).json({ error: 'Could not add funds to savings goal.' });
  }
});

app.delete('/api/goals/:id', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid goal ID.' });
    return;
  }

  try {
    const deleted = await db
      .delete(savingsGoals)
      .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, user.id)))
      .returning();

    if (deleted.length === 0) {
      res.status(404).json({ error: 'Savings goal not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete goal error:', error);
    res.status(500).json({ error: 'Could not delete savings goal.' });
  }
});

// ---------- RECURRING TRANSACTIONS ----------

app.get('/api/recurring', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  try {
    const rows = await db
      .select()
      .from(recurringTransactions)
      .where(eq(recurringTransactions.userId, user.id))
      .orderBy(asc(recurringTransactions.nextRunDate));

    res.json(rows.map((r) => ({ ...r, amount: parseFloat(r.amount) })));
  } catch (error) {
    console.error('Fetch recurring rules error:', error);
    res.status(500).json({ error: 'Could not load recurring rules.' });
  }
});

app.post('/api/recurring', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const parsed = recurringSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid recurring transaction.' });
    return;
  }

  try {
    const [created] = await db
      .insert(recurringTransactions)
      .values({
        userId: user.id,
        title: parsed.data.title,
        amount: parsed.data.amount.toFixed(2),
        type: parsed.data.type,
        category: parsed.data.category,
        paymentMethod: parsed.data.paymentMethod,
        frequency: parsed.data.frequency,
        startDate: parsed.data.startDate,
        nextRunDate: parsed.data.startDate,
        description: parsed.data.description || '',
        isActive: parsed.data.isActive,
      })
      .returning();

    // Immediately generate if startDate <= today (with duplicate protection)
    await processDueRecurringTransactions(user.id);

    const [fresh] = await db
      .select()
      .from(recurringTransactions)
      .where(eq(recurringTransactions.id, created.id))
      .limit(1);

    res.status(201).json({ ...(fresh || created), amount: parseFloat((fresh || created).amount) });
  } catch (error) {
    console.error('Create recurring rule error:', error);
    res.status(500).json({ error: 'Could not create recurring transaction.' });
  }
});

app.put('/api/recurring/:id', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid recurring rule ID.' });
    return;
  }

  const parsed = recurringSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid recurring data.' });
    return;
  }

  try {
    const [updated] = await db
      .update(recurringTransactions)
      .set({
        title: parsed.data.title,
        amount: parsed.data.amount.toFixed(2),
        type: parsed.data.type,
        category: parsed.data.category,
        paymentMethod: parsed.data.paymentMethod,
        frequency: parsed.data.frequency,
        startDate: parsed.data.startDate,
        description: parsed.data.description || '',
        isActive: parsed.data.isActive,
        updatedAt: new Date(),
      })
      .where(and(eq(recurringTransactions.id, id), eq(recurringTransactions.userId, user.id)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Recurring transaction not found.' });
      return;
    }

    res.json({ ...updated, amount: parseFloat(updated.amount) });
  } catch (error) {
    console.error('Update recurring rule error:', error);
    res.status(500).json({ error: 'Could not update recurring transaction.' });
  }
});

app.delete('/api/recurring/:id', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid recurring rule ID.' });
    return;
  }

  try {
    const deleted = await db
      .delete(recurringTransactions)
      .where(and(eq(recurringTransactions.id, id), eq(recurringTransactions.userId, user.id)))
      .returning();

    if (deleted.length === 0) {
      res.status(404).json({ error: 'Recurring transaction not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete recurring rule error:', error);
    res.status(500).json({ error: 'Could not delete recurring transaction.' });
  }
});

app.post('/api/recurring/process', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  try {
    const generated = await processDueRecurringTransactions(user.id);
    res.json({ generated });
  } catch (error) {
    console.error('Manual recurring run error:', error);
    res.status(500).json({ error: 'Could not process recurring transactions.' });
  }
});

// ---------- NOTIFICATIONS ----------

app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);

    const unreadCount = rows.filter((n) => !n.isRead).length;
    res.json({ notifications: rows, unreadCount });
  } catch (error) {
    console.error('Fetch notifications error:', error);
    res.status(500).json({ error: 'Could not load notifications.' });
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }

  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, user.id)));
    res.json({ updated: true });
  } catch (error) {
    console.error('Mark notification read error:', error);
    res.status(500).json({ error: 'Could not update notification.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, user.id));
    res.json({ updated: true });
  } catch (error) {
    console.error('Mark all notifications read error:', error);
    res.status(500).json({ error: 'Could not mark notifications as read.' });
  }
});

app.delete('/api/notifications/:id', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Invalid notification ID.' });
    return;
  }

  try {
    await db
      .delete(notifications)
      .where(and(eq(notifications.id, id), eq(notifications.userId, user.id)));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete notification error:', error);
    res.status(500).json({ error: 'Could not delete notification.' });
  }
});

// ---------- DASHBOARD AGGREGATION ----------

app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const { preset = 'month', startDate: qStart, endDate: qEnd } = req.query as Record<string, string | undefined>;
  const range = resolveDateRange(preset, qStart, qEnd);
  const currentMonth = getCurrentMonthKey();

  try {
    await processDueRecurringTransactions(user.id);

    const [allTx, monthBudgets, userGoals, unreadRows] = await Promise.all([
      db
        .select()
        .from(transactions)
        .where(eq(transactions.userId, user.id))
        .orderBy(desc(transactions.date), desc(transactions.id)),
      db
        .select()
        .from(budgets)
        .where(and(eq(budgets.userId, user.id), eq(budgets.month, currentMonth))),
      db
        .select()
        .from(savingsGoals)
        .where(eq(savingsGoals.userId, user.id))
        .orderBy(asc(savingsGoals.targetDate))
        .limit(4),
      db
        .select({ count: sql<string>`COUNT(*)` })
        .from(notifications)
        .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false))),
    ]);

    // All-time total balance
    let allTimeIncome = 0;
    let allTimeExpense = 0;

    // Selected range totals
    let periodIncome = 0;
    let periodExpense = 0;

    // Current month totals
    let currentMonthIncome = 0;
    let currentMonthExpense = 0;

    const categoryTotals = new Map<string, number>();
    const monthSpentByCat = new Map<string, number>();

    for (const tx of allTx) {
      const amt = parseFloat(tx.amount) || 0;
      if (tx.type === 'income') allTimeIncome += amt;
      else allTimeExpense += amt;

      if (tx.date >= range.startDate && tx.date <= range.endDate) {
        if (tx.type === 'income') {
          periodIncome += amt;
        } else {
          periodExpense += amt;
          categoryTotals.set(tx.category, (categoryTotals.get(tx.category) || 0) + amt);
        }
      }

      if (tx.date.startsWith(currentMonth)) {
        if (tx.type === 'income') {
          currentMonthIncome += amt;
        } else {
          currentMonthExpense += amt;
          monthSpentByCat.set(tx.category, (monthSpentByCat.get(tx.category) || 0) + amt);
        }
      }
    }

    const totalBalance = allTimeIncome - allTimeExpense;
    const monthlySavings = currentMonthIncome - currentMonthExpense;
    const savingsPercentage =
      currentMonthIncome > 0
        ? Math.round((monthlySavings / currentMonthIncome) * 1000) / 10
        : 0;

    // Build last 6 months chart series
    const now = new Date();
    const monthlySeries: Array<{ month: string; label: string; income: number; expenses: number; savings: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleString('en-US', { month: 'short' });
      let inc = 0;
      let exp = 0;
      for (const tx of allTx) {
        if (tx.date.startsWith(key)) {
          const amt = parseFloat(tx.amount) || 0;
          if (tx.type === 'income') inc += amt;
          else exp += amt;
        }
      }
      monthlySeries.push({
        month: key,
        label,
        income: Math.round(inc * 100) / 100,
        expenses: Math.round(exp * 100) / 100,
        savings: Math.round((inc - exp) * 100) / 100,
      });
    }

    const categoryBreakdown = Array.from(categoryTotals.entries())
      .map(([name, value]) => ({
        name,
        value: Math.round(value * 100) / 100,
        percentage: periodExpense > 0 ? Math.round((value / periodExpense) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.value - a.value);

    const budgetProgress = monthBudgets.map((b) => {
      const limit = parseFloat(b.amount) || 0;
      const spent = b.category === 'Overall' ? currentMonthExpense : monthSpentByCat.get(b.category) ?? 0;
      const percentage = limit > 0 ? Math.round((spent / limit) * 1000) / 10 : 0;
      return {
        id: b.id,
        category: b.category,
        limit,
        spent,
        remaining: limit - spent,
        percentage,
      };
    });

    const filteredRecent = allTx
      .filter((t) => t.date >= range.startDate && t.date <= range.endDate)
      .slice(0, 8)
      .map((t) => ({ ...t, amount: parseFloat(t.amount) }));

    res.json({
      range,
      summary: {
        totalBalance: Math.round(totalBalance * 100) / 100,
        periodIncome: Math.round(periodIncome * 100) / 100,
        periodExpenses: Math.round(periodExpense * 100) / 100,
        currentMonthIncome: Math.round(currentMonthIncome * 100) / 100,
        currentMonthExpenses: Math.round(currentMonthExpense * 100) / 100,
        monthlySavings: Math.round(monthlySavings * 100) / 100,
        savingsPercentage,
        totalTransactionsCount: allTx.length,
      },
      recentTransactions: filteredRecent,
      monthlyChart: monthlySeries,
      categoryBreakdown,
      budgetProgress,
      savingsGoals: userGoals.map((g) => {
        const target = parseFloat(g.targetAmount) || 0;
        const current = parseFloat(g.currentAmount) || 0;
        return {
          ...g,
          targetAmount: target,
          currentAmount: current,
          progress: target > 0 ? Math.min(100, Math.round((current / target) * 1000) / 10) : 0,
        };
      }),
      unreadNotifications: Number(unreadRows[0]?.count || 0),
    });
  } catch (error) {
    console.error('Dashboard aggregation error:', error);
    res.status(500).json({ error: 'Could not load dashboard metrics.' });
  }
});

// ---------- ANALYTICS & REPORTS ----------

app.get('/api/analytics', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const monthsCount = Math.min(12, Math.max(3, Number(req.query.months) || 6));

  try {
    const allTx = await db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, user.id))
      .orderBy(desc(transactions.date));

    const now = new Date();
    const currentMonthKey = getCurrentMonthKey();
    const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

    // Monthly income vs expenses & savings trend
    const monthlyComparison: Array<{
      month: string;
      label: string;
      income: number;
      expenses: number;
      savings: number;
    }> = [];

    for (let i = monthsCount - 1; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const label = dt.toLocaleString('en-US', { month: 'short', year: '2-digit' });
      let income = 0;
      let expenses = 0;
      for (const tx of allTx) {
        if (tx.date.startsWith(key)) {
          const amt = parseFloat(tx.amount) || 0;
          if (tx.type === 'income') income += amt;
          else expenses += amt;
        }
      }
      monthlyComparison.push({
        month: key,
        label,
        income: Math.round(income * 100) / 100,
        expenses: Math.round(expenses * 100) / 100,
        savings: Math.round((income - expenses) * 100) / 100,
      });
    }

    // Category breakdown (current month or all-time if query scope=all)
    const scope = req.query.scope === 'all' ? 'all' : 'month';
    const scopedExpenses = allTx.filter(
      (t) => t.type === 'expense' && (scope === 'all' || t.date.startsWith(currentMonthKey))
    );

    const catMap = new Map<string, number>();
    let scopedExpenseTotal = 0;
    for (const tx of scopedExpenses) {
      const amt = parseFloat(tx.amount) || 0;
      catMap.set(tx.category, (catMap.get(tx.category) || 0) + amt);
      scopedExpenseTotal += amt;
    }

    const categoryBreakdown = Array.from(catMap.entries())
      .map(([name, value]) => ({
        name,
        value: Math.round(value * 100) / 100,
        percentage: scopedExpenseTotal > 0 ? Math.round((value / scopedExpenseTotal) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.value - a.value);

    // Weekly spending trends (last 8 weeks)
    const weeklyTrends: Array<{ weekLabel: string; expenses: number; income: number }> = [];
    const todayIso = getTodayISO();
    const [ty, tm, td] = todayIso.split('-').map(Number);

    for (let w = 7; w >= 0; w--) {
      const endDt = new Date(Date.UTC(ty, tm - 1, td - w * 7));
      const startDt = new Date(Date.UTC(ty, tm - 1, td - w * 7 - 6));
      const startIso = startDt.toISOString().slice(0, 10);
      const endIso = endDt.toISOString().slice(0, 10);
      const weekLabel = `${startDt.toLocaleString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`;
      let exp = 0;
      let inc = 0;
      for (const tx of allTx) {
        if (tx.date >= startIso && tx.date <= endIso) {
          const amt = parseFloat(tx.amount) || 0;
          if (tx.type === 'expense') exp += amt;
          else inc += amt;
        }
      }
      weeklyTrends.push({
        weekLabel,
        expenses: Math.round(exp * 100) / 100,
        income: Math.round(inc * 100) / 100,
      });
    }

    // Month-to-month comparisons
    let curInc = 0;
    let curExp = 0;
    let prevInc = 0;
    let prevExp = 0;
    for (const tx of allTx) {
      const amt = parseFloat(tx.amount) || 0;
      if (tx.date.startsWith(currentMonthKey)) {
        if (tx.type === 'income') curInc += amt;
        else curExp += amt;
      } else if (tx.date.startsWith(prevMonthKey)) {
        if (tx.type === 'income') prevInc += amt;
        else prevExp += amt;
      }
    }

    const daysElapsed = Math.max(1, now.getDate());
    const avgDailyExpense = Math.round((curExp / daysElapsed) * 100) / 100;
    const highestSpendingCategory = categoryBreakdown[0] || null;
    const expenseChangePct =
      prevExp > 0 ? Math.round(((curExp - prevExp) / prevExp) * 1000) / 10 : null;
    const incomeChangePct =
      prevInc > 0 ? Math.round(((curInc - prevInc) / prevInc) * 1000) / 10 : null;

    res.json({
      monthlyComparison,
      categoryBreakdown,
      weeklyTrends,
      metrics: {
        highestSpendingCategory,
        averageDailyExpense: avgDailyExpense,
        totalTransactions: allTx.length,
        currentMonthIncome: Math.round(curInc * 100) / 100,
        currentMonthExpenses: Math.round(curExp * 100) / 100,
        previousMonthIncome: Math.round(prevInc * 100) / 100,
        previousMonthExpenses: Math.round(prevExp * 100) / 100,
        expenseChangePct,
        incomeChangePct,
      },
      exportTransactions: allTx.map((t) => ({
        date: t.date,
        title: t.title,
        type: t.type,
        category: t.category,
        paymentMethod: t.paymentMethod,
        amount: parseFloat(t.amount),
        description: t.description,
      })),
    });
  } catch (error) {
    console.error('Analytics query error:', error);
    res.status(500).json({ error: 'Could not compute analytics.' });
  }
});

// ---------- AI FINANCIAL ASSISTANT ----------

app.get('/api/ai/status', requireAuth, (_req, res) => {
  res.json({ configured: isAiConfigured() });
});

app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
  const user = req.profile!;
  const parsed = aiChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid message.' });
    return;
  }

  try {
    const result = await runFinancialAssistant(user, parsed.data.message, parsed.data.history);
    res.json(result);
  } catch (error: any) {
    console.error('AI chat endpoint error:', error);
    res.status(502).json({
      error: error?.message || 'AI Financial Assistant could not generate a response right now.',
    });
  }
});

// Scheduled recurring transaction background worker (every 30 minutes, non-blocking, lazy)
const RECURRING_INTERVAL_MS = 1000 * 60 * 30;
setInterval(() => {
  processDueRecurringTransactions().catch((err) => {
    console.error('Scheduled recurring job error:', err);
  });
}, RECURRING_INTERVAL_MS);

// ---------- FRONTEND SERVING (VITE DEV / PROD STATIC) ----------

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SpendWise server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
