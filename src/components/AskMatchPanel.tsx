import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { api, ApiError } from '../services/api';

const QUICK_PROMPTS = [
  'Who is the top scorer?',
  'How many wickets have fallen?',
  'What is the current run rate?',
  'Who is bowling?',
  'What happened in the previous over?',
  'Which batter has scored the most boundaries?',
];

interface QAItem {
  id: number;
  question: string;
  answer: string;
  source: 'gemini' | 'database';
}

export function AskMatchPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<QAItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const ask = async (qText: string) => {
    const clean = qText.trim();
    if (!clean || loading) return;
    setLoading(true);
    setError(null);
    setQuestion('');
    try {
      const res = await api.askMatch(matchId, clean);
      setHistory((prev) => [
        ...prev.slice(-6),
        {
          id: Date.now(),
          question: clean,
          answer: res.answer,
          source: res.source,
        },
      ]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to answer right now.');
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void ask(question);
  };

  return (
    <section className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-5 space-y-4">
      <div>
        <h2 className="text-base font-semibold text-white">Ask the Match</h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Answers are strictly grounded in recorded match data.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => void ask(prompt)}
            className="rounded-lg border border-[#22344f] bg-[#080f1b] px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-[#22d3ee]/60 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {history.length > 0 && (
        <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
          {history.map((item) => (
            <div key={item.id} className="rounded-xl border border-[#1a2840] bg-[#080f1b] p-3 space-y-1.5 animate-ball-in">
              <p className="text-xs font-medium text-[#22d3ee]">{item.question}</p>
              <p className="text-sm text-slate-100 leading-relaxed">{item.answer}</p>
              <p className="text-[11px] text-slate-500">
                Source: {item.source === 'gemini' ? 'Gemini · Grounded in match records' : 'Verified match records'}
              </p>
            </div>
          ))}
        </div>
      )}

      {error && (
        <p className="text-xs text-rose-300">{error}</p>
      )}

      <form onSubmit={onSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={300}
          placeholder="Ask about scores, wickets, run rate…"
          aria-label="Ask a question about this match"
          className="flex-1 min-w-0 rounded-lg border border-[#24344d] bg-[#080f1b] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#22d3ee] focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !question.trim()}
          aria-label="Submit question"
          className="inline-flex h-10 px-4 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#22d3ee] text-xs font-semibold text-[#04131c] hover:bg-[#49def3] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {loading ? '…' : <Send className="h-3.5 w-3.5" />}
          <span>Ask</span>
        </button>
      </form>
    </section>
  );
}
