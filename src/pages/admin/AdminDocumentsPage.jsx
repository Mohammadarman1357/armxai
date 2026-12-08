import { FileText, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AdminLayout } from '../../components/layout/AdminLayout.jsx';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog.jsx';
import {
  Card,
  EmptyState,
  Input,
  MetricBlock,
  SectionHeader,
  TableSkeleton,
} from '../../components/ui/Primitives.jsx';
import { apiFetch } from '../../lib/api.js';

export function AdminDocumentsPage() {
  const [files, setFiles] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(
        `/api/admin/documents?search=${encodeURIComponent(search)}&limit=50`,
      );
      setFiles(res.files || []);
      setTotal(res.total || 0);
      setTotalBytes(res.totalBytes || 0);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load documents.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/admin/documents/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      toast.success(`Removed "${deleteTarget.originalName}".`);
      setDeleteTarget(null);
      loadFiles();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <AdminLayout title="Documents & Storage">
      <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-8">
        <SectionHeader
          eyebrow="Storage"
          title={`Uploaded Document Inventory (${total})`}
          description="Inspect file footprints across user accounts and remove policy-violating uploads."
          actions={
            <Input
              type="text"
              leftIcon={Search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search filename or owner..."
              className="h-9 text-xs"
            />
          }
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <MetricBlock
            label="Indexed Files"
            value={loading ? '—' : total.toLocaleString()}
            icon={FileText}
            detail="Active records returned across user directories"
          />
          <MetricBlock
            label="Allocated Storage"
            value={loading ? '—' : `${(totalBytes / (1024 * 1024)).toFixed(2)} MB`}
            detail="Total footprint across private user uploads"
          />
        </div>

        <Card padding="p-0" className="overflow-hidden">
          {loading ? (
            <TableSkeleton rows={6} />
          ) : files.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={FileText}
                title="No documents found"
                description={
                  search
                    ? 'Try adjusting your filename or owner filter.'
                    : 'No uploaded user documents exist on the platform yet.'
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-slate-400">
                    <th className="px-5 py-3 font-medium">File</th>
                    <th className="px-5 py-3 font-medium">Owner</th>
                    <th className="px-5 py-3 font-medium">MIME Type</th>
                    <th className="px-5 py-3 text-right font-medium">Size</th>
                    <th className="px-5 py-3 text-right font-medium">Uploaded</th>
                    <th className="px-5 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {files.map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="max-w-xs truncate px-5 py-3.5 font-medium text-slate-900 dark:text-white">
                        {f.originalName}
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 dark:text-slate-400">
                        {f.userEmail || f.userName}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {f.mimeType}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {(f.sizeBytes / 1024).toFixed(1)} KB
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-400">
                        {new Date(f.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(f)}
                          aria-label="Delete document"
                          className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-500/10 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
        title="Delete user document"
        description={`Remove "${deleteTarget?.originalName}" from storage and database?`}
        confirmLabel="Delete File"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminLayout>
  );
}
