import type { NextFunction, Request, Response } from 'express';

const chatWindows = new Map<string, number[]>();
const apiWindows = new Map<string, number[]>();

export function checkChatRateLimit(userId: string): { allowed: boolean; retryAfterMs: number } {
  const now = Date.now();
  const windowMs = 10_000;
  const maxMessages = 5;

  const history = (chatWindows.get(userId) || []).filter((ts) => now - ts < windowMs);
  if (history.length >= maxMessages) {
    const oldest = history[0] ?? now;
    const retryAfterMs = Math.max(500, windowMs - (now - oldest));
    chatWindows.set(userId, history);
    return { allowed: false, retryAfterMs };
  }

  history.push(now);
  chatWindows.set(userId, history);
  return { allowed: true, retryAfterMs: 0 };
}

export function resetChatRateLimit(userId?: string): void {
  if (userId) chatWindows.delete(userId);
  else chatWindows.clear();
}

export function createApiRateLimiter(maxPerMinute: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${ip}:${req.baseUrl}`;
    const now = Date.now();
    const windowMs = 60_000;

    const history = (apiWindows.get(key) || []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxPerMinute) {
      res.status(429).json({ error: 'Too many requests. Please slow down.', code: 'RATE_LIMITED' });
      return;
    }
    history.push(now);
    apiWindows.set(key, history);
    next();
  };
}
