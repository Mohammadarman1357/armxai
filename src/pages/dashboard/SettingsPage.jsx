import { Edit2, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog.jsx';
import {
  Button,
  Card,
  Input,
  Select,
  Textarea,
} from '../../components/ui/Primitives.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useTheme } from '../../contexts/ThemeContext.jsx';
import { apiFetch } from '../../lib/api.js';
import { BRAND_CONFIG, MODELS, THINKING_LEVELS } from '../../lib/constants.js';

export function SettingsPage() {
  const { user, updateName } = useAuth();
  const { setTheme } = useTheme();

  const [name, setName] = useState(user?.name || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [settings, setSettings] = useState(null);
  const [dbBackend, setDbBackend] = useState('sqlite');
  const [savingSettings, setSavingSettings] = useState(false);

  const [memories, setMemories] = useState([]);
  const [newMemCategory, setNewMemCategory] = useState('preference');
  const [newMemContent, setNewMemContent] = useState('');
  const [editingMemId, setEditingMemId] = useState(null);
  const [editingMemContent, setEditingMemContent] = useState('');
  const [confirmClearMemories, setConfirmClearMemories] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch('/api/settings'),
      apiFetch('/api/memories'),
    ])
      .then(([sRes, mRes]) => {
        setSettings(sRes.settings);
        setDbBackend(sRes.databaseBackend);
        setMemories(mRes.memories);
      })
      .catch(() => toast.error('Failed to load settings.'));
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error('Name must be at least 2 characters.');
      return;
    }
    setSavingProfile(true);
    try {
      await updateName(name.trim());
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    try {
      const res = await apiFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          defaultModel: settings.defaultModel,
          thinkingLevel: settings.thinkingLevel,
          systemPrompt: settings.systemPrompt,
          memoryEnabled: settings.memoryEnabled,
          theme: settings.theme,
        }),
      });
      setSettings(res.settings);
      setTheme(res.settings.theme);
      toast.success('AI workspace settings saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddMemory = async (e) => {
    e.preventDefault();
    if (!newMemContent.trim()) return;
    try {
      const res = await apiFetch('/api/memories', {
        method: 'POST',
        body: JSON.stringify({
          category: newMemCategory,
          content: newMemContent.trim(),
          enabled: true,
        }),
      });
      setMemories((prev) => [res.memory, ...prev]);
      setNewMemContent('');
      toast.success('Memory saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add memory.');
    }
  };

  const handleToggleMemory = async (mem) => {
    try {
      const res = await apiFetch(
        `/api/memories/${encodeURIComponent(mem.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ enabled: !mem.enabled }),
        },
      );
      setMemories((prev) => prev.map((m) => (m.id === mem.id ? res.memory : m)));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to toggle memory.');
    }
  };

  const handleSaveMemoryEdit = async (memId) => {
    if (!editingMemContent.trim()) return;
    try {
      const res = await apiFetch(
        `/api/memories/${encodeURIComponent(memId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ content: editingMemContent.trim() }),
        },
      );
      setMemories((prev) => prev.map((m) => (m.id === memId ? res.memory : m)));
      setEditingMemId(null);
      toast.success('Memory updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update memory.');
    }
  };

  const handleDeleteMemory = async (memId) => {
    try {
      await apiFetch(`/api/memories/${encodeURIComponent(memId)}`, { method: 'DELETE' });
      setMemories((prev) => prev.filter((m) => m.id !== memId));
      toast.success('Memory deleted.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleClearMemories = async () => {
    try {
      await apiFetch('/api/memories', { method: 'DELETE' });
      setMemories([]);
      setConfirmClearMemories(false);
      toast.success('All AI memories cleared.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to clear memories.');
    }
  };

  return (
    <DashboardLayout title="Settings">
      <div className="mx-auto max-w-4xl space-y-6 p-6 md:p-8">
        <Card className="p-6">
          <form onSubmit={handleSaveProfile}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Account Profile
              </h2>
              <span className="font-mono text-xs text-slate-400">
                Storage: {dbBackend === 'mongodb' ? 'MongoDB Atlas' : 'Local SQLite'}
              </span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Full Name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Input
                label="Email Address"
                type="email"
                disabled
                value={user?.email || ''}
              />
            </div>
            <div className="mt-4 flex justify-end">
              <Button type="submit" size="sm" disabled={savingProfile}>
                {savingProfile ? 'Saving...' : 'Update Profile'}
              </Button>
            </div>
          </form>
        </Card>

        {settings && (
          <Card className="p-6">
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Armx AI Model & Behavior Defaults
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Select
                  label="Default Model"
                  value={settings.defaultModel}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultModel: e.target.value })
                  }
                >
                  {MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Default Reasoning Depth"
                  value={settings.thinkingLevel}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      thinkingLevel: e.target.value,
                    })
                  }
                >
                  {THINKING_LEVELS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Interface Theme"
                  value={settings.theme}
                  onChange={(e) =>
                    setSettings({ ...settings, theme: e.target.value })
                  }
                >
                  <option value="dark">Dark Charcoal</option>
                  <option value="light">Light Slate</option>
                </Select>
              </div>

              <Textarea
                label="Custom System Instruction"
                rows={4}
                value={settings.systemPrompt}
                onChange={(e) => setSettings({ ...settings, systemPrompt: e.target.value })}
              />

              <label className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={settings.memoryEnabled}
                  onChange={(e) => setSettings({ ...settings, memoryEnabled: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 accent-blue-600"
                />
                <span>Enable AI Memory across conversations</span>
              </label>

              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={savingSettings}>
                  {savingSettings ? 'Saving...' : 'Save Preferences'}
                </Button>
              </div>
            </form>
          </Card>
        )}

        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Controlled AI Memory ({memories.length})
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Explicit facts and preferences shared with Armx AI. Separate from conversation
                history.
              </p>
            </div>
            {memories.length > 0 && (
              <Button
                variant="secondary"
                size="xs"
                onClick={() => setConfirmClearMemories(true)}
                className="border-red-500/40 text-red-500 hover:bg-red-500/10"
              >
                Clear All Memory
              </Button>
            )}
          </div>

          <form onSubmit={handleAddMemory} className="mt-4 flex flex-col gap-3 sm:flex-row">
            <Select
              value={newMemCategory}
              onChange={(e) => setNewMemCategory(e.target.value)}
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
              value={newMemContent}
              onChange={(e) => setNewMemContent(e.target.value)}
              placeholder="e.g., Prefer clean JavaScript examples with concise explanations"
            />
            <Button type="submit" size="sm" disabled={!newMemContent.trim()}>
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </Button>
          </form>

          {memories.length === 0 ? (
            <p className="mt-6 text-center text-xs text-slate-400">No saved memories yet.</p>
          ) : (
            <ul className="mt-5 divide-y divide-slate-200/80 dark:divide-white/[0.06]">
              {memories.map((mem) => (
                <li key={mem.id} className="flex items-start justify-between gap-4 py-3.5">
                  <div className="min-w-0 flex-1">
                    {editingMemId === mem.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editingMemContent}
                          onChange={(e) => setEditingMemContent(e.target.value)}
                          className="flex-1 rounded-lg border border-blue-500 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none dark:bg-[#0D1017] dark:text-white"
                        />
                        <Button size="xs" onClick={() => handleSaveMemoryEdit(mem.id)}>
                          Save
                        </Button>
                        <Button variant="ghost" size="xs" onClick={() => setEditingMemId(null)}>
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
                    <Button variant="secondary" size="xs" onClick={() => handleToggleMemory(mem)}>
                      {mem.enabled ? 'Pause' : 'Enable'}
                    </Button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMemId(mem.id);
                        setEditingMemContent(mem.content);
                      }}
                      aria-label="Edit memory"
                      className="rounded-md p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteMemory(mem.id)}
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

        <Card className="p-6">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Platform Information
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {BRAND_CONFIG.name} · {BRAND_CONFIG.tagline}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {BRAND_CONFIG.developerCredit}
          </p>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmClearMemories}
        title="Clear all AI memory"
        description="This permanently removes all saved preferences and context memories for your account."
        confirmLabel="Clear All"
        destructive
        onConfirm={handleClearMemories}
        onCancel={() => setConfirmClearMemories(false)}
      />
    </DashboardLayout>
  );
}
