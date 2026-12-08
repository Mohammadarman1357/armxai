import { MongoClient } from 'mongodb';
import { toPublicModelId } from '../ai/client.js';
import { createDefaultPlatformSettings } from '../defaults.js';

function defaultSettings(userId) {
  return {
    userId,
    defaultModel: 'nexus-core',
    thinkingLevel: 'MEDIUM',
    systemPrompt:
      'You are Armx AI, a precise, helpful, and transparent personal AI agent. Prioritize accuracy, clear formatting, and concise reasoning.',
    memoryEnabled: true,
    hasGreeted: false,
    theme: 'dark',
    updatedAt: new Date().toISOString(),
  };
}

function toSafePublicUser(user) {
  if (!user) return null;
  const { _id: _omit, passwordHash: _ph, ...safe } = user;
  return {
    status: 'active',
    dailyLimit: null,
    monthlyLimit: null,
    lastLoginAt: null,
    ...safe,
    role: safe.role === 'admin' ? 'admin' : 'user',
  };
}

export class MongoStore {
  constructor(uri) {
    this.client = new MongoClient(uri);
    this.db = null;
  }

  async init() {
    await this.client.connect();
    this.db = this.client.db('nexus_ai');
    await Promise.all([
      this.db.collection('users').createIndex({ email: 1 }, { unique: true }),
      this.db.collection('sessions').createIndex({ tokenHash: 1 }, { unique: true }),
      this.db.collection('sessions').createIndex({ userId: 1 }),
      this.db.collection('conversations').createIndex({ userId: 1, updatedAt: -1 }),
      this.db.collection('messages').createIndex({ userId: 1, conversationId: 1, createdAt: 1 }),
      this.db.collection('ai_memories').createIndex({ userId: 1, createdAt: -1 }),
      this.db.collection('uploaded_files').createIndex({ userId: 1, createdAt: -1 }),
      this.db.collection('tasks').createIndex({ userId: 1, createdAt: -1 }),
      this.db.collection('saved_items').createIndex({ userId: 1, createdAt: -1 }),
      this.db.collection('usage_records').createIndex({ userId: 1, createdAt: -1 }),
      this.db.collection('usage_records').createIndex({ createdAt: -1 }),
      this.db.collection('agents').createIndex({ sortOrder: 1 }),
      this.db.collection('audit_logs').createIndex({ createdAt: -1 }),
      this.db.collection('announcements').createIndex({ createdAt: -1 }),
    ]);
  }

  async createUser(user) {
    const record = {
      status: 'active',
      dailyLimit: null,
      monthlyLimit: null,
      lastLoginAt: null,
      ...user,
    };
    await this.db.collection('users').insertOne({ ...record });
    return record;
  }

  async findUserByEmail(email) {
    const doc = await this.db
      .collection('users')
      .findOne({ email: email.toLowerCase() }, { projection: { _id: 0 } });
    if (!doc) return null;
    return {
      status: 'active',
      dailyLimit: null,
      monthlyLimit: null,
      lastLoginAt: null,
      ...doc,
    };
  }

  async findUserById(id) {
    const doc = await this.db.collection('users').findOne({ id }, { projection: { _id: 0 } });
    if (!doc) return null;
    return {
      status: 'active',
      dailyLimit: null,
      monthlyLimit: null,
      lastLoginAt: null,
      ...doc,
    };
  }

  async countAdmins() {
    return this.db.collection('users').countDocuments({ role: 'admin' });
  }

  async updateUserProfile(userId, name) {
    await this.db
      .collection('users')
      .updateOne({ id: userId }, { $set: { name, updatedAt: new Date().toISOString() } });
    return this.findUserById(userId);
  }

  async updateUserPassword(userId, passwordHash) {
    await this.db
      .collection('users')
      .updateOne({ id: userId }, { $set: { passwordHash, updatedAt: new Date().toISOString() } });
  }

  async updateUserLastLogin(userId, timestamp) {
    await this.db.collection('users').updateOne({ id: userId }, { $set: { lastLoginAt: timestamp } });
  }

  async listUsers({ search = '', status = 'all', dateFrom = '', dateTo = '', page = 1, limit = 25 } = {}) {
    const filter = {};
    if (search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { email: { $regex: escaped, $options: 'i' } },
      ];
    }
    if (status && status !== 'all') {
      filter.status = status;
    }
    if (dateFrom || dateTo) {
      filter.createdAt = {};
      if (dateFrom) filter.createdAt.$gte = dateFrom;
      if (dateTo) filter.createdAt.$lte = dateTo;
    }
    const total = await this.db.collection('users').countDocuments(filter);
    const docs = await this.db
      .collection('users')
      .find(filter, { projection: { _id: 0, passwordHash: 0 } })
      .sort({ createdAt: -1 })
      .skip(Math.max(0, (page - 1) * limit))
      .limit(limit)
      .toArray();
    return {
      users: docs.map((d) => toSafePublicUser(d)),
      total,
      page,
      limit,
    };
  }

  async updateUserAdmin(userId, patch) {
    const existing = await this.findUserById(userId);
    if (!existing) return null;
    const nextPatch = { updatedAt: new Date().toISOString() };
    if (patch.name !== undefined) nextPatch.name = patch.name;
    if (patch.status !== undefined) nextPatch.status = patch.status;
    if (patch.dailyLimit !== undefined) nextPatch.dailyLimit = patch.dailyLimit;
    if (patch.monthlyLimit !== undefined) nextPatch.monthlyLimit = patch.monthlyLimit;
    await this.db.collection('users').updateOne({ id: userId }, { $set: nextPatch });
    return toSafePublicUser(await this.findUserById(userId));
  }

  async deleteUser(userId) {
    const res = await this.db.collection('users').deleteOne({ id: userId });
    await Promise.all([
      this.db.collection('sessions').deleteMany({ userId }),
      this.db.collection('user_settings').deleteMany({ userId }),
      this.db.collection('conversations').deleteMany({ userId }),
      this.db.collection('messages').deleteMany({ userId }),
      this.db.collection('ai_memories').deleteMany({ userId }),
      this.db.collection('uploaded_files').deleteMany({ userId }),
      this.db.collection('tasks').deleteMany({ userId }),
      this.db.collection('saved_items').deleteMany({ userId }),
      this.db.collection('usage_records').deleteMany({ userId }),
    ]);
    return res.deletedCount > 0;
  }

  async createSession(session) {
    await this.db.collection('sessions').insertOne({ ...session });
  }

  async findSessionByTokenHash(tokenHash) {
    const doc = await this.db.collection('sessions').findOne({ tokenHash }, { projection: { _id: 0 } });
    return doc ? { ...doc } : null;
  }

  async listUserSessions(userId) {
    return this.db
      .collection('sessions')
      .find({ userId }, { projection: { _id: 0, tokenHash: 0 } })
      .sort({ createdAt: -1 })
      .limit(20)
      .toArray();
  }

  async deleteSessionByTokenHash(tokenHash) {
    await this.db.collection('sessions').deleteOne({ tokenHash });
  }

  async deleteUserSessions(userId) {
    await this.db.collection('sessions').deleteMany({ userId });
  }

  async getUserSettings(userId) {
    const doc = await this.db.collection('user_settings').findOne({ userId });
    if (!doc) {
      const hasPriorAssistant = await this.hasUserAssistantMessages(userId);
      const defaults = {
        ...defaultSettings(userId),
        hasGreeted: hasPriorAssistant,
      };
      await this.upsertUserSettings(defaults);
      return defaults;
    }
    let hasGreeted = Boolean(doc.hasGreeted);
    if (!hasGreeted) {
      const hasPriorAssistant = await this.hasUserAssistantMessages(userId);
      if (hasPriorAssistant) {
        hasGreeted = true;
        await this.markUserGreeted(userId);
      }
    }
    return {
      userId: doc.userId,
      defaultModel: toPublicModelId(doc.defaultModel),
      thinkingLevel: doc.thinkingLevel,
      systemPrompt: doc.systemPrompt,
      memoryEnabled: doc.memoryEnabled,
      hasGreeted,
      theme: doc.theme,
      updatedAt: doc.updatedAt,
    };
  }

  async upsertUserSettings(settings) {
    const existing = await this.db
      .collection('user_settings')
      .findOne({ userId: settings.userId }, { projection: { _id: 0, hasGreeted: 1 } });
    const next = {
      hasGreeted: Boolean(existing?.hasGreeted),
      ...settings,
    };
    await this.db
      .collection('user_settings')
      .updateOne({ userId: settings.userId }, { $set: next }, { upsert: true });
    return next;
  }

  async hasUserAssistantMessages(userId) {
    const doc = await this.db
      .collection('messages')
      .findOne({ userId, role: 'assistant' }, { projection: { _id: 1 } });
    return Boolean(doc);
  }

  async markUserGreeted(userId) {
    const now = new Date().toISOString();
    const doc = await this.db.collection('user_settings').findOne({ userId });
    if (!doc) {
      const defaults = {
        ...defaultSettings(userId),
        hasGreeted: true,
        updatedAt: now,
      };
      await this.db
        .collection('user_settings')
        .updateOne({ userId }, { $set: defaults }, { upsert: true });
      return defaults;
    }
    if (!doc.hasGreeted) {
      await this.db
        .collection('user_settings')
        .updateOne({ userId }, { $set: { hasGreeted: true, updatedAt: now } });
    }
    return {
      userId: doc.userId,
      defaultModel: toPublicModelId(doc.defaultModel),
      thinkingLevel: doc.thinkingLevel,
      systemPrompt: doc.systemPrompt,
      memoryEnabled: doc.memoryEnabled,
      hasGreeted: true,
      theme: doc.theme,
      updatedAt: now,
    };
  }

  async listConversations(userId, search = '', limit = 50) {
    const filter = { userId };
    if (search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.title = { $regex: escaped, $options: 'i' };
    }
    return this.db
      .collection('conversations')
      .find(filter, { projection: { _id: 0 } })
      .sort({ pinned: -1, updatedAt: -1 })
      .limit(limit)
      .toArray();
  }

  async getConversation(userId, conversationId) {
    return this.db
      .collection('conversations')
      .findOne({ id: conversationId, userId }, { projection: { _id: 0 } });
  }

  async createConversation(conv) {
    await this.db.collection('conversations').insertOne({ ...conv });
    return conv;
  }

  async updateConversation(userId, conversationId, patch) {
    const nextPatch = { ...patch, updatedAt: patch.updatedAt ?? new Date().toISOString() };
    await this.db
      .collection('conversations')
      .updateOne({ id: conversationId, userId }, { $set: nextPatch });
    return this.getConversation(userId, conversationId);
  }

  async deleteConversation(userId, conversationId) {
    const res = await this.db
      .collection('conversations')
      .deleteOne({ id: conversationId, userId });
    await this.db.collection('messages').deleteMany({ conversationId, userId });
    return res.deletedCount > 0;
  }

  async listMessages(userId, conversationId, limit = 100) {
    const docs = await this.db
      .collection('messages')
      .find({ userId, conversationId }, { projection: { _id: 0 } })
      .sort({ createdAt: 1, _id: 1 })
      .limit(limit)
      .toArray();
    return docs.map((d) => ({ feedback: null, ...d }));
  }

  async createMessage(msg) {
    const doc = { feedback: null, ...msg };
    await this.db.collection('messages').insertOne({ ...doc });
    return doc;
  }

  async updateMessageContent(userId, messageId, content) {
    await this.db
      .collection('messages')
      .updateOne({ id: messageId, userId }, { $set: { content } });
    return this.db
      .collection('messages')
      .findOne({ id: messageId, userId }, { projection: { _id: 0 } });
  }

  async updateMessageFeedback(userId, conversationId, messageId, feedback) {
    await this.db
      .collection('messages')
      .updateOne(
        { id: messageId, conversationId, userId, role: 'assistant' },
        { $set: { feedback } },
      );
    return this.db
      .collection('messages')
      .findOne({ id: messageId, conversationId, userId }, { projection: { _id: 0 } });
  }

  async deleteMessagesAfter(userId, conversationId, createdAt) {
    await this.db
      .collection('messages')
      .deleteMany({ userId, conversationId, createdAt: { $gt: createdAt } });
  }

  async listMemories(userId) {
    return this.db
      .collection('ai_memories')
      .find({ userId }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async createMemory(memory) {
    await this.db.collection('ai_memories').insertOne({ ...memory });
    return memory;
  }

  async updateMemory(userId, memoryId, patch) {
    await this.db
      .collection('ai_memories')
      .updateOne(
        { id: memoryId, userId },
        { $set: { ...patch, updatedAt: patch.updatedAt ?? new Date().toISOString() } },
      );
    return this.db
      .collection('ai_memories')
      .findOne({ id: memoryId, userId }, { projection: { _id: 0 } });
  }

  async deleteMemory(userId, memoryId) {
    const res = await this.db.collection('ai_memories').deleteOne({ id: memoryId, userId });
    return res.deletedCount > 0;
  }

  async clearMemories(userId) {
    await this.db.collection('ai_memories').deleteMany({ userId });
  }

  async listFiles(userId) {
    return this.db
      .collection('uploaded_files')
      .find({ userId }, { projection: { _id: 0, storageKey: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async getFile(userId, fileId) {
    return this.db
      .collection('uploaded_files')
      .findOne({ id: fileId, userId }, { projection: { _id: 0 } });
  }

  async createFile(file) {
    await this.db.collection('uploaded_files').insertOne({ ...file });
    const { storageKey: _k, ...pub } = file;
    return pub;
  }

  async updateFileSummary(userId, fileId, summary) {
    await this.db
      .collection('uploaded_files')
      .updateOne({ id: fileId, userId }, { $set: { summary } });
  }

  async deleteFile(userId, fileId) {
    const doc = await this.getFile(userId, fileId);
    if (!doc) return null;
    await this.db.collection('uploaded_files').deleteOne({ id: fileId, userId });
    return doc;
  }

  async listTasks(userId) {
    return this.db
      .collection('tasks')
      .find({ userId }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async createTask(task) {
    await this.db.collection('tasks').insertOne({ ...task });
    return task;
  }

  async createTasksBatch(tasks) {
    if (tasks.length > 0) {
      await this.db.collection('tasks').insertMany(tasks.map((t) => ({ ...t })));
    }
    return tasks;
  }

  async updateTask(userId, taskId, patch) {
    await this.db
      .collection('tasks')
      .updateOne(
        { id: taskId, userId },
        { $set: { ...patch, updatedAt: patch.updatedAt ?? new Date().toISOString() } },
      );
    return this.db
      .collection('tasks')
      .findOne({ id: taskId, userId }, { projection: { _id: 0 } });
  }

  async deleteTask(userId, taskId) {
    const res = await this.db.collection('tasks').deleteOne({ id: taskId, userId });
    return res.deletedCount > 0;
  }

  async listSavedItems(userId) {
    return this.db
      .collection('saved_items')
      .find({ userId }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async createSavedItem(item) {
    await this.db.collection('saved_items').insertOne({ ...item });
    return item;
  }

  async deleteSavedItem(userId, itemId) {
    const res = await this.db.collection('saved_items').deleteOne({ id: itemId, userId });
    return res.deletedCount > 0;
  }

  async recordUsage(record) {
    await this.db.collection('usage_records').insertOne({
      agentMode: 'general',
      status: 'success',
      errorCategory: null,
      ...record,
    });
  }

  async getUserUsageWindowCounts(userId, agentMode = null) {
    const now = new Date();
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const [dailyRequests, monthlyRequests, agentDailyRequests] = await Promise.all([
      this.db.collection('usage_records').countDocuments({ userId, createdAt: { $gte: dayStart } }),
      this.db.collection('usage_records').countDocuments({ userId, createdAt: { $gte: monthStart } }),
      agentMode
        ? this.db.collection('usage_records').countDocuments({ userId, agentMode, createdAt: { $gte: dayStart } })
        : Promise.resolve(0),
    ]);
    return { dailyRequests, monthlyRequests, agentDailyRequests };
  }

  async getUsageSummary(userId) {
    const recent = await this.db
      .collection('usage_records')
      .find({ userId }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray();

    let totalTokens = 0;
    let promptTokens = 0;
    let outputTokens = 0;
    let latencySum = 0;
    const modelMap = new Map();
    const endpointMap = new Map();

    for (const r of recent) {
      const publicModel = toPublicModelId(r.model);
      totalTokens += r.totalTokens;
      promptTokens += r.promptTokens;
      outputTokens += r.outputTokens;
      latencySum += r.latencyMs;

      const m = modelMap.get(publicModel) ?? { requests: 0, tokens: 0 };
      m.requests += 1;
      m.tokens += r.totalTokens;
      modelMap.set(publicModel, m);

      const e = endpointMap.get(r.endpoint) ?? { requests: 0, tokens: 0 };
      e.requests += 1;
      e.tokens += r.totalTokens;
      endpointMap.set(r.endpoint, e);
    }

    return {
      totalRequests: recent.length,
      totalTokens,
      promptTokens,
      outputTokens,
      avgLatencyMs: recent.length > 0 ? Math.round(latencySum / recent.length) : 0,
      byModel: Array.from(modelMap.entries()).map(([model, v]) => ({ model, ...v })),
      byEndpoint: Array.from(endpointMap.entries()).map(([endpoint, v]) => ({ endpoint, ...v })),
      recent: recent.slice(0, 25).map((r) => ({ ...r, model: toPublicModelId(r.model) })),
    };
  }

  // Agents
  async listAgents({ includeDisabled = false } = {}) {
    const filter = includeDisabled ? {} : { enabled: true, userAvailable: true };
    return this.db
      .collection('agents')
      .find(filter, { projection: { _id: 0 } })
      .sort({ sortOrder: 1, createdAt: 1 })
      .toArray();
  }

  async getAgent(id) {
    return this.db.collection('agents').findOne({ id }, { projection: { _id: 0 } });
  }

  async upsertAgent(agent) {
    if (agent.isDefault) {
      await this.db.collection('agents').updateMany({}, { $set: { isDefault: false } });
    }
    await this.db
      .collection('agents')
      .updateOne({ id: agent.id }, { $set: { ...agent } }, { upsert: true });
    return this.getAgent(agent.id);
  }

  async deleteAgent(id) {
    const res = await this.db.collection('agents').deleteOne({ id });
    return res.deletedCount > 0;
  }

  // Platform settings
  async getPlatformSettings() {
    const doc = await this.db
      .collection('platform_settings')
      .findOne({ id: 'global' }, { projection: { _id: 0 } });
    if (!doc) {
      const defaults = createDefaultPlatformSettings();
      await this.updatePlatformSettings(defaults);
      return defaults;
    }
    const defaults = createDefaultPlatformSettings();
    return {
      ...defaults,
      ...doc,
      aiConfig: {
        ...defaults.aiConfig,
        ...(doc.aiConfig || {}),
      },
    };
  }

  async updatePlatformSettings(patch) {
    const existing = await this.db
      .collection('platform_settings')
      .findOne({ id: 'global' }, { projection: { _id: 0 } });
    const defaults = createDefaultPlatformSettings();
    const base = existing || defaults;
    const next = {
      ...defaults,
      ...base,
      ...patch,
      id: 'global',
      aiConfig: {
        ...defaults.aiConfig,
        ...(base.aiConfig || {}),
        ...(patch.aiConfig || {}),
      },
      updatedAt: new Date().toISOString(),
    };
    await this.db
      .collection('platform_settings')
      .updateOne({ id: 'global' }, { $set: next }, { upsert: true });
    return next;
  }

  // Announcements
  async listAnnouncements({ activeOnly = false, audience = null } = {}) {
    const filter = {};
    if (activeOnly) filter.active = true;
    if (audience) filter.$or = [{ audience: 'all' }, { audience }];
    return this.db
      .collection('announcements')
      .find(filter, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
  }

  async createAnnouncement(ann) {
    await this.db.collection('announcements').insertOne({ ...ann });
    return ann;
  }

  async updateAnnouncement(id, patch) {
    await this.db
      .collection('announcements')
      .updateOne({ id }, { $set: { ...patch, updatedAt: new Date().toISOString() } });
    return this.db.collection('announcements').findOne({ id }, { projection: { _id: 0 } });
  }

  async deleteAnnouncement(id) {
    const res = await this.db.collection('announcements').deleteOne({ id });
    return res.deletedCount > 0;
  }

  // Audit logs
  async createAuditLog(entry) {
    await this.db.collection('audit_logs').insertOne({ ...entry });
    return entry;
  }

  async listAuditLogs({ actionType = '', adminId = '', limit = 50, offset = 0 } = {}) {
    const filter = {};
    if (actionType) filter.actionType = actionType;
    if (adminId) filter.adminId = adminId;
    const [logs, total] = await Promise.all([
      this.db
        .collection('audit_logs')
        .find(filter, { projection: { _id: 0 } })
        .sort({ createdAt: -1 })
        .skip(offset)
        .limit(limit)
        .toArray(),
      this.db.collection('audit_logs').countDocuments(filter),
    ]);
    return { logs, total };
  }

  // Content reports
  async listContentReports({ status = 'all' } = {}) {
    const filter = status && status !== 'all' ? { status } : {};
    return this.db
      .collection('content_reports')
      .find(filter, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
  }

  async createContentReport(report) {
    await this.db.collection('content_reports').insertOne({ ...report });
    return report;
  }

  async updateContentReport(id, patch) {
    await this.db
      .collection('content_reports')
      .updateOne({ id }, { $set: { ...patch, updatedAt: new Date().toISOString() } });
    return this.db.collection('content_reports').findOne({ id }, { projection: { _id: 0 } });
  }

  // Admin moderation, files, overview, analytics
  async adminListConversations({ search = '', userId = '', limit = 50, offset = 0 } = {}) {
    const filter = {};
    if (userId) filter.userId = userId;
    if (search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matchedUsers = await this.db
        .collection('users')
        .find({ email: { $regex: escaped, $options: 'i' } }, { projection: { id: 1 } })
        .toArray();
      const matchedIds = matchedUsers.map((u) => u.id);
      filter.$or = [
        { title: { $regex: escaped, $options: 'i' } },
        ...(matchedIds.length > 0 ? [{ userId: { $in: matchedIds } }] : []),
      ];
    }
    const [total, convs] = await Promise.all([
      this.db.collection('conversations').countDocuments(filter),
      this.db
        .collection('conversations')
        .find(filter, { projection: { _id: 0 } })
        .sort({ updatedAt: -1 })
        .skip(offset)
        .limit(limit)
        .toArray(),
    ]);
    const userIds = Array.from(new Set(convs.map((c) => c.userId)));
    const users = await this.db
      .collection('users')
      .find({ id: { $in: userIds } }, { projection: { id: 1, name: 1, email: 1 } })
      .toArray();
    const userMap = new Map(users.map((u) => [u.id, u]));

    const msgCounts = await Promise.all(
      convs.map((c) => this.db.collection('messages').countDocuments({ conversationId: c.id })),
    );

    return {
      conversations: convs.map((c, idx) => {
        const owner = userMap.get(c.userId);
        return {
          id: c.id,
          userId: c.userId,
          userName: owner?.name || 'Unknown',
          userEmail: owner?.email || '',
          title: c.title,
          model: toPublicModelId(c.model),
          agentMode: c.agentMode,
          messageCount: msgCounts[idx] || 0,
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
        };
      }),
      total,
    };
  }

  async adminInspectConversation(conversationId) {
    const conversation = await this.db
      .collection('conversations')
      .findOne({ id: conversationId }, { projection: { _id: 0 } });
    if (!conversation) return null;
    const user = toSafePublicUser(await this.findUserById(conversation.userId));
    const messages = await this.db
      .collection('messages')
      .find({ conversationId }, { projection: { _id: 0 } })
      .sort({ createdAt: 1, _id: 1 })
      .limit(200)
      .toArray();
    return { conversation, user, messages };
  }

  async adminDeleteConversation(conversationId) {
    const res = await this.db.collection('conversations').deleteOne({ id: conversationId });
    await this.db.collection('messages').deleteMany({ conversationId });
    return res.deletedCount > 0;
  }

  async adminListFiles({ search = '', userId = '', limit = 50, offset = 0 } = {}) {
    const filter = {};
    if (userId) filter.userId = userId;
    if (search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.originalName = { $regex: escaped, $options: 'i' };
    }
    const [total, allSizes, docs] = await Promise.all([
      this.db.collection('uploaded_files').countDocuments(filter),
      this.db
        .collection('uploaded_files')
        .find(filter, { projection: { sizeBytes: 1 } })
        .toArray(),
      this.db
        .collection('uploaded_files')
        .find(filter, { projection: { _id: 0, storageKey: 0, extractedText: 0 } })
        .sort({ createdAt: -1 })
        .skip(offset)
        .limit(limit)
        .toArray(),
    ]);
    const userIds = Array.from(new Set(docs.map((d) => d.userId)));
    const users = await this.db
      .collection('users')
      .find({ id: { $in: userIds } }, { projection: { id: 1, name: 1, email: 1 } })
      .toArray();
    const userMap = new Map(users.map((u) => [u.id, u]));
    return {
      files: docs.map((d) => ({
        ...d,
        userName: userMap.get(d.userId)?.name || 'Unknown',
        userEmail: userMap.get(d.userId)?.email || '',
      })),
      total,
      totalBytes: allSizes.reduce((acc, f) => acc + Number(f.sizeBytes || 0), 0),
    };
  }

  async adminDeleteFile(fileId) {
    const doc = await this.db
      .collection('uploaded_files')
      .findOne({ id: fileId }, { projection: { id: 1, userId: 1, storageKey: 1 } });
    if (!doc) return null;
    await this.db.collection('uploaded_files').deleteOne({ id: fileId });
    return { id: doc.id, userId: doc.userId, storageKey: doc.storageKey };
  }

  async adminGetOverviewStats() {
    const now = new Date();
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      newUsers7d,
      totalConversations,
      totalMessages,
      totalDocuments,
      fileDocs,
      usageDocs,
      recentUsersRaw,
    ] = await Promise.all([
      this.db.collection('users').countDocuments(),
      this.db.collection('users').countDocuments({ status: { $ne: 'suspended' } }),
      this.db.collection('users').countDocuments({ status: 'suspended' }),
      this.db.collection('users').countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      this.db.collection('conversations').countDocuments(),
      this.db.collection('messages').countDocuments(),
      this.db.collection('uploaded_files').countDocuments(),
      this.db.collection('uploaded_files').find({}, { projection: { sizeBytes: 1 } }).toArray(),
      this.db.collection('usage_records').find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(2000).toArray(),
      this.db.collection('users').find({}, { projection: { _id: 0, passwordHash: 0 } }).sort({ createdAt: -1 }).limit(6).toArray(),
    ]);

    const totalStorageBytes = fileDocs.reduce((acc, f) => acc + Number(f.sizeBytes || 0), 0);
    let requestsToday = 0;
    let requestsMonth = 0;
    let errorRequests = 0;
    let totalTokens = 0;
    let latencySum = 0;
    const agentMap = new Map();
    const dayMap = new Map();

    for (const r of usageDocs) {
      if (r.createdAt >= dayStart) requestsToday += 1;
      if (r.createdAt >= monthStart) requestsMonth += 1;
      if (r.status === 'error') errorRequests += 1;
      totalTokens += Number(r.totalTokens || 0);
      latencySum += Number(r.latencyMs || 0);

      const agent = r.agentMode || 'general';
      const ag = agentMap.get(agent) ?? { agent, requests: 0, tokens: 0 };
      ag.requests += 1;
      ag.tokens += Number(r.totalTokens || 0);
      agentMap.set(agent, ag);

      if (r.createdAt >= sevenDaysAgo) {
        const d = String(r.createdAt).slice(0, 10);
        const day = dayMap.get(d) ?? { date: d, requests: 0, tokens: 0, errors: 0 };
        day.requests += 1;
        day.tokens += Number(r.totalTokens || 0);
        if (r.status === 'error') day.errors += 1;
        dayMap.set(d, day);
      }
    }

    const recentSlice = usageDocs.slice(0, 10);
    const recentUserIds = Array.from(new Set(recentSlice.map((r) => r.userId)));
    const owners = await this.db
      .collection('users')
      .find({ id: { $in: recentUserIds } }, { projection: { id: 1, name: 1, email: 1 } })
      .toArray();
    const ownerMap = new Map(owners.map((u) => [u.id, u]));

    return {
      totalUsers,
      activeUsers,
      suspendedUsers,
      newUsers7d,
      totalConversations,
      totalMessages,
      totalDocuments,
      totalStorageBytes,
      totalRequests: usageDocs.length,
      requestsToday,
      requestsMonth,
      errorRequests,
      totalTokens,
      avgLatencyMs: usageDocs.length > 0 ? Math.round(latencySum / usageDocs.length) : 0,
      usageByAgent: Array.from(agentMap.values()).sort((a, b) => b.requests - a.requests),
      dailyTrend: Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      recentUsers: recentUsersRaw.map((u) => toSafePublicUser(u)),
      recentActivity: recentSlice.map((r) => ({
        ...r,
        model: toPublicModelId(r.model),
        userName: ownerMap.get(r.userId)?.name || 'Unknown',
        userEmail: ownerMap.get(r.userId)?.email || '',
      })),
    };
  }

  async adminGetAnalytics({ days = 30 } = {}) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const docs = await this.db
      .collection('usage_records')
      .find({ createdAt: { $gte: since } }, { projection: { _id: 0 } })
      .toArray();

    let successRequests = 0;
    let errorRequests = 0;
    let totalTokens = 0;
    let latencySum = 0;
    const dayMap = new Map();
    const agentMap = new Map();
    const modelMap = new Map();
    const userMap = new Map();
    const errorMap = new Map();

    for (const r of docs) {
      if (r.status === 'error') {
        errorRequests += 1;
        const cat = r.errorCategory || 'UNKNOWN';
        errorMap.set(cat, (errorMap.get(cat) || 0) + 1);
      } else {
        successRequests += 1;
      }
      totalTokens += Number(r.totalTokens || 0);
      latencySum += Number(r.latencyMs || 0);

      const d = String(r.createdAt).slice(0, 10);
      const day = dayMap.get(d) ?? { date: d, requests: 0, tokens: 0, errors: 0 };
      day.requests += 1;
      day.tokens += Number(r.totalTokens || 0);
      if (r.status === 'error') day.errors += 1;
      dayMap.set(d, day);

      const agName = r.agentMode || 'general';
      const ag = agentMap.get(agName) ?? { agent: agName, requests: 0, tokens: 0, latencySum: 0 };
      ag.requests += 1;
      ag.tokens += Number(r.totalTokens || 0);
      ag.latencySum += Number(r.latencyMs || 0);
      agentMap.set(agName, ag);

      const pubModel = toPublicModelId(r.model);
      const m = modelMap.get(pubModel) ?? { model: pubModel, requests: 0, tokens: 0 };
      m.requests += 1;
      m.tokens += Number(r.totalTokens || 0);
      modelMap.set(pubModel, m);

      const u = userMap.get(r.userId) ?? { userId: r.userId, requests: 0, tokens: 0, errors: 0 };
      u.requests += 1;
      u.tokens += Number(r.totalTokens || 0);
      if (r.status === 'error') u.errors += 1;
      userMap.set(r.userId, u);
    }

    const topUsers = Array.from(userMap.values())
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 15);
    const owners = await this.db
      .collection('users')
      .find({ id: { $in: topUsers.map((u) => u.userId) } }, { projection: { id: 1, name: 1, email: 1 } })
      .toArray();
    const ownerMap = new Map(owners.map((u) => [u.id, u]));

    return {
      totalRequests: docs.length,
      successRequests,
      errorRequests,
      totalTokens,
      avgLatencyMs: docs.length > 0 ? Math.round(latencySum / docs.length) : 0,
      dailyTrend: Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      byAgent: Array.from(agentMap.values())
        .map((a) => ({
          agent: a.agent,
          requests: a.requests,
          tokens: a.tokens,
          avgLatencyMs: a.requests > 0 ? Math.round(a.latencySum / a.requests) : 0,
        }))
        .sort((a, b) => b.requests - a.requests),
      byModel: Array.from(modelMap.values()),
      byUser: topUsers.map((u) => ({
        ...u,
        name: ownerMap.get(u.userId)?.name || 'Unknown',
        email: ownerMap.get(u.userId)?.email || '',
      })),
      errorBreakdown: Array.from(errorMap.entries()).map(([category, count]) => ({ category, count })),
    };
  }
}
