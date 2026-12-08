import rateLimit from 'express-rate-limit';
import { getDb } from '../db/index.js';
import { hashSessionToken } from './crypto.js';

export const SESSION_COOKIE_NAME = 'nexus_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function isSecureContext(req) {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') {
    return true;
  }
  return false;
}

export function setSessionCookie(req, res, rawToken) {
  const secure = isSecureContext(req);
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  if (secure) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSec}`,
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`,
    );
  }
}

export function clearSessionCookie(req, res) {
  const secure = isSecureContext(req);
  if (secure) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`,
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
    );
  }
}

function extractRawToken(req) {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }
  return null;
}

function hasValidCsrfGuard(req) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }
  if (typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')) {
    return true;
  }
  if (req.headers['x-requested-with'] === 'NexusAI') {
    return true;
  }
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === String(host).split(',')[0].trim()) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

export async function requireAuth(req, res, next) {
  try {
    if (!hasValidCsrfGuard(req)) {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }

    const rawToken = extractRawToken(req);
    if (!rawToken) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const tokenHash = hashSessionToken(rawToken);
    const db = await getDb();
    const session = await db.findSessionByTokenHash(tokenHash);
    if (!session) {
      res.status(401).json({ error: 'Session not found or expired.' });
      return;
    }

    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      await db.deleteSessionByTokenHash(tokenHash);
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }

    const user = await db.findUserById(session.userId);
    if (!user) {
      res.status(401).json({ error: 'Account unavailable.' });
      return;
    }

    if (user.status !== 'active') {
      res.status(403).json({
        error:
          user.status === 'suspended'
            ? 'Your account has been suspended. Please contact an administrator.'
            : 'Your account has been deactivated.',
      });
      return;
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role === 'admin' ? 'admin' : 'user',
      status: user.status,
      dailyLimit: user.dailyLimit ?? null,
      monthlyLimit: user.monthlyLimit ?? null,
      lastLoginAt: user.lastLoginAt ?? null,
      createdAt: user.createdAt,
    };
    req.sessionTokenHash = tokenHash;
    next();
  } catch (err) {
    console.error('[auth] requireAuth error:', err);
    res.status(500).json({ error: 'Authentication verification failed.' });
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
}

export async function enforceMaintenanceForUsers(req, res, next) {
  try {
    if (req.user?.role === 'admin') {
      next();
      return;
    }
    const db = await getDb();
    const settings = await db.getPlatformSettings();
    if (settings.maintenanceMode) {
      res.status(503).json({
        error: 'Armx AI is currently undergoing scheduled maintenance. Please try again shortly.',
        maintenanceMode: true,
      });
      return;
    }
    next();
  } catch (err) {
    next(err);
  }
}

export async function enforceUserUsageQuota({ user, db, agent = null }) {
  if (user.role === 'admin') {
    return { allowed: true };
  }
  const settings = await db.getPlatformSettings();
  const dailyLimit = user.dailyLimit ?? settings.defaultDailyLimit ?? 250;
  const monthlyLimit = user.monthlyLimit ?? settings.defaultMonthlyLimit ?? 5000;

  const counts = await db.getUserUsageWindowCounts(user.id, agent?.id || null);
  if (counts.dailyRequests >= dailyLimit) {
    return {
      allowed: false,
      error: `Daily request limit (${dailyLimit}) reached for your account. Please try again tomorrow.`,
    };
  }
  if (counts.monthlyRequests >= monthlyLimit) {
    return {
      allowed: false,
      error: `Monthly request limit (${monthlyLimit}) reached for your account.`,
    };
  }
  if (agent?.usageLimit && counts.agentDailyRequests >= agent.usageLimit) {
    return {
      allowed: false,
      error: `Daily request limit (${agent.usageLimit}) reached for ${agent.name}.`,
    };
  }
  return { allowed: true };
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again shortly.' },
});

export const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'AI request rate limit reached. Please wait a moment before retrying.' },
});
