export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  authProvider: 'google' | 'email' | string;
  currency: string;
  dateFormat: string;
  theme: 'light' | 'dark' | 'system' | string;
  plan: 'free' | 'pro' | 'premium' | string;
  notifyBudget80: boolean;
  notifyBudget90: boolean;
  notifyBudget100: boolean;
  notifyRecurring: boolean;
  notifyGoalMilestones: boolean;
  notifyMonthlySummary: boolean;
  createdAt: string;
}

export interface CategoryItem {
  id: number;
  name: string;
  type: 'income' | 'expense';
  color: string;
  isDefault: boolean;
}

export interface TransactionItem {
  id: number;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  paymentMethod: string;
  date: string;
  description: string;
  recurringId: number | null;
  createdAt: string;
}

export interface BudgetItem {
  id: number;
  month: string;
  category: string;
  amount: number;
  spent: number;
  remaining: number;
  percentage: number;
  status: 'healthy' | 'warning' | 'critical' | 'exceeded';
}

export interface SavingsGoalItem {
  id: number;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  notes: string;
  progress: number;
}

export interface RecurringItem {
  id: number;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  paymentMethod: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  startDate: string;
  nextRunDate: string;
  lastGeneratedDate: string | null;
  description: string;
  isActive: boolean;
}

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface PricingPlanItem {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  features: string[];
  isPopular: boolean;
  sortOrder: number;
}

export interface DashboardData {
  range: {
    startDate: string;
    endDate: string;
    label: string;
  };
  summary: {
    totalBalance: number;
    periodIncome: number;
    periodExpenses: number;
    currentMonthIncome: number;
    currentMonthExpenses: number;
    monthlySavings: number;
    savingsPercentage: number;
    totalTransactionsCount: number;
  };
  recentTransactions: TransactionItem[];
  monthlyChart: Array<{
    month: string;
    label: string;
    income: number;
    expenses: number;
    savings: number;
  }>;
  categoryBreakdown: Array<{
    name: string;
    value: number;
    percentage: number;
  }>;
  budgetProgress: Array<{
    id: number;
    category: string;
    limit: number;
    spent: number;
    remaining: number;
    percentage: number;
  }>;
  savingsGoals: SavingsGoalItem[];
  unreadNotifications: number;
}

export interface AnalyticsData {
  monthlyComparison: Array<{
    month: string;
    label: string;
    income: number;
    expenses: number;
    savings: number;
  }>;
  categoryBreakdown: Array<{
    name: string;
    value: number;
    percentage: number;
  }>;
  weeklyTrends: Array<{
    weekLabel: string;
    expenses: number;
    income: number;
  }>;
  metrics: {
    highestSpendingCategory: { name: string; value: number; percentage: number } | null;
    averageDailyExpense: number;
    totalTransactions: number;
    currentMonthIncome: number;
    currentMonthExpenses: number;
    previousMonthIncome: number;
    previousMonthExpenses: number;
    expenseChangePct: number | null;
    incomeChangePct: number | null;
  };
  exportTransactions: Array<{
    date: string;
    title: string;
    type: string;
    category: string;
    paymentMethod: string;
    amount: number;
    description: string;
  }>;
}
