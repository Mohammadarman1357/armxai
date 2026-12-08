import {
  Activity,
  ArrowRight,
  Bot,
  CheckSquare,
  FileText,
  MessageSquare,
  PenTool,
  Plus,
  Send,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import {
  Button,
  Card,
  EmptyState,
  MetricBlock,
  SectionHeader,
} from '../../components/ui/Primitives.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Link, useRouter } from '../../contexts/RouterContext.jsx';
import { apiFetch } from '../../lib/api.js';
import { getNexusModelLabel } from '../../shared/brand.js';

export function DashboardOverview() {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const [quickPrompt, setQuickPrompt] = useState('');
  const [conversations, setConversations] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [files, setFiles] = useState([]);
  const [agents, setAgents] = useState([]);
  const [usage, setUsage] = useState(null);
  const [limits, setLimits] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        const [convRes, taskRes, fileRes, usageRes, agentRes] = await Promise.all([
          apiFetch('/api/conversations'),
          apiFetch('/api/tasks'),
          apiFetch('/api/files'),
          apiFetch('/api/usage'),
          apiFetch('/api/agents'),
        ]);
        if (!mounted) return;
        setConversations(convRes.conversations);
        setTasks(taskRes.tasks);
        setFiles(fileRes.files);
        setUsage(usageRes.usage);
        setLimits(usageRes.limits || null);
        setAgents(agentRes.agents || []);
      } catch {
        // Non-blocking initial load
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, []);

  const handleQuickStart = (e) => {
    e.preventDefault();
    const q = quickPrompt.trim();
    if (!q) {
      navigate('/dashboard/chat');
      return;
    }
    navigate(`/dashboard/chat?prompt=${encodeURIComponent(q)}`);
  };

  const openTasks = tasks.filter((t) => t.status !== 'done').length;
  const dailyPct =
    limits && limits.dailyLimit > 0
      ? Math.min(100, Math.round((limits.dailyUsed / limits.dailyLimit) * 100))
      : 0;

  return (
    <DashboardLayout
      title="Overview"
      actions={
        <Link to="/dashboard/chat">
          <Button size="sm">
            <Plus className="h-3.5 w-3.5" />
            <span>New Chat</span>
          </Button>
        </Link>
      }
    >
      <div className="mx-auto max-w-6xl space-y-8 p-6 md:p-8">
        {/* Studio Launcher Banner */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="armx-studio-grid relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 md:p-8 dark:border-white/[0.08] dark:bg-[#121620]"
        >
          <div className="pointer-events-none absolute -top-24 right-8 h-56 w-56 rounded-full bg-blue-600/10 blur-3xl dark:bg-blue-500/15" />

          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Armx AI Studio
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Welcome back, {user?.name || 'Member'}
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
                Launch an AI agent session, interrogate private documents, draft polished content, or break down execution plans.
              </p>
            </div>
            {limits && (
              <div className="min-w-[200px] rounded-xl border border-slate-200/90 bg-slate-50/90 px-4 py-3 dark:border-white/[0.08] dark:bg-[#0D1017]">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>Daily Quota</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-200">
                    {limits.dailyUsed} / {limits.dailyLimit}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.08]">
                  <div
                    style={{ width: `${dailyPct}%` }}
                    className="h-full rounded-full bg-blue-600 transition-all dark:bg-blue-500"
                  />
                </div>
              </div>
            )}
          </div>

          <form
            onSubmit={handleQuickStart}
            className="relative mt-6 flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50/90 p-2 focus-within:border-blue-500/70 focus-within:ring-2 focus-within:ring-blue-500/15 sm:flex-row dark:border-white/[0.1] dark:bg-[#0D1017]"
          >
            <input
              type="text"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder="Ask Armx AI to write code, analyze data, draft a memo, or create a plan..."
              className="flex-1 bg-transparent px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
            />
            <Button type="submit" size="md">
              <span>Launch Chat</span>
              <Send className="h-3.5 w-3.5" />
            </Button>
          </form>
        </motion.section>

        {/* Workspace Summary Metrics */}
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <MetricBlock
            label="Conversations"
            value={loading ? '—' : conversations.length}
            icon={MessageSquare}
          />
          <MetricBlock
            label="Open Tasks"
            value={loading ? '—' : openTasks}
            icon={CheckSquare}
          />
          <MetricBlock
            label="Documents"
            value={loading ? '—' : files.length}
            icon={FileText}
          />
          <MetricBlock
            label="Tokens Used"
            value={loading ? '—' : (usage?.totalTokens ?? 0).toLocaleString()}
            icon={Activity}
          />
        </section>

        {/* Workspace Studio Tools */}
        <section className="space-y-4">
          <SectionHeader eyebrow="Capabilities" title="Workspace Tools" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                to: '/dashboard/agents',
                icon: Bot,
                title: 'AI Agents',
                desc: 'Launch specialized research, architect, or planning personas.',
              },
              {
                to: '/dashboard/writing',
                icon: PenTool,
                title: 'Writing Studio',
                desc: 'Draft articles, memos, emails, and translations with tone control.',
              },
              {
                to: '/dashboard/documents',
                icon: FileText,
                title: 'Document Intelligence',
                desc: 'Upload PDF, DOCX, CSV, JSON, or images for structured Q&A.',
              },
              {
                to: '/dashboard/tasks',
                icon: CheckSquare,
                title: 'Task Planner',
                desc: 'Decompose goals into prioritized execution plans with Armx AI.',
              },
            ].map((tool) => {
              const Icon = tool.icon;
              return (
                <Link
                  key={tool.to}
                  to={tool.to}
                  className="group rounded-xl border border-slate-200/90 bg-white p-5 transition-colors hover:border-blue-500/50 dark:border-white/[0.08] dark:bg-[#121620] dark:hover:border-blue-500/40"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200/80 bg-slate-50 text-blue-600 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-blue-400">
                      <Icon className="h-4 w-4" />
                    </div>
                    <ArrowRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-500" />
                  </div>
                  <p className="mt-4 font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {tool.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {tool.desc}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Active Agents Quick Launch */}
        {agents.length > 0 && (
          <section className="space-y-4">
            <SectionHeader
              eyebrow="Personas"
              title="Available AI Agents"
              actions={
                <Link
                  to="/dashboard/agents"
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  <span>Browse all</span>
                  <ArrowRight className="h-3 w-3" />
                </Link>
              }
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {agents.slice(0, 3).map((agent) => (
                <Link
                  key={agent.id}
                  to={`/dashboard/chat?agent=${encodeURIComponent(agent.id)}`}
                  className="group rounded-xl border border-slate-200/90 bg-white p-4 transition-colors hover:border-blue-500/50 dark:border-white/[0.08] dark:bg-[#121620] dark:hover:border-blue-500/40"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {agent.name}
                    </p>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-500" />
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {agent.tagline}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Recent Conversations & Active Tasks */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Recent Conversations
              </h3>
              <Link
                to="/dashboard/history"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                <span>View all</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {conversations.length === 0 ? (
              <EmptyState
                className="mt-4 py-8"
                icon={MessageSquare}
                title="No conversations yet"
                description="Start a chat session to see your recent threads here."
                action={
                  <Link to="/dashboard/chat">
                    <Button size="xs">Start your first chat</Button>
                  </Link>
                }
              />
            ) : (
              <ul className="mt-4 divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                {conversations.slice(0, 5).map((conv) => (
                  <li key={conv.id} className="py-3 first:pt-0 last:pb-0">
                    <Link
                      to={`/dashboard/chat?id=${encodeURIComponent(conv.id)}`}
                      className="flex items-center justify-between gap-4 hover:text-blue-500"
                    >
                      <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                        {conv.title}
                      </span>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-slate-400">
                        {new Date(conv.updatedAt).toLocaleDateString()}
                      </span>
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {getNexusModelLabel(conv.model)} · {conv.agentMode}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Active Tasks
              </h3>
              <Link
                to="/dashboard/tasks"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                <span>Open planner</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {tasks.length === 0 ? (
              <EmptyState
                className="mt-4 py-8"
                icon={CheckSquare}
                title="No tasks scheduled yet"
                description="Break down any project goal into structured milestones."
                action={
                  <Link to="/dashboard/tasks">
                    <Button size="xs">Generate an AI plan</Button>
                  </Link>
                }
              />
            ) : (
              <ul className="mt-4 divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                {tasks.slice(0, 5).map((task) => (
                  <li
                    key={task.id}
                    className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-medium ${
                          task.status === 'done'
                            ? 'line-through text-slate-400'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {task.category} · {task.priority} priority
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {task.status.replace('_', ' ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>
      </div>
    </DashboardLayout>
  );
}
