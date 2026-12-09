import { GoogleGenAI } from '@google/genai';
import { and, desc, eq, gte, lte } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { budgets, recurringTransactions, savingsGoals, transactions } from '../db/schema.ts';
import type { UserProfile } from '../middleware/auth.ts';
import { formatCurrency } from '../lib/constants.ts';

export function isAiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 10 && key !== 'MY_GEMINI_API_KEY');
}

function getMonthKeyOffset(offsetMonths: number): string {
  const now = new Date();
  const dt = new Date(now.getFullYear(), now.getMonth() + offsetMonths, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export async function runFinancialAssistant(
  profile: UserProfile,
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): Promise<{ reply: string; configured: boolean }> {
  if (!isAiConfigured()) {
    return {
      configured: false,
      reply:
        'AI Financial Assistant is not configured yet because GEMINI_API_KEY is missing on the server. Add your Gemini API key in Settings > Secrets to enable personalized financial analysis.',
    };
  }

  const currentMonth = getMonthKeyOffset(0);
  const previousMonth = getMonthKeyOffset(-1);
  const threeMonthsAgo = `${getMonthKeyOffset(-3)}-01`;

  let recentTx: Array<typeof transactions.$inferSelect> = [];
  let userBudgets: Array<typeof budgets.$inferSelect> = [];
  let userGoals: Array<typeof savingsGoals.$inferSelect> = [];
  let userRecurring: Array<typeof recurringTransactions.$inferSelect> = [];

  try {
    [recentTx, userBudgets, userGoals, userRecurring] = await Promise.all([
      db
        .select()
        .from(transactions)
        .where(and(eq(transactions.userId, profile.id), gte(transactions.date, threeMonthsAgo)))
        .orderBy(desc(transactions.date))
        .limit(250),
      db
        .select()
        .from(budgets)
        .where(and(eq(budgets.userId, profile.id), eq(budgets.month, currentMonth))),
      db
        .select()
        .from(savingsGoals)
        .where(eq(savingsGoals.userId, profile.id)),
      db
        .select()
        .from(recurringTransactions)
        .where(and(eq(recurringTransactions.userId, profile.id), eq(recurringTransactions.isActive, true))),
    ]);
  } catch (error) {
    console.error('Failed to query ledger for AI assistant:', error);
    throw new Error('Could not retrieve your financial records for analysis.', { cause: error });
  }

  const summarizeMonth = (monthKey: string) => {
    const filtered = recentTx.filter((t) => t.date.startsWith(monthKey));
    let income = 0;
    let expense = 0;
    const byCategory: Record<string, number> = {};
    for (const t of filtered) {
      const amt = parseFloat(t.amount) || 0;
      if (t.type === 'income') {
        income += amt;
      } else {
        expense += amt;
        byCategory[t.category] = (byCategory[t.category] || 0) + amt;
      }
    }
    const sortedCategories = Object.entries(byCategory)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, amt]) => `${cat}: ${formatCurrency(amt, profile.currency)}`);
    return {
      month: monthKey,
      transactionCount: filtered.length,
      totalIncome: formatCurrency(income, profile.currency),
      totalExpenses: formatCurrency(expense, profile.currency),
      netSavings: formatCurrency(income - expense, profile.currency),
      savingsRate: income > 0 ? `${(((income - expense) / income) * 100).toFixed(1)}%` : '0%',
      categoryBreakdown: sortedCategories,
    };
  };

  const currentSummary = summarizeMonth(currentMonth);
  const previousSummary = summarizeMonth(previousMonth);

  const budgetSummary = userBudgets.map((b) => ({
    category: b.category,
    limit: formatCurrency(b.amount, profile.currency),
  }));

  const goalsSummary = userGoals.map((g) => ({
    name: g.name,
    saved: formatCurrency(g.currentAmount, profile.currency),
    target: formatCurrency(g.targetAmount, profile.currency),
    targetDate: g.targetDate,
  }));

  const recurringSummary = userRecurring.map((r) => ({
    title: r.title,
    type: r.type,
    amount: formatCurrency(r.amount, profile.currency),
    frequency: r.frequency,
    category: r.category,
    nextRunDate: r.nextRunDate,
  }));

  const latestTransactionsSample = recentTx.slice(0, 40).map((t) => ({
    date: t.date,
    title: t.title,
    type: t.type,
    category: t.category,
    amount: formatCurrency(t.amount, profile.currency),
    paymentMethod: t.paymentMethod,
    notes: t.description || undefined,
  }));

  const financialContext = JSON.stringify(
    {
      user: {
        name: profile.fullName,
        currency: profile.currency,
      },
      currentMonthSummary: currentSummary,
      previousMonthSummary: previousSummary,
      activeBudgetsForCurrentMonth: budgetSummary,
      savingsGoals: goalsSummary,
      recurringRules: recurringSummary,
      recentTransactions: latestTransactionsSample,
    },
    null,
    2
  );

  const systemInstruction = `You are SpendWise Financial Assistant, a pragmatic personal finance analyst.
You have direct read-only access to the authenticated user's real PostgreSQL financial ledger below.
Rules:
1. Base every number, category, comparison, and recommendation STRICTLY on the user's actual data provided below. Never invent transactions or pretend numbers exist if the ledger is empty.
2. If the user has no transactions yet, clearly explain that their ledger is currently empty and suggest adding income, expenses, or budgets so you can analyze their habits.
3. Always format amounts in the user's preferred currency (${profile.currency}).
4. Give concrete, realistic, actionable saving suggestions grounded in their top discretionary categories.
5. Keep responses crisp, well-structured (short paragraphs or concise bullet points), friendly, and easy to scan. Do not use raw JSON in your answer.

USER FINANCIAL SNAPSHOT (LIVE DATABASE DATA):
${financialContext}`;

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const conversationLines = history
    .slice(-8)
    .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.content}`)
    .join('\n\n');

  const fullPrompt = conversationLines
    ? `Previous conversation:\n${conversationLines}\n\nLatest User Question:\n${message}`
    : message;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: fullPrompt,
      config: {
        systemInstruction,
      },
    });

    const text = response.text?.trim();
    if (!text) {
      throw new Error('The AI model returned an empty response.');
    }

    return { configured: true, reply: text };
  } catch (error: any) {
    console.error('Gemini API error in AI Financial Assistant:', error);
    const errMsg = error?.message || 'AI Financial Assistant request failed.';
    throw new Error(errMsg, { cause: error });
  }
}
