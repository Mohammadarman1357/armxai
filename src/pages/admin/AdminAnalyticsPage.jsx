import { Activity, AlertTriangle, CheckCircle2, Clock, Cpu } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AdminLayout } from '../../components/layout/AdminLayout.jsx';
import { BarTrendChart } from '../../components/shared/SimpleChart.jsx';
import {
  Card,
  EmptyState,
  MetricBlock,
  SectionHeader,
  Select,
  Skeleton,
  TableSkeleton,
} from '../../components/ui/Primitives.jsx';
import { apiFetch } from '../../lib/api.js';
import { getNexusModelLabel } from '../../shared/brand.js';

export function AdminAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/admin/analytics?days=${days}`);
      setAnalytics(res.analytics);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AdminLayout
      title="Usage & Telemetry"
      actions={
        <Select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="h-9 text-xs"
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </Select>
      }
    >
      <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-8">
        <SectionHeader
          eyebrow="Telemetry"
          title={`Platform Usage Overview (${days}d)`}
          description="Monitor request volume, success rates, token throughput, latency, and active accounts."
        />

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <MetricBlock
            label="Requests"
            value={loading ? '—' : (analytics?.totalRequests ?? 0).toLocaleString()}
            icon={Activity}
          />
          <MetricBlock
            label="Success"
            value={loading ? '—' : (analytics?.successRequests ?? 0).toLocaleString()}
            icon={CheckCircle2}
          />
          <MetricBlock
            label="Errors"
            value={loading ? '—' : (analytics?.errorRequests ?? 0).toLocaleString()}
            icon={AlertTriangle}
          />
          <MetricBlock
            label="Tokens"
            value={loading ? '—' : (analytics?.totalTokens ?? 0).toLocaleString()}
            icon={Cpu}
          />
          <MetricBlock
            label="Avg Latency"
            value={loading ? '—' : `${analytics?.avgLatencyMs ?? 0} ms`}
            icon={Clock}
          />
        </div>

        <Card>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Daily Request Volume ({days}d)
            </h2>
            <span className="font-mono text-[11px] text-slate-400">Requests per day</span>
          </div>
          <div className="mt-4">
            {loading ? (
              <Skeleton className="h-[180px] w-full" />
            ) : (
              <BarTrendChart
                data={analytics?.dailyTrend || []}
                valueKey="requests"
                label="Requests"
                height={180}
              />
            )}
          </div>
        </Card>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card padding="p-0" className="overflow-hidden">
            <div className="border-b border-slate-200/80 px-5 py-4 dark:border-white/[0.08]">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Usage by Agent
              </h3>
            </div>
            {loading ? (
              <TableSkeleton rows={4} />
            ) : !analytics || analytics.byAgent.length === 0 ? (
              <div className="p-5">
                <EmptyState title="No agent data recorded" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-400">
                      <th className="px-5 py-3 font-medium">Agent</th>
                      <th className="px-5 py-3 text-right font-medium">Requests</th>
                      <th className="px-5 py-3 text-right font-medium">Tokens</th>
                      <th className="px-5 py-3 text-right font-medium">Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                    {analytics.byAgent.map((row) => (
                      <tr key={row.agent} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                        <td className="px-5 py-3 font-medium text-slate-800 dark:text-slate-200">
                          {row.agent}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {row.requests.toLocaleString()}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {row.tokens.toLocaleString()}
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-400">
                          {row.avgLatencyMs} ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card padding="p-0" className="overflow-hidden">
            <div className="border-b border-slate-200/80 px-5 py-4 dark:border-white/[0.08]">
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Usage by Model & Error Categories
              </h3>
            </div>
            {loading ? (
              <TableSkeleton rows={4} />
            ) : !analytics || analytics.byModel.length === 0 ? (
              <div className="p-5">
                <EmptyState title="No model data recorded" />
              </div>
            ) : (
              <div className="p-5">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                        <th className="py-2 font-medium">Model Tier</th>
                        <th className="py-2 text-right font-medium">Requests</th>
                        <th className="py-2 text-right font-medium">Tokens</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                      {analytics.byModel.map((row) => (
                        <tr key={row.model}>
                          <td className="py-2.5 font-medium text-slate-800 dark:text-slate-200">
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
                </div>

                {analytics?.errorBreakdown && analytics.errorBreakdown.length > 0 && (
                  <div className="mt-5 border-t border-slate-200/80 pt-4 dark:border-white/[0.08]">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Error Breakdown
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs">
                      {analytics.errorBreakdown.map((e) => (
                        <li
                          key={e.category}
                          className="flex justify-between font-mono tabular-nums text-slate-500 dark:text-slate-400"
                        >
                          <span>{e.category}</span>
                          <span>{e.count}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>

        <Card padding="p-0" className="overflow-hidden">
          <div className="border-b border-slate-200/80 px-5 py-4 dark:border-white/[0.08]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Top Active Accounts
            </h3>
          </div>
          {loading ? (
            <TableSkeleton rows={5} />
          ) : !analytics || analytics.byUser.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No user usage recorded yet" />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-400">
                    <th className="px-5 py-3 font-medium">User</th>
                    <th className="px-5 py-3 text-right font-medium">Requests</th>
                    <th className="px-5 py-3 text-right font-medium">Tokens</th>
                    <th className="px-5 py-3 text-right font-medium">Errors</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {analytics.byUser.map((u) => (
                    <tr key={u.userId} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-800 dark:text-slate-200">{u.name}</p>
                        <p className="text-slate-400">{u.email}</p>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {u.requests.toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {u.tokens.toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {u.errors}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </AdminLayout>
  );
}
