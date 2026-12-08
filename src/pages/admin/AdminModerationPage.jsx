import { Eye, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AdminLayout } from '../../components/layout/AdminLayout.jsx';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog.jsx';
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  TableSkeleton,
  Tabs,
  Textarea,
} from '../../components/ui/Primitives.jsx';
import { apiFetch } from '../../lib/api.js';

export function AdminModerationPage() {
  const [tab, setTab] = useState('conversations');
  const [conversations, setConversations] = useState([]);
  const [convSearch, setConvSearch] = useState('');
  const [loadingConvs, setLoadingConvs] = useState(true);

  const [reports, setReports] = useState([]);
  const [reportFilter, setReportFilter] = useState('all');
  const [loadingReports, setLoadingReports] = useState(true);

  const [inspectTarget, setInspectTarget] = useState(null);
  const [inspectReason, setInspectReason] = useState('');
  const [inspectedData, setInspectedData] = useState(null);
  const [inspecting, setInspecting] = useState(false);

  const [deleteConvTarget, setDeleteConvTarget] = useState(null);

  const loadConversations = useCallback(async () => {
    setLoadingConvs(true);
    try {
      const res = await apiFetch(
        `/api/admin/conversations?search=${encodeURIComponent(convSearch)}&limit=30`,
      );
      setConversations(res.conversations || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load conversations.');
    } finally {
      setLoadingConvs(false);
    }
  }, [convSearch]);

  const loadReports = useCallback(async () => {
    setLoadingReports(true);
    try {
      const res = await apiFetch(`/api/admin/reports?status=${encodeURIComponent(reportFilter)}`);
      setReports(res.reports || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load reports.');
    } finally {
      setLoadingReports(false);
    }
  }, [reportFilter]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleInspectSubmit = async (e) => {
    e.preventDefault();
    if (!inspectTarget || inspectReason.trim().length < 5) {
      toast.error('Provide an explicit audit reason (min 5 characters).');
      return;
    }
    setInspecting(true);
    try {
      const res = await apiFetch(
        `/api/admin/conversations/${encodeURIComponent(inspectTarget.id)}/inspect`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: inspectReason.trim() }),
        },
      );
      setInspectedData(res);
      toast.success('Sensitive inspection logged to Audit Logs.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Inspection failed.');
    } finally {
      setInspecting(false);
    }
  };

  const handleDeleteConversation = async () => {
    if (!deleteConvTarget) return;
    try {
      await apiFetch(`/api/admin/conversations/${encodeURIComponent(deleteConvTarget.id)}`, {
        method: 'DELETE',
      });
      toast.success('Conversation deleted.');
      setDeleteConvTarget(null);
      loadConversations();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleUpdateReport = async (report, nextStatus) => {
    try {
      await apiFetch(`/api/admin/reports/${encodeURIComponent(report.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      toast.success(`Report marked ${nextStatus}.`);
      loadReports();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update report.');
    }
  };

  return (
    <AdminLayout title="Moderation & Conversations">
      <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Tabs
            activeId={tab}
            onChange={setTab}
            tabs={[
              { id: 'conversations', label: 'Conversations Metadata' },
              {
                id: 'reports',
                label: 'Flagged Reports',
                count: reports.filter((r) => r.status === 'open').length,
              },
            ]}
          />
        </div>

        {tab === 'conversations' ? (
          <div className="space-y-4">
            <div className="max-w-sm">
              <Input
                type="text"
                leftIcon={Search}
                value={convSearch}
                onChange={(e) => setConvSearch(e.target.value)}
                placeholder="Search title or owner email..."
              />
            </div>

            <Card padding="p-0" className="overflow-hidden">
              {loadingConvs ? (
                <TableSkeleton rows={5} />
              ) : conversations.length === 0 ? (
                <div className="p-6">
                  <EmptyState title="No conversations found" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-400">
                        <th className="px-5 py-3 font-medium">Title</th>
                        <th className="px-5 py-3 font-medium">Owner</th>
                        <th className="px-5 py-3 font-medium">Agent</th>
                        <th className="px-5 py-3 text-right font-medium">Messages</th>
                        <th className="px-5 py-3 text-right font-medium">Updated</th>
                        <th className="px-5 py-3 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                      {conversations.map((c) => (
                        <tr key={c.id}>
                          <td className="max-w-xs truncate px-5 py-3 font-medium text-slate-900 dark:text-white">
                            {c.title}
                          </td>
                          <td className="px-5 py-3 text-slate-500 dark:text-slate-400">
                            {c.userEmail || c.userId}
                          </td>
                          <td className="px-5 py-3 text-slate-500 dark:text-slate-400">{c.agentMode}</td>
                          <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {c.messageCount}
                          </td>
                          <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-400">
                            {new Date(c.updatedAt).toLocaleDateString()}
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                variant="secondary"
                                size="xs"
                                onClick={() => {
                                  setInspectTarget(c);
                                  setInspectReason('');
                                  setInspectedData(null);
                                }}
                              >
                                <Eye className="h-3 w-3" />
                                <span>Inspect</span>
                              </Button>
                              <button
                                type="button"
                                onClick={() => setDeleteConvTarget(c)}
                                className="rounded p-1.5 text-slate-400 hover:text-red-500"
                                aria-label="Delete conversation"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="max-w-[180px]">
              <Select
                value={reportFilter}
                onChange={(e) => setReportFilter(e.target.value)}
                className="text-xs"
              >
                <option value="all">All Reports</option>
                <option value="open">Open</option>
                <option value="reviewed">Reviewed</option>
                <option value="dismissed">Dismissed</option>
              </Select>
            </div>

            <Card padding="p-0" className="overflow-hidden">
              {loadingReports ? (
                <TableSkeleton rows={4} />
              ) : reports.length === 0 ? (
                <div className="p-6">
                  <EmptyState title="No reports in this queue" />
                </div>
              ) : (
                <ul className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {reports.map((rep) => (
                    <li
                      key={rep.id}
                      className="flex flex-wrap items-start justify-between gap-4 p-5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-mono text-[11px] text-slate-400">
                          Status: {rep.status} · Conversation: {rep.conversationId} ·{' '}
                          {new Date(rep.createdAt).toLocaleString()}
                        </p>
                        <p className="mt-1.5 text-sm text-slate-800 dark:text-slate-200">
                          {rep.reason}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => {
                            setInspectTarget({ id: rep.conversationId, title: 'Reported thread' });
                            setInspectReason(`Moderation report #${rep.id}`);
                            setInspectedData(null);
                          }}
                        >
                          Inspect Thread
                        </Button>
                        {rep.status !== 'reviewed' && (
                          <Button
                            size="xs"
                            onClick={() => handleUpdateReport(rep, 'reviewed')}
                          >
                            Mark Reviewed
                          </Button>
                        )}
                        {rep.status !== 'dismissed' && (
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => handleUpdateReport(rep, 'dismissed')}
                          >
                            Dismiss
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(inspectTarget)}
        onClose={() => {
          setInspectTarget(null);
          setInspectedData(null);
        }}
        title="Audited Thread Inspection"
        maxWidth="max-w-2xl"
      >
        {!inspectedData ? (
          <form onSubmit={handleInspectSubmit} className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Privacy Notice: Reading private conversation contents writes an immutable{' '}
              <span className="font-mono">SENSITIVE_CONVERSATION_INSPECT</span> entry to the Admin
              Audit Log.
            </p>
            <Textarea
              required
              rows={3}
              value={inspectReason}
              onChange={(e) => setInspectReason(e.target.value)}
              placeholder="Enter audit justification (e.g., investigating user-reported safety issue)..."
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setInspectTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={inspecting}>
                {inspecting ? 'Logging & Loading...' : 'Proceed & Log Inspection'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
            <p className="font-mono text-[11px] text-slate-400">
              Owner: {inspectedData.user?.email} · Messages: {inspectedData.messages.length}
            </p>
            <div className="space-y-3">
              {inspectedData.messages.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/[0.08] dark:bg-[#0D1017]"
                >
                  <p className="font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                    {m.role.toUpperCase()} · {new Date(m.createdAt).toLocaleString()}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                    {m.content}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteConvTarget)}
        title="Delete conversation"
        description={`Delete "${deleteConvTarget?.title}" permanently?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteConversation}
        onCancel={() => setDeleteConvTarget(null)}
      />
    </AdminLayout>
  );
}
