import { Activity, ArrowDownLeft, ArrowUpRight, Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { Card, MetricBlock, SectionHeader } from '../../components/ui/Primitives.jsx';
import { apiFetch } from '../../lib/api.js';
import { getNexusModelLabel } from '../../shared/brand.js';

export function UsageAnalyticsPage() {
  const [usage, setUsage] = useState(null);
  const [limits, setLimits] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/usage')
      .then((res) => {
        setUsage(res.usage);
        setLimits(res.limits || null);
      })
      .catch(() => toast.error('Failed to load usage telemetry.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout title="Usage & Analytics">
      <div className="mx-auto max-w-6xl space-y-8 p-6 md:p-8">
        <SectionHeader
          eyebrow="Ledger"
          title="Token & Latency Analytics"
          description="Measured across all Armx AI requests initiated from your account."
          actions={
            limits && (
              <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs dark:border-white/[0.08] dark:bg-[#121620]">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Daily: </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {limits.dailyUsed} / {limits.dailyLimit}
                  </span>
                </div>
                <div className="h-4 w-px bg-slate-200 dark:bg-white/[0.08]" />
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Monthly: </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                    {limits.monthlyUsed} / {limits.monthlyLimit}
                  </span>
                </div>
              </div>
            )
          }
        />

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <MetricBlock
            label="Total Requests"
            value={loading ? '—' : (usage?.totalRequests ?? 0).toLocaleString()}
            icon={Activity}
          />
          <MetricBlock
            label="Input Tokens"
            value={loading ? '—' : (usage?.promptTokens ?? 0).toLocaleString()}
            icon={ArrowUpRight}
          />
          <MetricBlock
            label="Output Tokens"
            value={loading ? '—' : (usage?.outputTokens ?? 0).toLocaleString()}
            icon={ArrowDownLeft}
          />
          <MetricBlock
            label="Avg Latency"
            value={loading ? '—' : `${usage?.avgLatencyMs ?? 0} ms`}
            icon={Clock}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Usage by Model
            </h3>
            {!usage || usage.byModel.length === 0 ? (
              <p className="py-6 text-xs text-slate-400">No requests recorded yet.</p>
            ) : (
              <table className="mt-4 w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                    <th className="py-2 font-medium">Model</th>
                    <th className="py-2 text-right font-medium">Requests</th>
                    <th className="py-2 text-right font-medium">Tokens</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {usage.byModel.map((row) => (
                    <tr key={row.model}>
                      <td className="py-2.5 text-slate-800 dark:text-slate-200">
                        {getNexusModelLabel(row.model)}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {row.requests.toLocaleString()}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {row.tokens.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

          <Card className="p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Usage by Feature
            </h3>
            {!usage || usage.byEndpoint.length === 0 ? (
              <p className="py-6 text-xs text-slate-400">No requests recorded yet.</p>
            ) : (
              <table className="mt-4 w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                    <th className="py-2 font-medium">Feature</th>
                    <th className="py-2 text-right font-medium">Requests</th>
                    <th className="py-2 text-right font-medium">Tokens</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {usage.byEndpoint.map((row) => (
                    <tr key={row.endpoint}>
                      <td className="py-2.5 text-slate-800 dark:text-slate-200">{row.endpoint}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {row.requests.toLocaleString()}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {row.tokens.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>

        <Card padding="p-0" className="overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-white/[0.08]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Recent Activity
            </h3>
          </div>
          {!usage || usage.recent.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-400">
              Run a chat, writing draft, document analysis, or task plan to inspect token usage.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-400">
                    <th className="px-5 py-3 font-medium">Endpoint</th>
                    <th className="px-5 py-3 font-medium">Agent</th>
                    <th className="px-5 py-3 font-medium">Model</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 text-right font-medium">Tokens</th>
                    <th className="px-5 py-3 text-right font-medium">Latency</th>
                    <th className="px-5 py-3 text-right font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {usage.recent.map((r) => (
                    <tr key={r.id}>
                      <td className="px-5 py-3 text-slate-800 dark:text-slate-200">{r.endpoint}</td>
                      <td className="px-5 py-3 text-slate-500 dark:text-slate-400">
                        {r.agentMode || 'general'}
                      </td>
                      <td className="px-5 py-3 text-slate-500 dark:text-slate-400">
                        {getNexusModelLabel(r.model)}
                      </td>
                      <td className="px-5 py-3 text-slate-500 dark:text-slate-400">
                        {r.status || 'success'}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {r.totalTokens.toLocaleString()}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {r.latencyMs} ms
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-400">
                        {new Date(r.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
}
