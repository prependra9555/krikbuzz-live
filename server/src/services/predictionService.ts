import { getDb } from '../db/index.ts';
import type { BallRecord, PredictionBucket } from '../db/types.ts';
import { wsHub } from '../sockets/wsHub.ts';

const BUCKET_ORDER: PredictionBucket[] = ['0-5', '6-10', '11+'];

export function bucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function calculatePredictionPoints(predicted: PredictionBucket, actualRuns: number): number {
  const actualBucket = bucketForRuns(actualRuns);
  const diff = Math.abs(BUCKET_ORDER.indexOf(predicted) - BUCKET_ORDER.indexOf(actualBucket));
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

export function isOverLocked(
  currentInnings: number,
  allBalls: BallRecord[],
  targetInnings: number,
  targetOver: number
): { locked: boolean; reason: string | null } {
  if (targetInnings < currentInnings) {
    return { locked: true, reason: `Innings ${targetInnings} has already concluded.` };
  }
  if (targetInnings > currentInnings) {
    return { locked: false, reason: null };
  }
  const hasBallsInOver = allBalls.some((b) => b.innings === targetInnings && b.over === targetOver);
  if (hasBallsInOver) {
    return { locked: true, reason: `Over ${targetOver + 1} has already started and predictions are locked.` };
  }
  const hasBallsInLaterOver = allBalls.some((b) => b.innings === targetInnings && b.over > targetOver);
  if (hasBallsInLaterOver) {
    return { locked: true, reason: `Over ${targetOver + 1} has already finished.` };
  }
  return { locked: false, reason: null };
}

export async function scoreOverPredictions(
  matchId: string,
  innings: number,
  over: number,
  allBalls: BallRecord[]
): Promise<{ scoredCount: number; actualRuns: number }> {
  const db = getDb();
  const pending = await db.getPendingPredictionsForOver(matchId, innings, over);
  const overBalls = allBalls.filter((b) => b.innings === innings && b.over === over);
  const actualRuns = overBalls.reduce((sum, b) => sum + b.runs, 0);

  if (pending.length === 0) {
    return { scoredCount: 0, actualRuns };
  }

  for (const pred of pending) {
    const points = calculatePredictionPoints(pred.bucket, actualRuns);
    await db.scorePrediction(pred.id, actualRuns, points);
  }

  const leaderboard = await db.getLeaderboard(matchId, 50);
  wsHub.broadcastEvent(matchId, {
    type: 'leaderboard',
    matchId,
    innings,
    over,
    actualRuns,
    scoredCount: pending.length,
    leaderboard,
    timestamp: new Date().toISOString(),
  });

  return { scoredCount: pending.length, actualRuns };
}
