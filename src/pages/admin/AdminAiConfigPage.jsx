import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AdminLayout } from '../../components/layout/AdminLayout.jsx';
import {
  Button,
  Card,
  Input,
  SectionHeader,
  Select,
  Skeleton,
  Textarea,
} from '../../components/ui/Primitives.jsx';
import { apiFetch } from '../../lib/api.js';
import { MODELS, THINKING_LEVELS } from '../../lib/constants.js';

export function AdminAiConfigPage() {
  const [config, setConfig] = useState(null);
  const [agents, setAgents] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([apiFetch('/api/admin/ai-config'), apiFetch('/api/admin/agents')])
      .then(([cfgRes, agRes]) => {
        setConfig(cfgRes.aiConfig);
        setAgents(agRes.agents || []);
      })
      .catch(() => toast.error('Failed to load AI configuration.'));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    try {
      const res = await apiFetch('/api/admin/ai-config', {
        method: 'PUT',
        body: JSON.stringify({
          defaultModel: config.defaultModel,
          defaultThinkingLevel: config.defaultThinkingLevel,
          defaultAgent: config.defaultAgent,
          systemInstruction: config.systemInstruction,
          streamingEnabled: Boolean(config.streamingEnabled),
          maxRetries: Number(config.maxRetries),
          timeoutMs: Number(config.timeoutMs),
          maxOutputGuidance: config.maxOutputGuidance,
        }),
      });
      setConfig(res.aiConfig);
      toast.success('Global AI configuration updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save AI configuration.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout title="AI Engine Configuration">
      <div className="mx-auto max-w-4xl space-y-6 p-6 md:p-8">
        <SectionHeader
          eyebrow="Engine Controls"
          title="Global AI Engine Configuration"
          description="Configure default model tiering, global system instructions, streaming behavior, retries, and request timeouts."
        />

        {!config ? (
          <Skeleton className="h-96" />
        ) : (
          <Card className="p-6">
            <form onSubmit={handleSave} className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Select
                  label="Default Model Tier"
                  value={config.defaultModel}
                  onChange={(e) => setConfig({ ...config, defaultModel: e.target.value })}
                >
                  {MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Default Reasoning Depth"
                  value={config.defaultThinkingLevel}
                  onChange={(e) => setConfig({ ...config, defaultThinkingLevel: e.target.value })}
                >
                  {THINKING_LEVELS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Default Agent"
                  value={config.defaultAgent}
                  onChange={(e) => setConfig({ ...config, defaultAgent: e.target.value })}
                >
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Max Retries (0 - 3)"
                  type="number"
                  min="0"
                  max="3"
                  value={config.maxRetries}
                  onChange={(e) => setConfig({ ...config, maxRetries: e.target.value })}
                />
                <Input
                  label="Request Timeout (ms)"
                  type="number"
                  min="5000"
                  max="120000"
                  step="1000"
                  value={config.timeoutMs}
                  onChange={(e) => setConfig({ ...config, timeoutMs: e.target.value })}
                />
              </div>

              <Textarea
                label="Global System Instruction"
                rows={4}
                value={config.systemInstruction}
                onChange={(e) => setConfig({ ...config, systemInstruction: e.target.value })}
              />

              <Input
                label="Output Structure Guidance"
                type="text"
                value={config.maxOutputGuidance}
                onChange={(e) => setConfig({ ...config, maxOutputGuidance: e.target.value })}
              />

              <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={Boolean(config.streamingEnabled)}
                  onChange={(e) => setConfig({ ...config, streamingEnabled: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 accent-blue-600"
                />
                <span>
                  Enable Server-Sent Events (SSE) token streaming across AI Chat and Writing Studio
                </span>
              </label>

              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={saving}>
                  {saving ? 'Saving...' : 'Save AI Config'}
                </Button>
              </div>
            </form>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
