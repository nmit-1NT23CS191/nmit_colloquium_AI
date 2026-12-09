import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import {
  Menu,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronDown,
  ChevronRight,
  LogOut,
  CalendarDays,
  History,
  LayoutDashboard,
  X,
} from 'lucide-react';
import { getAuthHeaders } from '../utils/authHeaders';
import { formatRelativeTime, isUpcomingEvent } from '../utils/dateUtils';

export default function Navbar({
  onMenuClick,
  search,
  setSearch,
  onLogout,
  currentPage,
  setPage,
  isDark,
  setIsDark,
  auth,
}) {
  const [showMenu, setShowMenu] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const menuRef = useRef(null);
  const notifRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setShowMenu(false);
      if (notifRef.current && !notifRef.current.contains(e.target)) setShowNotifs(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    let mounted = true;
    const loadNotifications = async () => {
      try {
        const [evRes, logRes] = await Promise.all([
          axios.get('http://localhost:8000/events/').catch(() => ({ data: [] })),
          axios
            .get('http://localhost:8000/logs', { headers: getAuthHeaders(auth) })
            .catch(() => ({ data: [] })),
        ]);

        if (!mounted) return;
        const upcomingItems = (Array.isArray(evRes.data) ? evRes.data : [])
          .filter((ev) => isUpcomingEvent(ev.date))
          .slice(0, 3)
          .map((ev) => ({
            id: `ev-${ev.id}`,
            title: ev.topic || 'Upcoming Colloquium',
            subtitle: `${ev.date || 'Date TBA'} · ${ev.venue || 'NMIT Campus'}`,
            type: 'event',
            targetPage: 'events',
          }));

        const recentLogs = (Array.isArray(logRes.data) ? logRes.data : [])
          .slice(0, 3)
          .map((l) => ({
            id: `log-${l.id}`,
            title: `${l.action || 'ACTIVITY'}`,
            subtitle: `${l.target || l.admin_email} · ${formatRelativeTime(l.timestamp)}`,
            type: 'log',
            targetPage: 'logs',
          }));

        setNotifications([...upcomingItems, ...recentLogs].slice(0, 5));
      } catch {
        // Silently ignore background notification errors
      }
    };
    loadNotifications();
    return () => {
      mounted = false;
    };
  }, [auth, currentPage]);

  const getPageTitle = (id) => {
    const map = {
      dashboard: 'Dashboard',
      upload: 'Upload Document',
      events: 'Events Management',
      analytics: 'Analytics',
      files: 'File Manager',
      logs: 'Activity Logs',
      users: 'User & Access Management',
    };
    return map[id] || 'Admin';
  };

  const displayName =
    auth?.full_name ||
    (auth?.role === 'super-admin' ? 'Super Administrator' : 'Colloquium Administrator');
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'AD';

  return (
    <header className="h-16 bg-card/90 backdrop-blur-md border-b border-main px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sticky top-0 z-30 shrink-0 transition-colors duration-200">
      {/* Left: Hamburger + Breadcrumbs + Global Search */}
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          className="lg:hidden btn-icon shrink-0"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Breadcrumbs */}
        <div className="hidden xl:flex items-center gap-1.5 text-sm shrink-0">
          <span className="text-muted font-medium">Admin</span>
          <ChevronRight className="w-3.5 h-3.5 text-muted/50" />
          <span className="text-[#7138E8] dark:text-purple-300 font-bold">
            {getPageTitle(currentPage)}
          </span>
        </div>

        {/* Global Search */}
        <div className="relative flex-1 max-w-md ml-0 xl:ml-4">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            className="w-full bg-main border border-main rounded-full pl-10 pr-8 py-2 text-sm text-text-main placeholder:text-muted/70 outline-none focus:border-[#7138E8] focus:bg-card focus:ring-4 focus:ring-[#7138E8]/10 transition-all"
            placeholder="Search anything... (events, speakers, topics)"
            aria-label="Global admin search"
            value={search || ''}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted hover:text-text-main rounded-full"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {/* Theme Toggle */}
        <button
          type="button"
          onClick={() => setIsDark(!isDark)}
          className="btn-icon"
          aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {isDark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
        </button>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setShowNotifs((v) => !v);
              setShowMenu(false);
            }}
            aria-label="Notifications"
            aria-expanded={showNotifs}
            className="btn-icon relative"
          >
            <Bell className="w-[18px] h-[18px]" />
            {notifications.length > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center leading-none ring-2 ring-white dark:ring-[#16102B]">
                {notifications.length}
              </span>
            )}
          </button>

          {showNotifs && (
            <div className="absolute right-0 mt-3 w-80 max-w-[calc(100vw-24px)] bg-card rounded-2xl shadow-2xl border border-main overflow-hidden z-50 animate-scale-in">
              <div className="px-4 py-3 bg-main/70 border-b border-main flex items-center justify-between">
                <p className="text-xs font-bold text-text-main uppercase tracking-wider">
                  Notifications
                </p>
                <span className="badge badge-indigo">{notifications.length} updates</span>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-border-main/60 custom-scrollbar">
                {notifications.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-muted text-center">
                    No recent notifications available.
                  </p>
                ) : (
                  notifications.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        setShowNotifs(false);
                        if (setPage && n.targetPage) setPage(n.targetPage);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-main/70 transition-colors flex items-start gap-3"
                    >
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                          n.type === 'event'
                            ? 'bg-purple-100 text-[#7138E8] dark:bg-purple-900/40 dark:text-purple-300'
                            : 'bg-sky-100 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300'
                        }`}
                      >
                        {n.type === 'event' ? (
                          <CalendarDays className="w-4 h-4" />
                        ) : (
                          <History className="w-4 h-4" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-text-main truncate">{n.title}</p>
                        <p className="text-[11px] text-muted mt-0.5 line-clamp-1">{n.subtitle}</p>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="w-px h-6 bg-border-main mx-1 hidden sm:block" />

        {/* Account Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => {
              setShowMenu((v) => !v);
              setShowNotifs(false);
            }}
            aria-expanded={showMenu}
            className="flex items-center gap-2.5 p-1.5 rounded-full hover:bg-main border border-transparent hover:border-main transition-all group"
          >
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#7138E8] to-[#321078] flex items-center justify-center text-white text-xs font-bold shadow-md shadow-[#7138E8]/25 shrink-0">
              {initials}
            </div>
            <div className="text-left hidden md:block pr-1">
              <div className="flex items-center gap-1.5">
                <p className="text-xs font-bold text-text-main leading-none">{displayName}</p>
                <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-[#7138E8]/10 text-[#7138E8] dark:text-purple-300">
                  {auth?.role === 'super-admin' ? 'Super' : 'Admin'}
                </span>
              </div>
              <p className="text-[11px] text-muted mt-0.5 font-medium">
                {auth?.user || 'admin@nmit.edu'}
              </p>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-muted transition-transform duration-200 hidden sm:block ${
                showMenu ? 'rotate-180' : ''
              }`}
            />
          </button>

          {showMenu && (
            <div className="absolute right-0 mt-3 w-60 bg-card rounded-2xl shadow-2xl border border-main p-2 animate-scale-in z-50">
              <div className="px-3 py-2.5 mb-1.5 border-b border-main">
                <p className="text-xs font-bold text-text-main truncate">{displayName}</p>
                <p className="text-[11px] text-muted truncate mt-0.5">
                  {auth?.user || 'admin@nmit.edu'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  if (setPage) setPage('dashboard');
                }}
                className="flex items-center gap-2.5 w-full px-3 py-2 text-sm font-medium text-text-main hover:bg-main rounded-xl transition-colors"
              >
                <LayoutDashboard className="w-4 h-4 text-[#7138E8]" />
                Dashboard Overview
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  if (setPage) setPage('logs');
                }}
                className="flex items-center gap-2.5 w-full px-3 py-2 text-sm font-medium text-text-main hover:bg-main rounded-xl transition-colors"
              >
                <History className="w-4 h-4 text-[#7138E8]" />
                Activity Logs
              </button>

              <div className="my-1.5 border-t border-main" />

              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  onLogout();
                }}
                className="flex items-center gap-2.5 w-full px-3 py-2 text-sm font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-xl transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
