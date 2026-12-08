import {
  Activity,
  Bell,
  Bookmark,
  Bot,
  Brain,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PenTool,
  Pin,
  Plus,
  Search,
  Settings,
  Shield,
  Sun,
  UserCircle,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Link, useRouter } from '../../contexts/RouterContext.jsx';
import { useTheme } from '../../contexts/ThemeContext.jsx';
import { apiFetch } from '../../lib/api.js';
import { BRAND_CONFIG } from '../../shared/brand.js';
import { AnnouncementBanner } from '../shared/AnnouncementBanner.jsx';
import { ArmxLogo } from '../shared/NexusLogo.jsx';
import { Tooltip } from '../ui/Primitives.jsx';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
      { to: '/dashboard/chat', label: 'AI Chat', icon: MessageSquare },
      { to: '/dashboard/agents', label: 'AI Agents', icon: Bot },
    ],
  },
  {
    label: 'Studio Tools',
    items: [
      { to: '/dashboard/writing', label: 'Writing Studio', icon: PenTool },
      { to: '/dashboard/documents', label: 'Documents', icon: FileText },
      { to: '/dashboard/tasks', label: 'Task Planner', icon: CheckSquare },
    ],
  },
  {
    label: 'Library & Account',
    items: [
      { to: '/dashboard/history', label: 'History', icon: Clock },
      { to: '/dashboard/saved', label: 'Saved Items', icon: Bookmark },
      { to: '/dashboard/memory', label: 'AI Memory', icon: Brain },
      { to: '/dashboard/usage', label: 'Usage', icon: Activity },
      { to: '/dashboard/settings', label: 'Settings', icon: Settings },
      { to: '/dashboard/profile', label: 'Profile', icon: UserCircle },
    ],
  },
];

export function DashboardLayout({ title, actions, children }) {
  const { user, logout } = useAuth();
  const { pathname, search, navigate } = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [announcements, setAnnouncements] = useState([]);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [limits, setLimits] = useState(null);
  const [recentConversations, setRecentConversations] = useState([]);
  const [convSearch, setConvSearch] = useState('');

  const activeConvId = useMemo(() => {
    if (!pathname.startsWith('/dashboard/chat')) return null;
    return new URLSearchParams(search).get('id');
  }, [pathname, search]);

  const loadSidebarConversations = useCallback(() => {
    apiFetch('/api/conversations')
      .then((res) => {
        setRecentConversations(Array.isArray(res.conversations) ? res.conversations : []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let mounted = true;
    apiFetch('/api/announcements')
      .then((res) => {
        if (!mounted) return;
        setAnnouncements(res.announcements || []);
        setMaintenanceMode(Boolean(res.maintenanceMode));
        setLimits(res.limits || null);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [pathname]);

  useEffect(() => {
    loadSidebarConversations();
    const handler = () => loadSidebarConversations();
    window.addEventListener('armx:conversations-changed', handler);
    return () => window.removeEventListener('armx:conversations-changed', handler);
  }, [loadSidebarConversations]);

  const filteredConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    const list = q
      ? recentConversations.filter((c) => (c.title || '').toLowerCase().includes(q))
      : recentConversations;
    return list.slice(0, 12);
  }, [recentConversations, convSearch]);

  const handleLogout = async () => {
    await logout();
    navigate('/signin');
  };

  const handleNewChat = (isMobile = false) => {
    if (isMobile) setMobileOpen(false);
    window.dispatchEvent(new CustomEvent('armx:new-chat'));
    navigate('/dashboard/chat');
  };

  const renderNavLink = (item, isMobile) => {
    const Icon = item.icon;
    const active =
      item.to === '/dashboard'
        ? pathname === '/dashboard'
        : pathname.startsWith(item.to);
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

  const userInitials = useMemo(() => {
    const raw = (user?.name || user?.email || 'A').trim();
    const parts = raw.split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return raw.slice(0, 2).toUpperCase();
  }, [user?.email, user?.name]);

  const sidebarContent = (isMobile) => {
    const isCollapsedDesktop = collapsed && !isMobile;
    return (
      <div className="flex h-full flex-col justify-between bg-slate-100/90 dark:bg-[#0D1017]">
        {/* Brand Header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200/80 px-3.5 dark:border-white/[0.07]">
          {!isCollapsedDesktop && (
            <Link
              to="/"
              className="inline-flex items-center gap-2.5 font-display text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap dark:text-white"
            >
              <ArmxLogo className="h-6 w-6 shrink-0" />
              <span>{BRAND_CONFIG.name}</span>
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

        {/* New Chat CTA */}
        <div className="shrink-0 p-2.5 pb-1">
          {isCollapsedDesktop ? (
            <Tooltip label="New Chat" side="right">
              <button
                type="button"
                onClick={() => handleNewChat(false)}
                aria-label="New Chat"
                className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white shadow-sm shadow-blue-950/20 transition-colors hover:bg-blue-500"
              >
                <Plus className="h-4 w-4" />
              </button>
            </Tooltip>
          ) : (
            <button
              type="button"
              onClick={() => handleNewChat(isMobile)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white shadow-sm shadow-blue-950/20 transition-colors hover:bg-blue-500 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>New Chat</span>
            </button>
          )}
        </div>

        {/* Navigation + Recent Conversations */}
        <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2 space-y-4">
          {NAV_GROUPS.map((group) => (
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

          {/* Recent Conversations embedded in Studio Sidebar */}
          {!isCollapsedDesktop && (
            <div className="border-t border-slate-200/80 pt-3 dark:border-white/[0.07]">
              <div className="mb-2 flex items-center justify-between px-2.5">
                <p className="font-mono text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Recent Chats
                </p>
                <Link
                  to="/dashboard/history"
                  onClick={() => isMobile && setMobileOpen(false)}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  All
                </Link>
              </div>
              <div className="relative mb-2 px-1">
                <Search className="pointer-events-none absolute top-2 left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={convSearch}
                  onChange={(e) => setConvSearch(e.target.value)}
                  placeholder="Search chats..."
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-2.5 pl-7 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-blue-500 dark:border-white/[0.08] dark:bg-[#121620] dark:text-slate-200 dark:placeholder:text-slate-500"
                />
              </div>
              {filteredConversations.length === 0 ? (
                <p className="px-2.5 py-2 text-[11px] text-slate-400 dark:text-slate-500">
                  {convSearch.trim() ? 'No matching chats.' : 'No recent conversations.'}
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {filteredConversations.map((conv) => {
                    const isActive = activeConvId === conv.id;
                    return (
                      <li key={conv.id}>
                        <Link
                          to={`/dashboard/chat?id=${encodeURIComponent(conv.id)}`}
                          onClick={() => isMobile && setMobileOpen(false)}
                          className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                            isActive
                              ? 'bg-blue-600/12 font-medium text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                              : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-slate-200'
                          }`}
                        >
                          {conv.pinned ? (
                            <Pin className="h-3 w-3 shrink-0 text-blue-500" />
                          ) : (
                            <MessageSquare className="h-3 w-3 shrink-0 opacity-60" />
                          )}
                          <span className="min-w-0 flex-1 truncate">{conv.title || 'Untitled chat'}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {user?.role === 'admin' && (
            <div className="border-t border-slate-200/80 pt-3 dark:border-white/[0.07]">
              {isCollapsedDesktop ? (
                <Tooltip label="Admin Console" side="right">
                  <Link
                    to="/admin"
                    className="flex items-center justify-center rounded-lg px-2 py-2 text-blue-600 transition-colors hover:bg-blue-600/10 dark:text-blue-400"
                  >
                    <Shield className="h-4 w-4" />
                  </Link>
                </Tooltip>
              ) : (
                <Link
                  to="/admin"
                  onClick={() => isMobile && setMobileOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-blue-600 transition-colors hover:bg-blue-600/10 dark:text-blue-400"
                >
                  <Shield className="h-4 w-4 shrink-0" />
                  <span className="truncate whitespace-nowrap">Admin Console</span>
                </Link>
              )}
            </div>
          )}
        </div>

        {/* User Profile & Footer Controls */}
        <div className="shrink-0 border-t border-slate-200/80 p-2.5 dark:border-white/[0.07]">
          {!isCollapsedDesktop && user && (
            <Link
              to="/dashboard/profile"
              onClick={() => isMobile && setMobileOpen(false)}
              className="mb-2 flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-slate-200/60 dark:hover:bg-white/[0.05]"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-600/15 font-display text-xs font-semibold text-blue-600 dark:text-blue-400">
                {userInitials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-slate-900 dark:text-white">
                  {user.name}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {user.email}
                </p>
              </div>
            </Link>
          )}
          <div className={`flex items-center gap-1.5 ${isCollapsedDesktop ? 'flex-col' : ''}`}>
            <Tooltip label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} side="right">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200/70 dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-white/[0.06]"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {!isCollapsedDesktop && <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>}
              </button>
            </Tooltip>
            <Tooltip label="Sign out" side="right">
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign out"
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-500 dark:border-white/[0.08] dark:text-slate-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                {!isCollapsedDesktop && <span>Sign out</span>}
              </button>
            </Tooltip>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#080A0F] dark:text-slate-100">
      <aside
        className={`hidden md:block shrink-0 border-r border-slate-200/80 transition-[width] duration-200 dark:border-white/[0.07] ${
          collapsed ? 'w-[68px]' : 'w-[260px]'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/65" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-72 border-r border-slate-200 dark:border-white/[0.08]">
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
              <span className="hidden text-slate-400 sm:inline">Workspace</span>
              <span className="hidden text-slate-400 sm:inline">/</span>
              <h1 className="truncate font-display text-sm font-semibold text-slate-900 sm:text-base dark:text-white">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {limits && (
              <Link
                to="/dashboard/usage"
                title="Daily AI requests used vs limit"
                className="hidden items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-[11px] tabular-nums text-slate-600 transition-colors hover:border-slate-300 sm:inline-flex dark:border-white/[0.08] dark:text-slate-400 dark:hover:border-white/[0.15]"
              >
                <span>Daily:</span>
                <span className="font-semibold text-slate-900 dark:text-slate-200">
                  {limits.dailyUsed}/{limits.dailyLimit}
                </span>
              </Link>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Platform announcements"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 dark:border-white/[0.08] dark:text-slate-300 dark:hover:bg-white/[0.05]"
              >
                <Bell className="h-4 w-4" />
                {announcements.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-blue-500" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 z-40 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-2xl dark:border-white/[0.1] dark:bg-[#121620]">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-white/[0.08]">
                    <p className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                      Platform Updates
                    </p>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      Close
                    </button>
                  </div>
                  {announcements.length === 0 && !maintenanceMode ? (
                    <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      No active announcements.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2.5">
                      {maintenanceMode && (
                        <li className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
                          <p className="font-semibold">Maintenance Active</p>
                          <p className="mt-0.5 opacity-90">
                            AI generation is temporarily paused for regular accounts.
                          </p>
                        </li>
                      )}
                      {announcements.map((ann) => (
                        <li
                          key={ann.id}
                          className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-white/[0.08] dark:bg-[#0D1017]"
                        >
                          <p className="font-semibold text-slate-900 dark:text-white">{ann.title}</p>
                          <p className="mt-0.5 text-slate-600 dark:text-slate-400">{ann.message}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
          </div>
        </header>

        {(maintenanceMode || announcements.length > 0) && (
          <div className="shrink-0 border-b border-slate-200/80 bg-slate-50 px-4 py-2 md:px-6 dark:border-white/[0.07] dark:bg-[#080A0F]">
            <AnnouncementBanner announcements={announcements} maintenanceMode={maintenanceMode} />
          </div>
        )}

        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
