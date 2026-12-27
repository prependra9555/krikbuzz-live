import type { NextFunction, Request, Response } from 'express';

export class AppError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = 'APP_ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (res.headersSent) return;

  if (err instanceof AppError) {
    res.status(err.status).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  const typed = err as { code?: string; status?: number; message?: string };
  if (typed?.code === 'DUPLICATE_KEY') {
    res.status(409).json({ error: typed.message || 'Resource already exists', code: 'DUPLICATE_KEY' });
    return;
  }

  if (typed?.status && typed.status >= 400 && typed.status < 500) {
    res.status(typed.status).json({ error: typed.message || 'Bad request', code: 'BAD_REQUEST' });
    return;
  }

  console.error('[api-error]', err);
  res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' });
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}
