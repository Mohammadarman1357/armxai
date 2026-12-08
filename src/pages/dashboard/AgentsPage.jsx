import { ArrowRight, Bot, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DashboardLayout } from '../../components/layout/DashboardLayout.jsx';
import { Button, Card, SectionHeader, Skeleton } from '../../components/ui/Primitives.jsx';
import { useRouter } from '../../contexts/RouterContext.jsx';
import { apiFetch } from '../../lib/api.js';

export function AgentsPage() {
  const { navigate } = useRouter();
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/agents')
      .then((res) => setAgents(res.agents))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout title="AI Agents">
      <div className="mx-auto max-w-6xl space-y-6 p-6 md:p-8">
        <SectionHeader
          eyebrow="Agent Directory"
          title="Specialized Agent Personas"
          description="Select an agent mode tailored to your workflow. Each persona combines curated system instructions with server-validated Armx AI tools."
        />

        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-52" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {agents.map((agent) => (
              <Card key={agent.id} className="flex flex-col justify-between p-6">
                <div>
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-blue-600 dark:border-white/[0.08] dark:bg-[#0D1017] dark:text-blue-400">
                      <Bot className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        {agent.name}
                      </h3>
                      <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                        {agent.tagline}
                      </p>
                    </div>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {agent.description}
                  </p>
                  <div className="mt-4 flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      {(agent.allowedTools || agent.recommendedTools || []).join(' · ') ||
                        'Standard reasoning'}
                    </span>
                  </div>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-6 w-full"
                  onClick={() => navigate(`/dashboard/chat?agent=${encodeURIComponent(agent.id)}`)}
                >
                  <span>Start Session</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
