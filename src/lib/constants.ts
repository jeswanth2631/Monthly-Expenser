export const INCOME_CATEGORIES = [
  { name: 'Salary', color: '#2563eb' },
  { name: 'Business', color: '#4f46e5' },
  { name: 'Freelancing', color: '#7c3aed' },
  { name: 'Investments', color: '#0891b2' },
  { name: 'Gifts', color: '#16a34a' },
  { name: 'Other income', color: '#64748b' },
] as const;

export const EXPENSE_CATEGORIES = [
  { name: 'Food', color: '#ea580c' },
  { name: 'Shopping', color: '#7c3aed' },
  { name: 'Transportation', color: '#0284c7' },
  { name: 'Education', color: '#4f46e5' },
  { name: 'Entertainment', color: '#db2777' },
  { name: 'Health', color: '#dc2626' },
  { name: 'Bills', color: '#d97706' },
  { name: 'Rent', color: '#1e3a8a' },
  { name: 'Travel', color: '#0d9488' },
  { name: 'Groceries', color: '#16a34a' },
  { name: 'Subscriptions', color: '#6366f1' },
  { name: 'Other', color: '#64748b' },
] as const;

export const PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Credit Card',
  'Debit Card',
  'Bank Transfer',
] as const;

export const RECURRENCE_FREQUENCIES = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
] as const;

export interface CurrencyConfig {
  code: string;
  symbol: string;
  name: string;
  locale: string;
}

export const SUPPORTED_CURRENCIES: CurrencyConfig[] = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' },
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'de-DE' },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', locale: 'en-AU' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', locale: 'en-CA' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', locale: 'en-SG' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', locale: 'ja-JP' },
];

export const DATE_FORMATS = [
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (08/12/2026)' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (12/08/2026)' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (2026-12-08)' },
] as const;

export const DEFAULT_PRICING_PLANS = [
  {
    slug: 'free',
    name: 'Free',
    tagline: 'For individuals building daily tracking habits',
    monthlyPriceInr: 0,
    yearlyPriceInr: 0,
    isPopular: false,
    sortOrder: 1,
    features: [
      'Basic expense tracking',
      'Income tracking across payment methods',
      'Monthly financial dashboard',
      'Basic category spending reports',
    ],
  },
  {
    slug: 'pro',
    name: 'Pro',
    tagline: 'For intentional savers and household planners',
    monthlyPriceInr: 499,
    yearlyPriceInr: 4990,
    isPopular: true,
    sortOrder: 2,
    features: [
      'Unlimited transactions & budgets',
      'Advanced analytics & trend comparisons',
      'AI financial assistant',
      'Savings goals with milestone alerts',
      'CSV and PDF report exports',
    ],
  },
  {
    slug: 'premium',
    name: 'Premium',
    tagline: 'For power users managing multi-stream finances',
    monthlyPriceInr: 999,
    yearlyPriceInr: 9990,
    isPopular: false,
    sortOrder: 3,
    features: [
      'All Pro features included',
      'Advanced financial insights & anomaly detection',
      'Custom date-range comparative reports',
      'Advanced recurring transactions automation',
    ],
  },
];

export function formatCurrency(amount: number | string, currencyCode = 'INR'): string {
  const numericVal = typeof amount === 'string' ? parseFloat(amount) : amount;
  const safeVal = Number.isFinite(numericVal) ? numericVal : 0;
  const cfg = SUPPORTED_CURRENCIES.find((c) => c.code === currencyCode) ?? SUPPORTED_CURRENCIES[0];
  try {
    return new Intl.NumberFormat(cfg.locale, {
      style: 'currency',
      currency: cfg.code,
      maximumFractionDigits: cfg.code === 'JPY' ? 0 : 2,
      minimumFractionDigits: cfg.code === 'JPY' ? 0 : 0,
    }).format(safeVal);
  } catch {
    return `${cfg.symbol}${safeVal.toFixed(2)}`;
  }
}

export function formatDisplayDate(isoDate: string, dateFormat = 'DD/MM/YYYY'): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  if (dateFormat === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
  if (dateFormat === 'YYYY-MM-DD') return `${y}-${m}-${d}`;
  return `${d}/${m}/${y}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getCategoryColor(name: string): string {
  const all = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];
  const found = all.find((c) => c.name.toLowerCase() === name.toLowerCase());
  return found ? found.color : '#6366f1';
}
