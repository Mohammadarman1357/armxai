import crypto from 'node:crypto';
import { Router } from 'express';
import { buildSystemPrompt } from '../ai/agents.js';
import { formatAiError, isAiProviderConfigured } from '../ai/client.js';
import { runTextGeneration } from '../ai/engine.js';
import { requireAdmin, requireAuth } from '../auth/middleware.js';
import { getActiveDatabaseBackend, getDb } from '../db/index.js';
import { deleteStoredFile } from '../files/extractor.js';
import {
  adminAiConfigSchema,
  adminAnnouncementSchema,
  adminInspectSchema,
  adminPlatformSettingsSchema,
  adminReportUpdateSchema,
  adminUpdateUserSchema,
  adminUpsertAgentSchema,
} from '../validations.js';

const router = Router();

// Enforce strict RBAC on ALL /api/admin/* endpoints
router.use(requireAuth, requireAdmin);

async function writeAudit(db, req, actionType, targetType, targetId, details = {}) {
  await db.createAuditLog({
    id: crypto.randomUUID(),
    adminId: req.user.id,
    adminEmail: req.user.email,
    actionType,
    targetType,
    targetId: targetId ? String(targetId) : null,
    details,
    createdAt: new Date().toISOString(),
  });
}

// Overview
router.get('/overview', async (_req, res) => {
  try {
    const db = await getDb();
    const [stats, settings, agents, openReports] = await Promise.all([
      db.adminGetOverviewStats(),
      db.getPlatformSettings(),
      db.listAgents({ includeDisabled: true }),
      db.listContentReports({ status: 'open' }),
    ]);

    res.json({
      stats,
      health: {
        databaseBackend: getActiveDatabaseBackend(),
        aiProviderConfigured: isAiProviderConfigured(),
        maintenanceMode: settings.maintenanceMode,
        registrationEnabled: settings.registrationEnabled,
        activeAgents: agents.filter((a) => a.enabled).length,
        totalAgents: agents.length,
        openReportsCount: openReports.length,
      },
    });
  } catch (err) {
    console.error('[admin/overview]', err);
    res.status(500).json({ error: 'Failed to load admin overview.' });
  }
});

// User Management
router.get('/users', async (req, res) => {
  try {
    const db = await getDb();
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : '';
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

    const data = await db.listUsers({ search, status, dateFrom, dateTo, page, limit });
    res.json(data);
  } catch (err) {
    console.error('[admin/users/list]', err);
    res.status(500).json({ error: 'Failed to load users.' });
  }
});

router.get('/users/:id', async (req, res) => {
  try {
    const db = await getDb();
    const targetId = String(req.params.id);
    const user = await db.findUserById(targetId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const { passwordHash: _ph, ...safeUser } = user;
    const [usage, windowCounts, convs, files, audit] = await Promise.all([
      db.getUsageSummary(targetId),
      db.getUserUsageWindowCounts(targetId),
      db.listConversations(targetId, '', 20),
      db.listFiles(targetId),
      db.listAuditLogs({ limit: 20, offset: 0 }),
    ]);

    res.json({
      user: safeUser,
      usage,
      windowCounts,
      conversations: convs,
      files,
      recentAudit: audit.logs.filter((l) => l.targetId === targetId),
    });
  } catch (err) {
    console.error('[admin/users/detail]', err);
    res.status(500).json({ error: 'Failed to load user profile.' });
  }
});

router.patch('/users/:id', async (req, res) => {
  try {
    const parsed = adminUpdateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid user update.' });
      return;
    }

    const targetId = String(req.params.id);
    const db = await getDb();
    const existing = await db.findUserById(targetId);
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (
      targetId === req.user.id &&
      parsed.data.status &&
      parsed.data.status !== 'active'
    ) {
      res.status(400).json({ error: 'You cannot suspend or deactivate your own administrator account.' });
      return;
    }

    const updated = await db.updateUserAdmin(targetId, parsed.data);
    if (parsed.data.status && parsed.data.status !== 'active') {
      await db.deleteUserSessions(targetId);
    }

    await writeAudit(db, req, 'USER_UPDATED', 'user', targetId, {
      email: existing.email,
      changes: parsed.data,
    });

    res.json({ user: updated });
  } catch (err) {
    console.error('[admin/users/patch]', err);
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

router.delete('/users/:id', async (req, res) => {
  try {
    const targetId = String(req.params.id);
    if (targetId === req.user.id) {
      res.status(400).json({ error: 'You cannot delete your own administrator account.' });
      return;
    }

    const db = await getDb();
    const existing = await db.findUserById(targetId);
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (existing.role === 'admin') {
      const adminCount = await db.countAdmins();
      if (adminCount <= 1) {
        res.status(400).json({ error: 'Cannot delete the last Super Admin account.' });
        return;
      }
    }

    // Remove user physical files safely before DB cascade
    const userFiles = await db.listFiles(targetId);
    for (const f of userFiles) {
      const full = await db.getFile(targetId, f.id);
      if (full?.storageKey) {
        deleteStoredFile(targetId, full.storageKey);
      }
    }

    await db.deleteUser(targetId);
    await writeAudit(db, req, 'USER_DELETED', 'user', targetId, {
      email: existing.email,
      role: existing.role,
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('[admin/users/delete]', err);
    res.status(500).json({ error: 'Failed to delete user.' });
  }
});

// Conversations & Moderation
router.get('/conversations', async (req, res) => {
  try {
    const db = await getDb();
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const userId = typeof req.query.userId === 'string' ? req.query.userId : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const offset = (page - 1) * limit;

    const data = await db.adminListConversations({ search, userId, limit, offset });
    res.json({ ...data, page, limit });
  } catch (err) {
    console.error('[admin/conversations/list]', err);
    res.status(500).json({ error: 'Failed to load conversations.' });
  }
});

router.post('/conversations/:id/inspect', async (req, res) => {
  try {
    const parsed = adminInspectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Audit reason required.' });
      return;
    }

    const convId = String(req.params.id);
    const db = await getDb();
    const data = await db.adminInspectConversation(convId);
    if (!data) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    await writeAudit(db, req, 'SENSITIVE_CONVERSATION_INSPECT', 'conversation', convId, {
      ownerId: data.conversation.userId,
      ownerEmail: data.user?.email || '',
      reason: parsed.data.reason,
    });

    res.json(data);
  } catch (err) {
    console.error('[admin/conversations/inspect]', err);
    res.status(500).json({ error: 'Failed to inspect conversation.' });
  }
});

router.delete('/conversations/:id', async (req, res) => {
  try {
    const convId = String(req.params.id);
    const db = await getDb();
    const deleted = await db.adminDeleteConversation(convId);
    if (!deleted) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    await writeAudit(db, req, 'CONVERSATION_DELETED', 'conversation', convId);
    res.json({ ok: true });
  } catch (err) {
    console.error('[admin/conversations/delete]', err);
    res.status(500).json({ error: 'Failed to delete conversation.' });
  }
});

router.get('/reports', async (req, res) => {
  try {
    const db = await getDb();
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const reports = await db.listContentReports({ status });
    res.json({ reports });
  } catch (err) {
    console.error('[admin/reports/list]', err);
    res.status(500).json({ error: 'Failed to load reports.' });
  }
});

router.patch('/reports/:id', async (req, res) => {
  try {
    const parsed = adminReportUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid report update.' });
      return;
    }
    const db = await getDb();
    const updated = await db.updateContentReport(String(req.params.id), parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    await writeAudit(db, req, 'MODERATION_REPORT_UPDATED', 'report', updated.id, parsed.data);
    res.json({ report: updated });
  } catch (err) {
    console.error('[admin/reports/patch]', err);
    res.status(500).json({ error: 'Failed to update report.' });
  }
});

// Documents & Storage Management
router.get('/documents', async (req, res) => {
  try {
    const db = await getDb();
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const userId = typeof req.query.userId === 'string' ? req.query.userId : '';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
    const offset = (page - 1) * limit;

    const data = await db.adminListFiles({ search, userId, limit, offset });
    res.json({ ...data, page, limit });
  } catch (err) {
    console.error('[admin/documents/list]', err);
    res.status(500).json({ error: 'Failed to load documents.' });
  }
});

router.delete('/documents/:id', async (req, res) => {
  try {
    const fileId = String(req.params.id);
    const db = await getDb();
    const deleted = await db.adminDeleteFile(fileId);
    if (!deleted) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    deleteStoredFile(deleted.userId, deleted.storageKey);
    await writeAudit(db, req, 'DOCUMENT_DELETED', 'document', fileId, {
      ownerId: deleted.userId,
    });
    res.json({ ok: true });
  } catch (err) {
    console.error('[admin/documents/delete]', err);
    res.status(500).json({ error: 'Failed to delete document.' });
  }
});

// Agent Management
router.get('/agents', async (_req, res) => {
  try {
    const db = await getDb();
    const agents = await db.listAgents({ includeDisabled: true });
    res.json({ agents });
  } catch (err) {
    console.error('[admin/agents/list]', err);
    res.status(500).json({ error: 'Failed to load agents.' });
  }
});

router.post('/agents', async (req, res) => {
  try {
    const parsed = adminUpsertAgentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid agent payload.' });
      return;
    }
    const db = await getDb();
    const slug =
      parsed.data.id ||
      parsed.data.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48) ||
      `agent-${crypto.randomUUID().slice(0, 8)}`;

    const existing = await db.getAgent(slug);
    if (existing) {
      res.status(409).json({ error: `An agent with identifier "${slug}" already exists.` });
      return;
    }

    const now = new Date().toISOString();
    const agent = await db.upsertAgent({
      ...parsed.data,
      id: slug,
      createdAt: now,
      updatedAt: now,
    });
    await writeAudit(db, req, 'AGENT_CREATED', 'agent', agent.id, { name: agent.name });
    res.status(201).json({ agent });
  } catch (err) {
    console.error('[admin/agents/create]', err);
    res.status(500).json({ error: 'Failed to create agent.' });
  }
});

router.patch('/agents/:id', async (req, res) => {
  try {
    const agentId = String(req.params.id);
    const db = await getDb();
    const existing = await db.getAgent(agentId);
    if (!existing) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }

    const parsed = adminUpsertAgentSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid agent update.' });
      return;
    }

    const updated = await db.upsertAgent({
      ...existing,
      ...parsed.data,
      id: agentId,
      updatedAt: new Date().toISOString(),
    });
    await writeAudit(db, req, 'AGENT_UPDATED', 'agent', agentId, {
      name: updated.name,
      enabled: updated.enabled,
      userAvailable: updated.userAvailable,
    });
    res.json({ agent: updated });
  } catch (err) {
    console.error('[admin/agents/patch]', err);
    res.status(500).json({ error: 'Failed to update agent.' });
  }
});

router.delete('/agents/:id', async (req, res) => {
  try {
    const agentId = String(req.params.id);
    if (agentId === 'general') {
      res.status(400).json({ error: 'The core general assistant cannot be deleted (you can edit or disable it instead).' });
      return;
    }
    const db = await getDb();
    const deleted = await db.deleteAgent(agentId);
    if (!deleted) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }
    await writeAudit(db, req, 'AGENT_DELETED', 'agent', agentId);
    res.json({ ok: true });
  } catch (err) {
    console.error('[admin/agents/delete]', err);
    res.status(500).json({ error: 'Failed to delete agent.' });
  }
});

router.post('/agents/:id/test', async (req, res) => {
  try {
    const agentId = String(req.params.id);
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (prompt.length < 2) {
      res.status(400).json({ error: 'Enter a test prompt (min 2 characters).' });
      return;
    }
    const db = await getDb();
    const [agent, platformSettings] = await Promise.all([
      db.getAgent(agentId),
      db.getPlatformSettings(),
    ]);
    if (!agent) {
      res.status(404).json({ error: 'Agent not found.' });
      return;
    }

    const aiCfg = platformSettings.aiConfig || {};
    const systemInstruction = buildSystemPrompt({
      platformInstruction: aiCfg.systemInstruction,
      basePrompt: '',
      outputGuidance: aiCfg.maxOutputGuidance,
      agent,
      agentMode: agent.id,
      memories: [],
      memoryEnabled: false,
    });

    const gen = await runTextGeneration({
      endpoint: 'admin-agent-test',
      userId: req.user.id,
      model: aiCfg.defaultModel || 'nexus-fast',
      thinkingLevel: 'LOW',
      systemInstruction,
      contents: prompt,
      timeoutMs: aiCfg.timeoutMs || 25_000,
    });

    res.json({ output: gen.text, latencyMs: gen.latencyMs, usage: gen.usage });
  } catch (err) {
    const formatted = formatAiError(err);
    res.status(formatted.status).json({ error: formatted.message });
  }
});

// AI Configuration
router.get('/ai-config', async (_req, res) => {
  try {
    const db = await getDb();
    const settings = await db.getPlatformSettings();
    res.json({ aiConfig: settings.aiConfig });
  } catch (err) {
    console.error('[admin/ai-config/get]', err);
    res.status(500).json({ error: 'Failed to load AI configuration.' });
  }
});

router.put('/ai-config', async (req, res) => {
  try {
    const parsed = adminAiConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid AI config.' });
      return;
    }
    const db = await getDb();
    const updated = await db.updatePlatformSettings({ aiConfig: parsed.data });
    await writeAudit(db, req, 'AI_CONFIG_UPDATED', 'ai_config', 'global', parsed.data);
    res.json({ aiConfig: updated.aiConfig });
  } catch (err) {
    console.error('[admin/ai-config/put]', err);
    res.status(500).json({ error: 'Failed to save AI configuration.' });
  }
});

// Platform Settings
router.get('/settings', async (_req, res) => {
  try {
    const db = await getDb();
    const settings = await db.getPlatformSettings();
    res.json({ settings });
  } catch (err) {
    console.error('[admin/settings/get]', err);
    res.status(500).json({ error: 'Failed to load platform settings.' });
  }
});

router.put('/settings', async (req, res) => {
  try {
    const parsed = adminPlatformSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid platform settings.' });
      return;
    }
    const db = await getDb();
    const updated = await db.updatePlatformSettings(parsed.data);
    await writeAudit(db, req, 'PLATFORM_SETTINGS_UPDATED', 'platform_settings', 'global', {
      maintenanceMode: updated.maintenanceMode,
      registrationEnabled: updated.registrationEnabled,
      defaultDailyLimit: updated.defaultDailyLimit,
      defaultMonthlyLimit: updated.defaultMonthlyLimit,
      maxUploadBytes: updated.maxUploadBytes,
    });
    res.json({ settings: updated });
  } catch (err) {
    console.error('[admin/settings/put]', err);
    res.status(500).json({ error: 'Failed to update platform settings.' });
  }
});

// Announcements
router.get('/announcements', async (_req, res) => {
  try {
    const db = await getDb();
    const announcements = await db.listAnnouncements({ activeOnly: false });
    res.json({ announcements });
  } catch (err) {
    console.error('[admin/announcements/list]', err);
    res.status(500).json({ error: 'Failed to load announcements.' });
  }
});

router.post('/announcements', async (req, res) => {
  try {
    const parsed = adminAnnouncementSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid announcement.' });
      return;
    }
    const now = new Date().toISOString();
    const db = await getDb();
    const announcement = await db.createAnnouncement({
      id: crypto.randomUUID(),
      ...parsed.data,
      createdAt: now,
      updatedAt: now,
    });
    await writeAudit(db, req, 'ANNOUNCEMENT_CREATED', 'announcement', announcement.id, {
      title: announcement.title,
    });
    res.status(201).json({ announcement });
  } catch (err) {
    console.error('[admin/announcements/create]', err);
    res.status(500).json({ error: 'Failed to create announcement.' });
  }
});

router.patch('/announcements/:id', async (req, res) => {
  try {
    const parsed = adminAnnouncementSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update.' });
      return;
    }
    const db = await getDb();
    const updated = await db.updateAnnouncement(String(req.params.id), parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    await writeAudit(db, req, 'ANNOUNCEMENT_UPDATED', 'announcement', updated.id, parsed.data);
    res.json({ announcement: updated });
  } catch (err) {
    console.error('[admin/announcements/patch]', err);
    res.status(500).json({ error: 'Failed to update announcement.' });
  }
});

router.delete('/announcements/:id', async (req, res) => {
  try {
    const id = String(req.params.id);
    const db = await getDb();
    const deleted = await db.deleteAnnouncement(id);
    if (!deleted) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    await writeAudit(db, req, 'ANNOUNCEMENT_DELETED', 'announcement', id);
    res.json({ ok: true });
  } catch (err) {
    console.error('[admin/announcements/delete]', err);
    res.status(500).json({ error: 'Failed to delete announcement.' });
  }
});

// Analytics
router.get('/analytics', async (req, res) => {
  try {
    const days = Math.min(365, Math.max(1, Number(req.query.days) || 30));
    const db = await getDb();
    const analytics = await db.adminGetAnalytics({ days });
    res.json({ analytics, days });
  } catch (err) {
    console.error('[admin/analytics]', err);
    res.status(500).json({ error: 'Failed to load analytics.' });
  }
});

// Audit Logs (immutable, read-only)
router.get('/audit-logs', async (req, res) => {
  try {
    const actionType = typeof req.query.actionType === 'string' ? req.query.actionType : '';
    const adminId = typeof req.query.adminId === 'string' ? req.query.adminId : '';
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const db = await getDb();
    const data = await db.listAuditLogs({ actionType, adminId, limit, offset });
    res.json(data);
  } catch (err) {
    console.error('[admin/audit-logs]', err);
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

export default router;
