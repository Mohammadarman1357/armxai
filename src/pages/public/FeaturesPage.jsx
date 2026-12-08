import { ArrowRight } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Card } from '../../components/ui/Primitives.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Link } from '../../contexts/RouterContext.jsx';

const CAPABILITIES = [
  {
    index: '01',
    title: 'Multi-Turn Streaming Chat & Artifact Workbench',
    summary:
      'Real Server-Sent Events streaming with message editing, response regeneration, generation abort controls, pinned threads, and split code inspection.',
    details: [
      'Bounded sliding context window prevents token bloat across long conversations.',
      'Code blocks open in a split Artifact Workbench with one-click copy, download, and sandboxed HTML preview.',
      'Select between Armx Core and Armx Fast profiles per conversation.',
    ],
  },
  {
    index: '02',
    title: 'Server-Validated Tool Execution & Web Grounding',
    summary:
      'Modular function calling lets Armx AI invoke deterministic math evaluation, search your private files, create tasks, or query live web grounding.',
    details: [
      'All tool calls are schema-validated on the server with strict user scoping.',
      'Live tool invocation cards show inputs, status, and execution output.',
      'Grounding citations display clickable source links directly beneath the response.',
    ],
  },
  {
    index: '03',
    title: 'Document & Multimodal File Intelligence',
    summary:
      'Upload PDF, DOCX, CSV, JSON, TXT, Markdown, or image files up to 10 MB for immediate summarization, structured extraction, and Q&A.',
    details: [
      'Documents are stored in isolated per-user directories with path confinement.',
      'Untrusted-data delimiters protect agent workflows against embedded prompt injection.',
      'Attach uploaded files directly into any chat turn for deeper multi-document reasoning.',
    ],
  },
  {
    index: '04',
    title: 'Writing Studio, Task Planner & Controlled Memory',
    summary:
      'Dedicated workspaces for executive drafting, structured project decomposition, and transparent user-owned memory.',
    details: [
      'Control writing tone, output length, and target language with streaming delivery and formatted preview.',
      'Generate prioritized task plans via structured JSON output directly into your board.',
      'Inspect, edit, toggle, or wipe saved AI memories at any time.',
    ],
  },
];

export function FeaturesPage() {
  const { user } = useAuth();

  return (
    <PublicLayout>
      <section className="armx-studio-grid border-b border-slate-200/80 dark:border-white/[0.07]">
        <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
          <div className="max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Platform Architecture
            </p>
            <h1
              className="mt-3 font-display font-bold tracking-tight text-slate-900 dark:text-white"
              style={{
                fontSize: 'clamp(2rem, 3.6vw, 3rem)',
                lineHeight: 1.1,
                textWrap: 'balance',
              }}
            >
              Every capability wired end-to-end with real persistence.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-400">
              Armx AI separates client interaction from server-side AI orchestration, file parsing,
              and session-verified storage.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-14 md:py-16">
        <div className="space-y-6">
          {CAPABILITIES.map((cap) => (
            <Card key={cap.index} padding="p-6 md:p-8" className="grid grid-cols-1 gap-6 md:grid-cols-12">
              <div className="md:col-span-5">
                <p className="font-mono text-xs text-blue-600 dark:text-blue-400">{cap.index}.</p>
                <h2 className="mt-1.5 font-display text-xl font-semibold text-slate-900 dark:text-white">
                  {cap.title}
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {cap.summary}
                </p>
              </div>
              <div className="md:col-span-7 md:border-l md:border-slate-200/80 md:pl-8 dark:md:border-white/[0.08]">
                <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
                  {cap.details.map((d) => (
                    <li key={d} className="flex items-start gap-2.5 leading-relaxed">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>
          ))}
        </div>

        <Card
          padding="p-6 md:p-8"
          className="mt-12 flex flex-wrap items-center justify-between gap-4"
        >
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Test every workflow inside your own workspace
            </h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              All features are active immediately after creating an account.
            </p>
          </div>
          <Link
            to={user ? '/dashboard/chat' : '/signup'}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-medium text-white shadow-sm shadow-blue-950/20 transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
          >
            <span>{user ? 'Open Studio' : 'Create Account'}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>
      </section>
    </PublicLayout>
  );
}
