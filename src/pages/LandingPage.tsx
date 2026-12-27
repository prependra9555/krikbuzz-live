import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { api } from '../services/api';
import type { MatchSummary } from '../types/cricket';
import { TeamCrest } from '../components/TeamCrest';
import { useAuth } from '../contexts/AuthContext';

const HERO_IMG = '/src/assets/images/stadium_hero_night_1798371453417.jpg';
const BALL_IMG = '/src/assets/images/cricket_ball_lights_1798371454054.jpg';
const TROPHY_IMG = '/src/assets/images/trophy_cricket_dark_1798371453481.jpg';

export function LandingPage() {
  const { user } = useAuth();
  const [matches, setMatches] = useState<MatchSummary[]>([]);

  useEffect(() => {
    let active = true;
    api
      .listMatches()
      .then((res) => {
        if (active) setMatches(res.matches);
      })
      .catch(() => {
        // graceful quiet handling on landing preview
      });
    return () => {
      active = false;
    };
  }, []);

  const demoMatch = matches.find((m) => m.matchId === 'demo') || matches[0];
  const liveMatches = matches.filter((m) => m.status === 'live');
  const upcomingMatches = matches.filter((m) => m.status === 'upcoming');

  return (
    <div className="min-h-screen bg-[#060b14] text-[#f1f5f9]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#1a2840] bg-[#060b14]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 lg:px-8">
          <Link
            to="/"
            className="font-display text-2xl font-bold tracking-wider text-white whitespace-nowrap shrink-0"
          >
            KRIKBUZZ <span className="text-[#10e87e]">LIVE</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <a href="#matches" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Matches
            </a>
            <a href="#features" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Features
            </a>
            <a href="#why" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Why Krikbuzz
            </a>
            <Link
              to={user ? '/dashboard' : '/login'}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Dashboard' : 'Sign In'}
            </Link>
          </nav>

          <div className="shrink-0">
            <Link
              to="/match/demo"
              className="inline-flex items-center gap-2 rounded-lg bg-[#10e87e] px-4 py-2 text-xs font-semibold text-[#04130b] hover:bg-[#22f08c] transition-colors whitespace-nowrap shrink-0"
            >
              Live Centre
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#1a2840]">
        <div className="absolute inset-0 bg-[#081224]">
          <img
            src={HERO_IMG}
            alt="Packed Indian cricket stadium at night under floodlights"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-38"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060b14] via-[#060b14]/75 to-[#060b14]/55" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 py-16 lg:px-8 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <p className="text-sm font-medium text-[#10e87e]">
                Real-Time Cricket Match Centre
              </p>
              <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-bold leading-[0.98] text-white max-w-2xl">
                Every delivery, prediction, and insight as it happens.
              </h1>
              <p className="text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
                Built for Indian cricket fans who want zero-lag ball-by-ball commentary, over run predictions, live leaderboards, moderated fan rooms, and database-grounded match answers.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  to="/match/demo"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#10e87e] px-6 py-3 text-sm font-semibold text-[#04130b] hover:bg-[#22f08c] transition-colors"
                >
                  Watch Live Match
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to={user ? '/dashboard' : '/signup'}
                  className="inline-flex items-center rounded-xl border border-[#2c4060] bg-[#0c1422]/80 px-6 py-3 text-sm font-semibold text-white hover:border-slate-400 transition-colors"
                >
                  {user ? 'Open Dashboard' : 'Create Free Account'}
                </Link>
              </div>
            </div>

            {/* Live Match Preview Card */}
            <div className="lg:col-span-5 flex items-center">
              <div className="w-full rounded-2xl border border-[#243752] bg-[#0c1422]/92 p-6 backdrop-blur-md space-y-5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{demoMatch ? demoMatch.series : 'Live Demonstration Match'}</span>
                  <span className="font-semibold text-[#10e87e]">Live</span>
                </div>

                {demoMatch ? (
                  <>
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <TeamCrest short={demoMatch.teamAShort} color={demoMatch.teamAColor} size={42} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-white">{demoMatch.teamA}</p>
                            <p className="text-xs text-slate-400">
                              {demoMatch.innings === 1 ? 'Batting now' : 'First innings'}
                            </p>
                          </div>
                        </div>
                        <p className="font-display text-4xl font-bold text-white tabular-nums">
                          {demoMatch.innings === 1
                            ? `${demoMatch.score}/${demoMatch.wickets}`
                            : `${demoMatch.firstInningsScore ?? 0}/${demoMatch.firstInningsWickets ?? 0}`}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <TeamCrest short={demoMatch.teamBShort} color={demoMatch.teamBColor} size={42} />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-white">{demoMatch.teamB}</p>
                            <p className="text-xs text-slate-400">
                              {demoMatch.innings === 2 ? 'Chasing target' : 'Yet to bat'}
                            </p>
                          </div>
                        </div>
                        <p className="font-display text-4xl font-bold text-slate-300 tabular-nums">
                          {demoMatch.innings === 2 ? `${demoMatch.score}/${demoMatch.wickets}` : '—'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-[#1e2d45] text-xs text-slate-300 tabular-nums">
                      <span>Overs {demoMatch.overs.toFixed(1)} / {demoMatch.maxOvers}</span>
                      <span>{demoMatch.venue}</span>
                    </div>

                    <Link
                      to={`/match/${demoMatch.matchId}`}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#10e87e]/50 bg-[#10e87e]/10 py-2.5 text-sm font-semibold text-[#10e87e] hover:bg-[#10e87e]/20 transition-colors"
                    >
                      Enter Match Centre
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </>
                ) : (
                  <div className="py-10 text-center text-sm text-slate-400">
                    Loading live match feed…
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live & Upcoming Matches */}
      <section id="matches" className="mx-auto max-w-7xl px-4 py-16 lg:px-8 space-y-10">
        <div className="flex items-end justify-between gap-4 border-b border-[#1a2840] pb-4">
          <div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">Live & Upcoming Fixtures</h2>
            <p className="text-sm text-slate-400 mt-1">Follow continuous T20 action with sequence-verified replay.</p>
          </div>
          <Link to="/dashboard" className="text-sm font-medium text-[#22d3ee] hover:underline whitespace-nowrap shrink-0">
            View all matches
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[...liveMatches, ...upcomingMatches].slice(0, 6).map((m) => (
            <Link
              key={m.matchId}
              to={`/match/${m.matchId}`}
              className="group rounded-2xl border border-[#1e2d45] bg-[#0c1422] p-5 hover:border-[#10e87e]/50 transition-colors flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="truncate">{m.format} · {m.venue.split(',')[1]?.trim() || m.venue}</span>
                  <span className={m.status === 'live' ? 'text-[#10e87e] font-semibold' : 'text-slate-400'}>
                    {m.status === 'live' ? 'Live' : 'Upcoming'}
                  </span>
                </div>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TeamCrest short={m.teamAShort} color={m.teamAColor} size={30} />
                      <span className="truncate text-sm font-semibold text-white">{m.teamA}</span>
                    </div>
                    <span className="font-mono text-sm font-semibold text-white tabular-nums">
                      {m.status === 'live'
                        ? m.innings === 1
                          ? `${m.score}/${m.wickets}`
                          : `${m.firstInningsScore ?? 0}/${m.firstInningsWickets ?? 0}`
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <TeamCrest short={m.teamBShort} color={m.teamBColor} size={30} />
                      <span className="truncate text-sm font-semibold text-white">{m.teamB}</span>
                    </div>
                    <span className="font-mono text-sm font-semibold text-slate-300 tabular-nums">
                      {m.status === 'live' && m.innings === 2 ? `${m.score}/${m.wickets}` : '—'}
                    </span>
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-400 border-t border-[#162338] pt-3">
                {m.status === 'live'
                  ? `Overs ${m.overs.toFixed(1)} · Innings ${m.innings}`
                  : new Date(m.startTime).toLocaleString([], {
                      weekday: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured AI & Engagement Showcase */}
      <section id="features" className="border-y border-[#1a2840] bg-[#080f1b]">
        <div className="mx-auto max-w-7xl px-4 py-16 lg:px-8 space-y-10">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
              Built for fast, accurate matchdays
            </h2>
            <p className="text-sm text-slate-400 mt-2">
              Real WebSocket ball delivery, strict prediction locking, moderated rooms, and grounded AI commentary work together without ever slowing down the scoreboard.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            <article className="overflow-hidden rounded-2xl border border-[#1e2d45] bg-[#0c1422] flex flex-col">
              <div className="h-56 overflow-hidden bg-[#101c30]">
                <img
                  src={BALL_IMG}
                  alt="Red leather cricket ball resting on illuminated stadium turf"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2 flex-1">
                <h3 className="text-lg font-semibold text-white">Grounded Ask the Match & AI Commentary</h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Every delivery is persisted with a monotonic sequence number and broadcast immediately. Gemini commentary enriches balls asynchronously, while Ask the Match pulls exact statistics from the database and refuses to invent missing data.
                </p>
              </div>
            </article>

            <article className="overflow-hidden rounded-2xl border border-[#1e2d45] bg-[#0c1422] flex flex-col">
              <div className="h-56 overflow-hidden bg-[#101c30]">
                <img
                  src={TROPHY_IMG}
                  alt="Silver and electric-green championship cricket trophy on dark plinth"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-6 space-y-2 flex-1">
                <h3 className="text-lg font-semibold text-white">Over Predictions & Live Leaderboards</h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Pick 0–5, 6–10, or 11+ runs before the over starts. Picks lock automatically on the first delivery, score 10 points for an exact match and 3 for an adjacent range, and refresh standings the moment the over ends.
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Why Krikbuzz Live */}
      <section id="why" className="mx-auto max-w-7xl px-4 py-16 lg:px-8">
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-white mb-8">Why Krikbuzz Live</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 border-t border-[#1a2840] pt-8">
          <div className="space-y-2">
            <p className="font-mono text-xs text-[#10e87e]">01. Missed-ball recovery</p>
            <h3 className="text-lg font-semibold text-white">Reconnect without losing a ball</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Sequence-tracked WebSocket replay sends every delivery missed during a drop in exact order before live events resume, eliminating gaps and duplicates.
            </p>
          </div>
          <div className="space-y-2">
            <p className="font-mono text-xs text-[#22d3ee]">02. Fair play rooms</p>
            <h3 className="text-lg font-semibold text-white">Moderated fan chat & strict locks</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Server-side rate limiting (5 messages per 10 seconds), automated moderation rejecting abusive posts with HTTP 422, and database-enforced single predictions per over.
            </p>
          </div>
          <div className="space-y-2">
            <p className="font-mono text-xs text-[#10e87e]">03. Reliable scoring</p>
            <h3 className="text-lg font-semibold text-white">Persistent MongoDB-ready backend</h3>
            <p className="text-sm text-slate-400 leading-relaxed">
              Full Mongoose schema support for MongoDB production deployments, paired with an ACID disk-backed SQLite engine for instant local runs.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#1a2840] bg-[#080f1b]">
        <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p className="font-display text-lg font-bold tracking-wider text-white">
            KRIKBUZZ <span className="text-[#10e87e]">LIVE</span>
          </p>
          <div className="flex items-center gap-6">
            <Link to="/match/demo" className="hover:text-white transition-colors">Live Match</Link>
            <Link to="/dashboard" className="hover:text-white transition-colors">Dashboard</Link>
            <Link to="/signup" className="hover:text-white transition-colors">Sign Up</Link>
            <Link to="/admin" className="hover:text-white transition-colors">Admin</Link>
          </div>
          <p>© {new Date().getFullYear()} Krikbuzz Live</p>
        </div>
      </footer>
    </div>
  );
}
