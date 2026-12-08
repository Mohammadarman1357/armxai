import crypto from 'node:crypto';
import { Router } from 'express';
import { getConfiguredAdminEmail } from '../bootstrap.js';
import { getDb } from '../db/index.js';
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../auth/crypto.js';
import {
  authRateLimiter,
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
} from '../auth/middleware.js';
import {
  changePasswordSchema,
  claimAdminSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '../validations.js';

const router = Router();
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function toClientUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role === 'admin' ? 'admin' : 'user',
    status: user.status || 'active',
    dailyLimit: user.dailyLimit ?? null,
    monthlyLimit: user.monthlyLimit ?? null,
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt,
  };
}

router.get('/bootstrap-status', async (_req, res) => {
  try {
    const db = await getDb();
    const adminCount = await db.countAdmins();
    const envConfigured = Boolean(process.env.ADMIN_INITIAL_PASSWORD?.trim());
    const needsAdminSetup = adminCount === 0 && !envConfigured;
    res.json({
      needsAdminSetup,
      expectedAdminEmail: needsAdminSetup ? getConfiguredAdminEmail() : null,
    });
  } catch (err) {
    console.error('[auth/bootstrap-status]', err);
    res.status(500).json({ error: 'Failed to inspect setup status.' });
  }
});

router.post('/claim-admin', authRateLimiter, async (req, res) => {
  try {
    const db = await getDb();
    const adminCount = await db.countAdmins();
    if (adminCount > 0 || process.env.ADMIN_INITIAL_PASSWORD?.trim()) {
      res.status(403).json({ error: 'Initial administrator setup is already locked.' });
      return;
    }

    const parsed = claimAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid setup data.' });
      return;
    }

    const expectedEmail = getConfiguredAdminEmail();
    const submittedEmail = parsed.data.email.toLowerCase();
    if (submittedEmail !== expectedEmail) {
      res.status(403).json({
        error: `Initial Super Admin claim is restricted to ${expectedEmail}.`,
      });
      return;
    }

    const existing = await db.findUserByEmail(submittedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const adminId = crypto.randomUUID();
    const user = await db.createUser({
      id: adminId,
      email: submittedEmail,
      name: parsed.data.name,
      passwordHash: hashPassword(parsed.data.password),
      role: 'admin',
      status: 'active',
      dailyLimit: null,
      monthlyLimit: null,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
    });
    await db.getUserSettings(adminId);

    const rawToken = generateSessionToken();
    await db.createSession({
      id: crypto.randomUUID(),
      userId: adminId,
      tokenHash: hashSessionToken(rawToken),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      createdAt: now,
    });

    await db.createAuditLog({
      id: crypto.randomUUID(),
      adminId,
      adminEmail: user.email,
      actionType: 'ADMIN_INITIAL_CLAIMED',
      targetType: 'user',
      targetId: adminId,
      details: { email: user.email },
      createdAt: now,
    });

    setSessionCookie(req, res, rawToken);
    res.status(201).json({
      token: rawToken,
      user: toClientUser(user),
    });
  } catch (err) {
    console.error('[auth/claim-admin]', err);
    res.status(500).json({ error: 'Failed to complete administrator setup.' });
  }
});

router.post('/register', authRateLimiter, async (req, res) => {
  try {
    const db = await getDb();
    const platformSettings = await db.getPlatformSettings();

    if (platformSettings.maintenanceMode) {
      res.status(503).json({
        error: 'Armx AI is currently under maintenance. New registrations are temporarily paused.',
      });
      return;
    }

    if (!platformSettings.registrationEnabled) {
      res.status(403).json({
        error: 'Public account registration is currently disabled by the platform administrator.',
      });
      return;
    }

    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
      return;
    }

    const { name, email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const existing = await db.findUserByEmail(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const userId = crypto.randomUUID();
    // Strict security rule: public registration ALWAYS assigns role: 'user'
    const user = await db.createUser({
      id: userId,
      email: normalizedEmail,
      name,
      passwordHash: hashPassword(password),
      role: 'user',
      status: 'active',
      dailyLimit: null,
      monthlyLimit: null,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await db.getUserSettings(userId);

    const rawToken = generateSessionToken();
    await db.createSession({
      id: crypto.randomUUID(),
      userId,
      tokenHash: hashSessionToken(rawToken),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      createdAt: now,
    });

    setSessionCookie(req, res, rawToken);
    res.status(201).json({
      token: rawToken,
      user: toClientUser(user),
    });
  } catch (err) {
    console.error('[auth/register]', err);
    res.status(500).json({ error: 'Failed to create account.' });
  }
});

router.post('/login', authRateLimiter, async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid credentials.' });
      return;
    }

    const { email, password } = parsed.data;
    const db = await getDb();
    const user = await db.findUserByEmail(email.toLowerCase());
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.status !== 'active') {
      res.status(403).json({
        error:
          user.status === 'suspended'
            ? 'This account has been suspended. Please contact an administrator.'
            : 'This account has been deactivated.',
      });
      return;
    }

    const now = new Date().toISOString();
    await db.updateUserLastLogin(user.id, now);

    const rawToken = generateSessionToken();
    await db.createSession({
      id: crypto.randomUUID(),
      userId: user.id,
      tokenHash: hashSessionToken(rawToken),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      createdAt: now,
    });

    if (user.role === 'admin') {
      await db.createAuditLog({
        id: crypto.randomUUID(),
        adminId: user.id,
        adminEmail: user.email,
        actionType: 'ADMIN_LOGIN',
        targetType: 'session',
        targetId: user.id,
        details: { email: user.email },
        createdAt: now,
      });
    }

    setSessionCookie(req, res, rawToken);
    res.json({
      token: rawToken,
      user: toClientUser({ ...user, lastLoginAt: now }),
    });
  } catch (err) {
    console.error('[auth/login]', err);
    res.status(500).json({ error: 'Sign in failed.' });
  }
});

router.post('/logout', requireAuth, async (req, res) => {
  try {
    if (req.sessionTokenHash) {
      const db = await getDb();
      await db.deleteSessionByTokenHash(req.sessionTokenHash);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  } catch (err) {
    console.error('[auth/logout]', err);
    res.status(500).json({ error: 'Failed to sign out.' });
  }
});

router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: req.user });
});

router.get('/sessions', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    const sessions = await db.listUserSessions(req.user.id);
    res.json({ sessions });
  } catch (err) {
    console.error('[auth/sessions]', err);
    res.status(500).json({ error: 'Failed to load active sessions.' });
  }
});

router.patch('/profile', requireAuth, async (req, res) => {
  try {
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid profile data.' });
      return;
    }
    const db = await getDb();
    const updated = await db.updateUserProfile(req.user.id, parsed.data.name);
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: toClientUser(updated) });
  } catch (err) {
    console.error('[auth/profile]', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

router.post('/change-password', requireAuth, async (req, res) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password data.' });
      return;
    }

    const db = await getDb();
    const fullUser = await db.findUserById(req.user.id);
    if (!fullUser || !verifyPassword(parsed.data.currentPassword, fullUser.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    if (parsed.data.currentPassword === parsed.data.newPassword) {
      res.status(400).json({ error: 'New password must be different from your current password.' });
      return;
    }

    await db.updateUserPassword(req.user.id, hashPassword(parsed.data.newPassword));
    await db.deleteUserSessions(req.user.id);

    const now = new Date().toISOString();
    const rawToken = generateSessionToken();
    await db.createSession({
      id: crypto.randomUUID(),
      userId: req.user.id,
      tokenHash: hashSessionToken(rawToken),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      createdAt: now,
    });

    if (req.user.role === 'admin') {
      await db.createAuditLog({
        id: crypto.randomUUID(),
        adminId: req.user.id,
        adminEmail: req.user.email,
        actionType: 'ADMIN_PASSWORD_CHANGED',
        targetType: 'user',
        targetId: req.user.id,
        details: { rotatedSessions: true },
        createdAt: now,
      });
    }

    setSessionCookie(req, res, rawToken);
    res.json({ ok: true, token: rawToken });
  } catch (err) {
    console.error('[auth/change-password]', err);
    res.status(500).json({ error: 'Failed to update password.' });
  }
});

export default router;
