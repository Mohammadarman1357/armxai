import { MessageSquare, Search, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog.jsx';
import {
  Button,
  Card,
  EmptyState,
  Input,
  SectionHeader,
  TableSkeleton,
} from '../../components/ui/Primitives.jsx';
import { Link } from '../../contexts/RouterContext.jsx';
import { apiFetch } from '../../lib/api.js';
import { getNexusModelLabel } from '../../shared/brand.js';

export function HistoryPage() {
  const [conversations, setConversations] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = async (q) => {
    try {
      const res = await apiFetch(
        `/api/conversations?search=${encodeURIComponent(q)}`,
      );
      setConversations(res.conversations);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(search);
  }, [search]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/conversations/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      setConversations((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      setDeleteTarget(null);
      window.dispatchEvent(new CustomEvent('armx:conversations-changed'));
      toast.success('Conversation deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <DashboardLayout title="History">
      <div className="mx-auto max-w-5xl space-y-6 p-6 md:p-8">
        <SectionHeader
          eyebrow="Archive"
          title="Conversation History"
          description="Search and resume any past Armx AI session."
          actions={
            <div className="w-full sm:w-72">
              <Input
                type="text"
                leftIcon={Search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search titles..."
              />
            </div>
          }
        />

        <Card padding="p-0" className="overflow-hidden">
          {loading ? (
            <TableSkeleton rows={5} />
          ) : conversations.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={MessageSquare}
                title="No conversations match your search"
                description="Start a fresh Armx AI studio session to begin building your thread archive."
                action={
                  <Link to="/dashboard/chat">
                    <Button size="sm">Start a new conversation</Button>
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-400">
                    <th className="px-5 py-3 font-medium">Title</th>
                    <th className="hidden px-5 py-3 font-medium sm:table-cell">Model</th>
                    <th className="hidden px-5 py-3 font-medium md:table-cell">Agent</th>
                    <th className="px-5 py-3 text-right font-medium">Updated</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {conversations.map((conv) => (
                    <tr
                      key={conv.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                    >
                      <td className="px-5 py-3.5">
                        <Link
                          to={`/dashboard/chat?id=${encodeURIComponent(conv.id)}`}
                          className="inline-flex items-center gap-2 font-medium text-slate-900 hover:text-blue-500 dark:text-white"
                        >
                          <MessageSquare className="h-4 w-4 shrink-0 text-blue-500" />
                          <span className="max-w-[260px] truncate">{conv.title}</span>
                        </Link>
                      </td>
                      <td className="hidden px-5 py-3.5 font-mono text-xs text-slate-500 sm:table-cell dark:text-slate-400">
                        {getNexusModelLabel(conv.model)}
                      </td>
                      <td className="hidden px-5 py-3.5 text-xs text-slate-500 md:table-cell dark:text-slate-400">
                        {conv.agentMode}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-400">
                        {new Date(conv.updatedAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(conv)}
                          aria-label={`Delete ${conv.title}`}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete conversation"
        description={`Delete "${deleteTarget?.title}" permanently?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardLayout>
  );
}
