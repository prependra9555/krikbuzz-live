import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { AppLayout } from '../components/Layout';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { api } from '../services/api';
import type { PredictionRecord } from '../types/cricket';

export function ProfilePage() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [stats, setStats] = useState({
    totalPoints: 0,
    totalPredictions: 0,
    scoredPredictions: 0,
    correctPredictions: 0,
    accuracy: 0,
  });
  const [predictions, setPredictions] = useState<PredictionRecord[]>([]);

  useEffect(() => {
    if (!user) return;
    api
      .me()
      .then((res) => {
        setStats(res.stats);
        setPredictions(res.predictions);
      })
      .catch(() => {});
  }, [user]);

  const handleLogout = async () => {
    await logout();
    toast.push('Signed out.', 'info');
    navigate('/');
  };

  return (
    <AppLayout title="Your Profile">
      {loading ? (
        <div className="h-48 rounded-2xl bg-[#0c1422] border border-[#1e2d45] animate-pulse" />
      ) : !user ? (
        <div className="max-w-lg mx-auto rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-8 text-center space-y-4">
          <h2 className="font-display text-3xl font-bold text-white">Sign in to view your profile</h2>
          <p className="text-sm text-slate-400">
            Track your prediction accuracy, points earned, and live match history.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Link
              to="/login"
              className="rounded-xl bg-[#10e87e] px-5 py-2.5 text-sm font-semibold text-[#04130b]"
            >
              Sign In
            </Link>
            <Link
              to="/signup"
              className="rounded-xl border border-[#24344d] px-5 py-2.5 text-sm font-medium text-white"
            >
              Create Account
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-6 max-w-4xl">
          <section className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#10e87e]/15 font-display text-2xl font-bold text-[#10e87e]">
                {user.name.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <h2 className="text-xl font-semibold text-white">{user.name}</h2>
                <p className="text-sm text-slate-400">
                  {user.email} · {user.role === 'admin' ? 'Administrator' : 'Fan'}
                </p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-2 rounded-xl border border-[#24344d] bg-[#080f1b] px-4 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </section>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-4">
              <p className="text-xs text-slate-400">Total Points</p>
              <p className="font-display text-4xl font-bold text-[#10e87e] mt-1">{stats.totalPoints}</p>
            </div>
            <div className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-4">
              <p className="text-xs text-slate-400">Total Picks</p>
              <p className="font-display text-4xl font-bold text-white mt-1">{stats.totalPredictions}</p>
            </div>
            <div className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-4">
              <p className="text-xs text-slate-400">Exact Hits</p>
              <p className="font-display text-4xl font-bold text-[#22d3ee] mt-1">{stats.correctPredictions}</p>
            </div>
            <div className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-4">
              <p className="text-xs text-slate-400">Accuracy</p>
              <p className="font-display text-4xl font-bold text-white mt-1">{stats.accuracy}%</p>
            </div>
          </div>

          <section className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-5">
            <h3 className="text-base font-semibold text-white mb-4">Prediction History</h3>
            {predictions.length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">
                No predictions placed yet. Head to the{' '}
                <Link to="/match/demo" className="text-[#10e87e] hover:underline">
                  Live Match Centre
                </Link>{' '}
                to lock your first over pick.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm tabular-nums">
                  <thead>
                    <tr className="border-b border-[#1e2d45] text-[11px] text-slate-400">
                      <th className="py-2 pr-3">Match</th>
                      <th className="py-2 px-2">Over</th>
                      <th className="py-2 px-2">Pick</th>
                      <th className="py-2 px-2 text-right">Actual</th>
                      <th className="py-2 pl-2 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#142033]">
                    {predictions.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-3 text-white">{p.matchId}</td>
                        <td className="py-2.5 px-2 text-slate-300">Inn {p.innings} · Ov {p.over + 1}</td>
                        <td className="py-2.5 px-2 font-mono text-white">{p.bucket}</td>
                        <td className="py-2.5 px-2 text-right font-mono text-slate-300">
                          {p.actualRuns !== null ? `${p.actualRuns} runs` : 'Pending'}
                        </td>
                        <td className={`py-2.5 pl-2 text-right font-mono font-semibold ${
                          p.points === 10 ? 'text-[#10e87e]' : p.points === 3 ? 'text-[#22d3ee]' : 'text-slate-400'
                        }`}>
                          {p.status === 'pending' ? '—' : `+${p.points}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </AppLayout>
  );
}
