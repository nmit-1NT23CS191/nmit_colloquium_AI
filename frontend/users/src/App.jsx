import React, { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import EventFilters from './components/EventFilters';
import EventCard, { EventCardSkeleton } from './components/EventCard';
import EventDetailsModal from './components/EventDetailsModal';
import Chat from './components/Chat';
import campusBanner from './assets/campus-banner.jpg';
import {
  CAMPUS_TIMEZONE,
  EVENT_CATEGORIES,
  classifyEventTiming,
  formatDateBadge,
  getCampusNowIST,
  inferEventCategory,
} from './utils/eventUtils';

const API_BASE = 'http://localhost:8000';

export default function App() {
  const [activeRoute, setActiveRoute] = useState('home');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Events & Documents from existing backend
  const [events, setEvents] = useState([]);
  const [docsByEventId, setDocsByEventId] = useState({});
  const [eventsLoading, setEventsLoading] = useState(true);
  const [eventsError, setEventsError] = useState('');

  // Filtering state (Default: Upcoming Events)
  const [statusFilter, setStatusFilter] = useState('upcoming');
  const [categoryFilter, setCategoryFilter] = useState('All Categories');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedEvent, setSelectedEvent] = useState(null);

  // Settings state
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [emailAlerts, setEmailAlerts] = useState(true);

  const fetchEventsAndDocs = useCallback(async () => {
    setEventsLoading(true);
    setEventsError('');
    try {
      const [evRes, docRes] = await Promise.all([
        axios.get(`${API_BASE}/events/`),
        axios.get(`${API_BASE}/documents/`).catch(() => ({ data: [] })),
      ]);

      const rawEvents = Array.isArray(evRes.data) ? evRes.data : [];
      // Deduplicate events with identical topic + date (keep newest id)
      const dedupMap = new Map();
      rawEvents.forEach((ev) => {
        const key = `${String(ev.topic || '').trim().toLowerCase()}__${String(ev.date || '').trim()}`;
        const existing = dedupMap.get(key);
        if (!existing || (ev.id || 0) > (existing.id || 0)) {
          dedupMap.set(key, ev);
        }
      });
      setEvents(Array.from(dedupMap.values()));

      const docMap = {};
      if (Array.isArray(docRes.data)) {
        docRes.data.forEach((d) => {
          if (d.event_id != null && (d.is_current !== false || !docMap[d.event_id])) {
            docMap[d.event_id] = d.filename;
          }
        });
      }
      setDocsByEventId(docMap);
    } catch (err) {
      console.error('Failed to load events:', err);
      setEventsError('Unable to load campus events from the server. Please verify the backend is running.');
    } finally {
      setEventsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEventsAndDocs();
  }, [fetchEventsAndDocs]);

  // Compute campus IST timestamp for event timing classification
  const [tickMinute, setTickMinute] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTickMinute((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, []);
  const nowIST = useMemo(() => {
    void tickMinute;
    return getCampusNowIST();
  }, [tickMinute]);

  const enrichedEvents = useMemo(() => {
    return events.map((ev) => ({
      ...ev,
      _timing: classifyEventTiming(ev, nowIST),
      _category: inferEventCategory(ev),
    }));
  }, [events, nowIST]);

  const timingCounts = useMemo(() => {
    const counts = { upcoming: 0, current: 0, past: 0 };
    enrichedEvents.forEach((ev) => {
      if (counts[ev._timing] !== undefined) counts[ev._timing] += 1;
    });
    return counts;
  }, [enrichedEvents]);

  const availableCategories = useMemo(() => {
    const present = new Set(enrichedEvents.map((e) => e._category));
    return EVENT_CATEGORIES.filter(
      (c) =>
        c === 'All Categories' ||
        present.has(c) ||
        ['Technical', 'Workshop', 'Seminar', 'Hackathon', 'Cultural', 'Other'].includes(c)
    );
  }, [enrichedEvents]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedEvents.filter((ev) => {
      if (ev._timing !== statusFilter) return false;
      if (categoryFilter !== 'All Categories' && ev._category !== categoryFilter) return false;
      if (q) {
        const haystack = [
          ev.topic,
          ev.abstract,
          ev._category,
          ev.venue,
          ev.speaker,
          ev.department,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedEvents, statusFilter, categoryFilter, searchQuery]);

  const notifications = useMemo(() => {
    return enrichedEvents
      .filter((ev) => ev._timing === 'current' || ev._timing === 'upcoming')
      .slice(0, 5)
      .map((ev) => ({
        title: ev.topic,
        subtitle: `${ev._timing === 'current' ? 'Live Now' : formatDateBadge(ev.date).full} · ${ev.venue || 'NMIT Campus'}`,
        onClick: () => setSelectedEvent(ev),
      }));
  }, [enrichedEvents]);

  const handleSearchFromHeader = (val) => {
    setSearchQuery(val);
    if (val.trim() && activeRoute !== 'home' && activeRoute !== 'events') {
      setActiveRoute('home');
    }
  };

  const sectionHeading =
    statusFilter === 'upcoming'
      ? 'Upcoming Events'
      : statusFilter === 'current'
      ? 'Current Events'
      : 'Past Events';

  return (
    <div className="min-h-screen flex bg-[#f6f4ff] text-slate-900">
      {/* Left Sidebar Navigation */}
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={setActiveRoute}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <Header
          searchQuery={searchQuery}
          onSearchChange={handleSearchFromHeader}
          notifications={emailAlerts ? notifications : []}
          onOpenMenu={() => setSidebarOpen(true)}
          onNavigate={setActiveRoute}
        />

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 space-y-6 max-w-7xl w-full mx-auto pb-24">
          {/* ── HOME & EVENTS VIEWS ── */}
          {(activeRoute === 'home' || activeRoute === 'events') && (
            <>
              {/* Welcome Banner (shown on Home view) */}
              {activeRoute === 'home' && (
                <section className="relative rounded-3xl overflow-hidden bg-gradient-to-r from-[#ece6ff] via-[#e2d8ff] to-[#f4f1ff] border border-violet-200/70 shadow-sm">
                  <div className="grid grid-cols-1 md:grid-cols-12 items-center">
                    <div className="md:col-span-7 p-6 sm:p-8 lg:px-10 lg:py-9 relative z-10">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-white/80 text-violet-700 border border-violet-200 mb-3">
                        <span className="w-1.5 h-1.5 rounded-full bg-violet-600" />
                        NMIT Campus Portal
                      </span>
                      <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-slate-900 leading-tight">
                        Welcome to <span className="text-violet-700">NMIT Colloquium AI</span>
                      </h1>
                      <p className="text-sm sm:text-base text-slate-600 font-medium mt-2 max-w-xl">
                        Discover, Register and Explore Campus Events
                      </p>
                    </div>

                    <div className="md:col-span-5 h-40 sm:h-48 md:h-full relative overflow-hidden">
                      <img
                        src={campusBanner}
                        alt="NMIT Campus Academic Building"
                        className="w-full h-full object-cover object-center"
                      />
                      <div className="hidden md:block absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[#e6ddff] to-transparent" />
                      <div className="md:hidden absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-[#e6ddff] to-transparent" />
                    </div>
                  </div>
                </section>
              )}

              {activeRoute === 'events' && (
                <div>
                  <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">All Campus Events</h1>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Browse colloquiums, workshops, and seminars across NMIT departments ({CAMPUS_TIMEZONE})
                  </p>
                </div>
              )}

              {/* Event Filtering Section */}
              <EventFilters
                statusFilter={statusFilter}
                onStatusChange={setStatusFilter}
                categoryFilter={categoryFilter}
                onCategoryChange={setCategoryFilter}
                counts={timingCounts}
                categories={availableCategories}
              />

              {/* Section Header Row */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <rect width="18" height="18" x="3" y="4" rx="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-900">{sectionHeading}</h2>
                  <span className="text-xs font-semibold text-slate-400">
                    ({filteredEvents.length})
                  </span>
                </div>

                {activeRoute === 'home' ? (
                  <button
                    type="button"
                    onClick={() => setActiveRoute('events')}
                    className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-violet-700 hover:text-violet-900 transition-colors"
                  >
                    <span>View All</span>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                  </button>
                ) : (
                  (categoryFilter !== 'All Categories' || searchQuery) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryFilter('All Categories');
                        setSearchQuery('');
                      }}
                      className="text-xs font-semibold text-violet-700 hover:underline"
                    >
                      Clear Filters
                    </button>
                  )
                )}
              </div>

              {/* Error State */}
              {eventsError && (
                <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-rose-800">Failed to load events</p>
                    <p className="text-xs text-rose-700 mt-0.5">{eventsError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={fetchEventsAndDocs}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Event Cards Grid: 1 col mobile, 2 cols tablet, 3 cols desktop */}
              {eventsLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                  {[1, 2, 3].map((k) => (
                    <EventCardSkeleton key={k} />
                  ))}
                </div>
              ) : filteredEvents.length === 0 ? (
                <div className="bg-white rounded-3xl border border-violet-100 p-10 text-center shadow-xs">
                  <div className="w-12 h-12 rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center mx-auto mb-3">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect width="18" height="18" x="3" y="4" rx="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">No {sectionHeading} Found</h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-md mx-auto">
                    {searchQuery || categoryFilter !== 'All Categories'
                      ? 'No events match your current search or category selection. Try clearing your filters or switching tabs.'
                      : `There are currently no events classified under ${sectionHeading.toLowerCase()}.`}
                  </p>
                  {(searchQuery || categoryFilter !== 'All Categories') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCategoryFilter('All Categories');
                      }}
                      className="btn-primary mt-4 text-xs"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                  {filteredEvents.map((ev) => (
                    <EventCard
                      key={ev.id || `${ev.topic}_${ev.date}`}
                      event={ev}
                      timing={ev._timing}
                      onSelect={setSelectedEvent}
                    />
                  ))}
                </div>
              )}
            </>
          )}

          {/* ── PROFILE VIEW ── */}
          {activeRoute === 'profile' && (
            <section className="max-w-2xl space-y-5 animate-slide-up">
              <h1 className="text-2xl font-extrabold text-slate-900">Campus Portal Info</h1>
              <div className="bg-white rounded-3xl border border-violet-100 p-6 sm:p-8 shadow-sm space-y-6">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white text-xl font-extrabold flex items-center justify-center shadow-md">
                    NM
                  </div>
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">NMIT Colloquium Explorer</h2>
                    <p className="text-sm text-slate-500">Nitte Meenakshi Institute of Technology, Bengaluru</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                  <div className="p-4 rounded-2xl bg-violet-50/70">
                    <p className="text-xs font-semibold text-slate-500">Upcoming Talks</p>
                    <p className="text-2xl font-extrabold text-violet-700 mt-1">{timingCounts.upcoming}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-violet-50/70">
                    <p className="text-xs font-semibold text-slate-500">Total Indexed Events</p>
                    <p className="text-2xl font-extrabold text-slate-900 mt-1">{enrichedEvents.length}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-violet-50/70">
                    <p className="text-xs font-semibold text-slate-500">Campus Timezone</p>
                    <p className="text-sm font-bold text-slate-900 mt-2">{CAMPUS_TIMEZONE}</p>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ── SETTINGS VIEW ── */}
          {activeRoute === 'settings' && (
            <section className="max-w-2xl space-y-5 animate-slide-up">
              <h1 className="text-2xl font-extrabold text-slate-900">Portal Settings</h1>
              <div className="bg-white rounded-3xl border border-violet-100 p-6 sm:p-8 shadow-sm divide-y divide-slate-100">
                <div className="pb-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900">Campus Timezone</p>
                    <p className="text-xs text-slate-500 mt-0.5">All event start & end schedules use {CAMPUS_TIMEZONE} (IST).</p>
                  </div>
                  <span className="text-xs font-bold px-3 py-1.5 rounded-xl bg-violet-50 text-violet-700 border border-violet-200">
                    {CAMPUS_TIMEZONE}
                  </span>
                </div>

                <div className="py-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900">AI Assistant Voice Support</p>
                    <p className="text-xs text-slate-500 mt-0.5">Enable Web Speech recognition and read-aloud inside NMIT Assistant.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVoiceEnabled((v) => !v)}
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 ${voiceEnabled ? 'bg-violet-600' : 'bg-slate-300'}`}
                    aria-pressed={voiceEnabled}
                  >
                    <span className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${voiceEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                  </button>
                </div>

                <div className="pt-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900">Upcoming Event Alerts</p>
                    <p className="text-xs text-slate-500 mt-0.5">Show live & upcoming campus notices in the header notification bell.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEmailAlerts((v) => !v)}
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 ${emailAlerts ? 'bg-violet-600' : 'bg-slate-300'}`}
                    aria-pressed={emailAlerts}
                  >
                    <span className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${emailAlerts ? 'translate-x-5' : 'translate-x-0'}`} />
                  </button>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Event Details Modal */}
      {selectedEvent && (
        <EventDetailsModal
          event={selectedEvent}
          timing={selectedEvent._timing || classifyEventTiming(selectedEvent, nowIST)}
          documentFilename={docsByEventId[selectedEvent.id]}
          onClose={() => setSelectedEvent(null)}
        />
      )}

      {/* Existing AI Chatbot Reused as Persistent Floating / Compact / Full-Screen Widget */}
      <Chat voiceEnabled={voiceEnabled} />
    </div>
  );
}
