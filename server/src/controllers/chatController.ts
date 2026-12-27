import type { Request, Response } from 'express';
import { z } from 'zod';
import { moderateChatMessage } from '../ai/gemini.ts';
import { getDb } from '../db/index.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { checkChatRateLimit } from '../middleware/rateLimit.ts';
import { parseBody, safeMatchId, sanitizeText } from '../middleware/validate.ts';
import { wsHub } from '../sockets/wsHub.ts';

const chatSchema = z.object({
  text: z.string().min(1, 'Message cannot be empty').max(400, 'Message is too long (max 400 characters)'),
});

export async function getChatHistory(req: Request, res: Response): Promise<void> {
  const matchId = safeMatchId(req.params.id);
  const db = getDb();
  const limitRaw = Number(req.query.limit ?? 80);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, limitRaw), 200) : 80;
  const before = typeof req.query.before === 'string' ? req.query.before : undefined;
  const messages = await db.getApprovedChatMessages(matchId, limit, before);
  res.json({ messages });
}

export async function postChatMessage(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, 'Please sign in to post in fan chat', 'UNAUTHORIZED');
  }
  const matchId = safeMatchId(req.params.id);
  const input = parseBody(chatSchema, req.body);
  const text = sanitizeText(input.text, 400);
  if (!text) {
    throw new AppError(400, 'Message cannot be empty', 'EMPTY_MESSAGE');
  }

  const db = getDb();
  const match = await db.findMatchById(matchId);
  if (!match) {
    throw new AppError(404, `Match "${matchId}" not found`, 'MATCH_NOT_FOUND');
  }

  // Enforce 5 messages per user per 10 seconds
  const limit = checkChatRateLimit(req.user.id);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(Math.ceil(limit.retryAfterMs / 1000)));
    throw new AppError(
      429,
      'Rate limit exceeded: maximum 5 messages per 10 seconds. Please wait a moment.',
      'CHAT_RATE_LIMITED'
    );
  }

  // Moderate message via Gemini with safe fallback
  const moderation = await moderateChatMessage(text);
  if (!moderation.allowed) {
    await db.createChatMessage({
      userId: req.user.id,
      userName: req.user.name,
      userRole: req.user.role,
      matchId,
      text,
      moderationStatus: 'blocked',
      moderationReason: moderation.reason || 'Blocked by moderation policy',
    });

    res.status(422).json({
      error: moderation.reason || 'Message rejected by moderation policy.',
      code: 'MODERATION_BLOCKED',
      moderationStatus: 'blocked',
    });
    return;
  }

  const saved = await db.createChatMessage({
    userId: req.user.id,
    userName: req.user.name,
    userRole: req.user.role,
    matchId,
    text,
    moderationStatus: 'approved',
    moderationReason: null,
  });

  wsHub.broadcastEvent(matchId, {
    type: 'chat',
    matchId,
    message: saved,
    timestamp: saved.createdAt,
  });

  res.status(201).json({ message: saved });
}
