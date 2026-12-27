import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { api, ApiError } from '../services/api';
import type { ChatMessage } from '../types/cricket';

export function FanChatPanel({
  matchId,
  messages,
  onMessageAccepted,
}: {
  matchId: string;
  messages: ChatMessage[];
  onMessageAccepted: (msg: ChatMessage) => void;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [moderationError, setModerationError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !user) return;
    setSending(true);
    setModerationError(null);
    try {
      const res = await api.postChatMessage(matchId, trimmed);
      setText('');
      onMessageAccepted(res.message);
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setModerationError(err.message);
        toast.push(err.message, 'error');
      } else if (err instanceof ApiError && err.status === 429) {
        setModerationError(err.message);
        toast.push('Rate limit: maximum 5 messages per 10 seconds.', 'error');
      } else {
        const msg = err instanceof ApiError ? err.message : 'Unable to send message.';
        toast.push(msg, 'error');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] flex flex-col h-[420px]">
      <div className="px-5 py-4 border-b border-[#1a2840] flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-white">Fan Chat</h2>
          <p className="text-xs text-slate-400">Moderated live room · 5 msgs / 10s limit</p>
        </div>
        <span className="text-xs font-mono text-slate-400 tabular-nums">{messages.length}</span>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center text-sm text-slate-400 px-4">
            No messages yet. Cheer on your team or debate the next over!
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="flex items-start gap-2.5 animate-ball-in">
              <div
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#162338] text-[11px] font-semibold text-[#10e87e]"
                aria-hidden="true"
              >
                {m.userName.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-xs font-semibold text-white truncate">
                    {m.userName}
                    {m.userRole === 'admin' ? ' · Admin' : ''}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                    {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-sm text-slate-200 break-words leading-snug mt-0.5">{m.text}</p>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-3 border-t border-[#1a2840] space-y-2">
        {moderationError && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5 text-rose-400" />
            <span>{moderationError}</span>
          </div>
        )}

        {user ? (
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={400}
              placeholder="React to the latest ball…"
              aria-label="Chat message"
              className="flex-1 min-w-0 rounded-lg border border-[#24344d] bg-[#080f1b] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#10e87e] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send message"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#10e87e] text-[#04130b] hover:bg-[#22f08c] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        ) : (
          <div className="text-center text-xs text-slate-400 py-1.5">
            <Link to="/login" className="text-[#10e87e] font-medium hover:underline">
              Sign in
            </Link>{' '}
            to join the live fan chat.
          </div>
        )}
      </div>
    </section>
  );
}
