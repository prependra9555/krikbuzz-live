import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db/index.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { parseBody, safeMatchId } from '../middleware/validate.ts';
import { isOverLocked } from '../services/predictionService.ts';

const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(0).max(50),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

export async function createPrediction(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
  }
  const matchId = safeMatchId(req.params.id);
  const input = parseBody(predictionSchema, req.body);

  const db = getDb();
  const match = await db.findMatchById(matchId);
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found`, 'MATCH_NOT_FOUND');
  }
  if (input.over >= match.maxOvers) {
    throw new AppError(400, `Over must be between 0 and ${match.maxOvers - 1}`, 'INVALID_OVER');
  }

  const allBalls = await db.getAllBalls(matchId);
  const lock = isOverLocked(match.innings, allBalls, input.innings, input.over);
  if (lock.locked) {
    throw new AppError(409, lock.reason || 'Predictions for this over are locked', 'OVER_LOCKED');
  }

  const existing = await db.findPrediction(req.user.id, matchId, input.innings, input.over);
  if (existing) {
    throw new AppError(
      409,
      'You have already placed a prediction for this over. Locked predictions cannot be changed.',
      'DUPLICATE_PREDICTION'
    );
  }

  const prediction = await db.createPrediction({
    userId: req.user.id,
    userName: req.user.name,
    matchId,
    innings: input.innings,
    over: input.over,
    bucket: input.bucket,
  });

  res.status(201).json({ prediction });
}

export async function getMyPredictions(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
  }
  const matchId = safeMatchId(req.params.id);
  const db = getDb();
  const predictions = await db.getUserPredictions(req.user.id, matchId);
  res.json({ predictions });
}

export async function getMatchLeaderboard(req: Request, res: Response): Promise<void> {
  const matchId = safeMatchId(req.params.id);
  const db = getDb();
  const leaderboard = await db.getLeaderboard(matchId, 50);
  const currentUserEntry = req.user
    ? leaderboard.find((e) => e.userId === req.user!.id) || null
    : null;
  res.json({ matchId, leaderboard, currentUserRank: currentUserEntry });
}

export async function getGlobalLeaderboard(req: Request, res: Response): Promise<void> {
  const db = getDb();
  const leaderboard = await db.getLeaderboard(undefined, 50);
  const currentUserEntry = req.user
    ? leaderboard.find((e) => e.userId === req.user!.id) || null
    : null;
  res.json({ leaderboard, currentUserRank: currentUserEntry });
}
