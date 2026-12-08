import app, { ensureInitialized } from '../server.js';

export default async function handler(req, res) {
  try {
    await ensureInitialized();
    return app(req, res);
  } catch (err) {
    console.error('[vercel-handler-error]', err);
    return res.status(500).json({
      error: 'Server initialization failed.',
      details: err instanceof Error ? err.message : String(err),
    });
  }
}