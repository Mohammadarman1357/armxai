import { ExternalLink } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Card } from '../../components/ui/Primitives.jsx';
import { BRAND_CONFIG } from '../../shared/brand.js';

export function AboutPage() {
  return (
    <PublicLayout>
      <section className="armx-studio-grid border-b border-slate-200/80 dark:border-white/[0.07]">
        <div className="mx-auto max-w-4xl px-6 py-16 md:py-20">
          <p className="font-mono text-xs uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Architecture &amp; Creator
          </p>
          <h1
            className="mt-3 font-display font-bold tracking-tight text-slate-900 dark:text-white"
            style={{
              fontSize: 'clamp(2rem, 3.6vw, 3rem)',
              lineHeight: 1.1,
              textWrap: 'balance',
            }}
          >
            Designed for transparency, data isolation, and sustained daily work.
          </h1>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-6 py-14 md:py-16">
        <div className="space-y-6 text-base leading-relaxed text-slate-600 dark:text-slate-400">
          <p>
            Armx AI was engineered to move beyond single-turn chat demos. Every response streams
            through dedicated server-side orchestration routes so credentials and internal engine
            configurations never touch the browser bundle.
          </p>
          <p>
            Agent tool calls—whether evaluating math expressions, searching your uploaded files,
            creating prioritized tasks, or storing a long-term preference—are validated by strict
            server schemas and scoped strictly to the authenticated session.
          </p>
          <p>
            Uploaded documents are treated as untrusted data inside delimited context tags,
            preventing embedded document text from overriding system-level security boundaries.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 border-t border-slate-200/80 pt-10 sm:grid-cols-3 dark:border-white/[0.08]">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Server-Side AI Engine
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              All AI inference executes securely on the Node.js server with retry handling,
              role-based quotas, and usage telemetry.
            </p>
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Dual Storage Engine
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Connects to MongoDB Atlas when configured, or persists locally via SQLite out of the
              box.
            </p>
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Explicit Memory
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Memory stays separate from conversation history and can be inspected, edited,
              toggled, or cleared at any time.
            </p>
          </div>
        </div>

        <Card padding="p-7" className="mt-12">
          <p className="font-mono text-xs uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Founder &amp; Developer
          </p>
          <h2 className="mt-1.5 font-display text-xl font-bold text-slate-900 dark:text-white">
            Mohammad Arman
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Full-Stack Developer · MERN Stack Specialist · Next.js Developer · AI Integration
            Developer
          </p>
          <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            <p>
              {BRAND_CONFIG.name} was created and engineered by Mohammad Arman from Bangladesh, a
              software architect focused on full-stack SaaS products, modern web engineering, and
              practical AI systems.
            </p>
            <p>
              He is pursuing a B.Sc. in Computer Science &amp; Engineering (CSE) at Dhaka University
              of Engineering &amp; Technology (DUET), holds a Diploma in Computer Science &amp;
              Technology (CST), and serves as a Junior Instructor at Gausul Azam Maizbhandari
              Polytechnic Institute (GAMPI), teaching programming and web development alongside
              shipping 75+ production and portfolio projects.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <a
              href="https://armanwebportfolio.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 whitespace-nowrap shrink-0"
            >
              <span>Visit Portfolio</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href="https://github.com/Mohammadarman1357"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.06]"
            >
              <span>GitHub Profile</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </Card>
      </section>
    </PublicLayout>
  );
}
