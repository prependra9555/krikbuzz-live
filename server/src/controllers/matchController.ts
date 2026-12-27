import type { Request, Response } from 'express';
import { getDb } from '../db/index.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { safeMatchId } from '../middleware/validate.ts';
import { getMatchDetail } from '../services/matchService.ts';
import { formatBallEvent, wsHub } from '../sockets/wsHub.ts';
import { demoSimulator } from '../simulator/singleton.ts';

export async function listMatches(_req: Request, res: Response): Promise<void> {
  const db = getDb();
  const matches = await db.listMatches();
  const enriched = matches.map((m) => ({
    ...m,
    connectedViewers: wsHub.getConnectedCount(m.matchId),
  }));
  res.json({ matches: enriched });
}

export async function getMatchById(req: Request, res: Response): Promise<void> {
  const matchId = safeMatchId(req.params.id);
  const detail = await getMatchDetail(matchId, wsHub.getConnectedCount(matchId));
  if (!detail) {
    throw new AppError(404, `Match "${matchId}" not found`, 'MATCH_NOT_FOUND');
  }
  res.json(detail);
}

export async function getMatchBalls(req: Request, res: Response): Promise<void> {
  const matchId = safeMatchId(req.params.id);
  const db = getDb();
  const match = await db.findMatchById(matchId);
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found`, 'MATCH_NOT_FOUND');
  }

  const sinceRaw = Number(req.query.since ?? 0);
  const since = Number.isFinite(sinceRaw) && sinceRaw >= 0 ? Math.floor(sinceRaw) : 0;
  const limitRaw = Number(req.query.limit ?? 500);
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(Math.floor(limitRaw), 1000) : 500;

  const balls = await db.getBallsSince(matchId, since, limit);
  res.json({
    balls: balls.map(formatBallEvent),
  });
}

export async function simulateStep(req: Request, res: Response): Promise<void> {
  const matchId = safeMatchId(req.params.id);
  const action = String(req.body?.action || 'step').toLowerCase();

  if (action === 'pause') {
    demoSimulator.pause();
    res.json({ status: 'paused', simulator: demoSimulator.getStatus() });
    return;
  }
  if (action === 'resume') {
    demoSimulator.resume();
    res.json({ status: 'running', simulator: demoSimulator.getStatus() });
    return;
  }
  if (action === 'reset') {
    const match = await demoSimulator.resetMatch(matchId);
    if (!match) throw new AppError(404, `Match "${matchId}" not found`, 'MATCH_NOT_FOUND');
    res.json({ status: 'reset', match, simulator: demoSimulator.getStatus() });
    return;
  }
  if (action === 'interval') {
    const ms = Number(req.body?.intervalMs || 3000);
    demoSimulator.setIntervalMs(ms);
    res.json({ status: 'updated', simulator: demoSimulator.getStatus() });
    return;
  }

  const result = await demoSimulator.generateNextBall(matchId);
  if (!result.match) {
    throw new AppError(404, `Match "${matchId}" not found`, 'MATCH_NOT_FOUND');
  }
  res.json({
    status: 'simulated',
    ball: result.ball ? formatBallEvent(result.ball) : null,
    match: result.match,
    simulator: demoSimulator.getStatus(),
  });
}
