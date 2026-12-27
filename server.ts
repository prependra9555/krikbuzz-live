import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './server/src/config/env.ts';
import { initDatabase } from './server/src/db/index.ts';
import { ensureEnvAdminProvisioned } from './server/src/controllers/adminController.ts';
import { errorHandler } from './server/src/middleware/errorHandler.ts';
import { stripMongoOperators } from './server/src/middleware/validate.ts';
import { apiRouter } from './server/src/routes/api.ts';
import { demoSimulator } from './server/src/simulator/singleton.ts';
import { wsHub } from './server/src/sockets/wsHub.ts';

async function bootstrap() {
  const db = await initDatabase();
  await ensureEnvAdminProvisioned();
  await demoSimulator.seedMatchesIfNeeded();

  const app = express();
  app.set('trust proxy', 1);

  // Security headers (CSP disabled for Vite dev scripts/iFrame compatibility)
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  app.use(
    cors({
      origin(origin, cb) {
        if (!origin) return cb(null, true);
        if (env.corsOrigins.length === 0) return cb(null, true);
        if (env.corsOrigins.includes(origin)) return cb(null, true);
        return cb(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '256kb' }));
  app.use(express.urlencoded({ extended: false }));

  // Sanitize incoming JSON bodies against NoSQL operator injection
  app.use((req, _res, next) => {
    if (req.body && typeof req.body === 'object') {
      req.body = stripMongoOperators(req.body);
    }
    next();
  });

  // REST API
  app.use('/api', apiRouter);

  // Return JSON 404 for unknown API routes
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found', code: 'NOT_FOUND' });
  });

  // Centralized error handler for API routes
  app.use(errorHandler);

  // Attach Vite in development or static dist/ in production
  const server = http.createServer(app);
  wsHub.attach(server);

  if (!env.isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  // Start always-running singleton demo simulator
  demoSimulator.start();

  server.listen(env.port, '0.0.0.0', () => {
    console.log(`[server] Krikbuzz Live listening on http://0.0.0.0:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[server] Received ${signal}, shutting down gracefully...`);
    demoSimulator.stop();
    wsHub.close();
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
