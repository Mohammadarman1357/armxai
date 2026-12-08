import {
  ArrowRight,
  Bot,
  CheckSquare,
  Code2,
  ExternalLink,
  FileText,
  Globe,
  PenTool,
  Send,
  Wrench,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Button, Card, Tabs } from '../../components/ui/Primitives.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Link, useRouter } from '../../contexts/RouterContext.jsx';
import { apiFetch } from '../../lib/api.js';
import { AGENT_OPTIONS, ASSETS } from '../../lib/constants.js';

const HERO_STARTERS = [
  'Design an API rate-limiter architecture with Redis sliding windows and TypeScript pseudocode',
  'Summarize Q4 product deliverables and turn them into 5 prioritized sprint tasks',
  'Draft an engineering memo comparing PostgreSQL and MongoDB for multi-tenant SaaS',
  'Analyze uploaded contract PDFs for renewal clauses and key compliance dates',
];

const STUDIO_PREVIEW_TABS = [
  { id: 'chat', label: 'AI Chat & Artifact Workbench', icon: Code2 },
  { id: 'writing', label: 'Writing Studio', icon: PenTool },
  { id: 'documents', label: 'Document Intelligence', icon: FileText },
  { id: 'tasks', label: 'Task Planner', icon: CheckSquare },
];

const WORKFLOW_STEPS = [
  {
    index: '01',
    title: 'Prompt or attach files',
    body: 'Launch a session in AI Chat with optional PDF, DOCX, CSV, or code files and choose Armx Core or Armx Fast.',
  },
  {
    index: '02',
    title: 'Inspect streaming tools & code',
    body: 'Watch responses stream token-by-token alongside validated tool calls, web grounding sources, and the split Artifact Workbench.',
  },
  {
    index: '03',
    title: 'Persist drafts, tasks & memory',
    body: 'Save key answers to your library, turn project briefs into tracked checklists, and govern explicit AI memories anytime.',
  },
];

function ImageWithFallback({ src, alt, fallbackTitle }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-[#101522] to-[#080A0F] p-6 text-center">
        <Bot className="h-8 w-8 text-blue-400" />
        <p className="mt-2 font-display text-sm font-semibold text-white">{fallbackTitle}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover"
    />
  );
}

export function HomePage() {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const [faqs, setFaqs] = useState([]);
  const [heroPrompt, setHeroPrompt] = useState('');
  const [previewTab, setPreviewTab] = useState('chat');

  useEffect(() => {
    apiFetch('/api/public/config')
      .then((res) => setFaqs(res.faqItems || []))
      .catch(() => {});
  }, []);

  const primaryTo = user ? (user.role === 'admin' ? '/admin' : '/dashboard/chat') : '/signup';

  const handleLaunchPrompt = (e) => {
    e.preventDefault();
    const cleaned = heroPrompt.trim();
    if (!cleaned) {
      navigate(primaryTo);
      return;
    }
    try {
      sessionStorage.setItem('armx_pending_prompt', cleaned);
    } catch {
      // Ignore storage error
    }
    if (user) {
      navigate(`/dashboard/chat?prompt=${encodeURIComponent(cleaned)}`);
    } else {
      navigate(`/signup?prompt=${encodeURIComponent(cleaned)}`);
    }
  };

  return (
    <PublicLayout>
      {/* Hero with Studio Prompt Launcher */}
      <section className="armx-studio-grid border-b border-slate-200/80 dark:border-white/[0.07]">
        <div className="mx-auto max-w-6xl px-6 pt-16 pb-16 md:pt-24 md:pb-20">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto max-w-3xl text-center"
          >
            <p className="font-mono text-xs uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Armx AI Studio · Always Ready to Help
            </p>
            <h1
              className="mx-auto mt-4 font-display font-bold tracking-tight text-slate-900 dark:text-white"
              style={{
                fontSize: 'clamp(2.25rem, 4.4vw, 3.75rem)',
                lineHeight: 1.07,
                textWrap: 'balance',
              }}
            >
              Think, build, and organize work in one unified AI studio.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-400">
              Streaming multi-turn chat, split code & HTML preview workbench, server-validated
              agent tools, document intelligence, editorial writing, and controlled AI memory.
            </p>
          </motion.div>

          {/* Interactive Prompt Launcher */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto mt-10 max-w-3xl"
          >
            <form
              onSubmit={handleLaunchPrompt}
              className="rounded-2xl border border-slate-200 bg-white p-3 shadow-lg shadow-slate-900/5 transition-colors focus-within:border-blue-500/70 dark:border-white/[0.11] dark:bg-[#0D1017] dark:shadow-black/40"
            >
              <textarea
                rows={2}
                value={heroPrompt}
                onChange={(e) => setHeroPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleLaunchPrompt(e);
                  }
                }}
                placeholder="Ask Armx AI to analyze a document, architect a service, draft a spec, or plan tasks..."
                className="w-full resize-none bg-transparent px-2.5 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-2.5 dark:border-white/[0.07]">
                <div className="flex flex-wrap items-center gap-3 px-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <span>Armx Core</span>
                  <span aria-hidden="true">·</span>
                  <span>Streaming SSE</span>
                  <span aria-hidden="true">·</span>
                  <span>5 Tools + Web Search</span>
                </div>
                <Button type="submit" size="sm">
                  <Send className="h-3.5 w-3.5" />
                  <span>{user ? 'Open in Studio' : 'Start with Prompt'}</span>
                </Button>
              </div>
            </form>

            <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
              {HERO_STARTERS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => setHeroPrompt(starter)}
                  className="max-w-full truncate rounded-lg border border-slate-200 bg-white/80 px-3 py-1.5 text-left text-xs text-slate-600 transition-colors hover:border-blue-500/40 hover:text-slate-900 dark:border-white/[0.08] dark:bg-[#121620]/80 dark:text-slate-400 dark:hover:text-white"
                >
                  {starter}
                </button>
              ))}
            </div>
          </motion.div>

          {/* Interactive Workspace Showcase */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="mt-14"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <Tabs
                tabs={STUDIO_PREVIEW_TABS}
                activeId={previewTab}
                onChange={setPreviewTab}
              />
              <Link
                to="/features"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline whitespace-nowrap shrink-0 dark:text-blue-400"
              >
                <span>Inspect full architecture</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/5 dark:border-white/[0.1] dark:bg-[#0D1017] dark:shadow-black/50">
              {/* Studio Window Header */}
              <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-100/70 px-4 py-2.5 text-xs dark:border-white/[0.07] dark:bg-[#121620]">
                <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  <span>armx.studio</span>
                  <span>/</span>
                  <span className="text-slate-900 dark:text-white">
                    {previewTab === 'chat'
                      ? 'chat-workbench'
                      : previewTab === 'writing'
                        ? 'writing-studio'
                        : previewTab === 'documents'
                          ? 'document-qa'
                          : 'task-planner'}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-400">
                  Isolated User Session
                </span>
              </div>

              {previewTab === 'chat' && (
                <div className="grid grid-cols-1 divide-y divide-slate-200/80 lg:grid-cols-12 lg:divide-x lg:divide-y-0 dark:divide-white/[0.07]">
                  <div className="space-y-4 p-6 lg:col-span-7">
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-4 text-xs text-slate-800 dark:border-white/[0.07] dark:bg-[#121620] dark:text-slate-200">
                      <p className="font-mono text-[11px] text-slate-400">You</p>
                      <p className="mt-1 leading-relaxed">
                        Generate an interactive status-card HTML snippet and log a follow-up task in
                        my planner.
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs dark:border-white/[0.07] dark:bg-[#111622]">
                      <div className="flex items-center gap-2 font-mono text-[11px] text-blue-600 dark:text-blue-400">
                        <Wrench className="h-3.5 w-3.5" />
                        <span>Tool Executed: create_task · validated on server</span>
                      </div>
                      <p className="mt-1 text-slate-600 dark:text-slate-400">
                        Created high-priority task &quot;Review deployment checklist&quot; inside
                        your Task Planner.
                      </p>
                    </div>

                    <div className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                      <p className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                        Armx AI · Armx Core
                      </p>
                      <p>
                        I created the follow-up task in your planner and prepared a clean responsive
                        card module. Click inspect in the Artifact Workbench on the right to preview
                        or copy the HTML.
                      </p>
                    </div>
                  </div>

                  <div className="bg-slate-50/60 p-6 lg:col-span-5 dark:bg-[#0A0D13]">
                    <div className="flex items-center justify-between border-b border-slate-200/80 pb-3 dark:border-white/[0.07]">
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-900 dark:text-white">
                        <Code2 className="h-4 w-4 text-blue-500" />
                        <span>Artifact Workbench · index.html</span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400">Preview Ready</span>
                    </div>
                    <pre className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white p-4 font-mono text-[11px] leading-relaxed text-slate-800 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-300">
{`<section class="release-card">
  <h2>Q4 Gateway Rollout</h2>
  <p>Zero-downtime blue/green switch</p>
  <button>Promote Canary</button>
</section>`}
                    </pre>
                    <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <Globe className="h-3.5 w-3.5 text-blue-500" />
                      <span>Sandboxed live HTML rendering & one-click file download</span>
                    </div>
                  </div>
                </div>
              )}

              {previewTab === 'writing' && (
                <div className="grid grid-cols-1 divide-y divide-slate-200/80 lg:grid-cols-12 lg:divide-x lg:divide-y-0 dark:divide-white/[0.07]">
                  <div className="space-y-3 p-6 text-xs lg:col-span-4">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                      Studio Controls
                    </p>
                    <div className="space-y-2 text-slate-700 dark:text-slate-300">
                      <p>Format: Technical Document</p>
                      <p>Tone: Direct &amp; Executive</p>
                      <p>Length: Medium (~500 words)</p>
                      <p>View Mode: Formatted / Markdown</p>
                    </div>
                  </div>
                  <div className="space-y-2.5 p-6 text-sm leading-relaxed text-slate-700 lg:col-span-8 dark:text-slate-200">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      Architecture Decision Record: Streaming SSE Pipeline
                    </h3>
                    <p>
                      Server-Sent Events provide deterministic backpressure, clean cancellation via
                      AbortController, and seamless integration with standard HTTP session auth
                      cookies without introducing stateful socket brokers.
                    </p>
                  </div>
                </div>
              )}

              {previewTab === 'documents' && (
                <div className="grid grid-cols-1 divide-y divide-slate-200/80 lg:grid-cols-12 lg:divide-x lg:divide-y-0 dark:divide-white/[0.07]">
                  <div className="space-y-2 p-6 text-xs lg:col-span-5">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                      Private User Vault
                    </p>
                    <div className="rounded-lg border border-slate-200 p-3 dark:border-white/[0.08]">
                      <p className="font-medium text-slate-900 dark:text-white">
                        Q4-Architecture-Spec.pdf
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-slate-400">
                        2.4 MB · Extracted &amp; Ready for Q&amp;A
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 p-3 dark:border-white/[0.08]">
                      <p className="font-medium text-slate-900 dark:text-white">
                        usage-export.csv
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-slate-400">
                        184 KB · Tabular Schema Indexed
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2.5 p-6 text-sm text-slate-700 lg:col-span-7 dark:text-slate-200">
                    <p className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                      Grounded Answer
                    </p>
                    <p className="leading-relaxed">
                      Section 3.2 specifies a 10 MB per-file upload boundary with server-confined
                      storage paths and untrusted-data isolation tags so file content can never
                      override assistant system instructions.
                    </p>
                  </div>
                </div>
              )}

              {previewTab === 'tasks' && (
                <div className="p-6">
                  <div className="divide-y divide-slate-200/80 text-xs dark:divide-white/[0.07]">
                    {[
                      {
                        title: 'Finalize MongoDB Atlas connection pool settings',
                        priority: 'High',
                        status: 'Done',
                      },
                      {
                        title: 'Configure custom System Prompt defaults per user',
                        priority: 'Medium',
                        status: 'In Progress',
                      },
                      {
                        title: 'Export monthly workspace telemetry snapshot',
                        priority: 'Low',
                        status: 'Open',
                      },
                    ].map((row) => (
                      <div key={row.title} className="flex items-center justify-between gap-4 py-3">
                        <span className="font-medium text-slate-900 dark:text-white">
                          {row.title}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {row.priority} · {row.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>

          {/* Compact Fact Strip */}
          <div className="mt-12 grid grid-cols-2 gap-6 border-t border-slate-200/80 pt-8 md:grid-cols-4 dark:border-white/[0.07]">
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                6+
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Specialized AI Agent Personas
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                5 + Search
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Server-Validated Tools &amp; Web Grounding
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                10 MB
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                PDF, DOCX, CSV, JSON &amp; Image Ingest
              </p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                RBAC
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Isolated User &amp; Super Admin Controls
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Bento Capabilities */}
      <section className="py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Platform Capabilities
            </p>
            <h2
              className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              Every module shares context, persisted storage, and strict isolation.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card padding="p-0" className="overflow-hidden lg:col-span-7">
              <div className="aspect-[16/9] w-full overflow-hidden border-b border-slate-200/80 bg-slate-900 dark:border-white/[0.08]">
                <ImageWithFallback
                  src={ASSETS.agentOrchestration}
                  alt="Modular architectural hardware blocks illustrating agent tool orchestration"
                  fallbackTitle="01. Streaming Tool Agents"
                />
              </div>
              <div className="p-6">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Bot className="h-4 w-4 text-blue-500" />
                  <span>01. Streaming Tool Agents &amp; Artifact Workbench</span>
                </div>
                <h3 className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-white">
                  Inspect tool calls and generated code side by side
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  When Armx AI runs calculations, creates planner tasks, searches your private
                  documents, or fetches grounded web sources, every call is validated on the server
                  and rendered clearly alongside a split Artifact Workbench.
                </p>
              </div>
            </Card>

            <Card padding="p-0" className="overflow-hidden lg:col-span-5">
              <div className="aspect-[4/3] w-full overflow-hidden border-b border-slate-200/80 bg-slate-900 dark:border-white/[0.08]">
                <ImageWithFallback
                  src={ASSETS.documentIntel}
                  alt="Technical documentation and specifications prepared for AI analysis"
                  fallbackTitle="02. Document Intelligence"
                />
              </div>
              <div className="p-6">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <FileText className="h-4 w-4 text-blue-500" />
                  <span>02. Document Intelligence</span>
                </div>
                <h3 className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-white">
                  Upload files, summarize, and query securely
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Parse PDF, DOCX, CSV, JSON, Markdown, and image files on the server with isolated
                  per-user storage and direct multi-turn Q&amp;A.
                </p>
              </div>
            </Card>

            <Card className="lg:col-span-5">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <PenTool className="h-4 w-4 text-blue-500" />
                <span>03. Editorial Writing Studio</span>
              </div>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white">
                Structured drafting with tone, length, and language controls
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Produce technical documents, executive memos, product briefs, translations, and
                summaries with live Markdown preview and instant library saving.
              </p>
            </Card>

            <Card className="lg:col-span-7">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <CheckSquare className="h-4 w-4 text-blue-500" />
                <span>04. Task Planner &amp; Controlled AI Memory</span>
              </div>
              <h3 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-white">
                Turn goals into prioritized execution checklists with transparent memory
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Decompose project goals directly into persisted task lists while retaining full
                ownership over saved AI memories you can edit, toggle, or clear anytime.
              </p>
            </Card>
          </div>
        </div>
      </section>

      {/* Specialized Agents Directory */}
      <section className="border-t border-slate-200/80 bg-white/60 py-20 dark:border-white/[0.07] dark:bg-[#0B0E14]">
        <div className="mx-auto max-w-6xl px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <p className="font-mono text-xs uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Agent Personas
              </p>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Launch with the right specialist
              </h2>
            </div>
            <Link
              to={primaryTo}
              className="text-xs font-medium text-blue-600 hover:underline whitespace-nowrap shrink-0 dark:text-blue-400"
            >
              Open studio →
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {AGENT_OPTIONS.map((agent) => (
              <Link
                key={agent.id}
                to={user ? `/dashboard/chat?agent=${agent.id}` : '/signup'}
                className="group rounded-xl border border-slate-200/90 bg-white p-5 transition-colors hover:border-blue-500/45 dark:border-white/[0.08] dark:bg-[#121620]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-slate-900 group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400">
                    {agent.name}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-500" />
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {agent.tagline}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works 3-Step Strip */}
      <section className="border-t border-slate-200/80 py-20 dark:border-white/[0.07]">
        <div className="mx-auto max-w-6xl px-6">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
            {WORKFLOW_STEPS.map((step) => (
              <div key={step.index} className="space-y-2">
                <p className="font-mono text-xs text-blue-600 dark:text-blue-400">
                  {step.index}.
                </p>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {step.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Admin-managed FAQs */}
      {faqs.length > 0 && (
        <section className="border-t border-slate-200/80 bg-white/60 py-20 dark:border-white/[0.07] dark:bg-[#0B0E14]">
          <div className="mx-auto max-w-6xl px-6">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Frequently Asked Questions
            </h2>
            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
              {faqs.map((faq) => (
                <Card key={faq.id} padding="p-6">
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {faq.question}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {faq.answer}
                  </p>
                </Card>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Developer Attribution & Final CTA */}
      <section className="border-t border-slate-200/80 py-16 dark:border-white/[0.07]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-6 md:flex-row md:items-center">
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Engineering &amp; Architecture
            </p>
            <h2 className="mt-1 font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Built and maintained by Mohammad Arman
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              Full-Stack &amp; AI Integration Developer · B.Sc. CSE student at DUET and Junior
              Instructor at GAMPI, with 75+ shipped software projects.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href="https://armanwebportfolio.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.06]"
            >
              <span>Developer Portfolio</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <Link
              to={primaryTo}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-medium text-white shadow-sm shadow-blue-950/20 transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
            >
              <span>{user ? 'Open Studio' : 'Create Free Workspace'}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
