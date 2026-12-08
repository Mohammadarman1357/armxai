import { FileText, Search, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog.jsx';
import { MarkdownRenderer } from '../../components/shared/MarkdownRenderer.jsx';
import {
  Button,
  Card,
  EmptyState,
  Select,
  Skeleton,
} from '../../components/ui/Primitives.jsx';
import { apiFetch, buildAuthHeaders } from '../../lib/api.js';

export function DocumentsPage() {
  const [files, setFiles] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const [question, setQuestion] = useState('');
  const [mode, setMode] = useState('qa');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const fileInputRef = useRef(null);

  const loadFiles = async () => {
    try {
      const res = await apiFetch('/api/files');
      setFiles(res.files);
      if (res.files.length > 0 && !selected) {
        setSelected(res.files[0]);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load documents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFiles();
  }, []);

  const handleUpload = async (file) => {
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await fetch('/api/files/upload', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(),
        body: form,
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Upload failed.');
      }
      const created = data.file;
      setFiles((prev) => [created, ...prev]);
      setSelected(created);
      setAnalysis('');
      toast.success(`Uploaded ${created.originalName}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!selected || !question.trim() || analyzing) return;
    setAnalyzing(true);
    setAnalysis('');
    try {
      const res = await apiFetch(
        `/api/files/${encodeURIComponent(selected.id)}/analyze`,
        {
          method: 'POST',
          body: JSON.stringify({ question: question.trim(), mode }),
        },
      );
      setAnalysis(res.analysis);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/files/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      const remaining = files.filter((f) => f.id !== deleteTarget.id);
      setFiles(remaining);
      if (selected?.id === deleteTarget.id) {
        setSelected(remaining[0] || null);
        setAnalysis('');
      }
      setDeleteTarget(null);
      toast.success('File deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete file.');
    }
  };

  return (
    <DashboardLayout
      title="Document Intelligence"
      actions={
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,.md,.csv,.json,.docx,.png,.jpg,.jpeg,.webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleUpload(f);
              e.target.value = '';
            }}
          />
          <Button
            size="sm"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{uploading ? 'Uploading...' : 'Upload File'}</span>
          </Button>
        </>
      }
    >
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-6 md:p-8 lg:grid-cols-12">
        {/* Files Library */}
        <Card className="lg:col-span-4 p-5">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Uploaded Library
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            PDF, DOCX, CSV, JSON, TXT, MD, PNG, JPG, WEBP (max 10 MB)
          </p>

          {loading ? (
            <div className="mt-4 space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : files.length === 0 ? (
            <EmptyState
              className="mt-4 py-8"
              icon={FileText}
              title="No files uploaded"
              description="Upload a document to generate summaries and run Q&A."
            />
          ) : (
            <ul className="mt-4 space-y-2">
              {files.map((f) => (
                <li
                  key={f.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3 transition-colors ${
                    selected?.id === f.id
                      ? 'border-blue-500/60 bg-blue-600/8 dark:bg-blue-500/12'
                      : 'border-slate-200 hover:border-slate-300 dark:border-white/[0.08] dark:hover:border-white/[0.15]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(f);
                      setAnalysis('');
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-blue-500" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-900 dark:text-white">
                        {f.originalName}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
                        {(f.sizeBytes / 1024).toFixed(1)} KB
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(f)}
                    aria-label={`Delete ${f.originalName}`}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Analysis Workbench */}
        <div className="space-y-5 lg:col-span-8">
          {selected ? (
            <>
              <Card className="p-6">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {selected.originalName}
                </h2>
                <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {selected.mimeType} · {(selected.sizeBytes / 1024).toFixed(1)} KB · Uploaded{' '}
                  {new Date(selected.createdAt).toLocaleString()}
                </p>
                <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50 p-4 text-sm leading-relaxed text-slate-700 dark:border-white/[0.07] dark:bg-[#0D1017] dark:text-slate-300">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Initial Summary
                  </p>
                  <p className="mt-1.5">{selected.summary}</p>
                </div>
              </Card>

              <Card className="p-6">
                <form onSubmit={handleAnalyze}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      Interrogate Document
                    </h3>
                    <Select
                      value={mode}
                      onChange={(e) => setMode(e.target.value)}
                      className="h-8 py-1 text-xs"
                    >
                      <option value="qa">Question & Answer</option>
                      <option value="summary">Executive Summary</option>
                      <option value="extract">Extract Structured Data</option>
                      <option value="report">Analytical Report</option>
                    </Select>
                  </div>

                  <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                    <input
                      type="text"
                      required
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="Ask a question, request a table extraction, or identify key risks..."
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 dark:border-white/[0.1] dark:bg-[#0D1017] dark:text-white"
                    />
                    <Button type="submit" disabled={analyzing || !question.trim()}>
                      <Search className="h-4 w-4" />
                      <span>{analyzing ? 'Armx is analyzing...' : 'Analyze'}</span>
                    </Button>
                  </div>

                  {analysis && (
                    <div className="mt-6 border-t border-slate-200 pt-5 dark:border-white/[0.08]">
                      <MarkdownRenderer content={analysis} />
                    </div>
                  )}
                </form>
              </Card>
            </>
          ) : (
            <EmptyState
              className="min-h-[340px]"
              icon={FileText}
              title="Select or upload a document to begin"
              description="Files are parsed securely on the server and remain strictly private to your account."
              action={
                <Button size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload First Document</span>
                </Button>
              }
            />
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete uploaded file"
        description={`Delete "${deleteTarget?.originalName}" from your workspace?`}
        confirmLabel="Delete File"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </DashboardLayout>
  );
}
