import { generateBallCommentary, generateInningsSummaryData } from '../ai/gemini.ts';
import { env } from '../config/env.ts';
import { getDb } from '../db/index.ts';
import type { BallRecord, MatchRecord } from '../db/types.ts';
import { scoreOverPredictions } from '../services/predictionService.ts';
import { wsHub } from '../sockets/wsHub.ts';
import { computeInningsState, generateRealisticDelivery, legalBallsToOvers } from './engine.ts';
import { createSeedMatches } from './teams.ts';

class DemoSimulatorSingleton {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private paused = false;
  private inFlight = new Set<string>();
  private intervalMs = env.simulatorIntervalMs;
  private seqFloor = new Map<string, number>();

  async seedMatchesIfNeeded(): Promise<void> {
    const db = getDb();
    const seeds = createSeedMatches();
    for (const seed of seeds) {
      const existing = await db.findMatchById(seed.matchId);
      if (!existing) {
        await db.upsertMatch(seed);
      }
    }

    // Ensure demo match has a few initial deliveries on first boot so UI immediately looks alive
    const demoBalls = await db.getAllBalls('demo');
    if (demoBalls.length === 0) {
      for (let i = 0; i < 8; i++) {
        await this.generateNextBall('demo', { skipAi: true, skipBroadcast: true });
      }
      console.log('[simulator] Seeded 8 initial live balls for demo match');
    } else {
      this.seqFloor.set('demo', demoBalls[demoBalls.length - 1].seq);
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.paused = false;

    this.timer = setInterval(() => {
      if (this.paused) return;
      void this.generateNextBall('demo').catch((err) => {
        console.error('[simulator] Tick error:', err);
      });
    }, this.intervalMs);

    if (this.timer.unref) this.timer.unref();
    console.log(`[simulator] Singleton demo match simulator started (interval=${this.intervalMs}ms)`);
  }

  pause(): void {
    this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  setIntervalMs(ms: number): void {
    const clamped = Math.min(Math.max(1000, ms), 15_000);
    this.intervalMs = clamped;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.running) {
      this.timer = setInterval(() => {
        if (this.paused) return;
        void this.generateNextBall('demo').catch((err) => {
          console.error('[simulator] Tick error:', err);
        });
      }, this.intervalMs);
      if (this.timer.unref) this.timer.unref();
    }
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    console.log('[simulator] Demo simulator stopped cleanly');
  }

  getStatus() {
    return {
      running: this.running,
      paused: this.paused,
      intervalMs: this.intervalMs,
      matchId: 'demo',
    };
  }

  async resetMatch(matchId: string): Promise<MatchRecord | null> {
    const db = getDb();
    const match = await db.findMatchById(matchId);
    if (!match) return null;

    const lastSeq = Math.max(await db.getLastSeq(matchId), this.seqFloor.get(matchId) || 0);
    this.seqFloor.set(matchId, lastSeq);

    await db.clearMatchBalls(matchId);
    await db.clearMatchSummaries(matchId);

    const updated = await db.updateMatchState(matchId, {
      status: 'live',
      innings: 1,
      score: 0,
      wickets: 0,
      overs: 0,
      legalBalls: 0,
      target: null,
      firstInningsScore: null,
      firstInningsWickets: null,
      firstInningsOvers: null,
      resultText: null,
    });

    if (updated) {
      wsHub.broadcastEvent(matchId, {
        type: 'match_reset',
        matchId,
        match: updated,
        timestamp: new Date().toISOString(),
      });
    }
    return updated;
  }

  async generateNextBall(
    matchId: string,
    options: { skipAi?: boolean; skipBroadcast?: boolean; forceRestart?: boolean } = {}
  ): Promise<{ ball: BallRecord | null; match: MatchRecord | null; restarted?: boolean }> {
    if (this.inFlight.has(matchId)) {
      return { ball: null, match: await getDb().findMatchById(matchId) };
    }
    this.inFlight.add(matchId);

    try {
      const db = getDb();
      let match = await db.findMatchById(matchId);
      if (!match) return { ball: null, match: null };

      if (match.status === 'completed' || options.forceRestart) {
        if (matchId === 'demo' || options.forceRestart) {
          match = (await this.resetMatch(matchId)) || match;
          if (options.forceRestart) {
            return { ball: null, match, restarted: true };
          }
        } else {
          return { ball: null, match };
        }
      }

      if (match.status === 'upcoming') {
        match = (await db.updateMatchState(matchId, { status: 'live' })) || match;
      }

      const allBalls = await db.getAllBalls(matchId);
      const currentInnings = match.innings;
      const state = computeInningsState(match, allBalls, currentInnings);

      // Handle innings transition if current innings already completed
      if (state.completed) {
        const summary = await generateInningsSummaryData(match, allBalls, currentInnings);
        const savedSummary = await db.saveInningsSummary(summary);
        if (!options.skipBroadcast) {
          wsHub.broadcastEvent(matchId, {
            type: 'innings_summary',
            matchId,
            summary: savedSummary,
            timestamp: new Date().toISOString(),
          });
        }

        if (currentInnings === 1) {
          const target = state.score + 1;
          match =
            (await db.updateMatchState(matchId, {
              innings: 2,
              score: 0,
              wickets: 0,
              overs: 0,
              legalBalls: 0,
              target,
              firstInningsScore: state.score,
              firstInningsWickets: state.wickets,
              firstInningsOvers: state.overs,
            })) || match;
        } else {
          const won = match.target !== null && state.score >= match.target;
          const resultText = won
            ? `${match.teamB} won by ${10 - state.wickets} wickets`
            : state.score === (match.firstInningsScore ?? -1)
            ? 'Match tied!'
            : `${match.teamA} won by ${(match.firstInningsScore ?? 0) - state.score} runs`;
          match =
            (await db.updateMatchState(matchId, {
              status: 'completed',
              score: state.score,
              wickets: state.wickets,
              overs: state.overs,
              legalBalls: state.legalBalls,
              resultText,
            })) || match;
          if (!options.skipBroadcast) {
            wsHub.broadcastEvent(matchId, {
              type: 'match',
              matchId,
              match,
              timestamp: new Date().toISOString(),
            });
          }
          // Auto-restart demo match on next tick so demo runs forever
          return { ball: null, match };
        }
      }

      const activeState = computeInningsState(match, allBalls, match.innings);
      const delivery = generateRealisticDelivery(
        activeState.striker,
        activeState.bowler,
        match.innings,
        activeState.legalBalls,
        match.maxOvers
      );

      const lastDbSeq = await db.getLastSeq(matchId);
      const floor = this.seqFloor.get(matchId) || 0;
      const nextSeq = Math.max(lastDbSeq, floor) + 1;
      this.seqFloor.set(matchId, nextSeq);

      const overNumber = Math.floor(activeState.legalBalls / 6);
      const ballNumber = (activeState.legalBalls % 6) + (delivery.isLegal ? 1 : 0);

      // 1. PERSIST BALL FIRST before broadcasting
      const savedBall = await db.insertBall({
        matchId,
        seq: nextSeq,
        innings: match.innings,
        over: overNumber,
        ball: Math.max(1, ballNumber),
        runs: delivery.runs,
        batterRuns: delivery.batterRuns,
        extras: delivery.extras,
        extraType: delivery.extraType,
        isLegal: delivery.isLegal,
        wicket: delivery.wicket,
        wicketKind: delivery.wicketKind,
        dismissedBatsman: delivery.dismissedBatsman,
        batsman: activeState.striker,
        nonStriker: activeState.nonStriker,
        bowler: activeState.bowler,
        commentary: delivery.commentary,
        aiCommentary: false,
        timestamp: new Date().toISOString(),
      });

      const updatedBalls = [...allBalls, savedBall];
      const nextState = computeInningsState(match, updatedBalls, match.innings);

      // Check immediate match/innings completion after this delivery
      let nextStatus = match.status;
      let nextResult = match.resultText;
      if (match.innings === 2 && nextState.completed) {
        const won = match.target !== null && nextState.score >= match.target;
        nextStatus = 'completed';
        nextResult = won
          ? `${match.teamB} won by ${10 - nextState.wickets} wickets`
          : nextState.score === (match.firstInningsScore ?? -1)
          ? 'Match tied!'
          : `${match.teamA} won by ${(match.firstInningsScore ?? 0) - nextState.score} runs`;
      }

      match =
        (await db.updateMatchState(matchId, {
          status: nextStatus,
          score: nextState.score,
          wickets: nextState.wickets,
          overs: legalBallsToOvers(nextState.legalBalls),
          legalBalls: nextState.legalBalls,
          resultText: nextResult,
        })) || match;

      // 2. BROADCAST IMMEDIATELY — never wait for Gemini AI
      if (!options.skipBroadcast) {
        wsHub.broadcastBall(matchId, savedBall);
      }

      // 3. Score predictions when an over finishes (6th legal ball or innings ends)
      const overFinished =
        (delivery.isLegal && nextState.legalBalls % 6 === 0) || nextState.completed;
      if (overFinished) {
        await scoreOverPredictions(matchId, savedBall.innings, overNumber, updatedBalls);
      }

      // 4. Generate innings summary when innings ends (async non-blocking for live feel)
      if (nextState.completed) {
        void generateInningsSummaryData(match, updatedBalls, match.innings)
          .then(async (summaryData) => {
            const savedSummary = await db.saveInningsSummary(summaryData);
            if (!options.skipBroadcast) {
              wsHub.broadcastEvent(matchId, {
                type: 'innings_summary',
                matchId,
                summary: savedSummary,
                timestamp: new Date().toISOString(),
              });
            }
          })
          .catch(() => {
            // safe ignore
          });

        // Transition innings 1 -> 2 immediately on next tick or stay completed for demo cycle pause
        if (match.innings === 1) {
          match =
            (await db.updateMatchState(matchId, {
              innings: 2,
              score: 0,
              wickets: 0,
              overs: 0,
              legalBalls: 0,
              target: nextState.score + 1,
              firstInningsScore: nextState.score,
              firstInningsWickets: nextState.wickets,
              firstInningsOvers: nextState.overs,
            })) || match;
          if (!options.skipBroadcast) {
            wsHub.broadcastEvent(matchId, {
              type: 'innings_change',
              matchId,
              innings: 2,
              target: nextState.score + 1,
              timestamp: new Date().toISOString(),
            });
          }
        }
      }

      // 5. Enrich commentary asynchronously via Gemini (never blocks scoreboard)
      if (!options.skipAi) {
        void generateBallCommentary(savedBall, match)
          .then(async (aiLine) => {
            if (!aiLine) return;
            const enriched = await db.updateBallCommentary(matchId, savedBall.seq, aiLine, true);
            if (enriched && !options.skipBroadcast) {
              wsHub.broadcastEvent(matchId, {
                type: 'ball_commentary',
                matchId,
                seq: enriched.seq,
                commentary: enriched.commentary,
                aiCommentary: true,
                timestamp: new Date().toISOString(),
              });
            }
          })
          .catch(() => {
            // safe ignore
          });
      }

      return { ball: savedBall, match };
    } finally {
      this.inFlight.delete(matchId);
    }
  }
}

export const demoSimulator = new DemoSimulatorSingleton();
