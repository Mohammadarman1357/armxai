import { CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Button, Card, ErrorBanner, Input } from '../../components/ui/Primitives.jsx';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Link, useRouter } from '../../contexts/RouterContext.jsx';
import { apiFetch } from '../../lib/api.js';

export function SignInPage() {
  const { login, claimInitialAdmin } = useAuth();
  const { navigate, search } = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const [bootstrapStatus, setBootstrapStatus] = useState({
    needsAdminSetup: false,
    expectedAdminEmail: null,
  });
  const [claimMode, setClaimMode] = useState(false);
  const [claimName, setClaimName] = useState('Mohammad Arman');
  const [claimPassword, setClaimPassword] = useState('');

  useEffect(() => {
    apiFetch('/api/auth/bootstrap-status')
      .then((res) => setBootstrapStatus(res))
      .catch(() => {});
  }, []);

  const getPostLoginRoute = (signedInUser) => {
    if (signedInUser?.role === 'admin') return '/admin';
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
      return `/dashboard/chat?prompt=${encodeURIComponent(pendingPrompt)}`;
    }
    return '/dashboard';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter both your email and password.');
      return;
    }
    setSubmitting(true);
    try {
      const signedInUser = await login(email.trim(), password);
      toast.success('Signed in to Armx AI.');
      navigate(getPostLoginRoute(signedInUser));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClaimAdmin = async (e) => {
    e.preventDefault();
    setError(null);
    if (claimPassword.length < 8) {
      setError('Admin password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const adminUser = await claimInitialAdmin(
        claimName.trim(),
        bootstrapStatus.expectedAdminEmail,
        claimPassword,
      );
      toast.success('Initial Super Admin configured.');
      navigate(adminUser?.role === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin setup failed.');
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
              Armx AI Workspace
            </p>
            <h1
              className="font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
              style={{ textWrap: 'balance' }}
            >
              Return to your private conversations, drafts, files, and task plans.
            </h1>
            <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-400">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                <span>Streaming multi-turn chat with split code &amp; HTML preview workbench</span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                <span>Isolated per-user storage and server-validated tool execution</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                <span>Explicit AI memory controls you can inspect, edit, or clear anytime</span>
              </li>
            </ul>
          </div>

          <div className="mx-auto w-full max-w-md lg:col-span-6 lg:max-w-none">
            <Card padding="p-7 md:p-8">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {claimMode ? 'Claim Super Admin' : 'Sign in to Armx AI'}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                {claimMode
                  ? 'One-time setup to initialize the platform Super Admin account.'
                  : 'Enter your workspace credentials to continue.'}
              </p>

              {error && (
                <div className="mt-4">
                  <ErrorBanner message={error} />
                </div>
              )}

              {claimMode && bootstrapStatus.needsAdminSetup ? (
                <form onSubmit={handleClaimAdmin} className="mt-6 space-y-4">
                  <Input
                    label="Admin Email"
                    type="email"
                    disabled
                    value={bootstrapStatus.expectedAdminEmail || ''}
                  />
                  <Input
                    label="Admin Display Name"
                    type="text"
                    required
                    value={claimName}
                    onChange={(e) => setClaimName(e.target.value)}
                  />
                  <Input
                    label="Set Initial Password (min. 8 characters)"
                    type="password"
                    required
                    value={claimPassword}
                    onChange={(e) => setClaimPassword(e.target.value)}
                    placeholder="Choose a strong password"
                  />
                  <Button type="submit" disabled={submitting} className="w-full">
                    {submitting ? 'Configuring...' : 'Initialize Super Admin'}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setClaimMode(false)}
                    className="w-full text-center text-xs text-slate-500 hover:underline dark:text-slate-400"
                  >
                    Back to standard sign in
                  </button>
                </form>
              ) : (
                <>
                  <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                    <Input
                      id="signin-email"
                      label="Email address"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                    />
                    <Input
                      id="signin-password"
                      label="Password"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                    />
                    <Button type="submit" disabled={submitting} className="w-full">
                      {submitting ? 'Signing in...' : 'Sign in'}
                    </Button>
                  </form>

                  {bootstrapStatus.needsAdminSetup && (
                    <div className="mt-5 rounded-xl border border-blue-500/30 bg-blue-500/8 p-3.5 text-xs text-slate-600 dark:text-slate-300">
                      <p className="font-medium text-blue-600 dark:text-blue-400">
                        First-run Super Admin setup available
                      </p>
                      <p className="mt-1">
                        No administrator password is configured yet for{' '}
                        <span className="font-mono">{bootstrapStatus.expectedAdminEmail}</span>.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setClaimMode(true);
                        }}
                        className="mt-2 font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Claim initial Super Admin access
                      </button>
                    </div>
                  )}

                  <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    New to Armx AI?{' '}
                    <Link
                      to="/signup"
                      className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                    >
                      Create an account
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
