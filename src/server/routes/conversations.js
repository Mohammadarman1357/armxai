import crypto from 'node:crypto';
import { Router } from 'express';
import { enforceMaintenanceForUsers, requireAuth } from '../auth/middleware.js';
import { getDb } from '../db/index.js';
import {
  messageFeedbackSchema,
  reportContentSchema,
  updateConversationSchema,
} from '../validations.js';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const db = await getDb();
    const conversations = await db.listConversations(req.user.id, search, 60);
    res.json({ conversations });
  } catch (err) {
    console.error('[conversations/list]', err);
    res.status(500).json({ error: 'Failed to load conversations.' });
  }
});

router.get('/:id', requireAuth, async (req, res) => {
  try {
    const db = await getDb();
    const conv = await db.getConversation(req.user.id, String(req.params.id));
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const messages = await db.listMessages(req.user.id, conv.id, 150);
    res.json({ conversation: conv, messages });
  } catch (err) {
    console.error('[conversations/get]', err);
    res.status(500).json({ error: 'Failed to load conversation.' });
  }
});

router.patch('/:id', requireAuth, enforceMaintenanceForUsers, async (req, res) => {
  try {
    const parsed = updateConversationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update payload.' });
      return;
    }
    const db = await getDb();
    const updated = await db.updateConversation(req.user.id, String(req.params.id), parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ conversation: updated });
  } catch (err) {
    console.error('[conversations/patch]', err);
    res.status(500).json({ error: 'Failed to update conversation.' });
  }
});

router.patch(
  '/:id/messages/:messageId/feedback',
  requireAuth,
  enforceMaintenanceForUsers,
  async (req, res) => {
    try {
      const parsed = messageFeedbackSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid feedback value.' });
        return;
      }
      const db = await getDb();
      const updated = await db.updateMessageFeedback(
        req.user.id,
        String(req.params.id),
        String(req.params.messageId),
        parsed.data.feedback,
      );
      if (!updated) {
        res.status(404).json({ error: 'Assistant message not found.' });
        return;
      }
      res.json({ message: updated });
    } catch (err) {
      console.error('[conversations/feedback]', err);
      res.status(500).json({ error: 'Failed to save feedback.' });
    }
  },
);

router.post('/:id/report', requireAuth, async (req, res) => {
  try {
    const parsed = reportContentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid report.' });
      return;
    }
    const db = await getDb();
    const conv = await db.getConversation(req.user.id, String(req.params.id));
    if (!conv) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const now = new Date().toISOString();
    const report = await db.createContentReport({
      id: crypto.randomUUID(),
      userId: req.user.id,
      conversationId: conv.id,
      messageId: parsed.data.messageId || null,
      reason: parsed.data.reason,
      status: 'open',
      notes: '',
      createdAt: now,
      updatedAt: now,
    });
    res.status(201).json({ report });
  } catch (err) {
    console.error('[conversations/report]', err);
    res.status(500).json({ error: 'Failed to submit report.' });
  }
});

router.delete('/:id', requireAuth, enforceMaintenanceForUsers, async (req, res) => {
  try {
    const db = await getDb();
    const deleted = await db.deleteConversation(req.user.id, String(req.params.id));
    if (!deleted) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('[conversations/delete]', err);
    res.status(500).json({ error: 'Failed to delete conversation.' });
  }
});

export default router;
