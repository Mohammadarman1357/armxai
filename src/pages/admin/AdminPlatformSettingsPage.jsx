import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AdminLayout } from '../../components/layout/AdminLayout.jsx';
import {
  Button,
  Card,
  Input,
  SectionHeader,
  Skeleton,
  Textarea,
} from '../../components/ui/Primitives.jsx';
import { apiFetch } from '../../lib/api.js';

const MIME_OPTIONS = [
  { id: 'application/pdf', label: 'PDF (.pdf)' },
  {
    id: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    label: 'DOCX (.docx)',
  },
  { id: 'text/plain', label: 'Plain Text (.txt)' },
  { id: 'text/markdown', label: 'Markdown (.md)' },
  { id: 'text/csv', label: 'CSV (.csv)' },
  { id: 'application/json', label: 'JSON (.json)' },
  { id: 'image/png', label: 'PNG Image' },
  { id: 'image/jpeg', label: 'JPEG Image' },
  { id: 'image/webp', label: 'WebP Image' },
];

export function AdminPlatformSettingsPage() {
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch('/api/admin/settings')
      .then((res) => setSettings(res.settings))
      .catch(() => toast.error('Failed to load platform settings.'));
  }, []);

  const toggleMime = (mime) => {
    setSettings((prev) => ({
      ...prev,
      allowedMimeTypes: prev.allowedMimeTypes.includes(mime)
        ? prev.allowedMimeTypes.filter((m) => m !== mime)
        : [...prev.allowedMimeTypes, mime],
    }));
  };

  const addFaq = () => {
    setSettings((prev) => ({
      ...prev,
      faqItems: [
        ...(prev.faqItems || []),
        {
          id: `faq-${Date.now()}`,
          question: 'New FAQ Question',
          answer: 'Enter answer details here.',
          visible: true,
        },
      ],
    }));
  };

  const updateFaq = (id, patch) => {
    setSettings((prev) => ({
      ...prev,
      faqItems: prev.faqItems.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }));
  };

  const removeFaq = (id) => {
    setSettings((prev) => ({
      ...prev,
      faqItems: prev.faqItems.filter((f) => f.id !== id),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          platformName: settings.platformName,
          tagline: settings.tagline,
          maintenanceMode: Boolean(settings.maintenanceMode),
          registrationEnabled: Boolean(settings.registrationEnabled),
          defaultDailyLimit: Number(settings.defaultDailyLimit),
          defaultMonthlyLimit: Number(settings.defaultMonthlyLimit),
          maxUploadBytes: Number(settings.maxUploadBytes),
          allowedMimeTypes: settings.allowedMimeTypes,
          faqItems: settings.faqItems,
        }),
      });
      setSettings(res.settings);
      toast.success('Platform settings saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout title="Platform Settings">
      <div className="mx-auto max-w-4xl space-y-6 p-6 md:p-8">
        <SectionHeader
          eyebrow="Governance"
          title="Platform Settings & Public Configuration"
          description="Control global brand identity, sign-up availability, maintenance locks, upload limits, and public FAQs."
        />

        {!settings ? (
          <div className="space-y-4">
            <Skeleton className="h-48 w-full" />
            <Skeleton className="h-48 w-full" />
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
            <Card className="space-y-5">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Platform Controls & Access Gates
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Changes apply immediately across public pages and API request gates.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Platform Name"
                  type="text"
                  value={settings.platformName}
                  onChange={(e) => setSettings({ ...settings, platformName: e.target.value })}
                />
                <Input
                  label="Platform Tagline"
                  type="text"
                  value={settings.tagline}
                  onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                />
              </div>

              <div className="space-y-2.5 border-t border-slate-200/80 pt-4 text-xs text-slate-700 dark:border-white/[0.08] dark:text-slate-300">
                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.registrationEnabled)}
                    onChange={(e) =>
                      setSettings({ ...settings, registrationEnabled: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>Allow new user registrations on /signup</span>
                </label>
                <label className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={Boolean(settings.maintenanceMode)}
                    onChange={(e) =>
                      setSettings({ ...settings, maintenanceMode: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-amber-600"
                  />
                  <span>
                    Maintenance Mode (pauses mutations & AI generation for regular accounts while keeping Admin active)
                  </span>
                </label>
              </div>
            </Card>

            <Card className="space-y-5">
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Default Quotas & File Upload Policy
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Fallback caps applied to accounts without custom per-user overrides.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label="Default Daily Requests"
                  type="number"
                  min="1"
                  value={settings.defaultDailyLimit}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultDailyLimit: Number(e.target.value) })
                  }
                />
                <Input
                  label="Default Monthly Requests"
                  type="number"
                  min="1"
                  value={settings.defaultMonthlyLimit}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultMonthlyLimit: Number(e.target.value) })
                  }
                />
                <Input
                  label="Max Upload Size (MB)"
                  type="number"
                  min="1"
                  max="25"
                  value={Math.round((settings.maxUploadBytes || 10485760) / (1024 * 1024))}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      maxUploadBytes: Math.max(1, Number(e.target.value)) * 1024 * 1024,
                    })
                  }
                />
              </div>

              <div className="border-t border-slate-200/80 pt-4 dark:border-white/[0.08]">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Allowed File Formats
                </p>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {MIME_OPTIONS.map((opt) => (
                    <label
                      key={opt.id}
                      className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
                    >
                      <input
                        type="checkbox"
                        checked={settings.allowedMimeTypes.includes(opt.id)}
                        onChange={() => toggleMime(opt.id)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </Card>

            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Public Home FAQ Management
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Visible FAQ items appear automatically on the public landing page.
                  </p>
                </div>
                <Button variant="secondary" size="xs" onClick={addFaq}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add FAQ</span>
                </Button>
              </div>
              <div className="divide-y divide-slate-200/80 dark:divide-white/[0.08]">
                {(settings.faqItems || []).map((faq) => (
                  <div key={faq.id} className="space-y-2.5 py-4 first:pt-1 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <Input
                        type="text"
                        value={faq.question}
                        onChange={(e) => updateFaq(faq.id, { question: e.target.value })}
                        containerClassName="flex-1 min-w-[200px]"
                        className="h-9 text-xs font-medium"
                      />
                      <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <input
                            type="checkbox"
                            checked={Boolean(faq.visible)}
                            onChange={(e) => updateFaq(faq.id, { visible: e.target.checked })}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                          />
                          <span>Visible</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => removeFaq(faq.id)}
                          aria-label="Remove FAQ"
                          className="rounded p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <Textarea
                      rows={2}
                      value={faq.answer}
                      onChange={(e) => updateFaq(faq.id, { answer: e.target.value })}
                      className="text-xs"
                    />
                  </div>
                ))}
              </div>
            </Card>

            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving Settings...' : 'Save Platform Settings'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </AdminLayout>
  );
}
