import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';
import { getDb } from '../db/index.ts';
import type { PublicUser, UserRole } from '../db/types.ts';
import { AppError } from './errorHandler.ts';

export const AUTH_COOKIE_NAME = 'kb_session';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
      authViaCookie?: boolean;
    }
  }
}

export function signAuthToken(user: PublicUser): string {
  const payload: AuthTokenPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] });
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    path: '/',
  });
}

function extractCookieToken(req: Request): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === AUTH_COOKIE_NAME) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function isSameOriginForCookieMutation(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'KrikbuzzLive') return true;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)?.split(',')[0]?.trim();
    const host = forwardedHost || req.headers.host || '';
    return originHost === host || env.corsOrigins.includes(origin);
  } catch {
    return false;
  }
}

async function resolveUser(req: Request): Promise<{ user: PublicUser | null; viaCookie: boolean }> {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let viaCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    token = extractCookieToken(req);
    viaCookie = Boolean(token);
  }

  if (!token) return { user: null, viaCookie: false };

  try {
    const decoded = jwt.verify(token, env.jwtSecret) as AuthTokenPayload;
    const db = getDb();
    const user = await db.findUserById(decoded.sub);
    if (!user) return { user: null, viaCookie };
    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt,
      },
      viaCookie,
    };
  } catch {
    return { user: null, viaCookie };
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const { user, viaCookie } = await resolveUser(req);
  if (user) {
    req.user = user;
    req.authViaCookie = viaCookie;
  }
  next();
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const { user, viaCookie } = await resolveUser(req);
  if (!user) {
    next(new AppError(401, 'Authentication required. Please log in to continue.', 'UNAUTHORIZED'));
    return;
  }
  if (
    viaCookie &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase()) &&
    !isSameOriginForCookieMutation(req)
  ) {
    next(new AppError(403, 'Cross-origin request rejected.', 'CSRF_REJECTED'));
    return;
  }
  req.user = user;
  req.authViaCookie = viaCookie;
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new AppError(401, 'Authentication required.', 'UNAUTHORIZED'));
    return;
  }
  if (req.user.role !== 'admin') {
    next(new AppError(403, 'Admin privileges are required for this action.', 'FORBIDDEN'));
    return;
  }
  next();
}
