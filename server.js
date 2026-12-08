import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import { bootstrapPlatform } from './src/server/bootstrap.js';
import { getActiveDatabaseBackend, getDb } from './src/server/db/index.js';
import adminRoutes from './src/server/routes/admin.js';
import aiRoutes from './src/server/routes/ai.js';
import authRoutes from './src/server/routes/auth.js';
import conversationRoutes from './src/server/routes/conversations.js';
import fileRoutes from './src/server/routes/files.js';
import workspaceRoutes from './src/server/routes/workspace.js';

let initPromise = null;

export async function ensureInitialized() {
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

const app = express();
const port = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

app.set('trust proxy', 1);
app.use(cookieParser());
app.use(express.json({ limit: '2mb' }));

app.use('/api', async (_req, res, next) => {
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    console.error('[bootstrap-error]', err);
    res.status(500).json({
      error: 'Server initialization failed.',
      details: err instanceof Error ? err.message : String(err),
    });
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

async function bootstrap() {
  await ensureInitialized();

  if (!isProd) {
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
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Armx AI server listening on http://0.0.0.0:${port}`);
  });
}

const currentFilePath = fileURLToPath(import.meta.url);
const entryFilePath = process.argv[1] ? path.resolve(process.argv[1]) : '';

if (entryFilePath === currentFilePath) {
  bootstrap().catch((err) => {
    console.error('Failed to start Armx AI server:', err);
    process.exit(1);
  });
}

export default app;