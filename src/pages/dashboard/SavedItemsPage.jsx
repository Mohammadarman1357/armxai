import { Bookmark, Check, Copy, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog.jsx';
import { MarkdownRenderer } from '../../components/shared/MarkdownRenderer.jsx';
import {
  Button,
  Card,
  EmptyState,
  SectionHeader,
  Skeleton,
  Tabs,
} from '../../components/ui/Primitives.jsx';
import { apiFetch } from '../../lib/api.js';

export function SavedItemsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [copiedId, setCopiedId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    apiFetch('/api/saved')
      .then((res) => setItems(res.items))
      .catch(() => toast.error('Failed to load saved items.'))
      .finally(() => setLoading(false));
  }, []);

  const handleCopy = async (item) => {
    await navigator.clipboard.writeText(item.content);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/saved/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      setItems((prev) => prev.filter((i) => i.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast.success('Removed saved item.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete item.');
    }
  };

  const visible = filter === 'all' ? items : items.filter((i) => i.type === filter);

  return (
    <DashboardLayout title="Saved Items">
      <div className="mx-auto max-w-5xl space-y-6 p-6 md:p-8">
        <SectionHeader
          eyebrow="Library"
          title="Saved Artifacts & Notes"
          description="AI responses, drafts, and summaries bookmarked from your workspace."
          actions={
            <Tabs
              activeId={filter}
              onChange={setFilter}
              tabs={[
                { id: 'all', label: 'All' },
                { id: 'writing', label: 'Writing' },
                { id: 'note', label: 'Notes' },
                { id: 'code', label: 'Code' },
                { id: 'research', label: 'Research' },
                { id: 'summary', label: 'Summary' },
              ]}
            />
          }
        />

        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <Skeleton key={i} className="h-40 w-full" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title="No saved items yet"
            description="Click Save on any AI chat response or Writing Studio draft to bookmark it here."
          />
        ) : (
          <div className="space-y-4">
            {visible.map((item) => (
              <Card key={item.id} className="p-6">
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-3 dark:border-white/[0.08]">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      {item.type} · {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="secondary" size="xs" onClick={() => handleCopy(item)}>
                      {copiedId === item.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                    </Button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Delete ${item.title}`}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-red-500/40 hover:text-red-500 dark:border-white/[0.08]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-4">
                  <MarkdownRenderer content={item.content} />
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove saved item"
        description={`Delete "${deleteTarget?.title}" from Saved Items?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardLayout>
  );
}
