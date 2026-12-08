import {
  Activity,
  ArrowLeft,
  Bot,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FileText,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  ScrollText,
  Settings,
  ShieldAlert,
  Sun,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Link, useRouter } from '../../contexts/RouterContext.jsx';
import { useTheme } from '../../contexts/ThemeContext.jsx';
import { BRAND_CONFIG } from '../../shared/brand.js';
import { ArmxLogo } from '../shared/NexusLogo.jsx';
import { Tooltip } from '../ui/Primitives.jsx';

const ADMIN_NAV_GROUPS = [
  {
    label: 'Command',
    items: [
      { to: '/admin', label: 'Overview', icon: LayoutDashboard },
      { to: '/admin/users', label: 'Users', icon: Users },
      { to: '/admin/analytics', label: 'Analytics', icon: Activity },
    ],
  },
  {
    label: 'AI & Safety',
    items: [
      { to: '/admin/agents', label: 'AI Agents', icon: Bot },
      { to: '/admin/ai-config', label: 'AI Config', icon: Cpu },
      { to: '/admin/moderation', label: 'Moderation', icon: ShieldAlert },
      { to: '/admin/documents', label: 'Documents', icon: FileText },
    ],
  },
  {
    label: 'Governance',
    items: [
      { to: '/admin/settings', label: 'Platform Settings', icon: Settings },
      { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
      { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText },
      { to: '/admin/profile', label: 'Admin Profile', icon: UserCircle },
    ],
  },
];

export function AdminLayout({ title, actions, children }) {
  const { user, logout } = useAuth();
  const { pathname, navigate } = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/signin');
  };

  const renderNavLink = (item, isMobile) => {
    const Icon = item.icon;
    const active =
      item.to === '/admin' ? pathname === '/admin' : pathname.startsWith(item.to);
    const isCollapsedDesktop = collapsed && !isMobile;

    const linkEl = (
      <Link
        key={item.to}
        to={item.to}
        onClick={() => isMobile && setMobileOpen(false)}
        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${
          active
            ? 'bg-blue-600/12 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
            : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-slate-100'
        } ${isCollapsedDesktop ? 'justify-center px-2' : ''}`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        {!isCollapsedDesktop && <span className="truncate whitespace-nowrap">{item.label}</span>}
      </Link>
    );

    if (isCollapsedDesktop) {
      return (
        <Tooltip key={item.to} label={item.label} side="right">
          {linkEl}
        </Tooltip>
      );
    }
    return linkEl;
  };

  const sidebarContent = (isMobile) => {
    const isCollapsedDesktop = collapsed && !isMobile;
    return (
      <div className="flex h-full flex-col justify-between bg-slate-100/90 dark:bg-[#0D1017]">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200/80 px-3.5 dark:border-white/[0.07]">
          {!isCollapsedDesktop && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-2.5 font-display text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap dark:text-white"
            >
              <ArmxLogo className="h-6 w-6 shrink-0" />
              <span>{BRAND_CONFIG.name} Admin</span>
            </Link>
          )}
          {!isMobile ? (
            <Tooltip label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} side="right">
              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white ${
                  isCollapsedDesktop ? 'mx-auto' : ''
                }`}
              >
                {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </button>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close drawer"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-white/[0.06]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          {ADMIN_NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!isCollapsedDesktop && (
                <p className="mb-1 px-2.5 font-mono text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.label}
                </p>
              )}
              <nav className="space-y-0.5">
                {group.items.map((item) => renderNavLink(item, isMobile))}
              </nav>
            </div>
          ))}

          <div className="border-t border-slate-200/80 pt-3 dark:border-white/[0.07]">
            {isCollapsedDesktop ? (
              <Tooltip label="User Workspace" side="right">
                <Link
                  to="/dashboard"
                  className="flex items-center justify-center rounded-lg px-2 py-2 text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </Tooltip>
            ) : (
              <Link
                to="/dashboard"
                onClick={() => isMobile && setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-white"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span className="truncate whitespace-nowrap">User Workspace</span>
              </Link>
            )}
          </div>
        </div>

        <div className="shrink-0 border-t border-slate-200/80 p-2.5 dark:border-white/[0.07]">
          {!isCollapsedDesktop && user && (
            <Link
              to="/admin/profile"
              onClick={() => isMobile && setMobileOpen(false)}
              className="mb-2 block rounded-lg px-2 py-1.5 transition-colors hover:bg-slate-200/60 dark:hover:bg-white/[0.05]"
            >
              <p className="truncate text-xs font-medium text-slate-900 dark:text-white">
                {user.name}
              </p>
              <p className="truncate font-mono text-[11px] text-blue-600 dark:text-blue-400">
                Super Admin
              </p>
            </Link>
          )}
          <div className={`flex items-center gap-1.5 ${isCollapsedDesktop ? 'flex-col' : ''}`}>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200/70 dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-white/[0.06]"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              {!isCollapsedDesktop && <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign out"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-500 dark:border-white/[0.08] dark:text-slate-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              {!isCollapsedDesktop && <span>Sign out</span>}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#080A0F] dark:text-slate-100">
      <aside
        className={`hidden md:block shrink-0 border-r border-slate-200/80 transition-[width] duration-200 dark:border-white/[0.07] ${
          collapsed ? 'w-[68px]' : 'w-[252px]'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/65" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-68 border-r border-slate-200 dark:border-white/[0.08]">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md md:px-6 dark:border-white/[0.07] dark:bg-[#080A0F]/90">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 md:hidden dark:border-white/[0.08] dark:text-slate-300"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden font-mono text-xs text-blue-600 sm:inline dark:text-blue-400">
                Super Admin
              </span>
              <span className="hidden text-slate-400 sm:inline">/</span>
              <h1 className="truncate font-display text-sm font-semibold text-slate-900 sm:text-base dark:text-white">
                {title}
              </h1>
            </div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
