import { Bookmark, Check, Copy, PenTool, Square } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { MarkdownRenderer } from '../../components/shared/MarkdownRenderer.jsx';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Select,
  Tabs,
  Textarea,
} from '../../components/ui/Primitives.jsx';
import { apiFetch, streamSse } from '../../lib/api.js';
import { MODELS, WRITING_TYPES } from '../../lib/constants.js';

export function WritingWorkspace() {
  const [type, setType] = useState('blog_post');
  const [tone, setTone] = useState('professional');
  const [length, setLength] = useState('medium');
  const [language, setLanguage] = useState('English');
  const [model, setModel] = useState('nexus-core');
  const [prompt, setPrompt] = useState('');
  const [output, setOutput] = useState('');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState('formatted');
  const abortRef = useRef(null);

  const runGeneration = async () => {
    if (!prompt.trim() || generating) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setGenerating(true);
    setOutput('');
    setErrorMsg(null);
    let streamReportedError = false;

    try {
      await streamSse(
        '/api/ai/writing',
        { type, tone, length, language, model, prompt: prompt.trim() },
        (evt) => {
          if (evt.type === 'delta' && typeof evt.text === 'string') {
            setOutput((prev) => prev + evt.text);
          } else if (evt.type === 'error' && typeof evt.error === 'string') {
            streamReportedError = true;
            setErrorMsg(evt.error);
            toast.error(evt.error);
          }
        },
        controller.signal,
      );
    } catch (err) {
      if (err?.name !== 'AbortError' && !streamReportedError) {
        const message = err instanceof Error ? err.message : 'Writing generation failed.';
        setErrorMsg(message);
        toast.error(message);
      }
    } finally {
      setGenerating(false);
      abortRef.current = null;
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    await runGeneration();
  };

  const handleCopy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleSave = async () => {
    if (!output.trim()) return;
    try {
      const label = WRITING_TYPES.find((w) => w.id === type)?.label || 'Draft';
      await apiFetch('/api/saved', {
        method: 'POST',
        body: JSON.stringify({
          title: `${label}: ${prompt.slice(0, 48)}`,
          type: 'writing',
          content: output,
          tags: [type, tone],
        }),
      });
      toast.success('Draft saved to Saved Items.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save draft.');
    }
  };

  return (
    <DashboardLayout title="Writing Studio">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-6 md:p-8 lg:grid-cols-12">
        {/* Controls Panel */}
        <Card className="lg:col-span-5 p-6">
          <form onSubmit={handleGenerate} className="space-y-4">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Parameters
              </p>
              <h2 className="mt-1 font-display text-base font-semibold text-slate-900 dark:text-white">
                Brief & Controls
              </h2>
            </div>

            <Select label="Format" value={type} onChange={(e) => setType(e.target.value)}>
              {WRITING_TYPES.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </Select>

            <div className="grid grid-cols-2 gap-3">
              <Select label="Tone" value={tone} onChange={(e) => setTone(e.target.value)}>
                <option value="professional">Professional</option>
                <option value="executive">Executive</option>
                <option value="conversational">Conversational</option>
                <option value="persuasive">Persuasive</option>
                <option value="concise">Concise</option>
                <option value="academic">Academic</option>
              </Select>
              <Select label="Length" value={length} onChange={(e) => setLength(e.target.value)}>
                <option value="short">Short</option>
                <option value="medium">Medium</option>
                <option value="long">Long</option>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Language"
                type="text"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
              />
              <Select label="Model" value={model} onChange={(e) => setModel(e.target.value)}>
                {MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </div>

            <Textarea
              label="Topic, context, or source text"
              required
              rows={7}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describe what you want drafted, translated, or rewritten..."
            />

            {generating ? (
              <Button
                variant="danger"
                className="w-full"
                onClick={() => abortRef.current?.abort()}
              >
                <Square className="h-4 w-4" />
                <span>Stop Generating</span>
              </Button>
            ) : (
              <Button type="submit" className="w-full" disabled={!prompt.trim()}>
                <PenTool className="h-4 w-4" />
                <span>Generate Draft</span>
              </Button>
            )}
          </form>
        </Card>

        {/* Output Panel */}
        <Card padding="p-0" className="flex min-h-[520px] flex-col lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-white/[0.08]">
            <div className="flex items-center gap-3">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Generated Output
              </h2>
              {output && (
                <Tabs
                  activeId={viewMode}
                  onChange={setViewMode}
                  tabs={[
                    { id: 'formatted', label: 'Formatted' },
                    { id: 'raw', label: 'Markdown' },
                  ]}
                />
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="xs" disabled={!output} onClick={handleCopy}>
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </Button>
              <Button variant="secondary" size="xs" disabled={!output} onClick={handleSave}>
                <Bookmark className="h-3.5 w-3.5" />
                <span>Save</span>
              </Button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {errorMsg && (
              <div className="mb-4">
                <ErrorBanner
                  message={errorMsg}
                  onRetry={!generating && prompt.trim() ? runGeneration : undefined}
                />
              </div>
            )}
            {output ? (
              viewMode === 'raw' ? (
                <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {output}
                </pre>
              ) : (
                <MarkdownRenderer content={output} />
              )
            ) : !errorMsg ? (
              <EmptyState
                className="h-full min-h-[360px]"
                icon={PenTool}
                title={generating ? 'Armx is drafting...' : 'Ready to draft'}
                description="Configure your format, tone, and brief on the left to stream a formatted document here."
              />
            ) : null}
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
