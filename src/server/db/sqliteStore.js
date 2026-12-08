import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
  const { passwordHash: _ph, ...safe } = user;
  return safe;
}

export class SqliteStore {
  constructor(dbPath) {
    this.dbPath = dbPath;
    this.db = null;
  }

  ensureColumn(table, column, definition) {
    const cols = this.db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => String(c.name) === column)) {
      this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  }

  async init() {
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        status TEXT NOT NULL DEFAULT 'active',
        daily_limit INTEGER,
        monthly_limit INTEGER,
        last_login_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

      CREATE TABLE IF NOT EXISTS user_settings (
        user_id TEXT PRIMARY KEY,
        default_model TEXT NOT NULL,
        thinking_level TEXT NOT NULL,
        system_prompt TEXT NOT NULL,
        memory_enabled INTEGER NOT NULL DEFAULT 1,
        has_greeted INTEGER NOT NULL DEFAULT 0,
        theme TEXT NOT NULL DEFAULT 'dark',
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        model TEXT NOT NULL,
        agent_mode TEXT NOT NULL DEFAULT 'general',
        pinned INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_conv_user_updated ON conversations(user_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        model TEXT,
        tool_calls_json TEXT NOT NULL DEFAULT '[]',
        grounding_json TEXT NOT NULL DEFAULT '[]',
        attachment_ids_json TEXT NOT NULL DEFAULT '[]',
        token_count INTEGER NOT NULL DEFAULT 0,
        feedback TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_msg_conv_created ON messages(conversation_id, created_at ASC);

      CREATE TABLE IF NOT EXISTS ai_memories (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        category TEXT NOT NULL,
        content TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'manual',
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_mem_user ON ai_memories(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS uploaded_files (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        original_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        extracted_text TEXT NOT NULL DEFAULT '',
        summary TEXT NOT NULL DEFAULT '',
        storage_key TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_files_user ON uploaded_files(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        priority TEXT NOT NULL DEFAULT 'medium',
        status TEXT NOT NULL DEFAULT 'todo',
        due_date TEXT,
        category TEXT NOT NULL DEFAULT 'General',
        plan_group TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS saved_items (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        type TEXT NOT NULL,
        content TEXT NOT NULL,
        tags_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_saved_user ON saved_items(user_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS usage_records (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        model TEXT NOT NULL,
        agent_mode TEXT NOT NULL DEFAULT 'general',
        status TEXT NOT NULL DEFAULT 'success',
        error_category TEXT,
        prompt_tokens INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        total_tokens INTEGER NOT NULL DEFAULT 0,
        latency_ms INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_usage_user ON usage_records(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_usage_created ON usage_records(created_at DESC);

      CREATE TABLE IF NOT EXISTS agents (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        tagline TEXT NOT NULL,
        description TEXT NOT NULL,
        system_instruction TEXT NOT NULL,
        allowed_tools_json TEXT NOT NULL DEFAULT '[]',
        enabled INTEGER NOT NULL DEFAULT 1,
        user_available INTEGER NOT NULL DEFAULT 1,
        usage_limit INTEGER,
        is_default INTEGER NOT NULL DEFAULT 0,
        sort_order INTEGER NOT NULL DEFAULT 10,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS platform_settings (
        id TEXT PRIMARY KEY,
        data_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS announcements (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'info',
        active INTEGER NOT NULL DEFAULT 1,
        audience TEXT NOT NULL DEFAULT 'all',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        admin_id TEXT NOT NULL,
        admin_email TEXT NOT NULL,
        action_type TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT,
        details_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

      CREATE TABLE IF NOT EXISTS content_reports (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        conversation_id TEXT,
        message_id TEXT,
        reason TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    // Safe forward migrations for pre-existing local SQLite databases
    this.ensureColumn('users', 'status', `TEXT NOT NULL DEFAULT 'active'`);
    this.ensureColumn('users', 'daily_limit', 'INTEGER');
    this.ensureColumn('users', 'monthly_limit', 'INTEGER');
    this.ensureColumn('users', 'last_login_at', 'TEXT');
    this.ensureColumn('messages', 'feedback', 'TEXT');
    this.ensureColumn('usage_records', 'agent_mode', `TEXT NOT NULL DEFAULT 'general'`);
    this.ensureColumn('usage_records', 'status', `TEXT NOT NULL DEFAULT 'success'`);
    this.ensureColumn('usage_records', 'error_category', 'TEXT');
    this.ensureColumn('user_settings', 'has_greeted', 'INTEGER NOT NULL DEFAULT 0');
  }

  mapUser(row) {
    if (!row) return null;
    const status =
      row.status === 'suspended' || row.status === 'deactivated' ? row.status : 'active';
    return {
      id: String(row.id),
      email: String(row.email),
      name: String(row.name),
      passwordHash: String(row.password_hash),
      role: row.role === 'admin' ? 'admin' : 'user',
      status,
      dailyLimit: row.daily_limit !== null && row.daily_limit !== undefined ? Number(row.daily_limit) : null,
      monthlyLimit:
        row.monthly_limit !== null && row.monthly_limit !== undefined ? Number(row.monthly_limit) : null,
      lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  async createUser(user) {
    const record = {
      status: 'active',
      dailyLimit: null,
      monthlyLimit: null,
      lastLoginAt: null,
      ...user,
    };
    this.db
      .prepare(
        `INSERT INTO users (id, email, name, password_hash, role, status, daily_limit, monthly_limit, last_login_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        record.id,
        record.email,
        record.name,
        record.passwordHash,
        record.role,
        record.status,
        record.dailyLimit,
        record.monthlyLimit,
        record.lastLoginAt,
        record.createdAt,
        record.updatedAt,
      );
    return record;
  }

  async findUserByEmail(email) {
    const row = this.db
      .prepare(`SELECT * FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1`)
      .get(email);
    return this.mapUser(row);
  }

  async findUserById(id) {
    const row = this.db
      .prepare(`SELECT * FROM users WHERE id = ? LIMIT 1`)
      .get(id);
    return this.mapUser(row);
  }

  async countAdmins() {
    const row = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'`)
      .get();
    return Number(row?.cnt || 0);
  }

  async updateUserProfile(userId, name) {
    const now = new Date().toISOString();
    this.db
      .prepare(`UPDATE users SET name = ?, updated_at = ? WHERE id = ?`)
      .run(name, now, userId);
    return this.findUserById(userId);
  }

  async updateUserPassword(userId, passwordHash) {
    const now = new Date().toISOString();
    this.db
      .prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`)
      .run(passwordHash, now, userId);
  }

  async updateUserLastLogin(userId, timestamp) {
    this.db
      .prepare(`UPDATE users SET last_login_at = ? WHERE id = ?`)
      .run(timestamp, userId);
  }

  async listUsers({ search = '', status = 'all', dateFrom = '', dateTo = '', page = 1, limit = 25 } = {}) {
    const where = [];
    const args = [];
    if (search.trim()) {
      where.push(`(LOWER(name) LIKE LOWER(?) OR LOWER(email) LIKE LOWER(?))`);
      const pattern = `%${search.trim()}%`;
      args.push(pattern, pattern);
    }
    if (status && status !== 'all') {
      where.push(`status = ?`);
      args.push(status);
    }
    if (dateFrom) {
      where.push(`created_at >= ?`);
      args.push(dateFrom);
    }
    if (dateTo) {
      where.push(`created_at <= ?`);
      args.push(dateTo);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRow = this.db.prepare(`SELECT COUNT(*) AS cnt FROM users ${whereSql}`).get(...args);
    const total = Number(countRow?.cnt || 0);
    const offset = Math.max(0, (page - 1) * limit);
    const rows = this.db
      .prepare(`SELECT * FROM users ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
      .all(...args, limit, offset);

    return {
      users: rows.map((r) => toSafePublicUser(this.mapUser(r))),
      total,
      page,
      limit,
    };
  }

  async updateUserAdmin(userId, patch) {
    const existing = await this.findUserById(userId);
    if (!existing) return null;
    const now = new Date().toISOString();
    const next = {
      name: patch.name !== undefined ? patch.name : existing.name,
      status: patch.status !== undefined ? patch.status : existing.status,
      dailyLimit: patch.dailyLimit !== undefined ? patch.dailyLimit : existing.dailyLimit,
      monthlyLimit: patch.monthlyLimit !== undefined ? patch.monthlyLimit : existing.monthlyLimit,
    };
    this.db
      .prepare(
        `UPDATE users SET name = ?, status = ?, daily_limit = ?, monthly_limit = ?, updated_at = ? WHERE id = ?`,
      )
      .run(next.name, next.status, next.dailyLimit, next.monthlyLimit, now, userId);
    return toSafePublicUser(await this.findUserById(userId));
  }

  async deleteUser(userId) {
    const res = this.db.prepare(`DELETE FROM users WHERE id = ?`).run(userId);
    return Number(res.changes) > 0;
  }

  async createSession(session) {
    this.db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(session.id, session.userId, session.tokenHash, session.expiresAt, session.createdAt);
  }

  async findSessionByTokenHash(tokenHash) {
    const row = this.db
      .prepare(`SELECT * FROM sessions WHERE token_hash = ? LIMIT 1`)
      .get(tokenHash);
    if (!row) return null;
    return {
      id: String(row.id),
      userId: String(row.user_id),
      tokenHash: String(row.token_hash),
      expiresAt: String(row.expires_at),
      createdAt: String(row.created_at),
    };
  }

  async listUserSessions(userId) {
    const rows = this.db
      .prepare(`SELECT id, user_id, expires_at, created_at FROM sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`)
      .all(userId);
    return rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      expiresAt: String(r.expires_at),
      createdAt: String(r.created_at),
    }));
  }

  async deleteSessionByTokenHash(tokenHash) {
    this.db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
  }

  async deleteUserSessions(userId) {
    this.db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(userId);
  }

  async getUserSettings(userId) {
    const row = this.db
      .prepare(`SELECT * FROM user_settings WHERE user_id = ? LIMIT 1`)
      .get(userId);
    if (!row) {
      const hasPriorAssistant = await this.hasUserAssistantMessages(userId);
      const defaults = {
        ...defaultSettings(userId),
        hasGreeted: hasPriorAssistant,
      };
      await this.upsertUserSettings(defaults);
      return defaults;
    }
    let hasGreeted = Boolean(row.has_greeted);
    if (!hasGreeted) {
      const hasPriorAssistant = await this.hasUserAssistantMessages(userId);
      if (hasPriorAssistant) {
        hasGreeted = true;
        await this.markUserGreeted(userId);
      }
    }
    return {
      userId: String(row.user_id),
      defaultModel: toPublicModelId(String(row.default_model)),
      thinkingLevel:
        row.thinking_level === 'LOW' || row.thinking_level === 'HIGH' ? row.thinking_level : 'MEDIUM',
      systemPrompt: String(row.system_prompt),
      memoryEnabled: Boolean(row.memory_enabled),
      hasGreeted,
      theme: row.theme === 'light' ? 'light' : 'dark',
      updatedAt: String(row.updated_at),
    };
  }

  async upsertUserSettings(settings) {
    const existing = this.db
      .prepare(`SELECT has_greeted FROM user_settings WHERE user_id = ? LIMIT 1`)
      .get(settings.userId);
    const hasGreeted =
      settings.hasGreeted !== undefined
        ? Boolean(settings.hasGreeted)
        : Boolean(existing?.has_greeted);
    this.db
      .prepare(
        `INSERT INTO user_settings (user_id, default_model, thinking_level, system_prompt, memory_enabled, has_greeted, theme, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           default_model = excluded.default_model,
           thinking_level = excluded.thinking_level,
           system_prompt = excluded.system_prompt,
           memory_enabled = excluded.memory_enabled,
           has_greeted = excluded.has_greeted,
           theme = excluded.theme,
           updated_at = excluded.updated_at`,
      )
      .run(
        settings.userId,
        settings.defaultModel,
        settings.thinkingLevel,
        settings.systemPrompt,
        settings.memoryEnabled ? 1 : 0,
        hasGreeted ? 1 : 0,
        settings.theme,
        settings.updatedAt,
      );
    return { ...settings, hasGreeted };
  }

  async hasUserAssistantMessages(userId) {
    const row = this.db
      .prepare(`SELECT 1 AS found FROM messages WHERE user_id = ? AND role = 'assistant' LIMIT 1`)
      .get(userId);
    return Boolean(row);
  }

  async markUserGreeted(userId) {
    const now = new Date().toISOString();
    const row = this.db
      .prepare(`SELECT * FROM user_settings WHERE user_id = ? LIMIT 1`)
      .get(userId);
    if (!row) {
      const defaults = {
        ...defaultSettings(userId),
        hasGreeted: true,
        updatedAt: now,
      };
      await this.upsertUserSettings(defaults);
      return defaults;
    }
    if (!row.has_greeted) {
      this.db
        .prepare(`UPDATE user_settings SET has_greeted = 1, updated_at = ? WHERE user_id = ?`)
        .run(now, userId);
    }
    return {
      userId: String(row.user_id),
      defaultModel: toPublicModelId(String(row.default_model)),
      thinkingLevel:
        row.thinking_level === 'LOW' || row.thinking_level === 'HIGH' ? row.thinking_level : 'MEDIUM',
      systemPrompt: String(row.system_prompt),
      memoryEnabled: Boolean(row.memory_enabled),
      hasGreeted: true,
      theme: row.theme === 'light' ? 'light' : 'dark',
      updatedAt: now,
    };
  }

  mapConv(row) {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      title: String(row.title),
      model: toPublicModelId(String(row.model)),
      agentMode: String(row.agent_mode),
      pinned: Boolean(row.pinned),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  async listConversations(userId, search = '', limit = 50) {
    const cleanSearch = search.trim();
    const rows = cleanSearch
      ? this.db
          .prepare(
            `SELECT * FROM conversations
             WHERE user_id = ? AND title LIKE ?
             ORDER BY pinned DESC, updated_at DESC
             LIMIT ?`,
          )
          .all(userId, `%${cleanSearch}%`, limit)
      : this.db
          .prepare(
            `SELECT * FROM conversations
             WHERE user_id = ?
             ORDER BY pinned DESC, updated_at DESC
             LIMIT ?`,
          )
          .all(userId, limit);
    return rows.map((r) => this.mapConv(r));
  }

  async getConversation(userId, conversationId) {
    const row = this.db
      .prepare(`SELECT * FROM conversations WHERE id = ? AND user_id = ? LIMIT 1`)
      .get(conversationId, userId);
    return row ? this.mapConv(row) : null;
  }

  async createConversation(conv) {
    this.db
      .prepare(
        `INSERT INTO conversations (id, user_id, title, model, agent_mode, pinned, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        conv.id,
        conv.userId,
        conv.title,
        conv.model,
        conv.agentMode,
        conv.pinned ? 1 : 0,
        conv.createdAt,
        conv.updatedAt,
      );
    return conv;
  }

  async updateConversation(userId, conversationId, patch) {
    const existing = await this.getConversation(userId, conversationId);
    if (!existing) return null;
    const next = {
      ...existing,
      ...patch,
      updatedAt: patch.updatedAt ?? new Date().toISOString(),
    };
    this.db
      .prepare(
        `UPDATE conversations
         SET title = ?, model = ?, agent_mode = ?, pinned = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`,
      )
      .run(
        next.title,
        next.model,
        next.agentMode,
        next.pinned ? 1 : 0,
        next.updatedAt,
        conversationId,
        userId,
      );
    return next;
  }

  async deleteConversation(userId, conversationId) {
    const res = this.db
      .prepare(`DELETE FROM conversations WHERE id = ? AND user_id = ?`)
      .run(conversationId, userId);
    return Number(res.changes) > 0;
  }

  mapMessage(row) {
    return {
      id: String(row.id),
      conversationId: String(row.conversation_id),
      userId: String(row.user_id),
      role: row.role === 'assistant' ? 'assistant' : 'user',
      content: String(row.content),
      model: row.model ? toPublicModelId(String(row.model)) : undefined,
      toolCalls: JSON.parse(String(row.tool_calls_json || '[]')),
      groundingSources: JSON.parse(String(row.grounding_json || '[]')),
      attachmentIds: JSON.parse(String(row.attachment_ids_json || '[]')),
      tokenCount: Number(row.token_count || 0),
      feedback: row.feedback === 'up' || row.feedback === 'down' ? row.feedback : null,
      createdAt: String(row.created_at),
    };
  }

  async listMessages(userId, conversationId, limit = 100) {
    const rows = this.db
      .prepare(
        `SELECT * FROM messages
         WHERE user_id = ? AND conversation_id = ?
         ORDER BY created_at ASC, rowid ASC
         LIMIT ?`,
      )
      .all(userId, conversationId, limit);
    return rows.map((r) => this.mapMessage(r));
  }

  async createMessage(msg) {
    this.db
      .prepare(
        `INSERT INTO messages (id, conversation_id, user_id, role, content, model, tool_calls_json, grounding_json, attachment_ids_json, token_count, feedback, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        msg.id,
        msg.conversationId,
        msg.userId,
        msg.role,
        msg.content,
        msg.model ?? null,
        JSON.stringify(msg.toolCalls ?? []),
        JSON.stringify(msg.groundingSources ?? []),
        JSON.stringify(msg.attachmentIds ?? []),
        msg.tokenCount ?? 0,
        msg.feedback ?? null,
        msg.createdAt,
      );
    return { ...msg, feedback: msg.feedback ?? null };
  }

  async updateMessageContent(userId, messageId, content) {
    this.db
      .prepare(`UPDATE messages SET content = ? WHERE id = ? AND user_id = ?`)
      .run(content, messageId, userId);
    const row = this.db
      .prepare(`SELECT * FROM messages WHERE id = ? AND user_id = ? LIMIT 1`)
      .get(messageId, userId);
    return row ? this.mapMessage(row) : null;
  }

  async updateMessageFeedback(userId, conversationId, messageId, feedback) {
    this.db
      .prepare(
        `UPDATE messages SET feedback = ? WHERE id = ? AND conversation_id = ? AND user_id = ? AND role = 'assistant'`,
      )
      .run(feedback, messageId, conversationId, userId);
    const row = this.db
      .prepare(`SELECT * FROM messages WHERE id = ? AND conversation_id = ? AND user_id = ? LIMIT 1`)
      .get(messageId, conversationId, userId);
    return row ? this.mapMessage(row) : null;
  }

  async deleteMessagesAfter(userId, conversationId, createdAt) {
    this.db
      .prepare(`DELETE FROM messages WHERE user_id = ? AND conversation_id = ? AND created_at > ?`)
      .run(userId, conversationId, createdAt);
  }

  mapMemory(row) {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      category: String(row.category),
      content: String(row.content),
      source: row.source === 'agent' ? 'agent' : 'manual',
      enabled: Boolean(row.enabled),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  async listMemories(userId) {
    const rows = this.db
      .prepare(`SELECT * FROM ai_memories WHERE user_id = ? ORDER BY created_at DESC`)
      .all(userId);
    return rows.map((r) => this.mapMemory(r));
  }

  async createMemory(memory) {
    this.db
      .prepare(
        `INSERT INTO ai_memories (id, user_id, category, content, source, enabled, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        memory.id,
        memory.userId,
        memory.category,
        memory.content,
        memory.source,
        memory.enabled ? 1 : 0,
        memory.createdAt,
        memory.updatedAt,
      );
    return memory;
  }

  async updateMemory(userId, memoryId, patch) {
    const row = this.db
      .prepare(`SELECT * FROM ai_memories WHERE id = ? AND user_id = ? LIMIT 1`)
      .get(memoryId, userId);
    if (!row) return null;
    const existing = this.mapMemory(row);
    const next = {
      ...existing,
      ...patch,
      updatedAt: patch.updatedAt ?? new Date().toISOString(),
    };
    this.db
      .prepare(
        `UPDATE ai_memories SET category = ?, content = ?, enabled = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
      )
      .run(next.category, next.content, next.enabled ? 1 : 0, next.updatedAt, memoryId, userId);
    return next;
  }

  async deleteMemory(userId, memoryId) {
    const res = this.db
      .prepare(`DELETE FROM ai_memories WHERE id = ? AND user_id = ?`)
      .run(memoryId, userId);
    return Number(res.changes) > 0;
  }

  async clearMemories(userId) {
    this.db.prepare(`DELETE FROM ai_memories WHERE user_id = ?`).run(userId);
  }

  mapFile(row) {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      originalName: String(row.original_name),
      mimeType: String(row.mime_type),
      sizeBytes: Number(row.size_bytes),
      extractedText: String(row.extracted_text),
      summary: String(row.summary),
      storageKey: String(row.storage_key),
      createdAt: String(row.created_at),
    };
  }

  async listFiles(userId) {
    const rows = this.db
      .prepare(`SELECT * FROM uploaded_files WHERE user_id = ? ORDER BY created_at DESC`)
      .all(userId);
    return rows.map((r) => {
      const { storageKey: _k, ...pub } = this.mapFile(r);
      return pub;
    });
  }

  async getFile(userId, fileId) {
    const row = this.db
      .prepare(`SELECT * FROM uploaded_files WHERE id = ? AND user_id = ? LIMIT 1`)
      .get(fileId, userId);
    return row ? this.mapFile(row) : null;
  }

  async createFile(file) {
    this.db
      .prepare(
        `INSERT INTO uploaded_files (id, user_id, original_name, mime_type, size_bytes, extracted_text, summary, storage_key, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        file.id,
        file.userId,
        file.originalName,
        file.mimeType,
        file.sizeBytes,
        file.extractedText,
        file.summary,
        file.storageKey,
        file.createdAt,
      );
    const { storageKey: _k, ...pub } = file;
    return pub;
  }

  async updateFileSummary(userId, fileId, summary) {
    this.db
      .prepare(`UPDATE uploaded_files SET summary = ? WHERE id = ? AND user_id = ?`)
      .run(summary, fileId, userId);
  }

  async deleteFile(userId, fileId) {
    const file = await this.getFile(userId, fileId);
    if (!file) return null;
    this.db.prepare(`DELETE FROM uploaded_files WHERE id = ? AND user_id = ?`).run(fileId, userId);
    return file;
  }

  mapTask(row) {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      title: String(row.title),
      description: String(row.description),
      priority: String(row.priority),
      status: String(row.status),
      dueDate: row.due_date ? String(row.due_date) : null,
      category: String(row.category),
      planGroup: row.plan_group ? String(row.plan_group) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  async listTasks(userId) {
    const rows = this.db
      .prepare(`SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC`)
      .all(userId);
    return rows.map((r) => this.mapTask(r));
  }

  async createTask(task) {
    this.db
      .prepare(
        `INSERT INTO tasks (id, user_id, title, description, priority, status, due_date, category, plan_group, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        task.id,
        task.userId,
        task.title,
        task.description,
        task.priority,
        task.status,
        task.dueDate,
        task.category,
        task.planGroup,
        task.createdAt,
        task.updatedAt,
      );
    return task;
  }

  async createTasksBatch(tasks) {
    for (const task of tasks) {
      await this.createTask(task);
    }
    return tasks;
  }

  async updateTask(userId, taskId, patch) {
    const row = this.db
      .prepare(`SELECT * FROM tasks WHERE id = ? AND user_id = ? LIMIT 1`)
      .get(taskId, userId);
    if (!row) return null;
    const existing = this.mapTask(row);
    const next = {
      ...existing,
      ...patch,
      updatedAt: patch.updatedAt ?? new Date().toISOString(),
    };
    this.db
      .prepare(
        `UPDATE tasks SET title = ?, description = ?, priority = ?, status = ?, due_date = ?, category = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`,
      )
      .run(
        next.title,
        next.description,
        next.priority,
        next.status,
        next.dueDate,
        next.category,
        next.updatedAt,
        taskId,
        userId,
      );
    return next;
  }

  async deleteTask(userId, taskId) {
    const res = this.db
      .prepare(`DELETE FROM tasks WHERE id = ? AND user_id = ?`)
      .run(taskId, userId);
    return Number(res.changes) > 0;
  }

  async listSavedItems(userId) {
    const rows = this.db
      .prepare(`SELECT * FROM saved_items WHERE user_id = ? ORDER BY created_at DESC`)
      .all(userId);
    return rows.map((row) => ({
      id: String(row.id),
      userId: String(row.user_id),
      title: String(row.title),
      type: String(row.type),
      content: String(row.content),
      tags: JSON.parse(String(row.tags_json || '[]')),
      createdAt: String(row.created_at),
    }));
  }

  async createSavedItem(item) {
    this.db
      .prepare(
        `INSERT INTO saved_items (id, user_id, title, type, content, tags_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        item.id,
        item.userId,
        item.title,
        item.type,
        item.content,
        JSON.stringify(item.tags ?? []),
        item.createdAt,
      );
    return item;
  }

  async deleteSavedItem(userId, itemId) {
    const res = this.db
      .prepare(`DELETE FROM saved_items WHERE id = ? AND user_id = ?`)
      .run(itemId, userId);
    return Number(res.changes) > 0;
  }

  async recordUsage(record) {
    this.db
      .prepare(
        `INSERT INTO usage_records (id, user_id, endpoint, model, agent_mode, status, error_category, prompt_tokens, output_tokens, total_tokens, latency_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        record.id,
        record.userId,
        record.endpoint,
        record.model,
        record.agentMode || 'general',
        record.status || 'success',
        record.errorCategory ?? null,
        record.promptTokens ?? 0,
        record.outputTokens ?? 0,
        record.totalTokens ?? 0,
        record.latencyMs ?? 0,
        record.createdAt,
      );
  }

  async getUserUsageWindowCounts(userId, agentMode = null) {
    const now = new Date();
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();

    const dailyRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM usage_records WHERE user_id = ? AND created_at >= ?`)
      .get(userId, dayStart);
    const monthlyRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM usage_records WHERE user_id = ? AND created_at >= ?`)
      .get(userId, monthStart);
    let agentDailyRequests = 0;
    if (agentMode) {
      const aRow = this.db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM usage_records WHERE user_id = ? AND agent_mode = ? AND created_at >= ?`,
        )
        .get(userId, agentMode, dayStart);
      agentDailyRequests = Number(aRow?.cnt || 0);
    }

    return {
      dailyRequests: Number(dailyRow?.cnt || 0),
      monthlyRequests: Number(monthlyRow?.cnt || 0),
      agentDailyRequests,
    };
  }

  async getUsageSummary(userId) {
    const rows = this.db
      .prepare(`SELECT * FROM usage_records WHERE user_id = ? ORDER BY created_at DESC LIMIT 200`)
      .all(userId);

    const recent = rows.map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      endpoint: String(r.endpoint),
      model: toPublicModelId(String(r.model)),
      agentMode: String(r.agent_mode || 'general'),
      status: String(r.status || 'success'),
      errorCategory: r.error_category ? String(r.error_category) : null,
      promptTokens: Number(r.prompt_tokens),
      outputTokens: Number(r.output_tokens),
      totalTokens: Number(r.total_tokens),
      latencyMs: Number(r.latency_ms),
      createdAt: String(r.created_at),
    }));

    let totalTokens = 0;
    let promptTokens = 0;
    let outputTokens = 0;
    let latencySum = 0;
    const modelMap = new Map();
    const endpointMap = new Map();

    for (const r of recent) {
      totalTokens += r.totalTokens;
      promptTokens += r.promptTokens;
      outputTokens += r.outputTokens;
      latencySum += r.latencyMs;

      const m = modelMap.get(r.model) ?? { requests: 0, tokens: 0 };
      m.requests += 1;
      m.tokens += r.totalTokens;
      modelMap.set(r.model, m);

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
      recent: recent.slice(0, 25),
    };
  }

  // Agents
  mapAgent(row) {
    if (!row) return null;
    return {
      id: String(row.id),
      name: String(row.name),
      tagline: String(row.tagline),
      description: String(row.description),
      systemInstruction: String(row.system_instruction),
      allowedTools: JSON.parse(String(row.allowed_tools_json || '[]')),
      enabled: Boolean(row.enabled),
      userAvailable: Boolean(row.user_available),
      usageLimit: row.usage_limit !== null && row.usage_limit !== undefined ? Number(row.usage_limit) : null,
      isDefault: Boolean(row.is_default),
      sortOrder: Number(row.sort_order ?? 10),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  async listAgents({ includeDisabled = false } = {}) {
    const sql = includeDisabled
      ? `SELECT * FROM agents ORDER BY sort_order ASC, created_at ASC`
      : `SELECT * FROM agents WHERE enabled = 1 AND user_available = 1 ORDER BY sort_order ASC, created_at ASC`;
    return this.db.prepare(sql).all().map((r) => this.mapAgent(r));
  }

  async getAgent(id) {
    const row = this.db.prepare(`SELECT * FROM agents WHERE id = ? LIMIT 1`).get(id);
    return this.mapAgent(row);
  }

  async upsertAgent(agent) {
    if (agent.isDefault) {
      this.db.prepare(`UPDATE agents SET is_default = 0`).run();
    }
    this.db
      .prepare(
        `INSERT INTO agents (id, name, tagline, description, system_instruction, allowed_tools_json, enabled, user_available, usage_limit, is_default, sort_order, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           tagline = excluded.tagline,
           description = excluded.description,
           system_instruction = excluded.system_instruction,
           allowed_tools_json = excluded.allowed_tools_json,
           enabled = excluded.enabled,
           user_available = excluded.user_available,
           usage_limit = excluded.usage_limit,
           is_default = excluded.is_default,
           sort_order = excluded.sort_order,
           updated_at = excluded.updated_at`,
      )
      .run(
        agent.id,
        agent.name,
        agent.tagline,
        agent.description,
        agent.systemInstruction,
        JSON.stringify(agent.allowedTools ?? []),
        agent.enabled ? 1 : 0,
        agent.userAvailable ? 1 : 0,
        agent.usageLimit ?? null,
        agent.isDefault ? 1 : 0,
        agent.sortOrder ?? 10,
        agent.createdAt,
        agent.updatedAt,
      );
    return this.getAgent(agent.id);
  }

  async deleteAgent(id) {
    const res = this.db.prepare(`DELETE FROM agents WHERE id = ?`).run(id);
    return Number(res.changes) > 0;
  }

  // Platform settings
  async getPlatformSettings() {
    const row = this.db.prepare(`SELECT * FROM platform_settings WHERE id = 'global' LIMIT 1`).get();
    if (!row) {
      const defaults = createDefaultPlatformSettings();
      await this.updatePlatformSettings(defaults);
      return defaults;
    }
    const parsed = JSON.parse(String(row.data_json));
    const defaults = createDefaultPlatformSettings();
    return {
      ...defaults,
      ...parsed,
      aiConfig: {
        ...defaults.aiConfig,
        ...(parsed.aiConfig || {}),
      },
    };
  }

  async updatePlatformSettings(patch) {
    const row = this.db.prepare(`SELECT * FROM platform_settings WHERE id = 'global' LIMIT 1`).get();
    const base = row ? JSON.parse(String(row.data_json)) : createDefaultPlatformSettings();
    const now = new Date().toISOString();
    const next = {
      ...createDefaultPlatformSettings(),
      ...base,
      ...patch,
      id: 'global',
      aiConfig: {
        ...createDefaultPlatformSettings().aiConfig,
        ...(base.aiConfig || {}),
        ...(patch.aiConfig || {}),
      },
      updatedAt: now,
    };
    this.db
      .prepare(
        `INSERT INTO platform_settings (id, data_json, updated_at)
         VALUES ('global', ?, ?)
         ON CONFLICT(id) DO UPDATE SET data_json = excluded.data_json, updated_at = excluded.updated_at`,
      )
      .run(JSON.stringify(next), now);
    return next;
  }

  // Announcements
  mapAnnouncement(row) {
    return {
      id: String(row.id),
      title: String(row.title),
      message: String(row.message),
      type: String(row.type),
      active: Boolean(row.active),
      audience: String(row.audience),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  async listAnnouncements({ activeOnly = false, audience = null } = {}) {
    const where = [];
    const args = [];
    if (activeOnly) {
      where.push(`active = 1`);
    }
    if (audience) {
      where.push(`(audience = 'all' OR audience = ?)`);
      args.push(audience);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`SELECT * FROM announcements ${whereSql} ORDER BY created_at DESC`)
      .all(...args);
    return rows.map((r) => this.mapAnnouncement(r));
  }

  async createAnnouncement(ann) {
    this.db
      .prepare(
        `INSERT INTO announcements (id, title, message, type, active, audience, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        ann.id,
        ann.title,
        ann.message,
        ann.type,
        ann.active ? 1 : 0,
        ann.audience,
        ann.createdAt,
        ann.updatedAt,
      );
    return ann;
  }

  async updateAnnouncement(id, patch) {
    const row = this.db.prepare(`SELECT * FROM announcements WHERE id = ? LIMIT 1`).get(id);
    if (!row) return null;
    const existing = this.mapAnnouncement(row);
    const next = {
      ...existing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.db
      .prepare(
        `UPDATE announcements SET title = ?, message = ?, type = ?, active = ?, audience = ?, updated_at = ? WHERE id = ?`,
      )
      .run(next.title, next.message, next.type, next.active ? 1 : 0, next.audience, next.updatedAt, id);
    return next;
  }

  async deleteAnnouncement(id) {
    const res = this.db.prepare(`DELETE FROM announcements WHERE id = ?`).run(id);
    return Number(res.changes) > 0;
  }

  // Audit logs
  async createAuditLog(entry) {
    this.db
      .prepare(
        `INSERT INTO audit_logs (id, admin_id, admin_email, action_type, target_type, target_id, details_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        entry.id,
        entry.adminId,
        entry.adminEmail,
        entry.actionType,
        entry.targetType,
        entry.targetId ?? null,
        JSON.stringify(entry.details ?? {}),
        entry.createdAt,
      );
    return entry;
  }

  async listAuditLogs({ actionType = '', adminId = '', limit = 50, offset = 0 } = {}) {
    const where = [];
    const args = [];
    if (actionType) {
      where.push(`action_type = ?`);
      args.push(actionType);
    }
    if (adminId) {
      where.push(`admin_id = ?`);
      args.push(adminId);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRow = this.db.prepare(`SELECT COUNT(*) AS cnt FROM audit_logs ${whereSql}`).get(...args);
    const rows = this.db
      .prepare(`SELECT * FROM audit_logs ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
      .all(...args, limit, offset);
    return {
      logs: rows.map((r) => ({
        id: String(r.id),
        adminId: String(r.admin_id),
        adminEmail: String(r.admin_email),
        actionType: String(r.action_type),
        targetType: String(r.target_type),
        targetId: r.target_id ? String(r.target_id) : null,
        details: JSON.parse(String(r.details_json || '{}')),
        createdAt: String(r.created_at),
      })),
      total: Number(countRow?.cnt || 0),
    };
  }

  // Content reports
  mapReport(row) {
    return {
      id: String(row.id),
      userId: String(row.user_id),
      conversationId: row.conversation_id ? String(row.conversation_id) : null,
      messageId: row.message_id ? String(row.message_id) : null,
      reason: String(row.reason),
      status: String(row.status),
      notes: String(row.notes || ''),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  async listContentReports({ status = 'all' } = {}) {
    const rows =
      status && status !== 'all'
        ? this.db
            .prepare(`SELECT * FROM content_reports WHERE status = ? ORDER BY created_at DESC LIMIT 100`)
            .all(status)
        : this.db.prepare(`SELECT * FROM content_reports ORDER BY created_at DESC LIMIT 100`).all();
    return rows.map((r) => this.mapReport(r));
  }

  async createContentReport(report) {
    this.db
      .prepare(
        `INSERT INTO content_reports (id, user_id, conversation_id, message_id, reason, status, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        report.id,
        report.userId,
        report.conversationId ?? null,
        report.messageId ?? null,
        report.reason,
        report.status || 'open',
        report.notes || '',
        report.createdAt,
        report.updatedAt,
      );
    return report;
  }

  async updateContentReport(id, patch) {
    const row = this.db.prepare(`SELECT * FROM content_reports WHERE id = ? LIMIT 1`).get(id);
    if (!row) return null;
    const existing = this.mapReport(row);
    const next = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    this.db
      .prepare(`UPDATE content_reports SET status = ?, notes = ?, updated_at = ? WHERE id = ?`)
      .run(next.status, next.notes, next.updatedAt, id);
    return next;
  }

  // Admin moderation, files, overview, analytics
  async adminListConversations({ search = '', userId = '', limit = 50, offset = 0 } = {}) {
    const where = [];
    const args = [];
    if (search.trim()) {
      where.push(`(LOWER(c.title) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?))`);
      const p = `%${search.trim()}%`;
      args.push(p, p);
    }
    if (userId) {
      where.push(`c.user_id = ?`);
      args.push(userId);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRow = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM conversations c LEFT JOIN users u ON u.id = c.user_id ${whereSql}`,
      )
      .get(...args);
    const rows = this.db
      .prepare(
        `SELECT c.*, u.name AS user_name, u.email AS user_email,
          (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) AS message_count
         FROM conversations c
         LEFT JOIN users u ON u.id = c.user_id
         ${whereSql}
         ORDER BY c.updated_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...args, limit, offset);

    return {
      conversations: rows.map((r) => ({
        id: String(r.id),
        userId: String(r.user_id),
        userName: r.user_name ? String(r.user_name) : 'Unknown',
        userEmail: r.user_email ? String(r.user_email) : '',
        title: String(r.title),
        model: toPublicModelId(String(r.model)),
        agentMode: String(r.agent_mode),
        messageCount: Number(r.message_count || 0),
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      })),
      total: Number(countRow?.cnt || 0),
    };
  }

  async adminInspectConversation(conversationId) {
    const row = this.db.prepare(`SELECT * FROM conversations WHERE id = ? LIMIT 1`).get(conversationId);
    if (!row) return null;
    const user = toSafePublicUser(await this.findUserById(String(row.user_id)));
    const messages = this.db
      .prepare(`SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC LIMIT 200`)
      .all(conversationId)
      .map((m) => this.mapMessage(m));
    return { conversation: this.mapConv(row), user, messages };
  }

  async adminDeleteConversation(conversationId) {
    const res = this.db.prepare(`DELETE FROM conversations WHERE id = ?`).run(conversationId);
    return Number(res.changes) > 0;
  }

  async adminListFiles({ search = '', userId = '', limit = 50, offset = 0 } = {}) {
    const where = [];
    const args = [];
    if (search.trim()) {
      where.push(`(LOWER(f.original_name) LIKE LOWER(?) OR LOWER(u.email) LIKE LOWER(?))`);
      const p = `%${search.trim()}%`;
      args.push(p, p);
    }
    if (userId) {
      where.push(`f.user_id = ?`);
      args.push(userId);
    }
    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const aggRow = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(f.size_bytes), 0) AS total_bytes FROM uploaded_files f LEFT JOIN users u ON u.id = f.user_id ${whereSql}`,
      )
      .get(...args);
    const rows = this.db
      .prepare(
        `SELECT f.id, f.user_id, f.original_name, f.mime_type, f.size_bytes, f.summary, f.created_at, u.name AS user_name, u.email AS user_email
         FROM uploaded_files f
         LEFT JOIN users u ON u.id = f.user_id
         ${whereSql}
         ORDER BY f.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...args, limit, offset);

    return {
      files: rows.map((r) => ({
        id: String(r.id),
        userId: String(r.user_id),
        userName: r.user_name ? String(r.user_name) : 'Unknown',
        userEmail: r.user_email ? String(r.user_email) : '',
        originalName: String(r.original_name),
        mimeType: String(r.mime_type),
        sizeBytes: Number(r.size_bytes),
        summary: String(r.summary || ''),
        createdAt: String(r.created_at),
      })),
      total: Number(aggRow?.cnt || 0),
      totalBytes: Number(aggRow?.total_bytes || 0),
    };
  }

  async adminDeleteFile(fileId) {
    const row = this.db
      .prepare(`SELECT id, user_id, storage_key FROM uploaded_files WHERE id = ? LIMIT 1`)
      .get(fileId);
    if (!row) return null;
    this.db.prepare(`DELETE FROM uploaded_files WHERE id = ?`).run(fileId);
    return { id: String(row.id), userId: String(row.user_id), storageKey: String(row.storage_key) };
  }

  async adminGetOverviewStats() {
    const now = new Date();
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const userStats = this.db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
          SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) AS suspended,
          SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS new_7d
         FROM users`,
      )
      .get(sevenDaysAgo);

    const convCount = this.db.prepare(`SELECT COUNT(*) AS cnt FROM conversations`).get();
    const msgCount = this.db.prepare(`SELECT COUNT(*) AS cnt FROM messages`).get();
    const fileStats = this.db
      .prepare(`SELECT COUNT(*) AS cnt, COALESCE(SUM(size_bytes), 0) AS bytes FROM uploaded_files`)
      .get();

    const usageStats = this.db
      .prepare(
        `SELECT
          COUNT(*) AS total_req,
          SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS today_req,
          SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS month_req,
          SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS error_req,
          COALESCE(SUM(total_tokens), 0) AS total_tokens,
          COALESCE(AVG(latency_ms), 0) AS avg_latency
         FROM usage_records`,
      )
      .get(dayStart, monthStart);

    const byAgentRows = this.db
      .prepare(
        `SELECT agent_mode AS agent, COUNT(*) AS requests, COALESCE(SUM(total_tokens), 0) AS tokens
         FROM usage_records
         GROUP BY agent_mode
         ORDER BY requests DESC`,
      )
      .all();

    const recentUsers = this.db
      .prepare(`SELECT * FROM users ORDER BY created_at DESC LIMIT 6`)
      .all()
      .map((r) => toSafePublicUser(this.mapUser(r)));

    const recentActivity = this.db
      .prepare(
        `SELECT u.name AS user_name, u.email AS user_email, r.*
         FROM usage_records r
         LEFT JOIN users u ON u.id = r.user_id
         ORDER BY r.created_at DESC
         LIMIT 10`,
      )
      .all()
      .map((r) => ({
        id: String(r.id),
        userId: String(r.user_id),
        userName: r.user_name ? String(r.user_name) : 'Unknown',
        userEmail: r.user_email ? String(r.user_email) : '',
        endpoint: String(r.endpoint),
        agentMode: String(r.agent_mode || 'general'),
        model: toPublicModelId(String(r.model)),
        status: String(r.status || 'success'),
        totalTokens: Number(r.total_tokens || 0),
        latencyMs: Number(r.latency_ms || 0),
        createdAt: String(r.created_at),
      }));

    const dailyRows = this.db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS requests, COALESCE(SUM(total_tokens), 0) AS tokens,
                SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS errors
         FROM usage_records
         WHERE created_at >= ?
         GROUP BY day
         ORDER BY day ASC`,
      )
      .all(sevenDaysAgo);

    return {
      totalUsers: Number(userStats?.total || 0),
      activeUsers: Number(userStats?.active || 0),
      suspendedUsers: Number(userStats?.suspended || 0),
      newUsers7d: Number(userStats?.new_7d || 0),
      totalConversations: Number(convCount?.cnt || 0),
      totalMessages: Number(msgCount?.cnt || 0),
      totalDocuments: Number(fileStats?.cnt || 0),
      totalStorageBytes: Number(fileStats?.bytes || 0),
      totalRequests: Number(usageStats?.total_req || 0),
      requestsToday: Number(usageStats?.today_req || 0),
      requestsMonth: Number(usageStats?.month_req || 0),
      errorRequests: Number(usageStats?.error_req || 0),
      totalTokens: Number(usageStats?.total_tokens || 0),
      avgLatencyMs: Math.round(Number(usageStats?.avg_latency || 0)),
      usageByAgent: byAgentRows.map((r) => ({
        agent: String(r.agent || 'general'),
        requests: Number(r.requests || 0),
        tokens: Number(r.tokens || 0),
      })),
      dailyTrend: dailyRows.map((r) => ({
        date: String(r.day),
        requests: Number(r.requests || 0),
        tokens: Number(r.tokens || 0),
        errors: Number(r.errors || 0),
      })),
      recentUsers,
      recentActivity,
    };
  }

  async adminGetAnalytics({ days = 30 } = {}) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    const summary = this.db
      .prepare(
        `SELECT
          COUNT(*) AS total_req,
          SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) AS ok_req,
          SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS err_req,
          COALESCE(SUM(total_tokens), 0) AS total_tokens,
          COALESCE(AVG(latency_ms), 0) AS avg_latency
         FROM usage_records WHERE created_at >= ?`,
      )
      .get(since);

    const dailyTrend = this.db
      .prepare(
        `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS requests, COALESCE(SUM(total_tokens), 0) AS tokens,
                SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS errors
         FROM usage_records WHERE created_at >= ?
         GROUP BY day ORDER BY day ASC`,
      )
      .all(since)
      .map((r) => ({
        date: String(r.day),
        requests: Number(r.requests || 0),
        tokens: Number(r.tokens || 0),
        errors: Number(r.errors || 0),
      }));

    const byAgent = this.db
      .prepare(
        `SELECT agent_mode AS agent, COUNT(*) AS requests, COALESCE(SUM(total_tokens), 0) AS tokens,
                COALESCE(AVG(latency_ms), 0) AS avg_latency
         FROM usage_records WHERE created_at >= ?
         GROUP BY agent_mode ORDER BY requests DESC`,
      )
      .all(since)
      .map((r) => ({
        agent: String(r.agent || 'general'),
        requests: Number(r.requests || 0),
        tokens: Number(r.tokens || 0),
        avgLatencyMs: Math.round(Number(r.avg_latency || 0)),
      }));

    const byModelRaw = this.db
      .prepare(
        `SELECT model, COUNT(*) AS requests, COALESCE(SUM(total_tokens), 0) AS tokens
         FROM usage_records WHERE created_at >= ?
         GROUP BY model`,
      )
      .all(since);
    const modelMap = new Map();
    for (const r of byModelRaw) {
      const pub = toPublicModelId(String(r.model));
      const cur = modelMap.get(pub) ?? { model: pub, requests: 0, tokens: 0 };
      cur.requests += Number(r.requests || 0);
      cur.tokens += Number(r.tokens || 0);
      modelMap.set(pub, cur);
    }

    const byUser = this.db
      .prepare(
        `SELECT r.user_id, u.name AS user_name, u.email AS user_email, COUNT(*) AS requests,
                COALESCE(SUM(r.total_tokens), 0) AS tokens,
                SUM(CASE WHEN r.status = 'error' THEN 1 ELSE 0 END) AS errors
         FROM usage_records r
         LEFT JOIN users u ON u.id = r.user_id
         WHERE r.created_at >= ?
         GROUP BY r.user_id
         ORDER BY requests DESC
         LIMIT 15`,
      )
      .all(since)
      .map((r) => ({
        userId: String(r.user_id),
        name: r.user_name ? String(r.user_name) : 'Unknown',
        email: r.user_email ? String(r.user_email) : '',
        requests: Number(r.requests || 0),
        tokens: Number(r.tokens || 0),
        errors: Number(r.errors || 0),
      }));

    const errorBreakdown = this.db
      .prepare(
        `SELECT COALESCE(error_category, 'UNKNOWN') AS category, COUNT(*) AS count
         FROM usage_records
         WHERE created_at >= ? AND status = 'error'
         GROUP BY category ORDER BY count DESC`,
      )
      .all(since)
      .map((r) => ({
        category: String(r.category),
        count: Number(r.count || 0),
      }));

    return {
      totalRequests: Number(summary?.total_req || 0),
      successRequests: Number(summary?.ok_req || 0),
      errorRequests: Number(summary?.err_req || 0),
      totalTokens: Number(summary?.total_tokens || 0),
      avgLatencyMs: Math.round(Number(summary?.avg_latency || 0)),
      dailyTrend,
      byAgent,
      byModel: Array.from(modelMap.values()),
      byUser,
      errorBreakdown,
    };
  }
}
