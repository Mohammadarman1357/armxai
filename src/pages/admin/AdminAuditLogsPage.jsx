import { ScrollText } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AdminLayout } from '../../components/layout/AdminLayout.jsx';
import {
  Button,
  Card,
  EmptyState,
  SectionHeader,
  Select,
  TableSkeleton,
} from '../../components/ui/Primitives.jsx';
import { apiFetch } from '../../lib/api.js';

const ACTION_TYPES = [
  '',
  'ADMIN_LOGIN',
  'ADMIN_BOOTSTRAP_CLAIMED',
  'ADMIN_PASSWORD_CHANGED',
  'USER_UPDATED',
  'USER_DELETED',
  'SENSITIVE_CONVERSATION_INSPECT',
  'CONVERSATION_DELETED',
  'MODERATION_REPORT_UPDATED',
  'DOCUMENT_DELETED',
  'AGENT_CREATED',
  'AGENT_UPDATED',
  'AGENT_DELETED',
  'AI_CONFIG_UPDATED',
  'PLATFORM_SETTINGS_UPDATED',
  'ANNOUNCEMENT_CREATED',
  'ANNOUNCEMENT_UPDATED',
  'ANNOUNCEMENT_DELETED',
];

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [actionType, setActionType] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        actionType,
        limit: '50',
        offset: String(offset),
      });
      const res = await apiFetch(`/api/admin/audit-logs?${params.toString()}`);
      setLogs(res.logs || []);
      setTotal(res.total || 0);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [actionType, offset]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AdminLayout
      title="Immutable Audit Logs"
      actions={
        <Select
          value={actionType}
          onChange={(e) => {
            setActionType(e.target.value);
            setOffset(0);
          }}
          className="h-9 text-xs"
        >
          <option value="">All Action Types</option>
          {ACTION_TYPES.filter(Boolean).map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>
      }
    >
      <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-8">
        <SectionHeader
          eyebrow="Compliance"
          title={`Security & Governance Audit Trail (${total})`}
          description="Append-only log recording administrative actions, sensitive conversation inspections, and configuration changes."
        />

        <Card padding="p-0" className="overflow-hidden">
          {loading ? (
            <TableSkeleton rows={8} />
          ) : logs.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={ScrollText}
                title="No audit entries matched"
                description="Select a different action filter or wait for new administrative activity."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-400">
                    <th className="px-5 py-3 font-medium">Action</th>
                    <th className="px-5 py-3 font-medium">Administrator</th>
                    <th className="px-5 py-3 font-medium">Target</th>
                    <th className="px-5 py-3 font-medium">Details</th>
                    <th className="px-5 py-3 text-right font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="px-5 py-3.5 font-mono font-medium text-blue-600 dark:text-blue-400">
                        {log.actionType}
                      </td>
                      <td className="px-5 py-3.5 text-slate-700 dark:text-slate-300">
                        {log.adminEmail}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-500 dark:text-slate-400">
                        {log.targetType}
                        {log.targetId ? `:${log.targetId.slice(0, 14)}` : ''}
                      </td>
                      <td className="max-w-xs truncate px-5 py-3.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {JSON.stringify(log.details)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-400">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {total > 50 && (
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono tabular-nums">
              Showing {offset + 1}–{Math.min(offset + 50, total)} of {total}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="xs"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - 50))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="xs"
                disabled={offset + 50 >= total}
                onClick={() => setOffset((o) => o + 50)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
