import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { config } from './config/env';
import { runMigrations } from './db/migrate';
import { pool } from './db/pool';
import { runSeed } from './db/seed';
import { privacyPolicyMiddleware } from './middleware/privacyPolicy';
import { packManager } from './packs/packManager';
import adminRoutes from './routes/admin';
import authRoutes from './routes/auth';
import cbdRoutes from './routes/cbd';
import operationsRoutes from './routes/operations';
import packsRoutes from './routes/packs';
import usersRoutes from './routes/users';

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', config.trustProxyHops);
app.use(
  helmet({
    contentSecurityPolicy: false
  })
);
app.use(
  cors({
    origin: config.corsOrigin || true,
    credentials: true
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use(privacyPolicyMiddleware);

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      status: 'ok',
      service: 'kasralainy-elogbook-api',
      packs_loaded: packManager.listSummaries().length,
      privacyPolicy: req.privacyPolicy
    });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      error: err instanceof Error ? err.message : 'Database unavailable'
    });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/packs', packsRoutes);
app.use('/api/operations', operationsRoutes);
app.use('/api/cbd', cbdRoutes);
app.use('/api/admin', adminRoutes);

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[API Error]', err);
  if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'Uploaded file exceeds 2MB limit' });
    return;
  }
  res.status(500).json({ error: 'Internal server error' });
});

async function waitForDatabase(maxAttempts = 20): Promise<void> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err) {
      console.log(
        `[Startup] Waiting for PostgreSQL (${attempt}/${maxAttempts}): ${
          err instanceof Error ? err.message : String(err)
        }`
      );
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw new Error('Timed out waiting for PostgreSQL connection');
}

async function start() {
  packManager.init();
  await waitForDatabase();

  if (config.autoMigrate) {
    await runMigrations();
  }
  if (config.seedDemoData) {
    await runSeed();
  }

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(
      `[API] Kasralainy eLogbook backend running on port ${config.port} (APP_ENV=${config.appEnv})`
    );
  });

  const shutdown = async () => {
    packManager.close();
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[Fatal Startup Error]', err);
  process.exit(1);
});
