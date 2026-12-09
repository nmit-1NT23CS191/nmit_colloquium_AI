import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import {
  CalendarDays,
  CalendarRange,
  Clock,
  Mic,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { parseEventDate, isUpcomingEvent } from '../utils/dateUtils';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const PALETTE = ['#7138E8', '#321078', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899'];

export default function Analytics() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await axios.get('http://localhost:8000/events/');
      setEvents(Array.isArray(r.data) ? r.data : []);
    } catch (err) {
      console.error(err);
      setError('Failed to load analytics data from the backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const monthlyCounts = MONTHS.map((_, mi) =>
    events.filter((e) => {
      const d = parseEventDate(e.date);
      return d && d.getMonth() === mi && d.getFullYear() === now.getFullYear();
    }).length
  );
  const maxMonth = Math.max(...monthlyCounts, 1);

  const deptMap = {};
  events.forEach((e) => {
    const d = e.department || 'Other';
    deptMap[d] = (deptMap[d] || 0) + 1;
  });
  const depts = Object.entries(deptMap).sort((a, b) => b[1] - a[1]);
  const total = events.length || 1;

  const speakerMap = {};
  events.forEach((e) => {
    if (e.speaker && !e.speaker.toLowerCase().includes('not found')) {
      speakerMap[e.speaker] = (speakerMap[e.speaker] || 0) + 1;
    }
  });
  const topSpeakers = Object.entries(speakerMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const upcomingEvents = events.filter((e) => isUpcomingEvent(e.date, now));

  const kpis = [
    {
      label: 'Total Events',
      value: events.length,
      icon: CalendarDays,
      color: 'bg-purple-100 text-[#7138E8] dark:bg-purple-900/40 dark:text-purple-300',
    },
    {
      label: 'Events This Month',
      value: monthlyCounts[now.getMonth()],
      icon: CalendarRange,
      color: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300',
    },
    {
      label: 'Upcoming Events',
      value: upcomingEvents.length,
      icon: Clock,
      color: 'bg-sky-100 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300',
    },
    {
      label: 'Total Speakers',
      value: Object.keys(speakerMap).length,
      icon: Mic,
      color: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300',
    },
  ];

  const upcoming = [...upcomingEvents]
    .sort((a, b) => {
      const da = parseEventDate(a.date) || new Date(0);
      const db = parseEventDate(b.date) || new Date(0);
      return da - db;
    })
    .slice(0, 4);

  return (
    <div className="space-y-6 animate-slide-up">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-text-main tracking-tight">Analytics</h1>
          <p className="text-sm text-muted mt-1">
            Event telemetry and department distribution for {now.getFullYear()}
          </p>
        </div>
        <button type="button" onClick={fetchEvents} className="btn-secondary text-xs py-2 px-3.5 self-start sm:self-auto">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="card p-4 border-red-200 bg-red-50/70 dark:bg-red-950/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-300 text-sm font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={fetchEvents} className="btn-secondary text-xs py-1.5 px-3">
            Retry
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="card card-hover p-5 flex items-center gap-4">
              <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${k.color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted font-medium truncate">{k.label}</p>
                <p className="text-2xl font-extrabold text-text-main tracking-tight">
                  {loading ? '—' : k.value}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Bar Chart */}
        <div className="lg:col-span-3 card p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-bold text-text-main">Events Per Month</h2>
              <p className="text-xs text-muted mt-0.5">{now.getFullYear()} yearly overview</p>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded bg-[#7138E8]" />
              <span className="text-xs text-muted font-medium">Events</span>
            </div>
          </div>
          <div className="flex items-end gap-2 h-44 pt-4">
            {monthlyCounts.map((count, i) => (
              <div key={MONTHS[i]} className="flex-1 flex flex-col items-center gap-1.5 group h-full">
                <div className="w-full relative flex-1 flex items-end">
                  <div
                    className="w-full bg-gradient-to-t from-[#321078] to-[#7138E8] rounded-t-lg group-hover:from-[#4E1BB8] group-hover:to-[#8B5CF6] transition-all duration-200 relative"
                    style={{
                      height: `${(count / maxMonth) * 100}%`,
                      minHeight: count > 0 ? '6px' : '0',
                    }}
                    title={`${MONTHS[i]}: ${count} events`}
                  >
                    {count > 0 && (
                      <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-bold text-[#7138E8] dark:text-purple-300 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                        {count}
                      </span>
                    )}
                  </div>
                </div>
                <span className="text-[10px] text-muted font-medium leading-none">{MONTHS[i]}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Dept Split */}
        <div className="lg:col-span-2 card p-6">
          <h2 className="text-base font-bold text-text-main mb-1">Department Split</h2>
          <p className="text-xs text-muted mb-5">Distribution by department</p>
          {loading ? (
            <div className="flex items-center justify-center h-32">
              <div className="w-8 h-8 border-2 border-purple-200 border-t-[#7138E8] rounded-full animate-spin-slow" />
            </div>
          ) : depts.length === 0 ? (
            <p className="text-sm text-muted text-center py-10">No data yet</p>
          ) : (
            <div className="space-y-3">
              {depts.slice(0, 6).map(([d, c], i) => (
                <div key={d} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-text-main truncate max-w-[70%]">{d}</span>
                    <span className="text-muted font-semibold">{Math.round((c / total) * 100)}%</span>
                  </div>
                  <div className="h-2 bg-main rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${(c / total) * 100}%`,
                        backgroundColor: PALETTE[i % PALETTE.length],
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Top Speakers */}
        <div className="card p-6">
          <h2 className="text-base font-bold text-text-main mb-4">Top Speakers</h2>
          {topSpeakers.length === 0 ? (
            <p className="text-sm text-muted text-center py-8">No speaker data yet</p>
          ) : (
            <div className="space-y-3.5">
              {topSpeakers.map(([name, count], i) => (
                <div key={name} className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-purple-100 dark:bg-purple-900/40 text-[#7138E8] dark:text-purple-300 flex items-center justify-center text-xs font-bold shrink-0">
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-center mb-1">
                      <p className="text-sm font-medium text-text-main truncate">{name}</p>
                      <p className="text-xs text-muted ml-2 shrink-0">
                        {count} event{count > 1 ? 's' : ''}
                      </p>
                    </div>
                    <div className="h-1.5 bg-main rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#7138E8] rounded-full"
                        style={{ width: `${(count / (topSpeakers[0]?.[1] || 1)) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Timeline */}
        <div className="card p-6">
          <h2 className="text-base font-bold text-text-main mb-4">Upcoming Timeline</h2>
          {upcoming.length === 0 ? (
            <p className="text-sm text-muted text-center py-8">No upcoming events</p>
          ) : (
            <div className="relative pl-6 space-y-5 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-px before:bg-border-main">
              {upcoming.map((e, i) => (
                <div key={e.id || i} className="relative">
                  <div className="absolute -left-6 top-1 w-4 h-4 rounded-full bg-card border-2 border-[#7138E8] flex items-center justify-center">
                    <div className="w-1.5 h-1.5 bg-[#7138E8] rounded-full" />
                  </div>
                  <p className="text-[11px] text-[#7138E8] dark:text-purple-300 font-semibold mb-0.5">
                    {e.date}
                  </p>
                  <p className="text-sm font-semibold text-text-main leading-snug">{e.topic}</p>
                  <p className="text-xs text-muted mt-0.5">
                    {e.speaker || 'TBA'} • {e.venue || 'TBA'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
