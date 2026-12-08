import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  Bot,
  Check,
  CheckSquare,
  Code2,
  Copy,
  Download,
  Edit2,
  Eye,
  FileText,
  Flag,
  Globe,
  Paperclip,
  PenTool,
  Pin,
  RefreshCw,
  Send,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog.jsx';
import {
  CodeBlock,
  extractFencedArtifacts,
  MarkdownRenderer,
} from '../../components/shared/MarkdownRenderer.jsx';
import { ArmxLogo } from '../../components/shared/NexusLogo.jsx';
import { Button, Modal } from '../../components/ui/Primitives.jsx';
import { Link, useRouter } from '../../contexts/RouterContext.jsx';
import { apiFetch, buildAuthHeaders, streamSse } from '../../lib/api.js';
import {
  AGENT_OPTIONS,
  BRAND_CONFIG,
  MODELS,
  SUGGESTED_PROMPTS,
  THINKING_LEVELS,
} from '../../lib/constants.js';
import { getNexusModelLabel } from '../../shared/brand.js';

export function ChatWorkspace() {
  const { search, navigate } = useRouter();
  const params = new URLSearchParams(search);
  const initialConvId = params.get('id');
  const initialPrompt = params.get('prompt');
  const initialAgent = params.get('agent');

  const [agents, setAgents] = useState(AGENT_OPTIONS);
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);

  const [model, setModel] = useState('nexus-core');
  const [thinkingLevel, setThinkingLevel] = useState('MEDIUM');
  const [agentMode, setAgentMode] = useState(initialAgent || 'general');
  const [enableTools, setEnableTools] = useState(true);
  const [enableWebSearch, setEnableWebSearch] = useState(false);

  const [input, setInput] = useState(initialPrompt || '');
  const [streaming, setStreaming] = useState(false);
  const [failedTurn, setFailedTurn] = useState(null);

  const [attachedFiles, setAttachedFiles] = useState([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [renamingActive, setRenamingActive] = useState(false);
  const [renameTitle, setRenameTitle] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [reportTargetMsgId, setReportTargetMsgId] = useState(null);
  const [reportReason, setReportReason] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // Split Code & Artifact Workbench Drawer
  const [workbenchOpen, setWorkbenchOpen] = useState(false);
  const [selectedArtifactId, setSelectedArtifactId] = useState(null);
  const [customArtifact, setCustomArtifact] = useState(null);
  const [workbenchTab, setWorkbenchTab] = useState('code');
  const [hasGreeted, setHasGreeted] = useState(null);

  const abortRef = useRef(null);
  const threadEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const composerRef = useRef(null);
  const autoPromptTriggered = useRef(false);

  const streamingRef = useRef(false);
  const streamTurnRef = useRef(0);
  const threadLoadSeqRef = useRef(0);
  const activeConvIdRef = useRef(null);
  const messagesRef = useRef([]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const notifySidebarSync = useCallback(() => {
    window.dispatchEvent(new CustomEvent('armx:conversations-changed'));
  }, []);

  const threadArtifacts = useMemo(() => {
    const collected = [];
    messages.forEach((m) => {
      if (m.role !== 'assistant' || !m.content) return;
      const items = extractFencedArtifacts(m.content);
      items.forEach((art, idx) => {
        collected.push({
          ...art,
          id: `${m.id}-${idx}`,
          messageId: m.id,
        });
      });
    });
    return collected;
  }, [messages]);

  const activeArtifact = useMemo(() => {
    if (customArtifact) return customArtifact;
    if (threadArtifacts.length === 0) return null;
    return (
      threadArtifacts.find((a) => a.id === selectedArtifactId) ||
      threadArtifacts[threadArtifacts.length - 1]
    );
  }, [customArtifact, selectedArtifactId, threadArtifacts]);

  const selectConversation = useCallback(
    async (convId, opts = {}) => {
      if (!convId) return;
      if (streamingRef.current) {
        streamTurnRef.current += 1;
        abortRef.current?.abort();
        abortRef.current = null;
        streamingRef.current = false;
        setStreaming(false);
      }

      const loadSeq = ++threadLoadSeqRef.current;
      activeConvIdRef.current = convId;
      setLoadingThread(true);
      setFailedTurn(null);
      setEditingMsgId(null);
      setCustomArtifact(null);

      if (opts.syncUrl !== false) {
        const currentUrlId = new URLSearchParams(window.location.search).get('id');
        if (currentUrlId !== convId) {
          navigate(`/dashboard/chat?id=${encodeURIComponent(convId)}`, true, { scroll: false });
        }
      }

      try {
        const data = await apiFetch(`/api/conversations/${encodeURIComponent(convId)}`);
        if (threadLoadSeqRef.current !== loadSeq) return;
        setActiveConversation(data.conversation);
        setMessages(
          (data.messages || []).map((m) => ({
            ...m,
            clientKey: m.id,
            isStreaming: false,
          })),
        );
        setModel(data.conversation.model);
        setAgentMode(data.conversation.agentMode);
      } catch (err) {
        if (threadLoadSeqRef.current !== loadSeq) return;
        toast.error(err instanceof Error ? err.message : 'Failed to open conversation.');
      } finally {
        if (threadLoadSeqRef.current === loadSeq) {
          setLoadingThread(false);
        }
      }
    },
    [navigate],
  );

  const startNewChat = useCallback(
    (skipNav = false) => {
      streamTurnRef.current += 1;
      threadLoadSeqRef.current += 1;
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      streamingRef.current = false;
      activeConvIdRef.current = null;
      setStreaming(false);
      setActiveConversation(null);
      setMessages([]);
      setFailedTurn(null);
      setAttachedFiles([]);
      setEditingMsgId(null);
      setWorkbenchOpen(false);
      setCustomArtifact(null);
      setSelectedArtifactId(null);
      if (!skipNav) {
        navigate('/dashboard/chat');
      }
    },
    [navigate],
  );

  useEffect(() => {
    const onNewChatEvent = () => startNewChat(true);
    window.addEventListener('armx:new-chat', onNewChatEvent);
    return () => window.removeEventListener('armx:new-chat', onNewChatEvent);
  }, [startNewChat]);

  useEffect(() => {
    apiFetch('/api/agents')
      .then((res) => {
        if (Array.isArray(res.agents) && res.agents.length > 0) {
          setAgents(res.agents);
        }
      })
      .catch(() => {});
    apiFetch('/api/settings')
      .then((res) => {
        setHasGreeted(Boolean(res?.settings?.hasGreeted));
      })
      .catch(() => {
        setHasGreeted(true);
      });
  }, []);

  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(200, Math.max(46, el.scrollHeight))}px`;
  }, [input]);

  useEffect(() => {
    if (!initialConvId) {
      if (activeConvIdRef.current && !streamingRef.current) {
        startNewChat(true);
      }
      return;
    }
    if (initialConvId === activeConvIdRef.current) return;
    selectConversation(initialConvId, { syncUrl: false });
  }, [initialConvId, selectConversation, startNewChat]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, failedTurn]);

  const handleUploadAttachment = async (file) => {
    setUploadingFile(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await fetch('/api/files/upload', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(),
        body: form,
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Upload failed.');
      }
      setAttachedFiles((prev) => [...prev, data.file]);
      toast.success(`Attached ${file.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploadingFile(false);
    }
  };

  const sendMessage = useCallback(
    async (opts) => {
      const trimmed = opts.text.trim();
      if (!trimmed || streamingRef.current) return;

      const controller = new AbortController();
      abortRef.current = controller;
      const turnNonce = ++streamTurnRef.current;
      streamingRef.current = true;
      setStreaming(true);
      setFailedTurn(null);

      const attachmentIds = opts.overrideAttachmentIds ?? attachedFiles.map((f) => f.id);
      let optimisticUserId = null;
      const tempAssistantKey = `temp-assistant-${turnNonce}-${Date.now()}`;
      let resolvedConvId = activeConvIdRef.current || activeConversation?.id || null;

      const tempAssistantMsg = {
        id: tempAssistantKey,
        clientKey: tempAssistantKey,
        conversationId: resolvedConvId || 'pending',
        userId: '',
        role: 'assistant',
        content: '',
        model,
        toolCalls: [],
        groundingSources: [],
        attachmentIds: [],
        tokenCount: 0,
        createdAt: new Date().toISOString(),
        isStreaming: true,
      };

      if (opts.editMessageId) {
        setEditingMsgId(null);
        setMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === opts.editMessageId);
          const base =
            idx >= 0
              ? prev
                  .slice(0, idx + 1)
                  .map((m) => (m.id === opts.editMessageId ? { ...m, content: trimmed } : m))
              : prev;
          return [...base, tempAssistantMsg];
        });
      } else if (opts.regenerateFromMessageId) {
        setMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === opts.regenerateFromMessageId);
          const base = idx >= 0 ? prev.slice(0, idx) : prev;
          return [...base, tempAssistantMsg];
        });
      } else if (opts.retryMessageId) {
        setMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === opts.retryMessageId);
          const base = idx >= 0 ? prev.slice(0, idx + 1) : prev;
          return [...base, tempAssistantMsg];
        });
      } else if (opts.skipOptimisticUser) {
        setMessages((prev) => [...prev, tempAssistantMsg]);
      } else {
        optimisticUserId = `temp-user-${turnNonce}-${Date.now()}`;
        const optimisticUser = {
          id: optimisticUserId,
          clientKey: optimisticUserId,
          conversationId: resolvedConvId || 'pending',
          userId: '',
          role: 'user',
          content: trimmed,
          toolCalls: [],
          groundingSources: [],
          attachmentIds,
          tokenCount: 0,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, optimisticUser, tempAssistantMsg]);
        setInput('');
        setAttachedFiles([]);
      }

      let persistedUserMsgId = opts.retryMessageId ?? opts.editMessageId;
      let streamReportedError = null;
      let completedCleanly = false;

      const isCurrentTurn = () => streamTurnRef.current === turnNonce;

      try {
        await streamSse(
          '/api/ai/chat',
          {
            conversationId: resolvedConvId || undefined,
            message: trimmed,
            model,
            thinkingLevel,
            agentMode,
            enableTools,
            enableWebSearch,
            attachmentIds,
            editMessageId: opts.editMessageId,
            regenerateFromMessageId: opts.regenerateFromMessageId,
            retryMessageId: opts.retryMessageId,
          },
          (evt) => {
            if (!isCurrentTurn()) return;

            if (evt.type === 'conversation' && evt.conversation) {
              const conv = evt.conversation;
              resolvedConvId = conv.id;
              activeConvIdRef.current = conv.id;
              setActiveConversation(conv);
              const currentUrlId = new URLSearchParams(window.location.search).get('id');
              if (currentUrlId !== conv.id) {
                navigate(`/dashboard/chat?id=${encodeURIComponent(conv.id)}`, true, {
                  scroll: false,
                });
              }
              notifySidebarSync();
            } else if (evt.type === 'user_message' && evt.message) {
              const serverUserMsg = evt.message;
              persistedUserMsgId = serverUserMsg.id;
              if (optimisticUserId) {
                const targetTempId = optimisticUserId;
                optimisticUserId = null;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === targetTempId || m.clientKey === targetTempId
                      ? { ...serverUserMsg, clientKey: m.clientKey || targetTempId }
                      : m,
                  ),
                );
              }
            } else if (evt.type === 'delta' && typeof evt.text === 'string') {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantKey || m.clientKey === tempAssistantKey
                    ? { ...m, content: m.content + evt.text }
                    : m,
                ),
              );
            } else if (evt.type === 'tool_call' && evt.call) {
              const call = evt.call;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantKey || m.clientKey === tempAssistantKey
                    ? { ...m, toolCalls: [...(m.toolCalls || []), call] }
                    : m,
                ),
              );
            } else if (evt.type === 'tool_result' && evt.result) {
              const result = evt.result;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantKey || m.clientKey === tempAssistantKey
                    ? {
                        ...m,
                        toolCalls: (m.toolCalls || []).map((t) =>
                          t.id === result.id ? result : t,
                        ),
                      }
                    : m,
                ),
              );
            } else if (evt.type === 'grounding' && Array.isArray(evt.sources)) {
              const sources = evt.sources;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantKey || m.clientKey === tempAssistantKey
                    ? { ...m, groundingSources: sources }
                    : m,
                ),
              );
            } else if (evt.type === 'done' && evt.message) {
              completedCleanly = true;
              const finalMsg = evt.message;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === tempAssistantKey || m.clientKey === tempAssistantKey
                    ? {
                        ...finalMsg,
                        clientKey: m.clientKey || tempAssistantKey,
                        content:
                          typeof finalMsg.content === 'string' && finalMsg.content.trim()
                            ? finalMsg.content
                            : m.content,
                        toolCalls:
                          finalMsg.toolCalls && finalMsg.toolCalls.length > 0
                            ? finalMsg.toolCalls
                            : m.toolCalls,
                        groundingSources:
                          finalMsg.groundingSources && finalMsg.groundingSources.length > 0
                            ? finalMsg.groundingSources
                            : m.groundingSources,
                        isStreaming: false,
                      }
                    : m,
                ),
              );
              setFailedTurn(null);
              setHasGreeted(true);
              notifySidebarSync();
            } else if (evt.type === 'error' && typeof evt.error === 'string') {
              completedCleanly = true;
              streamReportedError = evt.error;
              const errUserMsgId =
                typeof evt.userMessageId === 'string' ? evt.userMessageId : persistedUserMsgId;
              setMessages((prev) =>
                prev.flatMap((m) => {
                  if (m.id === tempAssistantKey || m.clientKey === tempAssistantKey) {
                    const hasPartial = m.content.trim().length > 0 || (m.toolCalls?.length ?? 0) > 0;
                    return hasPartial ? [{ ...m, isStreaming: false }] : [];
                  }
                  return [m];
                }),
              );
              setFailedTurn({
                error: evt.error,
                retryText: trimmed,
                retryMessageId: errUserMsgId,
                attachmentIds,
              });
              toast.error(evt.error);
              notifySidebarSync();
            }
          },
          controller.signal,
        );

        if (isCurrentTurn() && !completedCleanly) {
          setMessages((prev) =>
            prev.flatMap((m) => {
              if (m.id === tempAssistantKey || m.clientKey === tempAssistantKey) {
                const hasContent = m.content.trim().length > 0 || (m.toolCalls?.length ?? 0) > 0;
                return hasContent ? [{ ...m, isStreaming: false }] : [];
              }
              return [m];
            }),
          );
        }
      } catch (err) {
        if (!isCurrentTurn()) return;

        if (err?.name !== 'AbortError') {
          const errMessage =
            err instanceof Error
              ? err.message
              : 'Armx encountered an issue streaming this response.';
          setMessages((prev) =>
            prev.flatMap((m) => {
              if (m.id === tempAssistantKey || m.clientKey === tempAssistantKey) {
                const hasPartial = m.content.trim().length > 0 || (m.toolCalls?.length ?? 0) > 0;
                return hasPartial ? [{ ...m, isStreaming: false }] : [];
              }
              return [m];
            }),
          );
          if (!streamReportedError) {
            setFailedTurn({
              error: errMessage,
              retryText: trimmed,
              retryMessageId: persistedUserMsgId,
              attachmentIds,
            });
            toast.error(errMessage);
          }
        } else {
          setMessages((prev) =>
            prev.flatMap((m) => {
              if (m.id === tempAssistantKey || m.clientKey === tempAssistantKey) {
                const hasPartial = m.content.trim().length > 0 || (m.toolCalls?.length ?? 0) > 0;
                return hasPartial ? [{ ...m, isStreaming: false }] : [];
              }
              return [m];
            }),
          );
          toast('Generation stopped.');
          notifySidebarSync();
        }
      } finally {
        if (isCurrentTurn()) {
          streamingRef.current = false;
          setStreaming(false);
          abortRef.current = null;
        }
      }
    },
    [
      activeConversation?.id,
      agentMode,
      attachedFiles,
      enableTools,
      enableWebSearch,
      model,
      navigate,
      notifySidebarSync,
      thinkingLevel,
    ],
  );

  useEffect(() => {
    if (initialPrompt && !autoPromptTriggered.current && !initialConvId) {
      autoPromptTriggered.current = true;
      sendMessage({ text: initialPrompt });
    }
  }, [initialConvId, initialPrompt, sendMessage]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage({ text: input });
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      toast.error('Clipboard copy unavailable.');
    }
  };

  const handleSaveToLibrary = async (msg) => {
    try {
      const title =
        msg.content
          .split('\n')
          .find((l) => l.trim())
          ?.replace(/^#+\s*/, '')
          .slice(0, 72) || 'Saved AI Response';
      await apiFetch('/api/saved', {
        method: 'POST',
        body: JSON.stringify({
          title,
          type: 'note',
          content: msg.content,
          tags: [agentMode],
        }),
      });
      toast.success('Saved to library.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save item.');
    }
  };

  const handleRenameActiveConversation = async () => {
    if (!activeConversation) {
      setRenamingActive(false);
      return;
    }
    const clean = renameTitle.trim();
    if (!clean || clean === activeConversation.title) {
      setRenamingActive(false);
      return;
    }
    try {
      const res = await apiFetch(
        `/api/conversations/${encodeURIComponent(activeConversation.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ title: clean }),
        },
      );
      setActiveConversation(res.conversation);
      setRenamingActive(false);
      notifySidebarSync();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to rename conversation.');
    }
  };

  const handleTogglePin = async (conv) => {
    try {
      const res = await apiFetch(`/api/conversations/${encodeURIComponent(conv.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ pinned: !conv.pinned }),
      });
      setActiveConversation(res.conversation);
      notifySidebarSync();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update pin.');
    }
  };

  const handleDeleteConversation = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/conversations/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      if (activeConversation?.id === deleteTarget.id) {
        startNewChat();
      }
      setDeleteTarget(null);
      notifySidebarSync();
      toast.success('Conversation deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleRegenerate = (assistantMsg) => {
    const currentMsgs = messagesRef.current;
    const idx = currentMsgs.findIndex((m) => m.id === assistantMsg.id);
    if (idx <= 0) return;
    const prevUser = [...currentMsgs.slice(0, idx)].reverse().find((m) => m.role === 'user');
    if (!prevUser) return;
    sendMessage({
      text: prevUser.content,
      regenerateFromMessageId: assistantMsg.id,
    });
  };

  const handleFeedback = async (msg, value) => {
    if (!activeConversation?.id || String(msg.id).startsWith('temp-')) return;
    const nextValue = msg.feedback === value ? null : value;
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, feedback: nextValue } : m)),
    );
    try {
      await apiFetch(
        `/api/conversations/${encodeURIComponent(activeConversation.id)}/messages/${encodeURIComponent(msg.id)}/feedback`,
        {
          method: 'PATCH',
          body: JSON.stringify({ feedback: nextValue }),
        },
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save feedback.');
    }
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!activeConversation?.id || reportReason.trim().length < 5) {
      toast.error('Please enter at least 5 characters describing the issue.');
      return;
    }
    setSubmittingReport(true);
    try {
      await apiFetch(
        `/api/conversations/${encodeURIComponent(activeConversation.id)}/report`,
        {
          method: 'POST',
          body: JSON.stringify({
            messageId: reportTargetMsgId,
            reason: reportReason.trim(),
          }),
        },
      );
      toast.success('Report submitted for moderation review.');
      setReportTargetMsgId(null);
      setReportReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleInspectCode = useCallback((snippet) => {
    setCustomArtifact({
      id: `inspected-${Date.now()}`,
      name: `snippet.${snippet.language || 'txt'}`,
      language: snippet.language || 'text',
      code: snippet.code,
    });
    setWorkbenchTab(snippet.language === 'html' ? 'preview' : 'code');
    setWorkbenchOpen(true);
  }, []);

  const handleDownloadArtifact = (artifact) => {
    if (!artifact) return;
    const blob = new Blob([artifact.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = artifact.name || 'artifact.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeAgentObj = agents.find((a) => a.id === agentMode);

  const composerElement = (isWelcome) => (
    <div
      className={`rounded-2xl border border-slate-200/90 bg-white shadow-sm transition-shadow focus-within:border-blue-500/70 focus-within:ring-2 focus-within:ring-blue-500/15 dark:border-white/[0.1] dark:bg-[#121620] dark:shadow-xl dark:shadow-black/30 ${
        isWelcome ? 'p-3.5' : 'p-2.5'
      }`}
    >
      {attachedFiles.length > 0 && (
        <div className="mb-2.5 flex flex-wrap gap-2 px-1">
          {attachedFiles.map((f) => (
            <div
              key={f.id}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs text-slate-700 dark:border-white/[0.1] dark:bg-[#0D1017] dark:text-slate-200"
            >
              <FileText className="h-3.5 w-3.5 text-blue-500" />
              <span className="max-w-[180px] truncate">{f.originalName}</span>
              <button
                type="button"
                onClick={() =>
                  setAttachedFiles((prev) => prev.filter((item) => item.id !== f.id))
                }
                aria-label={`Remove ${f.originalName}`}
                className="text-slate-400 hover:text-red-500"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <textarea
        ref={composerRef}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        rows={isWelcome ? 2 : 1}
        placeholder={
          isWelcome
            ? 'Ask Armx AI anything — build software, analyze documents, draft memos, or plan tasks...'
            : 'Reply to Armx AI... (Enter to send, Shift+Enter for new line)'
        }
        className="max-h-[200px] min-h-[46px] w-full resize-none bg-transparent px-2 py-1.5 text-sm leading-relaxed text-slate-900 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
      />

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-white/[0.06]">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.md,.csv,.json,.docx,.png,.jpg,.jpeg,.webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleUploadAttachment(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={uploadingFile || streaming}
            onClick={() => fileInputRef.current?.click()}
            title="Attach PDF, DOCX, CSV, JSON, TXT, or Image"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <Paperclip className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{uploadingFile ? 'Uploading...' : 'Attach'}</span>
          </button>

          <select
            aria-label="Select Armx AI model profile"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-200"
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Select Agent Mode"
            value={agentMode}
            onChange={(e) => setAgentMode(e.target.value)}
            className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-200"
          >
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Thinking depth"
            value={thinkingLevel}
            onChange={(e) => setThinkingLevel(e.target.value)}
            className="hidden h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 sm:inline-block dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-200"
          >
            {THINKING_LEVELS.map((t) => (
              <option key={t.id} value={t.id}>
                Depth: {t.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setEnableTools((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              enableTools
                ? 'border-blue-500/40 bg-blue-600/12 text-blue-600 dark:text-blue-400'
                : 'border-slate-200 text-slate-500 hover:text-slate-800 dark:border-white/[0.08] dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Tools</span>
          </button>

          <button
            type="button"
            onClick={() => setEnableWebSearch((v) => !v)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              enableWebSearch
                ? 'border-blue-500/40 bg-blue-600/12 text-blue-600 dark:text-blue-400'
                : 'border-slate-200 text-slate-500 hover:text-slate-800 dark:border-white/[0.08] dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Web</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden font-mono text-[11px] text-slate-400 lg:inline">
            Enter to send
          </span>
          {streaming ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => abortRef.current?.abort()}
            >
              <Square className="h-3 w-3" />
              <span>Stop</span>
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              disabled={!input.trim()}
              onClick={() => sendMessage({ text: input })}
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <DashboardLayout
      title={activeConversation ? activeConversation.title : 'AI Studio'}
      actions={
        <div className="flex items-center gap-2">
          {threadArtifacts.length > 0 && (
            <Button
              variant={workbenchOpen ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => {
                setCustomArtifact(null);
                setWorkbenchOpen((v) => !v);
              }}
            >
              <Code2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Workbench</span>
              <span className="font-mono text-[11px] tabular-nums opacity-80">
                {threadArtifacts.length}
              </span>
            </Button>
          )}
          {activeConversation && (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleTogglePin(activeConversation)}
                title={activeConversation.pinned ? 'Unpin conversation' : 'Pin conversation'}
              >
                <Pin
                  className={`h-3.5 w-3.5 ${
                    activeConversation.pinned ? 'text-blue-500' : ''
                  }`}
                />
                <span className="hidden md:inline">
                  {activeConversation.pinned ? 'Pinned' : 'Pin'}
                </span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDeleteTarget(activeConversation)}
                title="Delete conversation"
                className="text-slate-500 hover:text-red-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
        </div>
      }
    >
      <div className="relative flex h-full min-h-0 overflow-hidden">
        {/* Main Studio Conversation Area */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* Active Thread Metadata Strip */}
          {activeConversation && (
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/70 px-4 py-2 md:px-6 dark:border-white/[0.06] dark:bg-[#0D1017]/80">
              <div className="flex min-w-0 items-center gap-2.5">
                {renamingActive ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleRenameActiveConversation();
                    }}
                    className="flex items-center gap-2"
                  >
                    <input
                      autoFocus
                      type="text"
                      value={renameTitle}
                      onChange={(e) => setRenameTitle(e.target.value)}
                      onBlur={handleRenameActiveConversation}
                      className="rounded-md border border-blue-500 bg-white px-2 py-0.5 text-xs font-medium text-slate-900 outline-none dark:bg-[#080A0F] dark:text-white"
                    />
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setRenameTitle(activeConversation.title || '');
                      setRenamingActive(true);
                    }}
                    title="Click to rename conversation"
                    className="group inline-flex min-w-0 items-center gap-1.5 text-left"
                  >
                    <span className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                      {activeConversation.title}
                    </span>
                    <Edit2 className="h-3 w-3 shrink-0 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100" />
                  </button>
                )}
              </div>
              <p className="hidden shrink-0 font-mono text-[11px] text-slate-500 sm:block dark:text-slate-400">
                {activeAgentObj?.name || agentMode} · {getNexusModelLabel(model)}
              </p>
            </div>
          )}

          {/* Messages or Welcome Studio Canvas */}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {loadingThread ? (
              <div className="mx-auto max-w-3xl space-y-4 px-4 py-8 md:px-8">
                <div className="h-16 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-white/[0.05]" />
                <div className="h-32 animate-pulse rounded-2xl bg-slate-200/70 dark:bg-white/[0.05]" />
              </div>
            ) : messages.length === 0 ? (
              <div className="armx-studio-grid relative flex min-h-full flex-col justify-center px-4 py-10 md:px-8">
                <div className="pointer-events-none absolute inset-x-0 top-12 mx-auto h-56 max-w-xl rounded-full bg-blue-600/8 blur-3xl dark:bg-blue-600/12" />
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="relative mx-auto w-full max-w-3xl space-y-6"
                >
                  <div className="text-center">
                    <div className="mx-auto mb-3 inline-flex items-center justify-center rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-sm dark:border-white/[0.1] dark:bg-[#121620]">
                      <ArmxLogo className="h-7 w-7" />
                    </div>
                    <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                      {hasGreeted === false
                        ? BRAND_CONFIG.assistantGreeting
                        : BRAND_CONFIG.studioReadyHeading}
                    </h2>
                    <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-400">
                      Active specialist: <span className="font-medium text-slate-900 dark:text-slate-200">{activeAgentObj?.name || agentMode}</span> · {BRAND_CONFIG.tagline}
                    </p>
                  </div>

                  {composerElement(true)}

                  {/* Suggested Prompts */}
                  <div>
                    <p className="mb-2.5 font-mono text-[11px] uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Quick Start Prompts
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {SUGGESTED_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => sendMessage({ text: prompt })}
                          className="group flex items-start justify-between gap-3 rounded-xl border border-slate-200/90 bg-white/90 p-3.5 text-left text-xs leading-relaxed text-slate-700 transition-colors hover:border-blue-500/50 hover:bg-white dark:border-white/[0.08] dark:bg-[#121620]/90 dark:text-slate-300 dark:hover:border-blue-500/40 dark:hover:bg-[#161B28]"
                        >
                          <span>{prompt}</span>
                          <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-500" />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick Workspace Launchers */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <Link
                      to="/dashboard/writing"
                      className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/75 px-3.5 py-3 text-xs transition-colors hover:border-slate-300 dark:border-white/[0.07] dark:bg-[#0D1017]/80 dark:hover:border-white/[0.15]"
                    >
                      <PenTool className="h-4 w-4 shrink-0 text-blue-500" />
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">Writing Studio</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Draft & refine prose</p>
                      </div>
                    </Link>
                    <Link
                      to="/dashboard/documents"
                      className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/75 px-3.5 py-3 text-xs transition-colors hover:border-slate-300 dark:border-white/[0.07] dark:bg-[#0D1017]/80 dark:hover:border-white/[0.15]"
                    >
                      <FileText className="h-4 w-4 shrink-0 text-blue-500" />
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">Documents</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Upload & run Q&A</p>
                      </div>
                    </Link>
                    <Link
                      to="/dashboard/tasks"
                      className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/75 px-3.5 py-3 text-xs transition-colors hover:border-slate-300 dark:border-white/[0.07] dark:bg-[#0D1017]/80 dark:hover:border-white/[0.15]"
                    >
                      <CheckSquare className="h-4 w-4 shrink-0 text-blue-500" />
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">Task Planner</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Break down goals</p>
                      </div>
                    </Link>
                  </div>
                </motion.div>
              </div>
            ) : (
              <div className="px-4 py-6 md:px-8">
                <div className="mx-auto max-w-3xl space-y-5">
                  {messages.map((msg, idx) => {
                    const isTrailingUnansweredUser =
                      !streaming &&
                      !failedTurn &&
                      idx === messages.length - 1 &&
                      msg.role === 'user';
                    const isMessageStreaming = Boolean(msg.isStreaming);
                    return (
                      <div
                        key={msg.clientKey || msg.id}
                        className={`flex flex-col ${
                          msg.role === 'user' ? 'items-end' : 'items-start'
                        }`}
                      >
                        {msg.role === 'user' ? (
                          <div className="max-w-[85%] min-w-0 break-words rounded-2xl border border-blue-600/20 bg-blue-600/10 px-4 py-3 text-sm text-slate-900 dark:border-blue-500/25 dark:bg-blue-500/12 dark:text-slate-100">
                            {editingMsgId === msg.id ? (
                              <div className="space-y-2">
                                <textarea
                                  value={editingText}
                                  onChange={(e) => setEditingText(e.target.value)}
                                  rows={3}
                                  className="w-full min-w-[260px] rounded-lg border border-slate-300 bg-white p-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-white/[0.12] dark:bg-[#080A0F] dark:text-white"
                                />
                                <div className="flex justify-end gap-2">
                                  <Button
                                    variant="ghost"
                                    size="xs"
                                    onClick={() => setEditingMsgId(null)}
                                  >
                                    Cancel
                                  </Button>
                                  <Button
                                    variant="primary"
                                    size="xs"
                                    onClick={() =>
                                      sendMessage({ text: editingText, editMessageId: msg.id })
                                    }
                                  >
                                    Save & Re-run
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                                <div className="mt-2 flex items-center justify-end gap-3">
                                  {isTrailingUnansweredUser && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        sendMessage({
                                          text: msg.content,
                                          retryMessageId: msg.id,
                                          overrideAttachmentIds: msg.attachmentIds,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:text-blue-500 dark:text-blue-400"
                                    >
                                      <RefreshCw className="h-3 w-3" />
                                      <span>Retry</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingMsgId(msg.id);
                                      setEditingText(msg.content);
                                    }}
                                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                                  >
                                    <Edit2 className="h-3 w-3" />
                                    <span>Edit</span>
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        ) : (
                          <div
                            className={`w-full min-w-0 space-y-3 rounded-2xl border bg-white p-5 dark:bg-[#121620] ${
                              isMessageStreaming
                                ? 'border-blue-500/45 shadow-sm shadow-blue-950/10'
                                : 'border-slate-200/90 dark:border-white/[0.08]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                              <div className="flex items-center gap-2">
                                <ArmxLogo className="h-5 w-5" />
                                <span className="font-display font-semibold text-slate-900 dark:text-white">
                                  {BRAND_CONFIG.assistantName}
                                </span>
                              </div>
                              {isMessageStreaming && (
                                <span className="font-mono text-[11px] text-blue-500">
                                  Streaming...
                                </span>
                              )}
                            </div>

                            {/* Tool Calls Trace */}
                            {msg.toolCalls && msg.toolCalls.length > 0 && (
                              <div className="space-y-2 border-b border-slate-200 pb-3 dark:border-white/[0.07]">
                                {msg.toolCalls.map((tc) => (
                                  <details
                                    key={tc.id}
                                    className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs dark:border-white/[0.08] dark:bg-[#0D1017]"
                                  >
                                    <summary className="cursor-pointer font-mono text-[11px] font-medium text-slate-700 dark:text-slate-300">
                                      Tool: {tc.name} · {tc.status}
                                    </summary>
                                    <pre className="mt-2 overflow-x-auto font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                      {JSON.stringify(
                                        { args: tc.args, result: tc.result, error: tc.error },
                                        null,
                                        2,
                                      )}
                                    </pre>
                                  </details>
                                ))}
                              </div>
                            )}

                            {/* Assistant Content */}
                            {msg.content && msg.content.trim().length > 0 ? (
                              <MarkdownRenderer
                                content={msg.content}
                                onInspectCode={handleInspectCode}
                              />
                            ) : isMessageStreaming ? (
                              <div className="flex items-center gap-2.5 py-1 text-sm text-slate-500 dark:text-slate-400">
                                <Bot className="h-4 w-4 text-blue-500" />
                                <span>Armx is thinking...</span>
                              </div>
                            ) : null}

                            {/* Grounding Sources */}
                            {msg.groundingSources && msg.groundingSources.length > 0 && (
                              <div className="border-t border-slate-200 pt-3 dark:border-white/[0.07]">
                                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                  Grounded Sources
                                </p>
                                <div className="mt-1.5 flex flex-wrap gap-3 text-xs">
                                  {msg.groundingSources.map((src) => (
                                    <a
                                      key={src.uri}
                                      href={src.uri}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-blue-600 underline decoration-blue-500/40 underline-offset-2 hover:text-blue-500 dark:text-blue-400"
                                    >
                                      {src.title}
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Message Actions */}
                            {!isMessageStreaming && (
                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 text-xs text-slate-400 dark:border-white/[0.06]">
                                <span className="font-mono text-[11px] tabular-nums">
                                  {getNexusModelLabel(msg.model || model)}
                                  {msg.tokenCount > 0 ? ` · ${msg.tokenCount.toLocaleString()} tokens` : ''}
                                </span>
                                <div className="flex flex-wrap items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleFeedback(msg, 'up')}
                                    aria-label="Helpful response"
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors ${
                                      msg.feedback === 'up'
                                        ? 'bg-emerald-500/15 text-emerald-500'
                                        : 'hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.06] dark:hover:text-slate-200'
                                    }`}
                                  >
                                    <ThumbsUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleFeedback(msg, 'down')}
                                    aria-label="Unhelpful response"
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 transition-colors ${
                                      msg.feedback === 'down'
                                        ? 'bg-red-500/15 text-red-500'
                                        : 'hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.06] dark:hover:text-slate-200'
                                    }`}
                                  >
                                    <ThumbsDown className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(msg.id, msg.content)}
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.06] dark:hover:text-slate-200"
                                  >
                                    {copiedId === msg.id ? (
                                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" />
                                    )}
                                    <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSaveToLibrary(msg)}
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.06] dark:hover:text-slate-200"
                                  >
                                    <Bookmark className="h-3.5 w-3.5" />
                                    <span>Save</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRegenerate(msg)}
                                    disabled={streaming}
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-white/[0.06] dark:hover:text-slate-200"
                                  >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    <span>Regenerate</span>
                                  </button>
                                  {activeConversation?.id && !String(msg.id).startsWith('temp-') && (
                                    <button
                                      type="button"
                                      onClick={() => setReportTargetMsgId(msg.id)}
                                      title="Report response"
                                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-white/[0.06]"
                                    >
                                      <Flag className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {!streaming && failedTurn && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/35 bg-red-500/8 px-4 py-3.5 text-sm text-red-700 dark:text-red-300">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span className="leading-snug">{failedTurn.error}</span>
                      </div>
                      <Button
                        variant="danger"
                        size="xs"
                        onClick={() =>
                          sendMessage({
                            text: failedTurn.retryText,
                            retryMessageId: failedTurn.retryMessageId,
                            overrideAttachmentIds: failedTurn.attachmentIds,
                            skipOptimisticUser: !failedTurn.retryMessageId,
                          })
                        }
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Retry</span>
                      </Button>
                    </div>
                  )}

                  <div ref={threadEndRef} />
                </div>
              </div>
            )}
          </div>

          {/* Persistent Bottom Composer when inside active conversation */}
          {messages.length > 0 && (
            <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/90 px-4 py-3 backdrop-blur-md md:px-8 dark:border-white/[0.07] dark:bg-[#080A0F]/90">
              <div className="mx-auto max-w-3xl">{composerElement(false)}</div>
            </div>
          )}
        </div>

        {/* Code & Artifact Workbench Drawer */}
        {workbenchOpen && activeArtifact && (
          <aside className="absolute inset-y-0 right-0 z-30 flex w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-2xl lg:static lg:w-[460px] xl:w-[520px] lg:shadow-none dark:border-white/[0.08] dark:bg-[#0D1017]">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 px-4 dark:border-white/[0.08]">
              <div className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-blue-500" />
                <span className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                  Artifact Workbench
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {activeArtifact.language}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {activeArtifact.language === 'html' && (
                  <div className="mr-1 inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setWorkbenchTab('code')}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
                        workbenchTab === 'code'
                          ? 'bg-slate-200 text-slate-900 dark:bg-white/[0.1] dark:text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Code2 className="h-3 w-3" />
                      <span>Code</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setWorkbenchTab('preview')}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
                        workbenchTab === 'preview'
                          ? 'bg-slate-200 text-slate-900 dark:bg-white/[0.1] dark:text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Eye className="h-3 w-3" />
                      <span>Preview</span>
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => handleDownloadArtifact(activeArtifact)}
                  title="Download file"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setWorkbenchOpen(false)}
                  aria-label="Close workbench"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {threadArtifacts.length > 1 && !customArtifact && (
              <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-slate-200 px-3 py-2 dark:border-white/[0.07]">
                {threadArtifacts.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => {
                      setSelectedArtifactId(art.id);
                      if (art.language !== 'html') setWorkbenchTab('code');
                    }}
                    className={`rounded-md px-2.5 py-1 font-mono text-[11px] whitespace-nowrap transition-colors ${
                      activeArtifact.id === art.id
                        ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400'
                        : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    {art.name}
                  </button>
                ))}
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {workbenchTab === 'preview' && activeArtifact.language === 'html' ? (
                <iframe
                  title="Sandboxed HTML Preview"
                  sandbox="allow-scripts"
                  srcDoc={activeArtifact.code}
                  className="h-full min-h-[420px] w-full rounded-xl border border-slate-200 bg-white dark:border-white/[0.08]"
                />
              ) : (
                <CodeBlock language={activeArtifact.language} code={activeArtifact.code} />
              )}
            </div>
          </aside>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete conversation"
        description={`Are you sure you want to delete "${deleteTarget?.title}"? All messages in this thread will be permanently removed.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteConversation}
        onCancel={() => setDeleteTarget(null)}
      />

      <Modal
        open={Boolean(reportTargetMsgId)}
        onClose={() => {
          setReportTargetMsgId(null);
          setReportReason('');
        }}
        title="Report Response"
        subtitle="Flagged items are routed to Armx AI moderators for quality and safety review."
      >
        <form onSubmit={handleSubmitReport} className="space-y-4">
          <textarea
            required
            rows={3}
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder="Describe why this output should be reviewed..."
            className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-white/[0.1] dark:bg-[#0D1017] dark:text-white"
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setReportTargetMsgId(null);
                setReportReason('');
              }}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={submittingReport}>
              {submittingReport ? 'Submitting...' : 'Submit Report'}
            </Button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
