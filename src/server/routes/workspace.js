import crypto from 'node:crypto';
import { Type } from '@google/genai';
import { Router } from 'express';
import { z } from 'zod';
import { formatAiError, toPublicModelId } from '../ai/client.js';
import { runStructuredGeneration } from '../ai/engine.js';
import {
  aiRateLimiter,
  enforceMaintenanceForUsers,
  enforceUserUsageQuota,
  requireAuth,
} from '../auth/middleware.js';
import { getActiveDatabaseBackend, getDb } from '../db/index.js';
import {
  createMemorySchema,
  createSavedItemSchema,
  createTaskSchema,
  generateTasksSchema,
  settingsSchema,
  updateMemorySchema,
  updateTaskSchema,
} from '../validations.js';

const generatedTasksPlanSchema = z
  .array(
    z.object({
      title: z.string().trim().min(1).max(200),
      description: z.string().trim().max(1500).optional().default(''),
      priority: z.enum(['low', 'medium', 'high']).catch('medium'),
      dueDate: z.string().trim().max(40).nullable().optional(),
    }),
  )
  .min(1)
  .max(12);

const router = Router();

// Public non-sensitive platform configuration (announcements, FAQs, registration & maintenance gates)
router.get('/public/config', async (_req, res) => {
  try {
    const db = await getDb();
    const [settings, announcements] = await Promise.all([
      db.getPlatformSettings(),
      db.listAnnouncements({ activeOnly: true, audience: 'public' }),
    ]);
    res.json({
      platformName: settings.platformName,
      tagline: settings.tagline,
      maintenanceMode: settings.maintenanceMode,
      registrationEnabled: settings.registrationEnabled,
      faqItems: (settings.faqItems || []).filter((f) => f.visible),
      announcements,
    });
  } catch (err) {
    console.error('[public/config]', err);
    res.status(500).json({ error: 'Failed to load platform configuration.' });
  }
});

// Active announcements & limits for signed-in users
router.get('/announcements', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    const [announcements, settings, usageWindow] = await Promise.all([
      db.listAnnouncements({ activeOnly: true, audience: 'users' }),
      db.getPlatformSettings(),
      db.getUserUsageWindowCounts(req.user.id),
    ]);
    res.json({
      announcements,
      maintenanceMode: settings.maintenanceMode,
      limits: {
        dailyLimit: req.user.dailyLimit ?? settings.defaultDailyLimit,
        monthlyLimit: req.user.monthlyLimit ?? settings.defaultMonthlyLimit,
        dailyUsed: usageWindow.dailyRequests,
        monthlyUsed: usageWindow.monthlyRequests,
        maxUploadBytes: settings.maxUploadBytes,
      },
    });
  } catch (err) {
    console.error('[announcements/list]', err);
    res.status(500).json({ error: 'Failed to load platform updates.' });
  }
});

// Agents metadata (loaded dynamically from DB; only enabled & user-available for non-admins)
router.get('/agents', requireAuth, async (_req, res) => {
  try {
    const db = await getDb();
    const agents = await db.listAgents({ includeDisabled: false });
    res.json({ agents });
  } catch (err) {
    console.error('[agents/list]', err);
    res.status(500).json({ error: 'Failed to load AI agents.' });
  }
});

// Tasks
router.get('/tasks', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    const tasks = await db.listTasks(req.user.id);
    res.json({ tasks });
  } catch (err) {
    console.error('[tasks/list]', err);
    res.status(500).json({ error: 'Failed to load tasks.' });
  }
});

router.post('/tasks', requireAuth, enforceMaintenanceForUsers, async (req, res) => {
  try {
    const parsed = createTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task.' });
      return;
    }
    const now = new Date().toISOString();
    const db = await getDb();
    const task = await db.createTask({
      id: crypto.randomUUID(),
      userId: req.user.id,
      title: parsed.data.title,
      description: parsed.data.description,
      priority: parsed.data.priority,
      status: parsed.data.status,
      dueDate: parsed.data.dueDate,
      category: parsed.data.category,
      planGroup: null,
      createdAt: now,
      updatedAt: now,
    });
    res.status(201).json({ task });
  } catch (err) {
    console.error('[tasks/create]', err);
    res.status(500).json({ error: 'Failed to create task.' });
  }
});

router.post('/tasks/generate', requireAuth, enforceMaintenanceForUsers, aiRateLimiter, async (req, res) => {
  try {
    const parsed = generateTasksSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid plan goal.' });
      return;
    }

    const userId = req.user.id;
    const db = await getDb();
    const quota = await enforceUserUsageQuota({ user: req.user, db });
    if (!quota.allowed) {
      res.status(429).json({ error: quota.error });
      return;
    }

    const settings = await db.getUserSettings(userId);
    const publicModel = toPublicModelId(settings.defaultModel);

    const gen = await runStructuredGeneration({
      endpoint: 'task-planner',
      userId,
      model: publicModel,
      thinkingLevel: 'LOW',
      systemInstruction:
        'You are an expert project and study planner inside Armx AI. Produce clear, sequenced tasks with concrete outcomes without greetings or self-introductions.',
      prompt: `Create a structured, realistic, actionable plan of 5 to 8 tasks for this goal:
Goal: ${parsed.data.goal}
Timeframe: ${parsed.data.timeframe}
Category: ${parsed.data.category}`,
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING, description: 'Clear actionable task title.' },
            description: { type: Type.STRING, description: 'Concrete deliverable or step details.' },
            priority: { type: Type.STRING, description: 'low, medium, or high' },
            dueDate: { type: Type.STRING, description: 'Suggested relative day or ISO date string.' },
          },
          required: ['title', 'description', 'priority'],
        },
      },
      validator: generatedTasksPlanSchema,
    });

    const now = new Date().toISOString();
    const planTasks = gen.data.slice(0, 10).map((item) => ({
      id: crypto.randomUUID(),
      userId,
      title: item.title,
      description: item.description,
      priority: item.priority,
      status: 'todo',
      dueDate: item.dueDate ? item.dueDate.slice(0, 40) : null,
      category: parsed.data.category,
      planGroup: parsed.data.goal.slice(0, 60),
      createdAt: now,
      updatedAt: now,
    }));

    const savedTasks = parsed.data.saveDirectly
      ? await db.createTasksBatch(planTasks)
      : planTasks;

    await db.recordUsage({
      id: crypto.randomUUID(),
      userId,
      endpoint: 'task-planner',
      model: gen.model,
      agentMode: 'planner',
      status: 'success',
      errorCategory: null,
      promptTokens: gen.usage.promptTokens,
      outputTokens: gen.usage.outputTokens,
      totalTokens: gen.usage.totalTokens,
      latencyMs: gen.latencyMs,
      createdAt: now,
    });

    res.status(201).json({ tasks: savedTasks });
  } catch (err) {
    const formatted = formatAiError(err);
    res.status(formatted.status).json({
      error: formatted.message,
      category: formatted.category,
      retryable: formatted.retryable,
    });
  }
});

router.patch('/tasks/:id', requireAuth, enforceMaintenanceForUsers, async (req, res) => {
  try {
    const parsed = updateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid task update.' });
      return;
    }
    const db = await getDb();
    const updated = await db.updateTask(req.user.id, String(req.params.id), parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json({ task: updated });
  } catch (err) {
    console.error('[tasks/patch]', err);
    res.status(500).json({ error: 'Failed to update task.' });
  }
});

router.delete('/tasks/:id', requireAuth, enforceMaintenanceForUsers, async (req, res) => {
  try {
    const db = await getDb();
    const deleted = await db.deleteTask(req.user.id, String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('[tasks/delete]', err);
    res.status(500).json({ error: 'Failed to delete task.' });
  }
});

// AI Memories
router.get('/memories', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    const memories = await db.listMemories(req.user.id);
    res.json({ memories });
  } catch (err) {
    console.error('[memories/list]', err);
    res.status(500).json({ error: 'Failed to load memories.' });
  }
});

router.post('/memories', requireAuth, enforceMaintenanceForUsers, async (req, res) => {
  try {
    const parsed = createMemorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid memory.' });
      return;
    }
    const now = new Date().toISOString();
    const db = await getDb();
    const memory = await db.createMemory({
      id: crypto.randomUUID(),
      userId: req.user.id,
      category: parsed.data.category,
      content: parsed.data.content,
      source: 'manual',
      enabled: parsed.data.enabled,
      createdAt: now,
      updatedAt: now,
    });
    res.status(201).json({ memory });
  } catch (err) {
    console.error('[memories/create]', err);
    res.status(500).json({ error: 'Failed to save memory.' });
  }
});

router.patch('/memories/:id', requireAuth, enforceMaintenanceForUsers, async (req, res) => {
  try {
    const parsed = updateMemorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid memory update.' });
      return;
    }
    const db = await getDb();
    const memory = await db.updateMemory(req.user.id, String(req.params.id), parsed.data);
    if (!memory) {
      res.status(404).json({ error: 'Memory not found.' });
      return;
    }
    res.json({ memory });
  } catch (err) {
    console.error('[memories/patch]', err);
    res.status(500).json({ error: 'Failed to update memory.' });
  }
});

router.delete('/memories/:id', requireAuth, enforceMaintenanceForUsers, async (req, res) => {
  try {
    const db = await getDb();
    const deleted = await db.deleteMemory(req.user.id, String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Memory not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('[memories/delete]', err);
    res.status(500).json({ error: 'Failed to delete memory.' });
  }
});

router.delete('/memories', requireAuth, enforceMaintenanceForUsers, async (req, res) => {
  try {
    const db = await getDb();
    await db.clearMemories(req.user.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('[memories/clear]', err);
    res.status(500).json({ error: 'Failed to clear memories.' });
  }
});

// Saved Items
router.get('/saved', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    const items = await db.listSavedItems(req.user.id);
    res.json({ items });
  } catch (err) {
    console.error('[saved/list]', err);
    res.status(500).json({ error: 'Failed to load saved items.' });
  }
});

router.post('/saved', requireAuth, enforceMaintenanceForUsers, async (req, res) => {
  try {
    const parsed = createSavedItemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid saved item.' });
      return;
    }
    const db = await getDb();
    const item = await db.createSavedItem({
      id: crypto.randomUUID(),
      userId: req.user.id,
      title: parsed.data.title,
      type: parsed.data.type,
      content: parsed.data.content,
      tags: parsed.data.tags,
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ item });
  } catch (err) {
    console.error('[saved/create]', err);
    res.status(500).json({ error: 'Failed to save item.' });
  }
});

router.delete('/saved/:id', requireAuth, enforceMaintenanceForUsers, async (req, res) => {
  try {
    const db = await getDb();
    const deleted = await db.deleteSavedItem(req.user.id, String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Saved item not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('[saved/delete]', err);
    res.status(500).json({ error: 'Failed to delete saved item.' });
  }
});

// Settings
router.get('/settings', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    const settings = await db.getUserSettings(req.user.id);
    res.json({
      settings,
      databaseBackend: getActiveDatabaseBackend(),
    });
  } catch (err) {
    console.error('[settings/get]', err);
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

router.put('/settings', requireAuth, enforceMaintenanceForUsers, async (req, res) => {
  try {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid settings.' });
      return;
    }
    const db = await getDb();
    const existing = await db.getUserSettings(req.user.id);
    const updated = await db.upsertUserSettings({
      userId: req.user.id,
      ...parsed.data,
      hasGreeted: Boolean(existing?.hasGreeted),
      updatedAt: new Date().toISOString(),
    });
    res.json({ settings: updated });
  } catch (err) {
    console.error('[settings/put]', err);
    res.status(500).json({ error: 'Failed to save settings.' });
  }
});

// Usage Analytics
router.get('/usage', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    const [usage, settings, counts] = await Promise.all([
      db.getUsageSummary(req.user.id),
      db.getPlatformSettings(),
      db.getUserUsageWindowCounts(req.user.id),
    ]);
    res.json({
      usage,
      limits: {
        dailyLimit: req.user.dailyLimit ?? settings.defaultDailyLimit,
        monthlyLimit: req.user.monthlyLimit ?? settings.defaultMonthlyLimit,
        dailyUsed: counts.dailyRequests,
        monthlyUsed: counts.monthlyRequests,
      },
    });
  } catch (err) {
    console.error('[usage/get]', err);
    res.status(500).json({ error: 'Failed to load usage analytics.' });
  }
});

export default router;
