import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  avatarUrl: text('avatar_url'),
  authProvider: text('auth_provider').notNull().default('email'),
  passwordHash: text('password_hash'),
  resetTokenHash: text('reset_token_hash'),
  resetTokenExpiresAt: timestamp('reset_token_expires_at'),
  currency: text('currency').notNull().default('INR'),
  dateFormat: text('date_format').notNull().default('DD/MM/YYYY'),
  theme: text('theme').notNull().default('light'),
  plan: text('plan').notNull().default('free'),
  notifyBudget80: boolean('notify_budget_80').notNull().default(true),
  notifyBudget90: boolean('notify_budget_90').notNull().default(true),
  notifyBudget100: boolean('notify_budget_100').notNull().default(true),
  notifyRecurring: boolean('notify_recurring').notNull().default(true),
  notifyGoalMilestones: boolean('notify_goal_milestones').notNull().default(true),
  notifyMonthlySummary: boolean('notify_monthly_summary').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    type: text('type').notNull(), // 'income' | 'expense'
    color: text('color').notNull().default('#4f46e5'),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('categories_user_name_type_idx').on(table.userId, table.name, table.type),
  ]
);

export const recurringTransactions = pgTable(
  'recurring_transactions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    type: text('type').notNull(), // 'income' | 'expense'
    category: text('category').notNull(),
    paymentMethod: text('payment_method').notNull().default('Bank Transfer'),
    frequency: text('frequency').notNull(), // 'daily' | 'weekly' | 'monthly' | 'yearly'
    startDate: text('start_date').notNull(), // YYYY-MM-DD
    nextRunDate: text('next_run_date').notNull(), // YYYY-MM-DD
    lastGeneratedDate: text('last_generated_date'),
    description: text('description').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('recurring_user_next_run_idx').on(table.userId, table.nextRunDate),
  ]
);

export const transactions = pgTable(
  'transactions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    type: text('type').notNull(), // 'income' | 'expense'
    category: text('category').notNull(),
    paymentMethod: text('payment_method').notNull().default('UPI'),
    date: text('date').notNull(), // YYYY-MM-DD
    description: text('description').notNull().default(''),
    recurringId: integer('recurring_id').references(() => recurringTransactions.id, {
      onDelete: 'set null',
    }),
    occurrenceKey: text('occurrence_key'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('transactions_user_date_idx').on(table.userId, table.date),
    index('transactions_user_type_idx').on(table.userId, table.type),
    uniqueIndex('transactions_user_occurrence_idx').on(table.userId, table.occurrenceKey),
  ]
);

export const budgets = pgTable(
  'budgets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    month: text('month').notNull(), // YYYY-MM
    category: text('category').notNull(), // 'Overall' or category name
    amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
    alert80Sent: boolean('alert_80_sent').notNull().default(false),
    alert90Sent: boolean('alert_90_sent').notNull().default(false),
    alert100Sent: boolean('alert_100_sent').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('budgets_user_month_cat_idx').on(table.userId, table.month, table.category),
  ]
);

export const savingsGoals = pgTable(
  'savings_goals',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    targetAmount: numeric('target_amount', { precision: 14, scale: 2 }).notNull(),
    currentAmount: numeric('current_amount', { precision: 14, scale: 2 }).notNull().default('0'),
    targetDate: text('target_date').notNull(), // YYYY-MM-DD
    notes: text('notes').notNull().default(''),
    milestone50Sent: boolean('milestone_50_sent').notNull().default(false),
    milestone100Sent: boolean('milestone_100_sent').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('savings_goals_user_idx').on(table.userId),
  ]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    dedupKey: text('dedup_key'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('notifications_user_created_idx').on(table.userId, table.createdAt),
    uniqueIndex('notifications_user_dedup_idx').on(table.userId, table.dedupKey),
  ]
);

export const pricingPlans = pgTable('pricing_plans', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(), // 'free' | 'pro' | 'premium'
  name: text('name').notNull(),
  tagline: text('tagline').notNull(),
  monthlyPriceInr: numeric('monthly_price_inr', { precision: 10, scale: 2 }).notNull(),
  yearlyPriceInr: numeric('yearly_price_inr', { precision: 10, scale: 2 }).notNull(),
  featuresJson: text('features_json').notNull(),
  isPopular: boolean('is_popular').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const profilesRelations = relations(profiles, ({ many }) => ({
  categories: many(categories),
  transactions: many(transactions),
  budgets: many(budgets),
  savingsGoals: many(savingsGoals),
  recurringTransactions: many(recurringTransactions),
  notifications: many(notifications),
}));

export const transactionsRelations = relations(transactions, ({ one }) => ({
  profile: one(profiles, {
    fields: [transactions.userId],
    references: [profiles.id],
  }),
  recurringRule: one(recurringTransactions, {
    fields: [transactions.recurringId],
    references: [recurringTransactions.id],
  }),
}));

export const budgetsRelations = relations(budgets, ({ one }) => ({
  profile: one(profiles, {
    fields: [budgets.userId],
    references: [profiles.id],
  }),
}));

export const savingsGoalsRelations = relations(savingsGoals, ({ one }) => ({
  profile: one(profiles, {
    fields: [savingsGoals.userId],
    references: [profiles.id],
  }),
}));

export const recurringTransactionsRelations = relations(recurringTransactions, ({ one, many }) => ({
  profile: one(profiles, {
    fields: [recurringTransactions.userId],
    references: [profiles.id],
  }),
  generatedTransactions: many(transactions),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  profile: one(profiles, {
    fields: [notifications.userId],
    references: [profiles.id],
  }),
}));
