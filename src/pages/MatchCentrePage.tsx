import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { AppLayout } from '../components/Layout';
import { TeamCrest } from '../components/TeamCrest';
import { BallBadge, getBallDescriptor } from '../components/BallBadge';
import { MatchCharts } from '../components/MatchCharts';
import { PredictionPanel } from '../components/PredictionPanel';
import { LeaderboardTable } from '../components/LeaderboardTable';
import { FanChatPanel } from '../components/FanChatPanel';
import { AskMatchPanel } from '../components/AskMatchPanel';
import { InningsSummaryCard } from '../components/InningsSummaryCard';
import { MatchCentreSkeleton } from '../components/Skeletons';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useMatchSocket } from '../hooks/useMatchSocket';
import { api, ApiError } from '../services/api';
import type {
  BallEvent,
  ChatMessage,
  InningsSummary,
  LeaderboardEntry,
  MatchDetail,
  PredictionRecord,
} from '../types/cricket';

export function MatchCentrePage() {
  const { id = 'demo' } = useParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();

  const [detail, setDetail] = useState<MatchDetail | null>(null);
  const [balls, setBalls] = useState<BallEvent[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [matchLeaderboard, setMatchLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [globalLeaderboard, setGlobalLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [lbScope, setLbScope] = useState<'match' | 'global'>('match');
  const [myPredictions, setMyPredictions] = useState<PredictionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'live' | 'predict' | 'chat' | 'ask' | 'leaders'>('live');
  const [scorecardInnings, setScorecardInnings] = useState<1 | 2>(1);

  const loadAll = useCallback(async () => {
    try {
      const [mRes, cRes, mlRes, glRes] = await Promise.all([
        api.getMatch(id),
        api.getChatHistory(id, 80),
        api.getMatchLeaderboard(id),
        api.getGlobalLeaderboard(),
      ]);
      setDetail(mRes);
      setBalls(mRes.recentBalls);
      setScorecardInnings(mRes.match.innings === 2 ? 2 : 1);
      setChatMessages(cRes.messages);
      setMatchLeaderboard(mlRes.leaderboard);
      setGlobalLeaderboard(glRes.leaderboard);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load match.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  const loadMyPredictions = useCallback(async () => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    try {
      const res = await api.getMyPredictions(id);
      setMyPredictions(res.predictions);
    } catch {
      // ignore quietly
    }
  }, [id, user]);

  useEffect(() => {
    setLoading(true);
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    void loadMyPredictions();
  }, [loadMyPredictions]);

  const handleLiveBall = useCallback(
    (ball: BallEvent) => {
      setBalls((prev) => {
        if (prev.some((b) => b.seq === ball.seq)) return prev;
        return [ball, ...prev].slice(0, 80);
      });
      // Immediately refresh authoritative aggregated state so scoreboard, batsmen, bowlers, FoW & charts stay exact
      void api
        .getMatch(id)
        .then((fresh) => {
          setDetail(fresh);
          setScorecardInnings(fresh.match.innings === 2 ? 2 : 1);
        })
        .catch(() => {
          // ignore transient refresh failure
        });
    },
    [id]
  );

  const handleCommentaryUpdate = useCallback((seq: number, commentary: string) => {
    setBalls((prev) =>
      prev.map((b) => (b.seq === seq ? { ...b, commentary, aiCommentary: true } : b))
    );
  }, []);

  const handleChatEvent = useCallback((msg: ChatMessage) => {
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev, msg].slice(-120);
    });
  }, []);

  const handleLeaderboardEvent = useCallback(
    (leaderboard: LeaderboardEntry[], innings: number, over: number, actualRuns: number) => {
      setMatchLeaderboard(leaderboard);
      void api.getGlobalLeaderboard().then((r) => setGlobalLeaderboard(r.leaderboard)).catch(() => {});
      void loadMyPredictions();
      toast.push(`Over ${over + 1} (Inn ${innings}) finished with ${actualRuns} runs. Predictions scored!`, 'info');
    },
    [loadMyPredictions, toast]
  );

  const handleSummaryEvent = useCallback((summary: InningsSummary) => {
    setDetail((prev) => {
      if (!prev) return prev;
      const others = prev.summaries.filter((s) => s.innings !== summary.innings);
      return { ...prev, summaries: [...others, summary].sort((a, b) => a.innings - b.innings) };
    });
  }, []);

  const { status: wsStatus } = useMatchSocket({
    matchId: id,
    initialSeq: detail?.lastSeq ?? 0,
    enabled: !loading && !error,
    onBall: handleLiveBall,
    onBallCommentary: handleCommentaryUpdate,
    onChat: handleChatEvent,
    onLeaderboard: handleLeaderboardEvent,
    onInningsSummary: handleSummaryEvent,
    onRefreshRequired: () => void loadAll(),
  });

  const activeLeaderboard = lbScope === 'match' ? matchLeaderboard : globalLeaderboard;
  const displayedInnings =
    detail && scorecardInnings === 2 && detail.innings2 ? detail.innings2 : detail?.innings1;

  const wsBadgeText =
    wsStatus === 'connected'
      ? 'Live Feed'
      : wsStatus === 'reconnecting'
      ? 'Reconnecting'
      : wsStatus === 'connecting'
      ? 'Connecting'
      : 'Offline';

  return (
    <AppLayout
      title={detail ? detail.match.title : 'Live Match Centre'}
      rightSlot={
        <div className="flex items-center gap-2 text-xs font-medium whitespace-nowrap shrink-0">
          <span
            className={`h-2 w-2 rounded-full ${
              wsStatus === 'connected'
                ? 'bg-[#10e87e] animate-pulse'
                : wsStatus === 'reconnecting'
                ? 'bg-amber-400'
                : 'bg-slate-500'
            }`}
            aria-hidden="true"
          />
          <span className={wsStatus === 'connected' ? 'text-[#10e87e]' : 'text-slate-300'}>
            {wsBadgeText}
          </span>
        </div>
      }
    >
      {loading ? (
        <MatchCentreSkeleton />
      ) : error || !detail ? (
        <div className="rounded-2xl border border-rose-500/40 bg-[#0c1422] p-10 text-center space-y-4">
          <h2 className="text-lg font-semibold text-white">{error || 'Match not found'}</h2>
          <Link
            to="/dashboard"
            className="inline-flex rounded-lg bg-[#10e87e] px-4 py-2 text-xs font-semibold text-[#04130b]"
          >
            Back to Dashboard
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Broadcast Scoreboard Header */}
          <section className="rounded-2xl border border-[#243752] bg-gradient-to-br from-[#0e192b] to-[#0a1220] p-5 lg:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 mb-4">
              <span>{detail.match.series} · {detail.match.venue}</span>
              <span className="font-medium text-slate-300">
                {detail.match.status === 'live'
                  ? `Innings ${detail.match.innings} of 2`
                  : detail.match.status === 'completed'
                  ? 'Completed'
                  : 'Upcoming'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              {/* Team A & B Scores */}
              <div className="md:col-span-7 flex flex-col sm:flex-row sm:items-center gap-5 sm:gap-8">
                <div className="flex items-center gap-3.5 min-w-0">
                  <TeamCrest short={detail.match.teamAShort} color={detail.match.teamAColor} size={48} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-300 truncate">{detail.match.teamA}</p>
                    <p className="font-display text-4xl lg:text-5xl font-bold text-white leading-none tabular-nums mt-0.5">
                      {detail.innings1.score}/{detail.innings1.wickets}
                      <span className="font-mono text-sm font-normal text-slate-400 ml-2">
                        ({detail.innings1.overs.toFixed(1)})
                      </span>
                    </p>
                  </div>
                </div>

                <span className="hidden sm:inline text-xs font-mono text-slate-500">VS</span>

                <div className="flex items-center gap-3.5 min-w-0">
                  <TeamCrest short={detail.match.teamBShort} color={detail.match.teamBColor} size={48} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-300 truncate">{detail.match.teamB}</p>
                    {detail.innings2 ? (
                      <p className="font-display text-4xl lg:text-5xl font-bold text-[#22d3ee] leading-none tabular-nums mt-0.5">
                        {detail.innings2.score}/{detail.innings2.wickets}
                        <span className="font-mono text-sm font-normal text-slate-400 ml-2">
                          ({detail.innings2.overs.toFixed(1)})
                        </span>
                      </p>
                    ) : (
                      <p className="font-display text-2xl font-semibold text-slate-400 mt-1">
                        {detail.match.status === 'upcoming' ? 'Starts soon' : 'Yet to bat'}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Rate & Chase Strip */}
              <div className="md:col-span-5 grid grid-cols-3 gap-3 border-t md:border-t-0 md:border-l border-[#1e2d45] pt-4 md:pt-0 md:pl-6 tabular-nums">
                <div>
                  <p className="text-[11px] text-slate-400">CRR</p>
                  <p className="font-mono text-lg font-bold text-white">
                    {detail.currentInnings.runRate.toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">
                    {detail.requiredRunRate !== null ? 'RRR' : 'Partnership'}
                  </p>
                  <p className="font-mono text-lg font-bold text-[#10e87e]">
                    {detail.requiredRunRate !== null
                      ? detail.requiredRunRate.toFixed(2)
                      : `${detail.currentInnings.partnership.runs}(${detail.currentInnings.partnership.balls})`}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-400">
                    {detail.match.target !== null ? 'Target' : 'Overs'}
                  </p>
                  <p className="font-mono text-lg font-bold text-[#22d3ee]">
                    {detail.match.target !== null
                      ? detail.match.target
                      : `${detail.currentInnings.overs.toFixed(1)}/${detail.match.maxOvers}`}
                  </p>
                </div>
              </div>
            </div>

            {/* Chase or Toss Line + Last 6 Deliveries */}
            <div className="mt-5 pt-4 border-t border-[#1e2d45] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <p className="text-xs sm:text-sm text-slate-200">
                {detail.match.resultText
                  ? detail.match.resultText
                  : detail.requiredRuns !== null
                  ? `${detail.currentInnings.battingTeam} need ${detail.requiredRuns} runs in ${detail.ballsRemaining} balls to win`
                  : detail.match.tossText}
              </p>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
                <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0 mr-1">
                  Last 6
                </span>
                {detail.currentInnings.lastSixBalls.length === 0 ? (
                  <span className="text-xs text-slate-500">No balls bowled yet</span>
                ) : (
                  detail.currentInnings.lastSixBalls.map((b) => (
                    <BallBadge key={b.seq} ball={b} size="sm" />
                  ))
                )}
              </div>
            </div>
          </section>

          {/* Mobile Section Tabs */}
          <div className="flex lg:hidden items-center gap-1 overflow-x-auto rounded-xl bg-[#0c1422] p-1 border border-[#1e2d45]">
            {([
              ['live', 'Live'],
              ['predict', 'Predict'],
              ['chat', 'Chat'],
              ['ask', 'Ask AI'],
              ['leaders', 'Leaders'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setMobileTab(key)}
                className={`flex-1 px-3 py-2 text-xs font-medium rounded-lg whitespace-nowrap transition-colors min-h-[40px] ${
                  mobileTab === key ? 'bg-[#10e87e] text-[#04130b]' : 'text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Main Broadcast Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Primary Column */}
            <div className={`lg:col-span-8 space-y-6 ${mobileTab !== 'live' ? 'hidden lg:block' : ''}`}>
              {/* Batsmen & Bowler Card */}
              <section className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-white">Scorecard</h2>
                  {detail.innings2 && (
                    <div className="flex items-center gap-1 rounded-lg bg-[#080f1b] p-1 border border-[#1b2940]">
                      <button
                        onClick={() => setScorecardInnings(1)}
                        className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                          scorecardInnings === 1 ? 'bg-[#10e87e] text-[#04130b]' : 'text-slate-300'
                        }`}
                      >
                        {detail.match.teamAShort}
                      </button>
                      <button
                        onClick={() => setScorecardInnings(2)}
                        className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                          scorecardInnings === 2 ? 'bg-[#10e87e] text-[#04130b]' : 'text-slate-300'
                        }`}
                      >
                        {detail.match.teamBShort}
                      </button>
                    </div>
                  )}
                </div>

                {displayedInnings && (
                  <div className="space-y-5">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm tabular-nums">
                        <thead>
                          <tr className="border-b border-[#1e2d45] text-[11px] font-medium text-slate-400">
                            <th className="py-2 pr-3">Batter</th>
                            <th className="py-2 px-2 text-right">R</th>
                            <th className="py-2 px-2 text-right">B</th>
                            <th className="py-2 px-2 text-right">4s</th>
                            <th className="py-2 px-2 text-right">6s</th>
                            <th className="py-2 pl-2 text-right">SR</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#142033]">
                          {displayedInnings.batters.map((bat) => (
                            <tr
                              key={bat.name}
                              className={!bat.isOut ? 'bg-[#10e87e]/6' : 'text-slate-400'}
                            >
                              <td className="py-2.5 pr-3">
                                <p className={`font-medium ${!bat.isOut ? 'text-white' : 'text-slate-300'}`}>
                                  {bat.name}
                                  {bat.onStrike ? <span className="text-[#10e87e] ml-1">*</span> : null}
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  {bat.isOut ? bat.dismissal : 'not out'}
                                </p>
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono font-semibold text-white">{bat.runs}</td>
                              <td className="py-2.5 px-2 text-right font-mono">{bat.balls}</td>
                              <td className="py-2.5 px-2 text-right font-mono">{bat.fours}</td>
                              <td className="py-2.5 px-2 text-right font-mono">{bat.sixes}</td>
                              <td className="py-2.5 pl-2 text-right font-mono">{bat.strikeRate.toFixed(1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="overflow-x-auto pt-2 border-t border-[#1a2840]">
                      <table className="w-full text-left border-collapse text-sm tabular-nums">
                        <thead>
                          <tr className="border-b border-[#1e2d45] text-[11px] font-medium text-slate-400">
                            <th className="py-2 pr-3">Bowler</th>
                            <th className="py-2 px-2 text-right">O</th>
                            <th className="py-2 px-2 text-right">R</th>
                            <th className="py-2 px-2 text-right">W</th>
                            <th className="py-2 pl-2 text-right">Econ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#142033]">
                          {displayedInnings.bowlers.map((bowl) => (
                            <tr key={bowl.name} className={bowl.isCurrent ? 'bg-[#22d3ee]/6' : ''}>
                              <td className="py-2.5 pr-3 font-medium text-white">
                                {bowl.name}
                                {bowl.isCurrent ? <span className="text-[#22d3ee] ml-1.5 text-xs">· bowling</span> : null}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono">{bowl.overs.toFixed(1)}</td>
                              <td className="py-2.5 px-2 text-right font-mono">{bowl.runsConceded}</td>
                              <td className="py-2.5 px-2 text-right font-mono font-semibold text-[#10e87e]">{bowl.wickets}</td>
                              <td className="py-2.5 pl-2 text-right font-mono">{bowl.economy.toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {displayedInnings.fallOfWickets.length > 0 && (
                      <div className="pt-3 border-t border-[#1a2840]">
                        <h3 className="text-xs font-medium text-slate-400 mb-2">Fall of Wickets</h3>
                        <p className="text-xs text-slate-300 leading-relaxed tabular-nums">
                          {displayedInnings.fallOfWickets
                            .map((f) => `${f.score}-${f.wicketNumber} (${f.batsman}, ${f.overs.toFixed(1)} ov)`)
                            .join('  ·  ')}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Innings Summaries */}
              {detail.summaries.map((sum) => (
                <InningsSummaryCard key={sum.innings} summary={sum} />
              ))}

              {/* Ball-by-Ball Commentary */}
              <section className="rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-white">Ball-by-Ball Commentary</h2>
                    <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                      Sequence-ordered live deliveries · {balls.length} shown
                    </p>
                  </div>
                </div>

                {balls.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-400">
                    Waiting for the first delivery of this match.
                  </div>
                ) : (
                  <div className="divide-y divide-[#142033] max-h-[540px] overflow-y-auto pr-1">
                    {balls.map((b) => {
                      const desc = getBallDescriptor(b);
                      return (
                        <article key={b.seq} className="flex items-start gap-3.5 py-3.5 animate-ball-in">
                          <div className="flex flex-col items-center gap-1 w-12 shrink-0">
                            <span className="font-mono text-xs text-slate-400 tabular-nums">
                              {b.over}.{b.ball}
                            </span>
                            <BallBadge ball={b} size="sm" />
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                              <span className="font-medium text-white">{b.bowler} to {b.batsman}</span>
                              <span>·</span>
                              <span>{desc.kind}</span>
                              <span>·</span>
                              <span>Inn {b.innings}</span>
                              {b.aiCommentary && (
                                <>
                                  <span>·</span>
                                  <span className="text-[#22d3ee]">AI commentary</span>
                                </>
                              )}
                            </div>
                            <p className="text-sm text-slate-200 leading-relaxed">{b.commentary}</p>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Charts */}
              <MatchCharts
                data={detail.overSeries}
                teamAShort={detail.match.teamAShort}
                teamBShort={detail.match.teamBShort}
              />
            </div>

            {/* Right Engagement Rail */}
            <div className="lg:col-span-4 space-y-6">
              <div className={mobileTab !== 'predict' ? 'hidden lg:block' : ''}>
                <PredictionPanel
                  matchId={id}
                  targetInnings={detail.nextPredictableOver.innings}
                  targetOver={detail.nextPredictableOver.over}
                  currentInnings={detail.match.innings}
                  currentOverBallsCount={detail.currentInnings.legalBalls}
                  myPredictions={myPredictions}
                  onSubmitted={() => void loadMyPredictions()}
                />
              </div>

              <div className={mobileTab !== 'ask' ? 'hidden lg:block' : ''}>
                <AskMatchPanel matchId={id} />
              </div>

              <div className={mobileTab !== 'chat' ? 'hidden lg:block' : ''}>
                <FanChatPanel
                  matchId={id}
                  messages={chatMessages}
                  onMessageAccepted={handleChatEvent}
                />
              </div>

              <div className={mobileTab !== 'leaders' ? 'hidden lg:block' : ''}>
                <LeaderboardTable
                  entries={activeLeaderboard}
                  currentUserId={user?.id}
                  scope={lbScope}
                  onScopeChange={setLbScope}
                  compact
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
