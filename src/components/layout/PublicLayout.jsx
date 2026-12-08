import { Menu, Moon, Sun, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Link, useRouter } from '../../contexts/RouterContext.jsx';
import { useTheme } from '../../contexts/ThemeContext.jsx';
import { apiFetch } from '../../lib/api.js';
import { BRAND_CONFIG } from '../../shared/brand.js';
import { AnnouncementBanner } from '../shared/AnnouncementBanner.jsx';
import { ArmxLogo } from '../shared/NexusLogo.jsx';

export function PublicLayout({ children }) {
  const { user } = useAuth();
  const { pathname } = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [publicConfig, setPublicConfig] = useState(null);

  useEffect(() => {
    apiFetch('/api/public/config')
      .then((data) => setPublicConfig(data))
      .catch(() => {});
  }, []);

  const primaryDestination = user
    ? user.role === 'admin'
      ? '/admin'
      : '/dashboard/chat'
    : '/signup';
  const primaryLabel = user
    ? user.role === 'admin'
      ? 'Admin Console'
      : 'Open Studio'
    : 'Get Started';

  const navLinks = [
    { to: '/features', label: 'Features' },
    { to: '/pricing', label: 'Plans' },
    { to: '/about', label: 'About' },
    {
      to: user ? (user.role === 'admin' ? '/admin' : '/dashboard') : '/signin',
      label: user ? (user.role === 'admin' ? 'Admin' : 'Dashboard') : 'Sign in',
    },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#080A0F] dark:text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-slate-50/90 backdrop-blur-md dark:border-white/[0.07] dark:bg-[#080A0F]/88">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
          >
            <ArmxLogo className="h-6 w-6 shrink-0" />
            <span>{publicConfig?.platformName || BRAND_CONFIG.name}</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            {navLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white ${
                  pathname === item.to ? 'text-slate-900 dark:text-white' : ''
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="hidden md:flex items-center shrink-0">
            <Link
              to={primaryDestination}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white shadow-sm shadow-blue-950/20 transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
            >
              {primaryLabel}
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 md:hidden dark:border-white/[0.1] dark:text-slate-300"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="border-t border-slate-200 bg-white px-6 py-4 md:hidden dark:border-white/[0.08] dark:bg-[#0D1017]">
            <div className="flex flex-col gap-3">
              {navLinks.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="py-1.5 text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {item.label}
                </Link>
              ))}
              <Link
                to={primaryDestination}
                onClick={() => setMobileOpen(false)}
                className="mt-1 rounded-lg bg-blue-600 px-4 py-2.5 text-center text-sm font-medium text-white"
              >
                {primaryLabel}
              </Link>
            </div>
          </div>
        )}
      </header>

      {(publicConfig?.maintenanceMode || (publicConfig?.announcements?.length ?? 0) > 0) && (
        <div className="mx-auto max-w-6xl px-6 pt-4">
          <AnnouncementBanner
            announcements={publicConfig?.announcements || []}
            maintenanceMode={Boolean(publicConfig?.maintenanceMode)}
          />
        </div>
      )}

      <main>{children}</main>

      <footer className="border-t border-slate-200/80 bg-white/60 dark:border-white/[0.07] dark:bg-[#0B0E14]">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ArmxLogo className="h-5 w-5" />
              <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {publicConfig?.platformName || BRAND_CONFIG.name}
              </p>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {publicConfig?.tagline || BRAND_CONFIG.tagline} · {BRAND_CONFIG.developerCredit}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-500 dark:text-slate-400">
            <Link
              to="/features"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              Features
            </Link>
            <Link
              to="/pricing"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              Plans
            </Link>
            <Link
              to="/about"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              About
            </Link>
            <a
              href="https://github.com/Mohammadarman1357"
              target="_blank"
              rel="noopener noreferrer"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              GitHub
            </a>
            <a
              href="https://armanwebportfolio.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white"
            >
              Portfolio
            </a>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.06]"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
              <span>{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
