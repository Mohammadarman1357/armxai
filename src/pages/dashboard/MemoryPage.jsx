import { Brain, Edit2, Plus, Search, Trash2 } from 'lucide-react';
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
  Select,
  Skeleton,
} from '../../components/ui/Primitives.jsx';
import { Link } from '../../contexts/RouterContext.jsx';
import { apiFetch } from '../../lib/api.js';

export function MemoryPage() {
  const [memories, setMemories] = useState([]);
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [newCategory, setNewCategory] = useState('preference');
  const [newContent, setNewContent] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    Promise.all([apiFetch('/api/memories'), apiFetch('/api/settings')])
      .then(([memRes, setRes]) => {
        setMemories(memRes.memories || []);
        setMemoryEnabled(Boolean(setRes.settings?.memoryEnabled ?? true));
      })
      .catch(() => toast.error('Failed to load AI memory.'))
      .finally(() => setLoading(false));
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!newContent.trim()) return;
    try {
      const res = await apiFetch('/api/memories', {
        method: 'POST',
        body: JSON.stringify({
          category: newCategory,
          content: newContent.trim(),
          enabled: true,
        }),
      });
      setMemories((prev) => [res.memory, ...prev]);
      setNewContent('');
      toast.success('Memory added.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add memory.');
    }
  };

  const handleToggle = async (mem) => {
    try {
      const res = await apiFetch(`/api/memories/${encodeURIComponent(mem.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !mem.enabled }),
      });
      setMemories((prev) => prev.map((m) => (m.id === mem.id ? res.memory : m)));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update memory.');
    }
  };

  const handleSaveEdit = async (id) => {
    if (!editingText.trim()) return;
    try {
      const res = await apiFetch(`/api/memories/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ content: editingText.trim() }),
      });
      setMemories((prev) => prev.map((m) => (m.id === id ? res.memory : m)));
      setEditingId(null);
      toast.success('Memory updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update memory.');
    }
  };

  const handleDelete = async (id) => {
    try {
      await apiFetch(`/api/memories/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setMemories((prev) => prev.filter((m) => m.id !== id));
      toast.success('Memory deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete memory.');
    }
  };

  const handleClearAll = async () => {
    try {
      await apiFetch('/api/memories', { method: 'DELETE' });
      setMemories([]);
      setConfirmClear(false);
      toast.success('All AI memories cleared.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to clear memories.');
    }
  };

  const filtered = memories.filter((m) => {
    const matchCat = categoryFilter === 'all' || m.category === categoryFilter;
    const matchSearch =
      !search.trim() || m.content.toLowerCase().includes(search.trim().toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <DashboardLayout
      title="AI Memory"
      actions={
        memories.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirmClear(true)}
            className="border-red-500/35 text-red-500 hover:bg-red-500/10"
          >
            Clear All
          </Button>
        )
      }
    >
      <div className="mx-auto max-w-4xl space-y-6 p-6 md:p-8">
        <SectionHeader
          eyebrow="Personalization"
          title="Controlled AI Memory"
          description="Manage explicit preferences and context facts injected into Armx AI sessions."
          actions={
            <Link to="/dashboard/settings">
              <Button variant="secondary" size="xs">
                Memory is {memoryEnabled ? 'Enabled' : 'Disabled'}
              </Button>
            </Link>
          }
        />

        <Card className="p-5">
          <form onSubmit={handleAdd}>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Add Memory Entry
            </p>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <Select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="text-xs sm:w-40"
              >
                <option value="preference">Preference</option>
                <option value="style">Style</option>
                <option value="project">Project</option>
                <option value="context">Context</option>
              </Select>
              <Input
                type="text"
                containerClassName="flex-1"
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="e.g., I build full-stack web apps with React and Node.js."
              />
              <Button type="submit" disabled={!newContent.trim()}>
                <Plus className="h-3.5 w-3.5" />
                <span>Save Memory</span>
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Input
              type="text"
              leftIcon={Search}
              containerClassName="flex-1"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search saved memories..."
            />
            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="text-xs sm:w-44"
            >
              <option value="all">All categories</option>
              <option value="preference">Preference</option>
              <option value="style">Style</option>
              <option value="project">Project</option>
              <option value="context">Context</option>
            </Select>
          </div>

          {loading ? (
            <div className="mt-4 space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              className="mt-4 py-10"
              icon={Brain}
              title="No memory entries found"
              description="Add explicit rules or context above so Armx AI remembers your workflow."
            />
          ) : (
            <ul className="mt-4 divide-y divide-slate-200/80 dark:divide-white/[0.06]">
              {filtered.map((mem) => (
                <li key={mem.id} className="flex items-start justify-between gap-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    {editingId === mem.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="flex-1 rounded-lg border border-blue-500 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none dark:bg-[#0D1017] dark:text-white"
                        />
                        <Button size="xs" onClick={() => handleSaveEdit(mem.id)}>
                          Save
                        </Button>
                        <Button variant="ghost" size="xs" onClick={() => setEditingId(null)}>
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <>
                        <p
                          className={`text-sm ${
                            mem.enabled
                              ? 'text-slate-800 dark:text-slate-200'
                              : 'line-through text-slate-400'
                          }`}
                        >
                          {mem.content}
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-slate-400">
                          {mem.category} · {mem.source} · {mem.enabled ? 'Active' : 'Paused'}
                        </p>
                      </>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button variant="secondary" size="xs" onClick={() => handleToggle(mem)}>
                      {mem.enabled ? 'Pause' : 'Enable'}
                    </Button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(mem.id);
                        setEditingText(mem.content);
                      }}
                      aria-label="Edit memory"
                      className="rounded-md p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(mem.id)}
                      aria-label="Delete memory"
                      className="rounded-md p-1.5 text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="Clear all AI memory"
        description="This permanently removes all saved preferences and context memories for your account."
        confirmLabel="Clear All"
        destructive
        onConfirm={handleClearAll}
        onCancel={() => setConfirmClear(false)}
      />
    </DashboardLayout>
  );
}
