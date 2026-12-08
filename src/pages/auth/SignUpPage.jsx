import { CheckCircle2, FileText, PenTool } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Button, Card, ErrorBanner, Input } from '../../components/ui/Primitives.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Link, useRouter } from '../../contexts/RouterContext.jsx';
import { apiFetch } from '../../lib/api.js';

export function SignUpPage() {
  const { register } = useAuth();
  const { navigate, search } = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [publicConfig, setPublicConfig] = useState({
    registrationEnabled: true,
    maintenanceMode: false,
  });

  useEffect(() => {
    apiFetch('/api/public/config')
      .then((res) => setPublicConfig(res))
      .catch(() => {});
  }, []);

  const registrationBlocked = !publicConfig.registrationEnabled || publicConfig.maintenanceMode;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await register(name.trim(), email.trim(), password);
      toast.success('Workspace account created.');

      const urlPrompt = new URLSearchParams(search).get('prompt');
      let pendingPrompt = urlPrompt;
      if (!pendingPrompt) {
        try {
          pendingPrompt = sessionStorage.getItem('armx_pending_prompt');
        } catch {
          // Ignore
        }
      }
      if (pendingPrompt) {
        try {
          sessionStorage.removeItem('armx_pending_prompt');
        } catch {
          // Ignore
        }
        navigate(`/dashboard/chat?prompt=${encodeURIComponent(pendingPrompt)}`);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account creation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="armx-studio-grid">
        <div className="mx-auto grid min-h-[calc(100vh-14rem)] max-w-5xl grid-cols-1 items-center gap-10 px-6 py-14 lg:grid-cols-12">
          <div className="hidden space-y-6 lg:col-span-6 lg:block">
            <p className="font-mono text-xs uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Start Your Studio
            </p>
            <h1
              className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              One workspace for AI chat, documents, writing, and execution.
            </h1>
            <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-400">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                <span>6 configurable AI agent personas + 5 validated server tools</span>
              </li>
              <li className="flex items-start gap-2.5">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                <span>Private PDF, DOCX, CSV, JSON, and image analysis up to 10 MB</span>
              </li>
              <li className="flex items-start gap-2.5">
                <PenTool className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                <span>Editorial Writing Studio &amp; structured Task Planner included</span>
              </li>
            </ul>
          </div>

          <div className="mx-auto w-full max-w-md lg:col-span-6 lg:max-w-none">
            <Card padding="p-7 md:p-8">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Create your Armx AI account
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                Your conversations, files, tasks, and AI memories remain private to your account.
              </p>

              {registrationBlocked ? (
                <div className="mt-5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
                  {publicConfig.maintenanceMode
                    ? 'Armx AI is currently undergoing maintenance. New registrations are temporarily paused.'
                    : 'New user registration is currently disabled by the platform administrator.'}
                  <div className="mt-3">
                    <Link
                      to="/signin"
                      className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Existing user? Sign in here
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  {error && (
                    <div className="mt-4">
                      <ErrorBanner message={error} />
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                    <Input
                      id="signup-name"
                      label="Full name"
                      type="text"
                      autoComplete="name"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Morgan"
                    />
                    <Input
                      id="signup-email"
                      label="Email address"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                    />
                    <Input
                      id="signup-password"
                      label="Password (min. 8 characters)"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a strong password"
                    />
                    <Input
                      id="signup-confirm"
                      label="Confirm password"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                    />

                    <Button type="submit" disabled={submitting} className="w-full">
                      {submitting ? 'Creating account...' : 'Create Account'}
                    </Button>
                  </form>

                  <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    Already have an account?{' '}
                    <Link
                      to="/signin"
                      className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Sign in
                    </Link>
                  </p>
                </>
              )}
            </Card>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
