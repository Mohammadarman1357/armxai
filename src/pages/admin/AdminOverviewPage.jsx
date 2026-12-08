import { Activity, AlertTriangle, RefreshCw, UserPlus, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AdminLayout } from '../../components/layout/AdminLayout.jsx';
import { BarTrendChart } from '../../components/shared/SimpleChart.jsx';
import { Button, Card, MetricBlock } from '../../components/ui/Primitives.jsx';
import { Link } from '../../contexts/RouterContext.jsx';
import { apiFetch } from '../../lib/api.js';
import { getNexusModelLabel } from '../../shared/brand.js';

export function AdminOverviewPage() {
  const [stats, setStats] = useState(null);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/overview');
      setStats(res.stats);
      setHealth(res.health);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load admin overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const storageMb = stats ? ((stats.totalStorageBytes ?? 0) / (1024 * 1024)).toFixed(2) : '0.00';
  const requestsToday = stats?.requestsToday ?? stats?.todayRequests ?? 0;
  const requestsMonth = stats?.requestsMonth ?? stats?.monthRequests ?? 0;
  const errorRate =
    stats?.errorRate !== undefined
      ? stats.errorRate
      : stats?.totalRequests > 0
        ? Number((((stats?.errorRequests ?? 0) / stats.totalRequests) * 100).toFixed(1))
        : 0;
  const byAgent = Array.isArray(stats?.usageByAgent)
    ? stats.usageByAgent
    : Array.isArray(stats?.byAgent)
      ? stats.byAgent
      : [];
  const recentUsers = Array.isArray(stats?.recentUsers) ? stats.recentUsers : [];
  const recentActivity = Array.isArray(stats?.recentActivity) ? stats.recentActivity : [];

  return (
    <AdminLayout
      title="Platform Overview"
      actions={
        <Button variant="secondary" size="sm" onClick={load}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </Button>
      }
    >
      <div className="mx-auto max-w-6xl space-y-8 p-6 md:p-8">
        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <MetricBlock
            label="Total Users"
            value={loading ? '—' : (stats?.totalUsers ?? 0).toLocaleString()}
            detail={`${stats?.activeUsers ?? 0} active · ${stats?.suspendedUsers ?? 0} suspended`}
            icon={Users}
          />
          <MetricBlock
            label="New Signups (7d)"
            value={loading ? '—' : (stats?.newUsers7d ?? 0).toLocaleString()}
            detail={`${stats?.totalConversations ?? 0} threads · ${stats?.totalMessages ?? 0} msgs`}
            icon={UserPlus}
          />
          <MetricBlock
            label="AI Requests (Today)"
            value={loading ? '—' : requestsToday.toLocaleString()}
            detail={`${requestsMonth.toLocaleString()} this month`}
            icon={Activity}
          />
          <MetricBlock
            label="Error Rate & Latency"
            value={loading ? '—' : `${errorRate}%`}
            detail={`Avg ${stats?.avgLatencyMs ?? 0} ms · ${storageMb} MB files`}
            icon={AlertTriangle}
          />
        </section>

        <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                7-Day AI Request Volume
              </h2>
              <Link
                to="/admin/analytics"
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Full analytics
              </Link>
            </div>
            <div className="mt-4">
              <BarTrendChart data={stats?.dailyTrend || []} valueKey="requests" label="Requests" height={170} />
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              System Health
            </h2>
            <dl className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-2 dark:border-white/[0.06]">
                <dt className="text-slate-500 dark:text-slate-400">Database</dt>
                <dd className="font-mono font-medium text-slate-900 dark:text-white">
                  {health?.databaseBackend === 'mongodb' ? 'MongoDB Atlas' : 'SQLite (.data)'}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-2 dark:border-white/[0.06]">
                <dt className="text-slate-500 dark:text-slate-400">AI Engine Key</dt>
                <dd className="font-mono font-medium text-slate-900 dark:text-white">
                  {health?.aiProviderConfigured ? 'Configured' : 'Missing Key'}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-2 dark:border-white/[0.06]">
                <dt className="text-slate-500 dark:text-slate-400">Maintenance Mode</dt>
                <dd className="font-mono font-medium text-slate-900 dark:text-white">
                  {health?.maintenanceMode ? 'Enabled' : 'Normal'}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-2 dark:border-white/[0.06]">
                <dt className="text-slate-500 dark:text-slate-400">Public Signups</dt>
                <dd className="font-mono font-medium text-slate-900 dark:text-white">
                  {health?.registrationEnabled ? 'Open' : 'Paused'}
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200/80 pb-2 dark:border-white/[0.06]">
                <dt className="text-slate-500 dark:text-slate-400">Active Agents</dt>
                <dd className="font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                  {health?.activeAgents ?? 0} / {health?.totalAgents ?? 0}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500 dark:text-slate-400">Open Reports</dt>
                <dd className="font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                  <Link to="/admin/moderation" className="text-blue-600 hover:underline dark:text-blue-400">
                    {health?.openReportsCount ?? 0} open
                  </Link>
                </dd>
              </div>
            </dl>
          </Card>
        </section>

        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Usage by Agent Mode
            </h2>
            {byAgent.length === 0 ? (
              <p className="py-6 text-xs text-slate-400">No agent telemetry recorded yet.</p>
            ) : (
              <table className="mt-4 w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-white/[0.08] dark:text-slate-400">
                    <th className="py-2 font-medium">Agent</th>
                    <th className="py-2 text-right font-medium">Requests</th>
                    <th className="py-2 text-right font-medium">Tokens</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {byAgent.map((row) => {
                    const agentName = row.agent || row.agentMode || 'general';
                    return (
                      <tr key={agentName}>
                        <td className="py-2.5 text-slate-800 dark:text-slate-200">{agentName}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {(row.requests ?? 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {(row.tokens ?? 0).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Recent Registrations
              </h2>
              <Link
                to="/admin/users"
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Manage users
              </Link>
            </div>
            {recentUsers.length === 0 ? (
              <p className="py-6 text-xs text-slate-400">No registered accounts yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                {recentUsers.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-4 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800 dark:text-slate-200">{u.name}</p>
                      <p className="truncate text-slate-500 dark:text-slate-400">{u.email}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono text-slate-600 dark:text-slate-300">
                        {u.role} · {u.status}
                      </p>
                      <p className="font-mono tabular-nums text-slate-400">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </section>

        <Card padding="p-0" className="overflow-hidden">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-white/[0.08]">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Recent Platform AI Activity
            </h2>
          </div>
          {recentActivity.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-400">No recent AI calls logged.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-400">
                    <th className="px-5 py-3 font-medium">Endpoint</th>
                    <th className="px-5 py-3 font-medium">Agent</th>
                    <th className="px-5 py-3 font-medium">Model</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 text-right font-medium">Tokens</th>
                    <th className="px-5 py-3 text-right font-medium">Latency</th>
                    <th className="px-5 py-3 text-right font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {recentActivity.map((item) => (
                    <tr key={item.id}>
                      <td className="px-5 py-3 text-slate-800 dark:text-slate-200">{item.endpoint}</td>
                      <td className="px-5 py-3 text-slate-500 dark:text-slate-400">{item.agentMode}</td>
                      <td className="px-5 py-3 text-slate-500 dark:text-slate-400">
                        {getNexusModelLabel(item.model)}
                      </td>
                      <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{item.status}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {(item.totalTokens ?? 0).toLocaleString()}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {item.latencyMs ?? 0} ms
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-400">
                        {new Date(item.createdAt).toLocaleString()}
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
