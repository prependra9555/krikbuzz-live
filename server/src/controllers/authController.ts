import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { getDb } from '../db/index.ts';
import { clearAuthCookie, setAuthCookie, signAuthToken } from '../middleware/auth.ts';
import { AppError } from '../middleware/errorHandler.ts';
import { parseBody, sanitizeText } from '../middleware/validate.ts';

const signupSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().email('Please enter a valid email address').max(120),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address').max(120),
  password: z.string().min(1, 'Password is required').max(128),
});

export async function signup(req: Request, res: Response): Promise<void> {
  const input = parseBody(signupSchema, req.body);
  const name = sanitizeText(input.name, 80);
  const email = input.email.trim().toLowerCase();

  const db = getDb();
  const existing = await db.findUserByEmail(email);
  if (existing) {
    throw new AppError(409, 'An account with this email already exists', 'DUPLICATE_EMAIL');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  // Public signup ALWAYS assigns the "fan" role; admin accounts cannot be created publicly.
  const user = await db.createUser({
    name,
    email,
    passwordHash,
    role: 'fan',
  });

  const publicUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
  const token = signAuthToken(publicUser);
  setAuthCookie(res, token);

  res.status(201).json({ token, user: publicUser });
}

export async function login(req: Request, res: Response): Promise<void> {
  const input = parseBody(loginSchema, req.body);
  const email = input.email.trim().toLowerCase();

  const db = getDb();
  const user = await db.findUserByEmail(email);
  if (!user) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const publicUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
  const token = signAuthToken(publicUser);
  setAuthCookie(res, token);

  res.json({ token, user: publicUser });
}

export async function logout(_req: Request, res: Response): Promise<void> {
  clearAuthCookie(res);
  res.json({ ok: true });
}

export async function me(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, 'Not authenticated', 'UNAUTHORIZED');
  }
  const db = getDb();
  const predictions = await db.getUserPredictions(req.user.id);
  const scored = predictions.filter((p) => p.status === 'scored');
  const totalPoints = scored.reduce((s, p) => s + p.points, 0);
  const correct = scored.filter((p) => p.points === 10).length;

  res.json({
    user: req.user,
    stats: {
      totalPoints,
      totalPredictions: predictions.length,
      scoredPredictions: scored.length,
      correctPredictions: correct,
      accuracy: scored.length > 0 ? Math.round((correct / scored.length) * 100) : 0,
    },
    predictions,
  });
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  const schema = z.object({ email: z.string().email() });
  parseBody(schema, req.body);
  res.json({
    message:
      'If an account exists for that email, password reset instructions would be queued. Self-service email delivery is not configured in this deployment.',
  });
}
