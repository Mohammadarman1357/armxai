import { ArrowRight } from 'lucide-react';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Card } from '../../components/ui/Primitives.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Link } from '../../contexts/RouterContext.jsx';

const TIERS = [
  {
    name: 'Personal Workspace',
    audience: 'For individual builders & researchers',
    price: '$0',
    cadence: 'per month',
    description:
      'Full access to streaming Armx AI chat, document analysis, writing studio, and task planning.',
    limits: [
      { label: 'Model Profiles', value: 'Armx Core & Armx Fast' },
      { label: 'File Upload Cap', value: '10 MB per document' },
      { label: 'Agent Tools', value: 'All 5 server tools + Web Search' },
      { label: 'Memory & History', value: 'Unlimited Atlas / SQLite records' },
    ],
    highlighted: false,
  },
  {
    name: 'Pro Studio',
    audience: 'For daily technical & editorial teams',
    price: '$24',
    cadence: 'per seat / month',
    description:
      'Higher throughput limits, priority thinking budgets, and dedicated usage telemetry.',
    limits: [
      { label: 'Model Profiles', value: 'Full Armx Core & Fast access' },
      { label: 'File Upload Cap', value: '50 MB per document' },
      { label: 'Agent Tools', value: 'Full tool loop + Web Grounding' },
      { label: 'Audit & Usage', value: 'Per-endpoint token ledger' },
    ],
    highlighted: true,
  },
  {
    name: 'Organization',
    audience: 'For scaling operations with MongoDB Atlas',
    price: '$68',
    cadence: 'per seat / month',
    description:
      'Self-hosted or managed MongoDB Atlas cluster integration with custom system instructions.',
    limits: [
      { label: 'Database', value: 'Dedicated MongoDB Atlas cluster' },
      { label: 'Security', value: 'Isolated tenant storage & rate caps' },
      { label: 'Agent Personas', value: 'Custom system prompt defaults' },
      { label: 'Deployment', value: 'Cloud Run / Node.js production ready' },
    ],
    highlighted: false,
  },
];

export function PricingPage() {
  const { user } = useAuth();

  return (
    <PublicLayout>
      <section className="armx-studio-grid border-b border-slate-200/80 dark:border-white/[0.07]">
        <div className="mx-auto max-w-6xl px-6 py-16 md:py-20">
          <div className="max-w-2xl">
            <p className="font-mono text-xs uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Transparent Plans
            </p>
            <h1
              className="mt-3 font-display font-bold tracking-tight text-slate-900 dark:text-white"
              style={{
                fontSize: 'clamp(2rem, 3.6vw, 3rem)',
                lineHeight: 1.1,
                textWrap: 'balance',
              }}
            >
              Built to run cleanly for individuals and engineering teams.
            </h1>
            <p className="mt-4 text-base text-slate-600 dark:text-slate-400">
              Start in the Personal Workspace immediately inside your private Armx AI environment.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-14 md:py-16">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {TIERS.map((tier) => (
            <Card
              key={tier.name}
              padding="p-6 md:p-7"
              className={`flex flex-col justify-between ${
                tier.highlighted
                  ? 'border-blue-600 dark:border-blue-500/70'
                  : ''
              }`}
            >
              <div>
                <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                  {tier.audience}
                </p>
                <h2 className="mt-2 font-display text-xl font-semibold text-slate-900 dark:text-white">
                  {tier.name}
                </h2>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {tier.price}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{tier.cadence}</span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {tier.description}
                </p>

                <dl className="mt-6 space-y-3 border-t border-slate-200/80 pt-5 text-xs dark:border-white/[0.08]">
                  {tier.limits.map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-4">
                      <dt className="text-slate-500 dark:text-slate-400">{row.label}</dt>
                      <dd className="text-right font-medium tabular-nums text-slate-900 dark:text-slate-200">
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              <Link
                to={user ? '/dashboard/chat' : '/signup'}
                className={`mt-8 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  tier.highlighted
                    ? 'bg-blue-600 text-white hover:bg-blue-500'
                    : 'border border-slate-200 text-slate-800 hover:bg-slate-100 dark:border-white/[0.1] dark:text-slate-200 dark:hover:bg-white/[0.06]'
                }`}
              >
                <span>{user ? 'Open Studio' : 'Start Free Workspace'}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Card>
          ))}
        </div>
      </section>
    </PublicLayout>
  );
}
