import React, { useState, useRef, useEffect } from 'react';

export default function Header({
  searchQuery,
  onSearchChange,
  notifications = [],
  onOpenMenu,
  onNavigate,
}) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const notifRef = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-md border-b border-violet-100 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
      {/* Left: Mobile Menu + Search Bar */}
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-violet-50 hover:text-violet-700 transition-colors"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>

        <div className="relative flex-1">
          <svg
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search events by title, venue, category, or description..."
            aria-label="Search events"
            className="w-full pl-10 pr-4 py-2 text-sm bg-violet-50/60 hover:bg-violet-50 focus:bg-white border border-violet-100 focus:border-violet-400 rounded-full outline-none focus:ring-4 focus:ring-violet-500/10 text-slate-800 placeholder:text-slate-400 transition-all"
          />
        </div>
      </div>

      {/* Right: Notification Bell + Campus Portal Profile Dropdown */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => { setNotifOpen((v) => !v); setProfileOpen(false); }}
            aria-label="Notifications"
            className="relative p-2.5 rounded-full text-slate-600 hover:bg-violet-50 hover:text-violet-700 transition-colors"
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {notifications.length > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-24px)] bg-white rounded-2xl shadow-xl border border-violet-100 overflow-hidden z-50 animate-fade-in">
              <div className="px-4 py-3 bg-violet-50/70 border-b border-violet-100 flex items-center justify-between">
                <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">Campus Updates</p>
                <span className="text-[11px] font-semibold text-violet-700 bg-violet-100 px-2 py-0.5 rounded-full">
                  {notifications.length} active
                </span>
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                {notifications.length === 0 ? (
                  <p className="px-4 py-6 text-xs text-slate-500 text-center">No upcoming event alerts right now.</p>
                ) : (
                  notifications.map((n, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        if (n.onClick) n.onClick();
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-violet-50/50 transition-colors"
                    >
                      <p className="text-xs font-semibold text-slate-800 line-clamp-1">{n.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{n.subtitle}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => { setProfileOpen((v) => !v); setNotifOpen(false); }}
            className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1 rounded-full hover:bg-violet-50 border border-transparent hover:border-violet-100 transition-all"
            aria-expanded={profileOpen}
          >
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 text-white text-xs font-bold flex items-center justify-center shadow-sm">
              NM
            </div>
            <div className="hidden sm:block text-left">
              <p className="text-xs font-semibold text-slate-800 leading-tight">NMIT Explorer</p>
              <p className="text-[10px] text-slate-400 leading-tight">Campus Portal</p>
            </div>
            <svg className="text-slate-400 hidden sm:block" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-52 bg-white rounded-2xl shadow-xl border border-violet-100 py-2 z-50 animate-fade-in">
              <div className="px-4 py-2 border-b border-slate-100">
                <p className="text-xs font-bold text-slate-900">NMIT Campus Portal</p>
                <p className="text-[11px] text-slate-500">Student & Faculty Access</p>
              </div>
              <button
                type="button"
                onClick={() => { setProfileOpen(false); onNavigate('home'); }}
                className="w-full text-left px-4 py-2 text-xs font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-700"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => { setProfileOpen(false); onNavigate('events'); }}
                className="w-full text-left px-4 py-2 text-xs font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-700"
              >
                All Events
              </button>
              <button
                type="button"
                onClick={() => { setProfileOpen(false); onNavigate('profile'); }}
                className="w-full text-left px-4 py-2 text-xs font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-700"
              >
                Profile
              </button>
              <button
                type="button"
                onClick={() => { setProfileOpen(false); onNavigate('settings'); }}
                className="w-full text-left px-4 py-2 text-xs font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-700"
              >
                Settings
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
