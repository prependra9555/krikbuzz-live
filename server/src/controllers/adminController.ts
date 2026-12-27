import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { isGeminiConfigured } from '../ai/gemini.ts';
import { env } from '../config/env.ts';
import { getDb } from '../db/index.ts';
import { setAuthCookie, signAuthToken } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { parseBody, sanitizeText } from '../middleware/validate.ts';
import { demoSimulator } from '../simulator/singleton.ts';
import { wsHub } from '../sockets/wsHub.ts';

export async function ensureEnvAdminProvisioned(): Promise<void> {
  if (!env.adminEmail || !env.adminPassword) return;
  const db = getDb();
  const existing = await db.findUserByEmail(env.adminEmail);
  if (existing) return;

  const passwordHash = await bcrypt.hash(env.adminPassword, 10);
  await db.createUser({
    name: 'Krikbuzz Admin',
    email: env.adminEmail,
    passwordHash,
    role: 'admin',
  });
  console.log(`[admin] Provisioned initial admin account for ${env.adminEmail}`);
}

export async function getAdminBootstrapStatus(_req: Request, res: Response): Promise<void> {
  const db = getDb();
  const adminCount = await db.countAdmins();
  const envConfigured = Boolean(env.adminEmail && env.adminPassword);
  res.json({
    bootstrapRequired: adminCount === 0 && !envConfigured,
    hasAdmin: adminCount > 0,
  });
}

const bootstrapSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email().max(120),
  password: z.string().min(8, 'Admin password must be at least 8 characters').max(128),
});

export async function bootstrapFirstAdmin(req: Request, res: Response): Promise<void> {
  const db = getDb();
  const adminCount = await db.countAdmins();
  if (adminCount > 0 || (env.adminEmail && env.adminPassword)) {
    throw new AppError(403, 'Initial admin setup is already complete and locked.', 'BOOTSTRAP_LOCKED');
  }

  const input = parseBody(bootstrapSchema, req.body);
  const email = input.email.trim().toLowerCase();
  const existing = await db.findUserByEmail(email);
  if (existing) {
    throw new AppError(409, 'Email is already registered.', 'DUPLICATE_EMAIL');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const user = await db.createUser({
    name: sanitizeText(input.name, 80),
    email,
    passwordHash,
    role: 'admin',
  });

  const publicUser = { id: user.id, name: user.name, email: user.email, role: user.role };
  const token = signAuthToken(publicUser);
  setAuthCookie(res, token);

  res.status(201).json({ token, user: publicUser });
}

export async function getAdminOverview(_req: Request, res: Response): Promise<void> {
  const db = getDb();
  const [totalUsers, matches, recentChat, users] = await Promise.all([
    db.countUsers(),
    db.listMatches(),
    db.getRecentChatMessagesAdmin(60),
    db.listUsers(40),
  ]);

  const blockedChatCount = recentChat.filter((m) => m.moderationStatus === 'blocked').length;

  res.json({
    metrics: {
      totalUsers,
      activeConnections: wsHub.getConnectedCount(),
      totalMatches: matches.length,
      liveMatches: matches.filter((m) => m.status === 'live').length,
      blockedChatCount,
      databaseDriver: db.driver,
      geminiConfigured: isGeminiConfigured(),
      redisConfigured: Boolean(env.redisUrl),
    },
    simulator: demoSimulator.getStatus(),
    matches,
    users,
    recentChat,
  });
}

export async function deleteChatAdmin(req: Request, res: Response): Promise<void> {
  const id = String(req.params.messageId || '').trim();
  const db = getDb();
  const deleted = await db.deleteChatMessage(id);
  if (!deleted) {
    throw new AppError(404, 'Chat message not found', 'NOT_FOUND');
  }
  res.json({ ok: true, id });
}

const createMatchSchema = z.object({
  matchId: z.string().regex(/^[a-zA-Z0-9_-]{2,48}$/, 'Match ID must be alphanumeric/dashes'),
  teamA: z.string().min(2).max(50),
  teamB: z.string().min(2).max(50),
  venue: z.string().min(2).max(100),
  series: z.string().min(2).max(100).optional(),
  maxOvers: z.number().int().min(1).max(50).optional(),
  status: z.enum(['live', 'upcoming', 'completed']).optional(),
});

export async function createMatchAdmin(req: Request, res: Response): Promise<void> {
  const input = parseBody(createMatchSchema, req.body);
  const db = getDb();
  const existing = await db.findMatchById(input.matchId);
  if (existing) {
    throw new AppError(409, 'A match with this ID already exists', 'DUPLICATE_MATCH');
  }
  const shortOf = (n: string) =>
    n
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || '')
      .join('')
      .toUpperCase() || 'TM';
  const created = await db.upsertMatch({
    matchId: input.matchId,
    title: `${sanitizeText(input.teamA, 50)} vs ${sanitizeText(input.teamB, 50)}`,
    series: sanitizeText(input.series || 'Krikbuzz Exhibition Series', 100),
    venue: sanitizeText(input.venue, 100),
    format: 'T20',
    teamA: sanitizeText(input.teamA, 50),
    teamB: sanitizeText(input.teamB, 50),
    teamAShort: shortOf(input.teamA),
    teamBShort: shortOf(input.teamB),
    teamAColor: '#0ea5e9',
    teamBColor: '#10e87e',
    status: input.status || 'upcoming',
    innings: 1,
    maxOvers: input.maxOvers || 20,
    score: 0,
    wickets: 0,
    overs: 0,
    legalBalls: 0,
    target: null,
    firstInningsScore: null,
    firstInningsWickets: null,
    firstInningsOvers: null,
    resultText: null,
    tossText: 'Toss pending',
    startTime: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  });
  res.status(201).json({ match: created });
}
