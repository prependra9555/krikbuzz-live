import type { ZodSchema } from 'zod';
import { AppError } from './errorHandler.ts';

export function sanitizeText(input: string, maxLen = 500): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function parseBody<T>(schema: ZodSchema<T>, raw: unknown): T {
  const result = schema.safeParse(raw);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new AppError(400, first?.message || 'Invalid request body', 'VALIDATION_ERROR', result.error.issues);
  }
  return result.data;
}

export function stripMongoOperators(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripMongoOperators);
  }
  if (value && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.startsWith('$') || k.includes('.')) continue;
      clean[k] = stripMongoOperators(v);
    }
    return clean;
  }
  return value;
}

export function safeMatchId(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(trimmed)) {
    throw new AppError(400, 'Invalid match ID format', 'INVALID_MATCH_ID');
  }
  return trimmed;
}
