import { getDb } from '../db/index.ts';
import type { BallRecord, InningsSummaryRecord, MatchRecord } from '../db/types.ts';
import {
  buildOverChartSeries,
  computeInningsState,
  type InningsState,
  type OverChartPoint,
} from '../simulator/engine.ts';

export interface MatchDetailResponse {
  match: MatchRecord;
  currentInnings: InningsState;
  innings1: InningsState;
  innings2: InningsState | null;
  requiredRuns: number | null;
  ballsRemaining: number;
  requiredRunRate: number | null;
  lastSeq: number;
  nextPredictableOver: { innings: number; over: number };
  overSeries: OverChartPoint[];
  recentBalls: BallRecord[];
  summaries: InningsSummaryRecord[];
  connectedViewers: number;
}

export async function getMatchDetail(matchId: string, connectedViewers = 0): Promise<MatchDetailResponse | null> {
  const db = getDb();
  const match = await db.findMatchById(matchId);
  if (!match) return null;

  const allBalls = await db.getAllBalls(matchId);
  const innings1 = computeInningsState(match, allBalls, 1);
  const innings2 = match.innings >= 2 ? computeInningsState(match, allBalls, 2) : null;
  const currentInnings = innings2 || innings1;

  const ballsRemaining = Math.max(0, match.maxOvers * 6 - currentInnings.legalBalls);
  const requiredRuns =
    currentInnings.innings === 2 && match.target !== null
      ? Math.max(0, match.target - currentInnings.score)
      : null;
  const requiredRunRate =
    requiredRuns !== null && ballsRemaining > 0
      ? Number(((requiredRuns * 6) / ballsRemaining).toFixed(2))
      : null;

  const lastSeq = allBalls.length > 0 ? allBalls[allBalls.length - 1].seq : 0;

  // Next open predictable over: if current over has no balls yet, allow predicting it; otherwise next over
  const currOverIdx = Math.floor(currentInnings.legalBalls / 6);
  const hasBallInCurrent = allBalls.some(
    (b) => b.innings === currentInnings.innings && b.over === currOverIdx
  );
  let predInnings = currentInnings.innings;
  let predOver = hasBallInCurrent ? currOverIdx + 1 : currOverIdx;
  if (predOver >= match.maxOvers) {
    if (currentInnings.innings === 1) {
      predInnings = 2;
      predOver = 0;
    } else {
      predOver = match.maxOvers - 1;
    }
  }

  const summaries = await db.getInningsSummaries(matchId);
  const overSeries = buildOverChartSeries(allBalls, match.maxOvers);

  return {
    match: {
      ...match,
      score: currentInnings.score,
      wickets: currentInnings.wickets,
      overs: currentInnings.overs,
      legalBalls: currentInnings.legalBalls,
    },
    currentInnings,
    innings1,
    innings2,
    requiredRuns,
    ballsRemaining,
    requiredRunRate,
    lastSeq,
    nextPredictableOver: { innings: predInnings, over: predOver },
    overSeries,
    recentBalls: allBalls.slice(-60).reverse(),
    summaries,
    connectedViewers,
  };
}
