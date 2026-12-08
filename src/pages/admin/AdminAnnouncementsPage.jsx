import { Megaphone, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AdminLayout } from '../../components/layout/AdminLayout.jsx';
import {
  Button,
  Card,
  EmptyState,
  Input,
  SectionHeader,
  Select,
  TableSkeleton,
  Textarea,
} from '../../components/ui/Primitives.jsx';
import { apiFetch } from '../../lib/api.js';

export function AdminAnnouncementsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState('info');
  const [audience, setAudience] = useState('all');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/announcements');
      setItems(res.announcements || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load announcements.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setCreating(true);
    try {
      await apiFetch('/api/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          message: message.trim(),
          type,
          audience,
          active: true,
        }),
      });
      setTitle('');
      setMessage('');
      toast.success('Announcement published.');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create announcement.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggle = async (item) => {
    try {
      await apiFetch(`/api/admin/announcements/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !item.active }),
      });
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDelete = async (id) => {
    try {
      await apiFetch(`/api/admin/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' });
      toast.success('Announcement deleted.');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <AdminLayout title="System Announcements">
      <div className="mx-auto max-w-4xl space-y-6 p-6 md:p-8">
        <SectionHeader
          eyebrow="Broadcasts"
          title="System Announcements"
          description="Publish platform notices across public landing pages or signed-in user workspaces."
        />

        <Card>
          <form onSubmit={handleCreate} className="space-y-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Publish Announcement
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label="Title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Release 2.4 Live"
                className="text-xs"
              />
              <Select
                label="Type"
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="text-xs"
              >
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="maintenance">Maintenance</option>
              </Select>
              <Select
                label="Audience"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="text-xs"
              >
                <option value="all">All Visitors & Users</option>
                <option value="users">Signed-in Users</option>
                <option value="public">Public Landing Only</option>
              </Select>
            </div>
            <Textarea
              label="Message"
              rows={2}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write the banner message shown across the platform..."
              className="text-xs"
            />
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={creating}>
                <Plus className="h-3.5 w-3.5" />
                <span>{creating ? 'Publishing...' : 'Publish'}</span>
              </Button>
            </div>
          </form>
        </Card>

        <Card padding="p-0" className="overflow-hidden">
          <div className="border-b border-slate-200/80 px-5 py-4 dark:border-white/[0.08]">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Published Announcements ({items.length})
            </h3>
          </div>
          {loading ? (
            <TableSkeleton rows={3} />
          ) : items.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Megaphone}
                title="No announcements published yet"
                description="Use the publisher above to notify visitors or workspace members."
              />
            </div>
          ) : (
            <ul className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-start justify-between gap-4 p-5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 dark:text-white">{item.title}</p>
                    <p className="mt-1 text-slate-600 dark:text-slate-400">{item.message}</p>
                    <p className="mt-1.5 font-mono text-[11px] text-slate-400">
                      {item.type} · audience: {item.audience} · {item.active ? 'Active' : 'Paused'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button variant="secondary" size="xs" onClick={() => handleToggle(item)}>
                      {item.active ? 'Pause' : 'Activate'}
                    </Button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      aria-label="Delete announcement"
                      className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-500/10 hover:text-red-500"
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
    </AdminLayout>
  );
}
