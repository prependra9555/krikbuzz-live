import type { Request, Response } from 'express';
import { z } from 'zod';
import { askTheMatch } from '../ai/gemini.ts';
import { getDb } from '../db/index.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { parseBody, safeMatchId, sanitizeText } from '../middleware/validate.ts';

const askSchema = z.object({
  question: z.string().min(2, 'Please enter a question').max(300, 'Question is too long'),
});

export async function askMatchController(req: Request, res: Response): Promise<void> {
  const matchId = safeMatchId(req.params.id);
  const input = parseBody(askSchema, req.body);
  const question = sanitizeText(input.question, 300);

  const db = getDb();
  const match = await db.findMatchById(matchId);
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found`, 'MATCH_NOT_FOUND');
  }

  const allBalls = await db.getAllBalls(matchId);
  const result = await askTheMatch(question, match, allBalls);

  res.json({
    answer: result.answer,
    source: result.source,
  });
}
