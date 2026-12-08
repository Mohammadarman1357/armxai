import { Bot, Play, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AdminLayout } from '../../components/layout/AdminLayout.jsx';
import { ConfirmDialog } from '../../components/shared/ConfirmDialog.jsx';
import {
  Button,
  Card,
  Input,
  Modal,
  Skeleton,
  Textarea,
} from '../../components/ui/Primitives.jsx';
import { apiFetch } from '../../lib/api.js';

const ALL_TOOLS = [
  { id: 'googleSearch', label: 'Web Search Grounding' },
  { id: 'calculate_expression', label: 'Math Calculator' },
  { id: 'search_user_documents', label: 'Document Search' },
  { id: 'create_user_tasks', label: 'Task Creation' },
  { id: 'save_user_memory', label: 'Memory Persistence' },
  { id: 'save_workspace_item', label: 'Saved Library Bookmark' },
];

const EMPTY_FORM = {
  id: '',
  name: '',
  tagline: '',
  description: '',
  systemInstruction: '',
  allowedTools: ['calculate_expression', 'search_user_documents'],
  enabled: true,
  userAvailable: true,
  usageLimit: '',
  isDefault: false,
  sortOrder: 10,
};

export function AdminAgentsPage() {
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [testAgent, setTestAgent] = useState(null);
  const [testPrompt, setTestPrompt] = useState(
    'Introduce yourself and summarize your core capabilities.',
  );
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);

  const loadAgents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/agents');
      setAgents(res.agents || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load agents.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (agent) => {
    setEditingId(agent.id);
    setForm({
      id: agent.id,
      name: agent.name,
      tagline: agent.tagline,
      description: agent.description,
      systemInstruction: agent.systemInstruction,
      allowedTools: agent.allowedTools || [],
      enabled: Boolean(agent.enabled),
      userAvailable: Boolean(agent.userAvailable),
      usageLimit: agent.usageLimit ?? '',
      isDefault: Boolean(agent.isDefault),
      sortOrder: agent.sortOrder ?? 10,
    });
    setModalOpen(true);
  };

  const toggleTool = (toolId) => {
    setForm((prev) => ({
      ...prev,
      allowedTools: prev.allowedTools.includes(toolId)
        ? prev.allowedTools.filter((t) => t !== toolId)
        : [...prev.allowedTools, toolId],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      tagline: form.tagline.trim(),
      description: form.description.trim(),
      systemInstruction: form.systemInstruction.trim(),
      allowedTools: form.allowedTools,
      enabled: form.enabled,
      userAvailable: form.userAvailable,
      usageLimit: form.usageLimit === '' ? null : Number(form.usageLimit),
      isDefault: form.isDefault,
      sortOrder: Number(form.sortOrder) || 10,
    };
    if (!editingId && form.id.trim()) {
      payload.id = form.id.trim().toLowerCase();
    }

    try {
      if (editingId) {
        await apiFetch(`/api/admin/agents/${encodeURIComponent(editingId)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        toast.success(`Updated agent "${payload.name}".`);
      } else {
        await apiFetch('/api/admin/agents', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success(`Created agent "${payload.name}".`);
      }
      setModalOpen(false);
      loadAgents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save agent.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async (agent) => {
    try {
      await apiFetch(`/api/admin/agents/${encodeURIComponent(agent.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !agent.enabled }),
      });
      loadAgents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Toggle failed.');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiFetch(`/api/admin/agents/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      toast.success(`Deleted agent "${deleteTarget.name}".`);
      setDeleteTarget(null);
      loadAgents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleRunTest = async (e) => {
    e.preventDefault();
    if (!testAgent) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await apiFetch(`/api/admin/agents/${encodeURIComponent(testAgent.id)}/test`, {
        method: 'POST',
        body: JSON.stringify({ prompt: testPrompt }),
      });
      setTestResult(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Agent test failed.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <AdminLayout
      title="AI Agents Management"
      actions={
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-3.5 w-3.5" />
          <span>New Agent</span>
        </Button>
      }
    >
      <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-8">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-44" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {agents.map((agent) => (
              <Card key={agent.id} className="flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Bot className="h-5 w-5 text-blue-500" />
                      <div>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                          {agent.name}
                        </h3>
                        <p className="font-mono text-[11px] text-slate-400">
                          id: {agent.id} {agent.isDefault ? '· default' : ''}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {agent.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-medium text-blue-600 dark:text-blue-400">
                    {agent.tagline}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {agent.description}
                  </p>
                  <p className="mt-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Tools: {(agent.allowedTools || []).join(', ') || 'None'}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-white/[0.06]">
                  <div className="flex items-center gap-2">
                    <Button variant="secondary" size="xs" onClick={() => openEdit(agent)}>
                      Edit
                    </Button>
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => handleToggleEnabled(agent)}
                    >
                      {agent.enabled ? 'Disable' : 'Enable'}
                    </Button>
                    <Button
                      variant="subtle"
                      size="xs"
                      onClick={() => {
                        setTestAgent(agent);
                        setTestResult(null);
                      }}
                      className="text-blue-600 dark:text-blue-400"
                    >
                      <Play className="h-3 w-3" />
                      <span>Test</span>
                    </Button>
                  </div>
                  {agent.id !== 'general' && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(agent)}
                      className="rounded p-1.5 text-slate-400 hover:text-red-500"
                      aria-label="Delete agent"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? `Edit Agent: ${editingId}` : 'Create AI Agent'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {!editingId && (
              <Input
                label="Slug Identifier (optional)"
                type="text"
                value={form.id}
                onChange={(e) => setForm({ ...form, id: e.target.value })}
                placeholder="e.g. sql-helper"
              />
            )}
            <Input
              label="Agent Name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Input
              label="Tagline"
              type="text"
              required
              containerClassName={!editingId ? 'sm:col-span-2' : ''}
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
            />
          </div>

          <Textarea
            label="Description"
            rows={2}
            required
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />

          <Textarea
            label="System Prompt / Persona Instructions"
            rows={3}
            required
            value={form.systemInstruction}
            onChange={(e) => setForm({ ...form, systemInstruction: e.target.value })}
          />

          <div>
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">Allowed Tools</p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ALL_TOOLS.map((t) => (
                <label
                  key={t.id}
                  className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
                >
                  <input
                    type="checkbox"
                    checked={form.allowedTools.includes(t.id)}
                    onChange={() => toggleTool(t.id)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 accent-blue-600"
                  />
                  <span>{t.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Input
              label="Sort Order"
              type="number"
              value={form.sortOrder}
              onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
            />
            <Input
              label="Usage Cap"
              type="number"
              min="1"
              placeholder="Unlimited"
              value={form.usageLimit}
              onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
            />
            <label className="flex items-center gap-2 pt-5 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              />
              <span>Enabled</span>
            </label>
            <label className="flex items-center gap-2 pt-5 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={form.userAvailable}
                onChange={(e) => setForm({ ...form, userAvailable: e.target.checked })}
              />
              <span>User Visible</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Saving...' : 'Save Agent'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(testAgent)}
        onClose={() => setTestAgent(null)}
        title={testAgent ? `Live Test: ${testAgent.name}` : ''}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleRunTest} className="space-y-3">
          <Textarea
            rows={3}
            value={testPrompt}
            onChange={(e) => setTestPrompt(e.target.value)}
          />
          <Button type="submit" size="sm" disabled={testing}>
            {testing ? 'Running live test...' : 'Run Agent Test'}
          </Button>
        </form>
        {testResult && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-white/[0.08] dark:bg-[#0D1017]">
            <p className="font-mono text-[11px] text-slate-400">
              Latency: {testResult.latencyMs} ms · Tokens: {testResult.usage?.totalTokens ?? 0}
            </p>
            <p className="mt-2 whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-200">
              {testResult.output}
            </p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete AI agent"
        description={`Remove "${deleteTarget?.name}" from the agent registry?`}
        confirmLabel="Delete Agent"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminLayout>
  );
}
