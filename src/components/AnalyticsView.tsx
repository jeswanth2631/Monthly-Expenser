import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { toast } from 'sonner';
import { Button, Card, Skeleton } from './ui/primitives';
import { apiFetch } from '../lib/api';
import {
  formatCurrency,
  formatDisplayDate,
  getCategoryColor,
  getTodayISO,
} from '../lib/constants';
import type { AnalyticsData, UserProfile } from '../lib/types';

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function AnalyticsView({
  profile,
  refreshKey,
}: {
  profile: UserProfile;
  refreshKey: number;
}) {
  const [months, setMonths] = useState<number>(6);
  const [scope, setScope] = useState<'month' | 'all'>('month');
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<AnalyticsData>(
        `/api/analytics?months=${months}&scope=${scope}`
      );
      setData(res);
    } catch (err: any) {
      toast.error(err?.message || 'Could not load analytics.');
    } finally {
      setLoading(false);
    }
  }, [months, scope]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics, refreshKey]);

  const currency = profile.currency || 'INR';

  const handleExportCsv = () => {
    if (!data || data.exportTransactions.length === 0) {
      toast.info('No transactions available to export.');
      return;
    }

    const headers = [
      'Date',
      'Title',
      'Type',
      'Category',
      'Payment Method',
      `Amount (${currency})`,
      'Notes',
    ];
    const rows = data.exportTransactions.map((tx) =>
      [
        escapeCsvCell(tx.date),
        escapeCsvCell(tx.title),
        escapeCsvCell(tx.type),
        escapeCsvCell(tx.category),
        escapeCsvCell(tx.paymentMethod),
        escapeCsvCell(tx.amount.toFixed(2)),
        escapeCsvCell(tx.description || ''),
      ].join(',')
    );

    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `spendwise-report-${getTodayISO()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('CSV report downloaded');
  };

  const handleExportPdf = () => {
    if (!data) {
      toast.info('Report data is still loading.');
      return;
    }

    try {
      const doc = new jsPDF();
      doc.setFontSize(18);
      doc.text('SpendWise Financial Report', 14, 18);

      doc.setFontSize(10);
      doc.setTextColor(100);
      doc.text(
        `Account: ${profile.fullName} (${profile.email})  |  Generated: ${getTodayISO()}  |  Currency: ${currency}`,
        14,
        25
      );

      const m = data.metrics;
      autoTable(doc, {
        startY: 32,
        head: [['Metric', 'Value']],
        body: [
          ['Current Month Income', formatCurrency(m.currentMonthIncome, currency)],
          ['Current Month Expenses', formatCurrency(m.currentMonthExpenses, currency)],
          ['Previous Month Income', formatCurrency(m.previousMonthIncome, currency)],
          ['Previous Month Expenses', formatCurrency(m.previousMonthExpenses, currency)],
          ['Average Daily Expense', formatCurrency(m.averageDailyExpense, currency)],
          [
            'Highest Spending Category',
            m.highestSpendingCategory
              ? `${m.highestSpendingCategory.name} (${formatCurrency(
                  m.highestSpendingCategory.value,
                  currency
                )})`
              : 'N/A',
          ],
          ['Total Transactions', String(m.totalTransactions)],
        ],
        headStyles: { fillColor: [15, 23, 42] },
        styles: { fontSize: 9 },
      });

      const lastY = (doc as any).lastAutoTable?.finalY || 95;
      doc.setFontSize(12);
      doc.setTextColor(15);
      doc.text('Transaction Ledger', 14, lastY + 12);

      autoTable(doc, {
        startY: lastY + 16,
        head: [['Date', 'Title', 'Category', 'Method', 'Type', 'Amount']],
        body:
          data.exportTransactions.length > 0
            ? data.exportTransactions.slice(0, 150).map((tx) => [
                formatDisplayDate(tx.date, profile.dateFormat),
                tx.title,
                tx.category,
                tx.paymentMethod,
                tx.type,
                `${tx.type === 'income' ? '+' : '-'}${formatCurrency(tx.amount, currency)}`,
              ])
            : [['—', 'No transactions recorded', '—', '—', '—', '—']],
        headStyles: { fillColor: [79, 70, 229] },
        styles: { fontSize: 8 },
      });

      doc.save(`spendwise-report-${getTodayISO()}.pdf`);
      toast.success('PDF report downloaded');
    } catch (err) {
      console.error('PDF export error:', err);
      toast.error('Could not generate PDF report.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
            Reports &amp; Analytics
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Visual trends, month-to-month comparisons, and downloadable statements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900">
            {[3, 6, 12].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMonths(m)}
                className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${
                  months === m
                    ? 'bg-white text-slate-950 shadow-2xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {m}M
              </button>
            ))}
          </div>

          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <FileSpreadsheet className="h-4 w-4" />
            Download CSV
          </Button>
          <Button size="sm" onClick={handleExportPdf}>
            <FileText className="h-4 w-4" />
            Download PDF
          </Button>
        </div>
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="p-5">
              <Skeleton className="h-4 w-28 mb-3" />
              <Skeleton className="h-7 w-32 mb-2" />
              <Skeleton className="h-3 w-24" />
            </Card>
          ))}
        </div>
      ) : (
        data && (
          <>
            {/* Key Metric Summary Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="p-5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Highest Spending Category
                </p>
                <p className="mt-2 font-display text-xl font-bold text-slate-950 dark:text-white truncate">
                  {data.metrics.highestSpendingCategory?.name || 'None yet'}
                </p>
                <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {data.metrics.highestSpendingCategory
                    ? `${formatCurrency(
                        data.metrics.highestSpendingCategory.value,
                        currency
                      )} (${data.metrics.highestSpendingCategory.percentage}%)`
                    : 'Add expenses to analyze'}
                </p>
              </Card>

              <Card className="p-5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Average Daily Expense
                </p>
                <p className="mt-2 font-mono text-xl font-bold text-slate-950 dark:text-white tabular-nums">
                  {formatCurrency(data.metrics.averageDailyExpense, currency)}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Current month daily pace
                </p>
              </Card>

              <Card className="p-5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Month-to-Month Expenses
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <p className="font-mono text-xl font-bold text-slate-950 dark:text-white tabular-nums">
                    {formatCurrency(data.metrics.currentMonthExpenses, currency)}
                  </p>
                  {data.metrics.expenseChangePct !== null && (
                    <span
                      className={`inline-flex items-center gap-0.5 font-mono text-xs font-medium ${
                        data.metrics.expenseChangePct > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {data.metrics.expenseChangePct > 0 ? (
                        <TrendingUp className="h-3.5 w-3.5" />
                      ) : (
                        <TrendingDown className="h-3.5 w-3.5" />
                      )}
                      {data.metrics.expenseChangePct > 0 ? '+' : ''}
                      {data.metrics.expenseChangePct}%
                    </span>
                  )}
                </div>
                <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Prev month: {formatCurrency(data.metrics.previousMonthExpenses, currency)}
                </p>
              </Card>

              <Card className="p-5">
                <p className="text-xs text-slate-500 dark:text-slate-400">Total Transactions</p>
                <p className="mt-2 font-mono text-xl font-bold text-slate-950 dark:text-white tabular-nums">
                  {data.metrics.totalTransactions}
                </p>
                <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Month income: {formatCurrency(data.metrics.currentMonthIncome, currency)}
                </p>
              </Card>
            </div>

            {/* Monthly Income vs Expenses + Category Pie */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <Card className="p-6 lg:col-span-7">
                <div className="mb-5">
                  <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                    Monthly Income vs Expenses
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Side-by-side comparison over the past {months} months
                  </p>
                </div>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.monthlyComparison} barGap={6}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="rgba(148,163,184,0.2)"
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 12, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        width={56}
                      />
                      <Tooltip
                        formatter={(v: any) => formatCurrency(Number(v), currency)}
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="income" name="Income" fill="#2563eb" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="expenses" name="Expenses" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="p-6 lg:col-span-5">
                <div className="flex items-center justify-between gap-2 mb-5">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                      Category Expense Share
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Proportion by spending category
                    </p>
                  </div>
                  <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs dark:border-slate-800 dark:bg-slate-950">
                    <button
                      type="button"
                      onClick={() => setScope('month')}
                      className={`rounded px-2 py-1 cursor-pointer ${
                        scope === 'month'
                          ? 'bg-white text-slate-900 font-medium dark:bg-slate-800 dark:text-white'
                          : 'text-slate-500'
                      }`}
                    >
                      Month
                    </button>
                    <button
                      type="button"
                      onClick={() => setScope('all')}
                      className={`rounded px-2 py-1 cursor-pointer ${
                        scope === 'all'
                          ? 'bg-white text-slate-900 font-medium dark:bg-slate-800 dark:text-white'
                          : 'text-slate-500'
                      }`}
                    >
                      All
                    </button>
                  </div>
                </div>

                {data.categoryBreakdown.length === 0 ? (
                  <div className="flex h-72 flex-col items-center justify-center text-center">
                    <Download className="h-7 w-7 text-slate-300 dark:text-slate-700 mb-2" />
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      No expense data for this scope.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="h-52">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={data.categoryBreakdown}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={50}
                            outerRadius={82}
                            paddingAngle={2}
                          >
                            {data.categoryBreakdown.map((item) => (
                              <Cell key={item.name} fill={getCategoryColor(item.name)} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(v: any) => formatCurrency(Number(v), currency)}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                      {data.categoryBreakdown.slice(0, 6).map((c) => (
                        <div key={c.name} className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 truncate text-slate-700 dark:text-slate-300">
                            <span
                              className="h-2.5 w-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: getCategoryColor(c.name) }}
                            />
                            <span className="truncate">{c.name}</span>
                          </span>
                          <span className="font-mono text-slate-900 dark:text-slate-100 tabular-nums shrink-0">
                            {c.percentage}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </Card>
            </div>

            {/* Weekly Spending Trends & Monthly Savings Trends */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card className="p-6">
                <div className="mb-5">
                  <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                    Weekly Spending Trends
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Rolling 8-week expenditure momentum
                  </p>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.weeklyTrends}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="rgba(148,163,184,0.2)"
                      />
                      <XAxis
                        dataKey="weekLabel"
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        width={54}
                      />
                      <Tooltip
                        formatter={(v: any) => formatCurrency(Number(v), currency)}
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="expenses"
                        name="Weekly Expenses"
                        stroke="#4f46e5"
                        fill="#4f46e5"
                        fillOpacity={0.14}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="p-6">
                <div className="mb-5">
                  <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                    Monthly Savings Trend
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Net monthly surplus (Income minus Expenses)
                  </p>
                </div>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.monthlyComparison}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="rgba(148,163,184,0.2)"
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 12, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#64748b' }}
                        axisLine={false}
                        tickLine={false}
                        width={54}
                      />
                      <Tooltip
                        formatter={(v: any) => formatCurrency(Number(v), currency)}
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          fontSize: '12px',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="savings"
                        name="Net Savings"
                        stroke="#16a34a"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#16a34a' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          </>
        )
      )}
    </div>
  );
}
