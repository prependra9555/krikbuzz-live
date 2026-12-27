import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { AppLayout } from '../components/Layout';
import { TeamCrest } from '../components/TeamCrest';
import { LeaderboardTable } from '../components/LeaderboardTable';
import { CardRowSkeleton } from '../components/Skeletons';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import type { LeaderboardEntry, MatchSummary } from '../types/cricket';

export function DashboardPage() {
  const { user } = useAuth();
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myRank, setMyRank] = useState<LeaderboardEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'live' | 'upcoming' | 'completed'>('all');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [mRes, lRes] = await Promise.all([api.listMatches(), api.getGlobalLeaderboard()]);
        if (!active) return;
        setMatches(mRes.matches);
        setLeaderboard(lRes.leaderboard);
        setMyRank(lRes.currentUserRank);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const timer = setInterval(() => void load(), 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const filtered =
    filter === 'all' ? matches : matches.filter((m) => m.status === filter);

  const calcRrr = (m: MatchSummary) => {
    if (m.status !== 'live' || m.innings !== 2 || m.target === null) return null;
    const left = Math.max(0, m.maxOvers * 6 - m.legalBalls);
    if (left <= 0) return null;
    return (((m.target - m.score) * 6) / left).toFixed(2);
  };

  const calcCrr = (m: MatchSummary) => {
    if (m.legalBalls <= 0) return '0.00';
    return ((m.score * 6) / m.legalBalls).toFixed(2);
  };

  return (
    <AppLayout
      title="Match Dashboard"
      rightSlot={
        <Link
          to="/match/demo"
          className="rounded-lg bg-[#10e87e] px-3.5 py-1.5 text-xs font-semibold text-[#04130b] hover:bg-[#22f08c] transition-colors whitespace-nowrap shrink-0"
        >
          Open Live Match
        </Link>
      }
    >
      <div className="space-y-6">
        {/* Top Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-4">
            <p className="text-xs text-slate-400">Live Matches</p>
            <p className="font-display text-4xl font-bold text-[#10e87e] mt-1 tabular-nums">
              {matches.filter((m) => m.status === 'live').length}
            </p>
          </div>
          <div className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-4">
            <p className="text-xs text-slate-400">Upcoming Fixtures</p>
            <p className="font-display text-4xl font-bold text-white mt-1 tabular-nums">
              {matches.filter((m) => m.status === 'upcoming').length}
            </p>
          </div>
          <div className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-4">
            <p className="text-xs text-slate-400">Completed Results</p>
            <p className="font-display text-4xl font-bold text-slate-200 mt-1 tabular-nums">
              {matches.filter((m) => m.status === 'completed').length}
            </p>
          </div>
          <div className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-4">
            <p className="text-xs text-slate-400">Your Global Rank</p>
            <p className="font-display text-4xl font-bold text-[#22d3ee] mt-1 tabular-nums">
              {user ? (myRank ? `#${myRank.rank}` : 'Unranked') : '—'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Matches List */}
          <div className="lg:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-white">Matches & Fixtures</h2>
              <div className="flex items-center gap-1 rounded-lg bg-[#0c1422] p-1 border border-[#1e2d45]">
                {(['all', 'live', 'upcoming', 'completed'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setFilter(tab)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                      filter === tab ? 'bg-[#10e87e] text-[#04130b]' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <CardRowSkeleton rows={4} />
            ) : filtered.length === 0 ? (
              <div className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-10 text-center text-sm text-slate-400">
                No matches found in this category.
              </div>
            ) : (
              <div className="space-y-4">
                {filtered.map((m) => {
                  const rrr = calcRrr(m);
                  return (
                    <Link
                      key={m.matchId}
                      to={`/match/${m.matchId}`}
                      className="block rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-5 hover:border-[#10e87e]/50 transition-colors"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 mb-4">
                        <span>{m.series} · {m.venue}</span>
                        <span
                          className={
                            m.status === 'live'
                              ? 'text-[#10e87e] font-semibold'
                              : m.status === 'completed'
                              ? 'text-slate-300'
                              : 'text-[#22d3ee]'
                          }
                        >
                          {m.status === 'live' ? `Live · Innings ${m.innings}` : m.status === 'completed' ? 'Completed' : 'Upcoming'}
                        </span>
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <TeamCrest short={m.teamAShort} color={m.teamAColor} size={36} />
                            <span className="truncate font-semibold text-white">{m.teamA}</span>
                          </div>
                          <span className="font-mono text-base font-bold text-white tabular-nums">
                            {m.status === 'upcoming'
                              ? '—'
                              : m.innings === 1
                              ? `${m.score}/${m.wickets} (${m.overs.toFixed(1)})`
                              : `${m.firstInningsScore ?? 0}/${m.firstInningsWickets ?? 0} (${(m.firstInningsOvers ?? m.maxOvers).toFixed(1)})`}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <TeamCrest short={m.teamBShort} color={m.teamBColor} size={36} />
                            <span className="truncate font-semibold text-white">{m.teamB}</span>
                          </div>
                          <span className="font-mono text-base font-bold text-slate-200 tabular-nums">
                            {m.status === 'upcoming'
                              ? '—'
                              : m.innings === 2
                              ? `${m.score}/${m.wickets} (${m.overs.toFixed(1)})`
                              : 'Yet to bat'}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-[#162338] flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-slate-300 tabular-nums">
                          {m.status === 'completed'
                            ? m.resultText || 'Match completed'
                            : m.status === 'live'
                            ? `CRR ${calcCrr(m)}${rrr ? ` · RRR ${rrr}` : ''}${m.target ? ` · Target ${m.target}` : ''}`
                            : `Starts ${new Date(m.startTime).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#10e87e] font-medium">
                          Match Centre <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Rail Leaderboard */}
          <div className="lg:col-span-4">
            <LeaderboardTable
              entries={leaderboard.slice(0, 12)}
              currentUserId={user?.id}
              compact
            />
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
