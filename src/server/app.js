import 'dotenv/config';
import cookieParser from 'cookie-parser';
import express from 'express';
import { bootstrapPlatform } from './bootstrap.js';
import { getActiveDatabaseBackend, getDb } from './db/index.js';
import adminRoutes from './routes/admin.js';
import aiRoutes from './routes/ai.js';
import authRoutes from './routes/auth.js';
import conversationRoutes from './routes/conversations.js';
import fileRoutes from './routes/files.js';
import workspaceRoutes from './routes/workspace.js';

let initPromise = null;

export function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      await getDb();
      await bootstrapPlatform();
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));

  // Ensure DB and platform bootstrap are ready before handling any API request
  app.use('/api', async (_req, res, next) => {
    try {
      await ensureInitialized();
      next();
    } catch (err) {
      console.error('[bootstrap-error]', err);
      res.status(500).json({ error: 'Server initialization failed.' });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      database: getActiveDatabaseBackend(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/conversations', conversationRoutes);
  app.use('/api/files', fileRoutes);
  app.use('/api', workspaceRoutes);

  // Centralized API error handler (never leaks raw stack traces)
  app.use('/api', (err, _req, res, _next) => {
    console.error('[api-error]', err);
    const message =
      err instanceof Error && err.message.includes('File too large')
        ? 'File exceeds the maximum allowed upload size.'
        : 'Request failed. Please check your input and try again.';
    res.status(400).json({ error: message });
  });

  return app;
}