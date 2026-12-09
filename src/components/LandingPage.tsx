import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bot,
  CalendarClock,
  Check,
  ChevronDown,
  PiggyBank,
  ShieldCheck,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import { Button } from './ui/primitives';
import { apiFetch } from '../lib/api';
import { DEFAULT_PRICING_PLANS, formatCurrency } from '../lib/constants';
import type { PricingPlanItem } from '../lib/types';

const HERO_VAULT_IMG = '/src/assets/images/spendwise_editorial_vault_1796791660773.jpg';
const WORKSPACE_IMG = '/src/assets/images/spendwise_calm_workspace_1796791661073.jpg';

const FAQ_ITEMS = [
  {
    q: 'Is my financial data private and isolated to my account?',
    a: 'Yes. Every transaction, budget, savings goal, and recurring rule is stored in PostgreSQL and strictly tied to your authenticated user profile. Every API query verifies your sign-in token on the server before reading or updating any record.',
  },
  {
    q: 'How do budget alerts and recurring transactions work?',
    a: 'Monthly overall and category budgets calculate spending directly from your saved expenses and trigger alerts at 80%, 90%, and 100% usage. Recurring rules automatically post scheduled income and bills with unique occurrence keys so duplicates can never be created.',
  },
  {
    q: 'Can I switch currencies or export my financial reports?',
    a: 'SpendWise defaults to INR (₹) and supports USD, EUR, GBP, AUD, CAD, SGD, and JPY. You can export your complete ledger to CSV or download a structured PDF financial report at any time from the Analytics module.',
  },
  {
    q: 'How does the AI Financial Assistant analyze my spending?',
    a: 'When you ask a question, the server compiles your real monthly totals, category breakdown, active budgets, and savings goals and queries Gemini server-side—never exposing API keys in the browser and never fabricating figures.',
  },
];

export function LandingPage({
  onGetStarted,
  onSignIn,
}: {
  onGetStarted: () => void;
  onSignIn: () => void;
}) {
  const [plans, setPlans] = useState<PricingPlanItem[]>(
    DEFAULT_PRICING_PLANS.map((p, idx) => ({ ...p, id: idx + 1 }))
  );
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [deskImgFailed, setDeskImgFailed] = useState(false);

  useEffect(() => {
    apiFetch<PricingPlanItem[]>('/api/pricing', {}, false)
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setPlans(data);
        }
      })
      .catch(() => {
        // fallback defaults already hydrated
      });
  }, []);

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 dark:bg-[#070b14] dark:text-slate-100">
      {/* Top Bar Contract: 3 exact zones */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#070b14]/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0"
          >
            SpendWise
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#features"
              className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#pricing"
              className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#faq"
              className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Button onClick={onGetStarted} size="sm">
              Get Started Free
            </Button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="mx-auto max-w-7xl px-6 pt-16 pb-20 lg:pt-24 lg:pb-28">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400 mb-4">
              Personal Finance &amp; Cash-Flow Clarity
            </p>
            <h1
              className="font-display font-bold tracking-tight text-slate-950 dark:text-white leading-[1.08]"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', textWrap: 'balance' }}
            >
              Take Control of Your Money. Build Better Financial Habits.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              Track expenses, manage budgets and understand your financial life with SpendWise.
              Built for clear monthly accounting, threshold alerts, recurring schedules, and
              grounded AI insights.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={onGetStarted}>
                Get Started Free
                <ArrowRight className="h-4 w-4" />
              </Button>
              <a
                href="#features"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-6 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Explore Features
              </a>
              <button
                type="button"
                onClick={onSignIn}
                className="px-3 py-2 text-sm font-medium text-slate-600 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Sign in to workspace
              </button>
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>PostgreSQL persistent ledger</span>
              <span aria-hidden="true">·</span>
              <span>INR &amp; multi-currency ready</span>
              <span aria-hidden="true">·</span>
              <span>CSV &amp; PDF exports included</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[320px] overflow-hidden rounded-2xl border border-slate-200/90 bg-[#0b1221] dark:border-slate-800">
              {!heroImgFailed ? (
                <img
                  src={HERO_VAULT_IMG}
                  alt="Minimalist architectural representation of structured personal wealth"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#0b1221] via-[#172554] to-[#312e81] p-10 text-white">
                  <Wallet className="h-12 w-12 text-indigo-300 mb-4" />
                  <p className="font-display text-lg font-semibold">SpendWise Personal Ledger</p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent p-6 text-white">
                <p className="text-xs font-medium text-indigo-200">
                  Every rupee, accounted for
                </p>
                <p className="mt-1 text-sm text-slate-200">
                  Real-time cash flow, category limits, and goal tracking synchronized to your private account.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width capability metric strip below hero split */}
        <div className="mt-14 grid grid-cols-2 gap-6 border-y border-slate-200 py-8 dark:border-slate-800 lg:grid-cols-4">
          <div>
            <p className="font-mono text-2xl font-semibold text-slate-950 dark:text-white tabular-nums">
              18 Categories
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Income &amp; expense taxonomy plus custom tags
            </p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold text-slate-950 dark:text-white tabular-nums">
              80 / 90 / 100%
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Automated monthly budget threshold alerts
            </p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold text-slate-950 dark:text-white tabular-nums">
              4 Cadences
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Daily, weekly, monthly &amp; yearly auto-posting
            </p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold text-slate-950 dark:text-white tabular-nums">
              8 Currencies
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              INR default with USD, EUR, GBP &amp; more
            </p>
          </div>
        </div>
      </section>

      {/* Dashboard Preview Section */}
      <section className="mx-auto max-w-7xl px-6 pb-24">
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
              Workspace Preview
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
              One calm ledger for your entire financial life
            </h2>
          </div>
          <p className="max-w-md text-sm text-slate-600 dark:text-slate-400">
            Designed with a dark navy navigation rail, tabular figures, and clean surface hierarchy
            so balances and category trends read effortlessly.
          </p>
        </div>

        {/* High-craft interactive-style architectural product mockup */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Mock Dark Navy Sidebar */}
            <div className="hidden lg:flex lg:col-span-3 flex-col justify-between bg-[#0b1221] p-6 text-slate-300">
              <div>
                <p className="font-display text-base font-bold text-white mb-8">SpendWise</p>
                <div className="space-y-1.5 text-sm">
                  <div className="rounded-lg bg-indigo-600/20 px-3 py-2 font-medium text-white">
                    Dashboard
                  </div>
                  <div className="px-3 py-2 text-slate-400">Transactions</div>
                  <div className="px-3 py-2 text-slate-400">Budgets</div>
                  <div className="px-3 py-2 text-slate-400">Analytics &amp; Exports</div>
                  <div className="px-3 py-2 text-slate-400">AI Financial Assistant</div>
                  <div className="px-3 py-2 text-slate-400">Savings Goals</div>
                  <div className="px-3 py-2 text-slate-400">Recurring Rules</div>
                </div>
              </div>
              <div className="border-t border-slate-800 pt-4 text-xs text-slate-400">
                Sample illustrative preview — live workspace populates strictly from your own database entries.
              </div>
            </div>

            {/* Mock Content Canvas */}
            <div className="lg:col-span-9 p-6 lg:p-8 bg-[#f8fafc] dark:bg-[#0b1120]">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Illustrative Workspace Layout
                  </p>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    Monthly Financial Overview
                  </h3>
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 text-xs font-medium dark:bg-slate-800">
                  <span className="rounded-md bg-white px-2.5 py-1 text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white">
                    This Month
                  </span>
                  <span className="px-2.5 py-1 text-slate-600 dark:text-slate-400">Last Month</span>
                  <span className="px-2.5 py-1 text-slate-600 dark:text-slate-400">Custom</span>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
                {[
                  { label: 'Total Balance', value: '₹2,48,500', sub: 'Net across accounts' },
                  { label: 'Monthly Income', value: '₹1,15,000', sub: 'Salary & freelance' },
                  { label: 'Monthly Expenses', value: '₹48,250', sub: '12 categories tracked' },
                  { label: 'Monthly Savings', value: '58.0%', sub: '₹66,750 saved' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
                    <p className="mt-2 font-mono text-xl font-semibold text-slate-950 dark:text-white tabular-nums">
                      {stat.value}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{stat.sub}</p>
                  </div>
                ))}
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-4">
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      Budget Utilization
                    </span>
                    <span>Threshold Alerts Active</span>
                  </div>
                  <div className="space-y-4">
                    {[
                      { name: 'Overall Monthly Budget', pct: 68, tone: 'bg-indigo-600', text: '68%' },
                      { name: 'Food & Dining', pct: 84, tone: 'bg-amber-500', text: '84% · Warning' },
                      { name: 'Groceries', pct: 52, tone: 'bg-blue-600', text: '52%' },
                    ].map((b) => (
                      <div key={b.name}>
                        <div className="flex justify-between text-xs mb-1.5">
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {b.name}
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {b.text}
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div className={`h-full rounded-full ${b.tone}`} style={{ width: `${b.pct}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-4">
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      Savings Goals Progress
                    </span>
                    <span>Milestone Tracking</span>
                  </div>
                  <div className="space-y-4">
                    {[
                      { name: 'Emergency Fund', pct: 74, amount: '₹2,22,000 / ₹3,00,000' },
                      { name: 'New Laptop', pct: 58, amount: '₹69,600 / ₹1,20,000' },
                      { name: 'Annual Vacation', pct: 35, amount: '₹28,000 / ₹80,000' },
                    ].map((g) => (
                      <div key={g.name}>
                        <div className="flex justify-between text-xs mb-1.5">
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {g.name}
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {g.amount}
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-violet-600"
                            style={{ width: `${g.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Asymmetric Bento Section */}
      <section id="features" className="border-t border-slate-200/80 bg-white py-24 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
              Capabilities
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
              Built for rigorous day-to-day money management
            </h2>
            <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
              Every module reads from and writes to your persistent database with instant balance recalculations.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-6">
            <div className="md:col-span-3 rounded-xl border border-slate-200 bg-[#f8fafc] p-7 dark:border-slate-800 dark:bg-slate-900">
              <Wallet className="h-5 w-5 text-indigo-600 dark:text-indigo-400 mb-4" />
              <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                01. Complete Income &amp; Expense Ledger
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Record transactions across 18 built-in categories and 5 payment methods (Cash, UPI, Credit Card, Debit Card, Bank Transfer). Search, filter by date or category, and sort by amount instantaneously.
              </p>
            </div>

            <div className="md:col-span-3 rounded-xl border border-slate-200 bg-[#f8fafc] p-7 dark:border-slate-800 dark:bg-slate-900">
              <SlidersHorizontal className="h-5 w-5 text-blue-600 dark:text-blue-400 mb-4" />
              <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                02. Smart Monthly &amp; Category Budgets
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Set an overall monthly ceiling alongside granular category limits. Automatic alerts notify you as spending crosses 80%, 90%, and 100% thresholds before month-end surprises happen.
              </p>
            </div>

            <div className="md:col-span-2 rounded-xl border border-slate-200 bg-[#f8fafc] p-7 dark:border-slate-800 dark:bg-slate-900">
              <Bot className="h-5 w-5 text-violet-600 dark:text-violet-400 mb-4" />
              <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                03. AI Financial Assistant
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Ask natural questions about your spending patterns, month-over-month changes, and tailored saving targets—powered securely server-side.
              </p>
            </div>

            <div className="md:col-span-2 rounded-xl border border-slate-200 bg-[#f8fafc] p-7 dark:border-slate-800 dark:bg-slate-900">
              <BarChart3 className="h-5 w-5 text-indigo-600 dark:text-indigo-400 mb-4" />
              <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                04. Reports, CSV &amp; PDF Exports
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Visualize monthly cash flow, category shares, weekly trends, and savings rates. Export full ledgers to CSV or clean PDF statements in one click.
              </p>
            </div>

            <div className="md:col-span-2 rounded-xl border border-slate-200 bg-[#f8fafc] p-7 dark:border-slate-800 dark:bg-slate-900">
              <CalendarClock className="h-5 w-5 text-blue-600 dark:text-blue-400 mb-4" />
              <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                05. Goals &amp; Recurring Rules
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Track contributions toward emergency funds or major purchases while automating rent, salary, and subscriptions with duplicate protection.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works Section */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-6 py-24">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-stretch">
          <div className="lg:col-span-5">
            <div className="h-full min-h-[300px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900">
              {!deskImgFailed ? (
                <img
                  src={WORKSPACE_IMG}
                  alt="Calm modern personal finance desk setup"
                  referrerPolicy="no-referrer"
                  onError={() => setDeskImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center p-8 text-slate-500">
                  <PiggyBank className="h-10 w-10" />
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
              How It Works
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
              From scattered receipts to disciplined monthly habits in three steps
            </h2>

            <div className="mt-8 space-y-6 divide-y divide-slate-200 dark:divide-slate-800">
              <div className="pt-2">
                <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                  1. Create your private ledger
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Sign in with Google or email and password. Choose your primary currency (INR default, or USD, EUR, GBP and more) and date format.
                </p>
              </div>
              <div className="pt-6">
                <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                  2. Log daily entries &amp; automate recurring bills
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Add income and expenses in seconds and schedule recurring rules for rent, salary, utilities, and subscriptions so nothing slips through the cracks.
                </p>
              </div>
              <div className="pt-6">
                <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                  3. Review budgets, hit savings milestones &amp; ask AI
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Watch real-time progress bars, receive timely 80%/90%/100% budget alerts, and consult the AI assistant for concrete saving adjustments.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="border-t border-slate-200/80 bg-white py-24 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
                Transparent Plans
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                Simple plans that scale with your goals
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Pricing tiers are dynamically configurable inside application settings. No card required to start.
              </p>
            </div>

            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900 self-start">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  billingCycle === 'monthly'
                    ? 'bg-white text-slate-950 shadow-2xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  billingCycle === 'yearly'
                    ? 'bg-white text-slate-950 shadow-2xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                Yearly (Save ~17%)
              </button>
            </div>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
            {plans.map((plan) => {
              const price =
                billingCycle === 'yearly' ? plan.yearlyPriceInr : plan.monthlyPriceInr;
              return (
                <div
                  key={plan.slug}
                  className={`flex flex-col justify-between rounded-xl border p-7 transition-colors ${
                    plan.isPopular
                      ? 'border-indigo-600 bg-[#0b1221] text-white dark:border-indigo-500'
                      : 'border-slate-200 bg-[#f8fafc] text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-lg font-bold">{plan.name}</h3>
                      {plan.isPopular && (
                        <span className="text-xs font-medium text-indigo-300">
                          Most Popular
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-1.5 text-sm ${
                        plan.isPopular ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {plan.tagline}
                    </p>

                    <div className="mt-6 flex items-baseline gap-1.5">
                      <span className="font-mono text-3xl font-bold tabular-nums">
                        {formatCurrency(price, 'INR')}
                      </span>
                      <span
                        className={`text-xs ${
                          plan.isPopular ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        /{billingCycle === 'yearly' ? 'year' : 'month'}
                      </span>
                    </div>

                    <ul className="mt-6 space-y-3 text-sm">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <Check
                            className={`h-4 w-4 shrink-0 mt-0.5 ${
                              plan.isPopular ? 'text-indigo-400' : 'text-indigo-600 dark:text-indigo-400'
                            }`}
                          />
                          <span className={plan.isPopular ? 'text-slate-200' : 'text-slate-700 dark:text-slate-300'}>
                            {feat}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-8">
                    <Button
                      onClick={onGetStarted}
                      variant={plan.isPopular ? 'default' : 'outline'}
                      className="w-full"
                    >
                      {plan.slug === 'free' ? 'Get Started Free' : `Start with ${plan.name}`}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="mx-auto max-w-4xl px-6 py-24">
        <div className="text-center">
          <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
            Frequently Asked Questions
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Answers before you start tracking
          </h2>
        </div>

        <div className="mt-10 divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-5">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <span className="font-display text-base font-semibold text-slate-950 dark:text-white">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-150 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-12 dark:border-slate-800 dark:bg-[#070b14]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-6 sm:flex-row sm:items-center">
          <div>
            <p className="font-display text-base font-bold text-slate-950 dark:text-white">
              SpendWise
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              Private, user-isolated personal finance platform.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-500 dark:text-slate-400">
            <a href="#features" className="hover:text-slate-900 dark:hover:text-white">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-white">
              How It Works
            </a>
            <a href="#pricing" className="hover:text-slate-900 dark:hover:text-white">
              Pricing
            </a>
            <a href="#faq" className="hover:text-slate-900 dark:hover:text-white">
              FAQ
            </a>
            <span>© {new Date().getFullYear()} SpendWise</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
