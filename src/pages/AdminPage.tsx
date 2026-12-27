import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Pause, SkipForward, RotateCcw, Trash2, ShieldCheck } from 'lucide-react';
import { AppLayout } from '../components/Layout';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { api, ApiError } from '../services/api';
import type { AdminOverview } from '../types/cricket';

export function AdminPage() {
  const { user, loading: authLoading, bootstrapAdmin } = useAuth();
  const toast = useToast();

  const [bootstrapRequired, setBootstrapRequired] = useState(false);
  const [statusChecked, setStatusChecked] = useState(false);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [busy, setBusy] = useState(false);

  // First-run admin setup form
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  // Create match form
  const [matchId, setMatchId] = useState('');
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [venue, setVenue] = useState('');

  const loadOverview = useCallback(async () => {
    try {
      const data = await api.getAdminOverview();
      setOverview(data);
    } catch {
      setOverview(null);
    }
  }, []);

  useEffect(() => {
    api
      .getAdminStatus()
      .then((s) => setBootstrapRequired(s.bootstrapRequired))
      .catch(() => {})
      .finally(() => setStatusChecked(true));
  }, []);

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadOverview();
      const timer = setInterval(() => void loadOverview(), 8000);
      return () => clearInterval(timer);
    }
  }, [user, loadOverview]);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await bootstrapAdmin(adminName.trim(), adminEmail.trim(), adminPassword);
      setBootstrapRequired(false);
      toast.push('Admin account claimed and signed in. Setup is now locked.', 'success');
      void loadOverview();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Unable to complete setup.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const simAction = async (action: 'step' | 'pause' | 'resume' | 'reset') => {
    setBusy(true);
    try {
      await api.simulateMatch('demo', { action });
      toast.push(`Simulator action "${action}" applied.`, 'success');
      void loadOverview();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Action failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteChat = async (id: string) => {
    try {
      await api.deleteChatAdmin(id);
      toast.push('Chat message deleted.', 'info');
      void loadOverview();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Failed to delete message.', 'error');
    }
  };

  const handleCreateMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.createMatchAdmin({
        matchId: matchId.trim(),
        teamA: teamA.trim(),
        teamB: teamB.trim(),
        venue: venue.trim(),
        status: 'upcoming',
      });
      setMatchId('');
      setTeamA('');
      setTeamB('');
      setVenue('');
      toast.push('New fixture created.', 'success');
      void loadOverview();
    } catch (err) {
      toast.push(err instanceof ApiError ? err.message : 'Could not create match.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppLayout title="Admin Console">
      {!statusChecked || authLoading ? (
        <div className="h-48 rounded-2xl bg-[#0c1422] border border-[#1e2d45] animate-pulse" />
      ) : user?.role !== 'admin' && bootstrapRequired ? (
        <div className="max-w-md mx-auto rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-6 space-y-5">
          <div className="flex items-center gap-2.5 text-[#10e87e]">
            <ShieldCheck className="h-5 w-5" />
            <h2 className="text-lg font-semibold text-white">First-Run Admin Setup</h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            No administrator account has been configured yet. Claim the initial admin account below — this one-time form permanently locks after creation.
          </p>
          <form onSubmit={handleBootstrap} className="space-y-4">
            <input
              type="text"
              required
              minLength={2}
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              placeholder="Admin name"
              className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3.5 py-2.5 text-sm text-white focus:border-[#10e87e] focus:outline-none"
            />
            <input
              type="email"
              required
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              placeholder="Admin email"
              className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3.5 py-2.5 text-sm text-white focus:border-[#10e87e] focus:outline-none"
            />
            <input
              type="password"
              required
              minLength={8}
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder="Password (min 8 chars)"
              className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3.5 py-2.5 text-sm text-white focus:border-[#10e87e] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#10e87e] py-2.5 text-sm font-semibold text-[#04130b] cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Creating Admin…' : 'Claim Admin Access'}
            </button>
          </form>
        </div>
      ) : user?.role !== 'admin' ? (
        <div className="max-w-lg mx-auto rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-8 text-center space-y-4">
          <h2 className="font-display text-3xl font-bold text-white">Administrator access required</h2>
          <p className="text-sm text-slate-400">
            Admin endpoints are strictly protected on the server. Sign in with an administrator account to manage the live simulator and chat moderation.
          </p>
          <Link
            to="/login"
            className="inline-flex rounded-xl bg-[#10e87e] px-5 py-2.5 text-sm font-semibold text-[#04130b]"
          >
            Sign In as Admin
          </Link>
        </div>
      ) : !overview ? (
        <div className="h-48 rounded-2xl bg-[#0c1422] border border-[#1e2d45] animate-pulse" />
      ) : (
        <div className="space-y-6">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-4">
              <p className="text-xs text-slate-400">Registered Users</p>
              <p className="font-display text-4xl font-bold text-white mt-1">{overview.metrics.totalUsers}</p>
            </div>
            <div className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-4">
              <p className="text-xs text-slate-400">Active WS Clients</p>
              <p className="font-display text-4xl font-bold text-[#10e87e] mt-1">{overview.metrics.activeConnections}</p>
            </div>
            <div className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-4">
              <p className="text-xs text-slate-400">Total Matches</p>
              <p className="font-display text-4xl font-bold text-white mt-1">{overview.metrics.totalMatches}</p>
            </div>
            <div className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-4">
              <p className="text-xs text-slate-400">Blocked Messages</p>
              <p className="font-display text-4xl font-bold text-rose-400 mt-1">{overview.metrics.blockedChatCount}</p>
            </div>
          </div>

          {/* Simulator Controls */}
          <section className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">Demo Match Simulator Controls</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  State: {overview.simulator.paused ? 'Paused' : 'Running'} · Interval: {overview.simulator.intervalMs}ms · DB: {overview.metrics.databaseDriver} · Gemini: {overview.metrics.geminiConfigured ? 'Connected' : 'Fallback'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => void simAction('step')}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#10e87e] px-3 py-2 text-xs font-semibold text-[#04130b] cursor-pointer"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  Bowl Next Ball
                </button>
                <button
                  onClick={() => void simAction(overview.simulator.paused ? 'resume' : 'pause')}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#24344d] bg-[#080f1b] px-3 py-2 text-xs font-medium text-white cursor-pointer"
                >
                  {overview.simulator.paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  {overview.simulator.paused ? 'Resume' : 'Pause'}
                </button>
                <button
                  onClick={() => void simAction('reset')}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Demo
                </button>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Chat Moderation Table */}
            <section className="lg:col-span-7 rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-5 space-y-4">
              <h2 className="text-base font-semibold text-white">Chat Moderation Log</h2>
              {overview.recentChat.length === 0 ? (
                <p className="text-sm text-slate-400 py-6 text-center">No chat messages yet.</p>
              ) : (
                <div className="overflow-x-auto max-h-96 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#1e2d45] text-slate-400">
                        <th className="py-2 pr-2">Fan</th>
                        <th className="py-2 px-2">Message</th>
                        <th className="py-2 px-2">Status</th>
                        <th className="py-2 pl-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#142033]">
                      {overview.recentChat.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2.5 pr-2 font-medium text-white whitespace-nowrap">{m.userName}</td>
                          <td className="py-2.5 px-2 text-slate-300 max-w-xs truncate">{m.text}</td>
                          <td className={`py-2.5 px-2 whitespace-nowrap ${m.moderationStatus === 'blocked' ? 'text-rose-400 font-medium' : 'text-[#10e87e]'}`}>
                            {m.moderationStatus === 'blocked' ? 'Blocked' : 'Approved'}
                          </td>
                          <td className="py-2.5 pl-2 text-right">
                            <button
                              onClick={() => void handleDeleteChat(m.id)}
                              aria-label="Delete message"
                              className="text-slate-400 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Create Match Form */}
            <section className="lg:col-span-5 rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-5 space-y-4">
              <h2 className="text-base font-semibold text-white">Add Upcoming Fixture</h2>
              <form onSubmit={handleCreateMatch} className="space-y-3">
                <input
                  type="text"
                  required
                  value={matchId}
                  onChange={(e) => setMatchId(e.target.value)}
                  placeholder="Match ID (e.g. ind-vs-aus)"
                  className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3 py-2 text-sm text-white focus:border-[#10e87e] focus:outline-none"
                />
                <input
                  type="text"
                  required
                  value={teamA}
                  onChange={(e) => setTeamA(e.target.value)}
                  placeholder="Team A"
                  className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3 py-2 text-sm text-white focus:border-[#10e87e] focus:outline-none"
                />
                <input
                  type="text"
                  required
                  value={teamB}
                  onChange={(e) => setTeamB(e.target.value)}
                  placeholder="Team B"
                  className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3 py-2 text-sm text-white focus:border-[#10e87e] focus:outline-none"
                />
                <input
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="Stadium & city"
                  className="w-full rounded-lg border border-[#24344d] bg-[#080f1b] px-3 py-2 text-sm text-white focus:border-[#10e87e] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-[#22d3ee] py-2.5 text-sm font-semibold text-[#04131c] cursor-pointer disabled:opacity-50"
                >
                  Create Fixture
                </button>
              </form>
            </section>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
