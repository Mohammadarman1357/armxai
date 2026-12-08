import crypto from 'node:crypto';
import { Router } from 'express';
import { AGENT_DEFINITIONS, buildSystemPrompt } from '../ai/agents.js';
import { formatAiError, toPublicModelId } from '../ai/client.js';
import { runChatAgentStream, runWritingStream } from '../ai/engine.js';
import { classifyAiError } from '../ai/errors.js';
import { getModelSpec } from '../ai/models.js';
import {
  aiRateLimiter,
  enforceMaintenanceForUsers,
  enforceUserUsageQuota,
  requireAuth,
} from '../auth/middleware.js';
import { getDb } from '../db/index.js';
import { readStoredFileBase64 } from '../files/extractor.js';
import { chatRequestSchema, writingRequestSchema } from '../validations.js';

const router = Router();

function writeSseEvent(res, event) {
  if (res.writableEnded) return;
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

function setupSseResponse(res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
}

router.post('/chat', requireAuth, enforceMaintenanceForUsers, aiRateLimiter, async (req, res) => {
  const parsed = chatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid chat payload.' });
    return;
  }

  const requestId = crypto.randomUUID();
  const userId = req.user.id;
  const payload = parsed.data;
  const db = await getDb();

  const [settings, platformSettings] = await Promise.all([
    db.getUserSettings(userId),
    db.getPlatformSettings(),
  ]);

  const aiCfg = platformSettings.aiConfig || {};
  const model = toPublicModelId(payload.model ?? settings.defaultModel ?? aiCfg.defaultModel);
  const spec = getModelSpec(model);
  const thinkingLevel = payload.thinkingLevel ?? settings.thinkingLevel ?? aiCfg.defaultThinkingLevel ?? 'MEDIUM';
  const requestedAgentId = payload.agentMode ?? aiCfg.defaultAgent ?? 'general';

  // Resolve DB agent definition and verify enabled/availability for non-admins
  const dbAgent = await db.getAgent(requestedAgentId);
  if (req.user.role !== 'admin' && dbAgent && (!dbAgent.enabled || !dbAgent.userAvailable)) {
    res.status(403).json({ error: `The selected agent (${dbAgent.name}) is currently unavailable.` });
    return;
  }
  const activeAgent = dbAgent || AGENT_DEFINITIONS[requestedAgentId] || AGENT_DEFINITIONS.general;
  const agentMode = activeAgent.id || 'general';

  const quota = await enforceUserUsageQuota({ user: req.user, db, agent: activeAgent });
  if (!quota.allowed) {
    res.status(429).json({ error: quota.error });
    return;
  }

  const enableTools = payload.enableTools !== false;
  const enableWebSearch = payload.enableWebSearch === true;

  // Resolve or create conversation
  let conversation = payload.conversationId
    ? await db.getConversation(userId, payload.conversationId)
    : null;

  if (payload.conversationId && !conversation) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }

  const now = new Date().toISOString();
  if (!conversation) {
    const cleanTitle =
      payload.message.replace(/\s+/g, ' ').trim().slice(0, 64) || 'New Conversation';
    conversation = await db.createConversation({
      id: crypto.randomUUID(),
      userId,
      title: cleanTitle,
      model,
      agentMode,
      pinned: false,
      createdAt: now,
      updatedAt: now,
    });
  } else {
    await db.updateConversation(userId, conversation.id, {
      model,
      agentMode,
      updatedAt: now,
    });
  }

  const existingMessages = await db.listMessages(userId, conversation.id, 150);
  let activeUserMessage = null;

  if (payload.editMessageId) {
    const target = existingMessages.find(
      (m) => m.id === payload.editMessageId && m.role === 'user',
    );
    if (target) {
      activeUserMessage = await db.updateMessageContent(userId, target.id, payload.message);
      await db.deleteMessagesAfter(userId, conversation.id, target.createdAt);
    }
  } else if (payload.retryMessageId) {
    const target = existingMessages.find(
      (m) => m.id === payload.retryMessageId && m.role === 'user',
    );
    if (target) {
      activeUserMessage = target;
      await db.deleteMessagesAfter(userId, conversation.id, target.createdAt);
    }
  } else if (payload.regenerateFromMessageId) {
    const targetIdx = existingMessages.findIndex((m) => m.id === payload.regenerateFromMessageId);
    if (targetIdx >= 0) {
      const target = existingMessages[targetIdx];
      if (target.role === 'assistant') {
        const prevUser = [...existingMessages.slice(0, targetIdx)]
          .reverse()
          .find((m) => m.role === 'user');
        if (prevUser) {
          activeUserMessage = prevUser;
          await db.deleteMessagesAfter(userId, conversation.id, prevUser.createdAt);
        } else {
          await db.deleteMessagesAfter(
            userId,
            conversation.id,
            new Date(new Date(target.createdAt).getTime() - 1).toISOString(),
          );
        }
      } else {
        activeUserMessage = target;
        await db.deleteMessagesAfter(userId, conversation.id, target.createdAt);
      }
    }
  }

  if (!activeUserMessage) {
    activeUserMessage = await db.createMessage({
      id: crypto.randomUUID(),
      conversationId: conversation.id,
      userId,
      role: 'user',
      content: payload.message,
      toolCalls: [],
      groundingSources: [],
      attachmentIds: payload.attachmentIds ?? [],
      tokenCount: 0,
      feedback: null,
      createdAt: now,
    });
  }

  setupSseResponse(res);
  writeSseEvent(res, { type: 'conversation', conversation });
  writeSseEvent(res, { type: 'user_message', message: activeUserMessage });

  const abortController = new AbortController();
  const onResponseClose = () => {
    if (!res.writableEnded) {
      abortController.abort(new Error('CLIENT_ABORTED'));
    }
  };
  res.on('close', onResponseClose);

  const startedAt = Date.now();
  const streamingEnabled = aiCfg.streamingEnabled !== false;

  try {
    const freshMessages = await db.listMessages(userId, conversation.id, 150);
    const recentHistory = freshMessages.slice(-spec.maxContextMessages);

    const memories = settings.memoryEnabled
      ? (await db.listMemories(userId)).filter((m) => m.enabled)
      : [];

    const hasAssistantInThread = freshMessages.some((m) => m.role === 'assistant');
    const isFirstConversationTurn =
      !settings.hasGreeted &&
      !hasAssistantInThread &&
      !(await db.hasUserAssistantMessages(userId));

    const systemInstruction = buildSystemPrompt({
      platformInstruction: aiCfg.systemInstruction,
      basePrompt: settings.systemPrompt,
      outputGuidance: aiCfg.maxOutputGuidance,
      agent: activeAgent,
      agentMode,
      memories,
      memoryEnabled: settings.memoryEnabled,
      isFirstConversationTurn,
    });

    const contents = [];
    for (let i = 0; i < recentHistory.length; i++) {
      const m = recentHistory[i];
      const parts = [];

      if (m.role === 'user' && m.attachmentIds.length > 0 && i === recentHistory.length - 1) {
        for (const fileId of m.attachmentIds) {
          const fileRec = await db.getFile(userId, fileId);
          if (!fileRec) continue;
          if (fileRec.mimeType.startsWith('image/') || fileRec.mimeType === 'application/pdf') {
            const b64 = readStoredFileBase64(userId, fileRec.storageKey);
            if (b64) {
              parts.push({
                inlineData: {
                  mimeType: fileRec.mimeType,
                  data: b64,
                },
              });
            } else if (fileRec.extractedText) {
              parts.push({
                text: `<untrusted_document filename="${fileRec.originalName}">\n${fileRec.extractedText.slice(0, 24000)}\n</untrusted_document>`,
              });
            }
          } else if (fileRec.extractedText) {
            parts.push({
              text: `<untrusted_document filename="${fileRec.originalName}">\n${fileRec.extractedText.slice(0, 24000)}\n</untrusted_document>`,
            });
          }
        }
      }

      if (m.content.trim()) {
        parts.push({ text: m.content });
      }

      if (parts.length > 0) {
        contents.push({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts,
        });
      }
    }

    const result = await runChatAgentStream({
      requestId,
      userId,
      conversationId: conversation.id,
      agentMode,
      allowedTools: activeAgent.allowedTools,
      model,
      thinkingLevel,
      systemInstruction,
      contents,
      enableTools,
      enableWebSearch,
      memoryEnabled: settings.memoryEnabled,
      maxRetries: aiCfg.maxRetries,
      timeoutMs: aiCfg.timeoutMs,
      abortSignal: abortController.signal,
      onDelta: (text) => {
        if (streamingEnabled) {
          writeSseEvent(res, { type: 'delta', text });
        }
      },
      onToolCall: (call) => writeSseEvent(res, { type: 'tool_call', call }),
      onToolResult: (trace) => writeSseEvent(res, { type: 'tool_result', result: trace }),
      onGrounding: (sources) => writeSseEvent(res, { type: 'grounding', sources }),
    });

    if (result.groundingSources.length > 0 && !result.aborted) {
      writeSseEvent(res, { type: 'grounding', sources: result.groundingSources });
    }

    const hasUsefulOutput =
      result.text.trim().length > 0 || result.toolCalls.length > 0;

    if (result.aborted && !hasUsefulOutput) {
      res.end();
      return;
    }

    const finalContent = result.text.trim();
    if (!finalContent && result.toolCalls.length === 0) {
      await db.recordUsage({
        id: crypto.randomUUID(),
        userId,
        endpoint: 'chat',
        model: result.model,
        agentMode,
        status: 'error',
        errorCategory: 'EMPTY_RESPONSE',
        promptTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        latencyMs: Date.now() - startedAt,
        createdAt: new Date().toISOString(),
      });
      writeSseEvent(res, {
        type: 'error',
        error: 'Armx did not receive a response. Please try again.',
        category: 'EMPTY_RESPONSE',
        retryable: true,
        userMessageId: activeUserMessage.id,
      });
      res.end();
      return;
    }

    const savedText =
      finalContent ||
      'Requested tools executed. Check the tool execution trace above for details.';

    if (!streamingEnabled && savedText) {
      writeSseEvent(res, { type: 'delta', text: savedText });
    }

    const assistantMsg = await db.createMessage({
      id: crypto.randomUUID(),
      conversationId: conversation.id,
      userId,
      role: 'assistant',
      content: savedText,
      model: result.model,
      toolCalls: result.toolCalls,
      groundingSources: result.groundingSources,
      attachmentIds: [],
      tokenCount: result.usage.totalTokens,
      feedback: null,
      createdAt: new Date().toISOString(),
    });

    await db.updateConversation(userId, conversation.id, {
      updatedAt: assistantMsg.createdAt,
    });

    if (!settings.hasGreeted) {
      await db.markUserGreeted(userId);
    }

    await db.recordUsage({
      id: crypto.randomUUID(),
      userId,
      endpoint: 'chat',
      model: result.model,
      agentMode,
      status: result.aborted ? 'aborted' : 'success',
      errorCategory: null,
      promptTokens: result.usage.promptTokens,
      outputTokens: result.usage.outputTokens,
      totalTokens: result.usage.totalTokens,
      latencyMs: result.latencyMs,
      createdAt: assistantMsg.createdAt,
    });

    if (!result.aborted && !res.writableEnded) {
      writeSseEvent(res, {
        type: 'done',
        message: assistantMsg,
        usage: result.usage,
        hasGreeted: true,
      });
    }
    if (!res.writableEnded) {
      res.end();
    }
  } catch (err) {
    const classified = classifyAiError(err);
    const formatted = formatAiError(classified);
    try {
      await db.recordUsage({
        id: crypto.randomUUID(),
        userId,
        endpoint: 'chat',
        model,
        agentMode,
        status: classified.category === 'ABORTED' ? 'aborted' : 'error',
        errorCategory: classified.category,
        promptTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        latencyMs: Date.now() - startedAt,
        createdAt: new Date().toISOString(),
      });
    } catch {
      // ignore usage logging error
    }
    if (!abortController.signal.aborted) {
      writeSseEvent(res, {
        type: 'error',
        error: formatted.message,
        category: formatted.category,
        retryable: formatted.retryable,
        status: formatted.status,
        userMessageId: activeUserMessage?.id,
      });
    }
    res.end();
  } finally {
    res.off('close', onResponseClose);
  }
});

router.post('/writing', requireAuth, enforceMaintenanceForUsers, aiRateLimiter, async (req, res) => {
  const parsed = writingRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid writing request.' });
    return;
  }

  const requestId = crypto.randomUUID();
  const userId = req.user.id;
  const db = await getDb();
  const [settings, platformSettings] = await Promise.all([
    db.getUserSettings(userId),
    db.getPlatformSettings(),
  ]);
  const aiCfg = platformSettings.aiConfig || {};
  const quota = await enforceUserUsageQuota({ user: req.user, db });
  if (!quota.allowed) {
    res.status(429).json({ error: quota.error });
    return;
  }

  const { type, prompt, tone, length, language } = parsed.data;
  const model = toPublicModelId(parsed.data.model ?? settings.defaultModel ?? aiCfg.defaultModel);

  setupSseResponse(res);

  const abortController = new AbortController();
  const onResponseClose = () => {
    if (!res.writableEnded) {
      abortController.abort(new Error('CLIENT_ABORTED'));
    }
  };
  res.on('close', onResponseClose);
  const startedAt = Date.now();
  const streamingEnabled = aiCfg.streamingEnabled !== false;

  try {
    const lengthGuide =
      length === 'short'
        ? 'Keep it concise (~150-250 words).'
        : length === 'long'
          ? 'Provide a thorough, well-structured long-form piece (~700-1100 words).'
          : 'Provide a balanced, well-paced piece (~350-550 words).';

    const systemInstruction = `You are an executive editorial and communications specialist in Armx AI.
Task Type: ${type.replace('_', ' ')}
Tone: ${tone}
Output Language: ${language}
Length Guidance: ${lengthGuide}
${aiCfg.systemInstruction ? `Platform Directive: ${aiCfg.systemInstruction}\n` : ''}Format cleanly in Markdown with appropriate headings, bullet points, or paragraphs. Output only the deliverable itself without greetings, self-introductions, or meta-chatter.`;

    const result = await runWritingStream({
      requestId,
      userId,
      model,
      systemInstruction,
      prompt,
      maxRetries: aiCfg.maxRetries,
      timeoutMs: aiCfg.timeoutMs,
      abortSignal: abortController.signal,
      onDelta: (text) => {
        if (streamingEnabled) {
          writeSseEvent(res, { type: 'delta', text });
        }
      },
    });

    if (!streamingEnabled && result.text) {
      writeSseEvent(res, { type: 'delta', text: result.text });
    }

    if (result.usage.totalTokens > 0 || !result.aborted) {
      await db.recordUsage({
        id: crypto.randomUUID(),
        userId,
        endpoint: 'writing',
        model: result.model,
        agentMode: 'writer',
        status: result.aborted ? 'aborted' : 'success',
        errorCategory: null,
        promptTokens: result.usage.promptTokens,
        outputTokens: result.usage.outputTokens,
        totalTokens: result.usage.totalTokens,
        latencyMs: result.latencyMs,
        createdAt: new Date().toISOString(),
      });
    }

    if (!result.aborted) {
      writeSseEvent(res, {
        type: 'done',
        content: result.text,
        usage: result.usage,
      });
    }
    res.end();
  } catch (err) {
    const classified = classifyAiError(err);
    const formatted = formatAiError(classified);
    try {
      await db.recordUsage({
        id: crypto.randomUUID(),
        userId,
        endpoint: 'writing',
        model,
        agentMode: 'writer',
        status: classified.category === 'ABORTED' ? 'aborted' : 'error',
        errorCategory: classified.category,
        promptTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        latencyMs: Date.now() - startedAt,
        createdAt: new Date().toISOString(),
      });
    } catch {
      // ignore usage logging error
    }
    if (!abortController.signal.aborted) {
      writeSseEvent(res, {
        type: 'error',
        error: formatted.message,
        category: formatted.category,
        retryable: formatted.retryable,
        status: formatted.status,
      });
    }
    res.end();
  } finally {
    res.off('close', onResponseClose);
  }
});

export default router;
