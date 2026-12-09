import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Bot, Send, User } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, Input } from './ui/primitives';
import { apiFetch } from '../lib/api';
import { SUPPORTED_CURRENCIES } from '../lib/constants';
import type { UserProfile } from '../lib/types';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export function AiAssistantView({ profile }: { profile: UserProfile }) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const currencySymbol =
    SUPPORTED_CURRENCIES.find((c) => c.code === profile.currency)?.symbol || '₹';

  const suggestedPrompts = [
    'Where did I spend the most this month?',
    'How much did I spend on food?',
    `How can I save ${currencySymbol}2,000 next month?`,
    'Compare my spending this month and last month.',
  ];

  useEffect(() => {
    apiFetch<{ configured: boolean }>('/api/ai/status')
      .then((res) => setConfigured(res.configured))
      .catch(() => setConfigured(false));
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const res = await apiFetch<{ reply: string; configured: boolean }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      setConfigured(res.configured);
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: res.reply,
        },
      ]);
    } catch (err: any) {
      const msg = err?.message || 'AI Financial Assistant could not respond right now.';
      toast.error(msg);
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          content: `Unable to complete analysis: ${msg}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-950 dark:text-white">
          AI Financial Assistant
        </h2>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
          Ask questions grounded directly in your live PostgreSQL transactions, budgets, and goals.
        </p>
      </div>

      {configured === false && (
        <Card className="p-5 border-amber-300 bg-amber-50/80 dark:border-amber-900/60 dark:bg-amber-950/30">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-sm font-semibold text-amber-950 dark:text-amber-200">
                AI Integration Not Configured
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                The server-side Gemini API key (<code className="font-mono">GEMINI_API_KEY</code>)
                is not configured in this environment. Configure it in the platform{' '}
                <strong>Settings &gt; Secrets</strong> panel to activate live AI financial analysis.
              </p>
            </div>
          </div>
        </Card>
      )}

      <Card className="flex flex-col h-[620px] overflow-hidden">
        {/* Conversation Area */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center max-w-lg mx-auto">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400 mb-4">
                <Bot className="h-6 w-6" />
              </div>
              <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                Analyze your spending habits with real data
              </h3>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Ask about category totals, unnecessary expenses, month-to-month comparisons, or realistic ways to boost monthly savings.
              </p>

              <div className="mt-6 grid grid-cols-1 gap-2.5 w-full sm:grid-cols-2">
                {suggestedPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={configured === false || sending}
                    onClick={() => sendMessage(prompt)}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-left text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700 transition-colors disabled:opacity-50 cursor-pointer dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300 dark:hover:border-indigo-700 dark:hover:text-indigo-300"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex items-start gap-3 ${
                  m.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {m.role === 'assistant' && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
                    <Bot className="h-4 w-4" />
                  </div>
                )}
                <div
                  className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#0b1221] text-white dark:bg-indigo-600'
                      : 'border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-200'
                  }`}
                >
                  {m.content}
                </div>
                {m.role === 'user' && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <Bot className="h-4 w-4" />
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/80 dark:text-slate-400">
                Reviewing your ledger and computing insights...
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Prompt Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="border-t border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-3">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                configured === false
                  ? 'Configure GEMINI_API_KEY in Secrets to enable chat...'
                  : 'Ask about your monthly spending, budgets, or savings plan...'
              }
              disabled={configured === false || sending}
              className="flex-1"
            />
            <Button type="submit" disabled={configured === false || sending || !input.trim()}>
              <Send className="h-4 w-4" />
              Send
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
