import React, { useEffect, useMemo, useState, useCallback } from 'react';
import axios from 'axios';
import {
  CalendarDays,
  FileText,
  Users,
  Clock,
  ArrowRight,
  BarChart3,
  Sparkles,
  MapPin,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import campusBanner from '../assets/campus-banner.jpg';
import {
  parseEventDate,
  isUpcomingEvent,
  isThisWeekEvent,
} from '../utils/dateUtils';
import Skeleton from '../components/Skeleton';

const PERIOD_OPTIONS = [
  { id: '6m', label: 'Last 6 Months' },
  { id: '12m', label: 'Last 12 Months' },
  { id: 'year', label: 'This Year' },
];

function KpiCard({ label, value, sub, icon, iconBg, accentPath, loading }) {
  const Icon = icon;
  return (
    <div className="card card-hover p-5 sm:p-6 flex flex-col justify-between gap-4 relative overflow-hidden">
      <div className="flex items-start justify-between gap-3">
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${iconBg}`}>
          <Icon className="w-6 h-6" />
        </div>
        <svg
          className="w-20 h-9 opacity-60 shrink-0"
          viewBox="0 0 80 36"
          fill="none"
          aria-hidden="true"
        >
          <path
            d={accentPath}
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            className="text-[#7138E8]"
          />
        </svg>
      </div>
      <div>
        {loading ? (
          <Skeleton className="h-8 w-16 mb-1.5" />
        ) : (
          <p className="text-3xl font-extrabold text-text-main tracking-tight leading-none">
            {value}
          </p>
        )}
        <p className="text-sm font-semibold text-text-main mt-1.5">{label}</p>
        <p className="text-xs text-muted mt-0.5 truncate">{sub}</p>
      </div>
    </div>
  );
}

function EventAnalyticsChart({ series, loading }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (loading) {
    return (
      <div className="h-56 flex items-center justify-center">
        <div className="w-full space-y-3">
          <Skeleton className="h-40 w-full" type="rect" />
          <div className="flex justify-between gap-4">
            {[...Array(6)].map((_, i) => (
              <Skeleton key={i} className="h-3 flex-1" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const maxVal = Math.max(...series.map((s) => Math.max(s.total, s.upcoming)), 4);
  const yMax = Math.ceil(maxVal / 2) * 2;
  const width = 580;
  const height = 210;
  const pad = { top: 18, right: 18, bottom: 28, left: 32 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const getCoords = (key) =>
    series.map((pt, i) => {
      const x =
        series.length <= 1
          ? pad.left + plotW / 2
          : pad.left + (i / (series.length - 1)) * plotW;
      const y = pad.top + plotH - (pt[key] / (yMax || 1)) * plotH;
      return { x, y, ...pt };
    });

  const buildSmoothPath = (pts) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = (p0.x + p1.x) / 2;
      d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
    }
    return d;
  };

  const totalPts = getCoords('total');
  const upcomingPts = getCoords('upcoming');
  const totalPath = buildSmoothPath(totalPts);
  const upcomingPath = buildSmoothPath(upcomingPts);

  const areaPath =
    totalPts.length > 0
      ? `${totalPath} L ${totalPts[totalPts.length - 1].x} ${pad.top + plotH} L ${totalPts[0].x} ${pad.top + plotH} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(yMax * r));

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-56 overflow-visible select-none"
        role="img"
        aria-label="Event analytics chart showing total and upcoming events over time"
      >
        <defs>
          <linearGradient id="totalAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7138E8" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#7138E8" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal grid lines & Y labels */}
        {yTicks.map((tick, idx) => {
          const y = pad.top + plotH - (tick / (yMax || 1)) * plotH;
          return (
            <g key={idx}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke="currentColor"
                strokeDasharray="3 4"
                className="text-border-main opacity-80"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="text-[11px] fill-current text-muted font-medium"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Area under total */}
        {areaPath && <path d={areaPath} fill="url(#totalAreaGrad)" />}

        {/* Upcoming line */}
        {upcomingPath && (
          <path
            d={upcomingPath}
            fill="none"
            stroke="#A78BFA"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        )}

        {/* Total line */}
        {totalPath && (
          <path
            d={totalPath}
            fill="none"
            stroke="#7138E8"
            strokeWidth="3"
            strokeLinecap="round"
          />
        )}

        {/* Hover guide + data points */}
        {totalPts.map((pt, i) => {
          const uPt = upcomingPts[i];
          const isHovered = hoveredIdx === i;
          return (
            <g key={pt.key}>
              {isHovered && (
                <line
                  x1={pt.x}
                  y1={pad.top}
                  x2={pt.x}
                  y2={pad.top + plotH}
                  stroke="#7138E8"
                  strokeOpacity="0.3"
                  strokeWidth="1.5"
                />
              )}
              <circle
                cx={uPt.x}
                cy={uPt.y}
                r={isHovered ? 5 : 3.5}
                fill="#FFFFFF"
                stroke="#A78BFA"
                strokeWidth="2.2"
                className="transition-all duration-150"
              />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isHovered ? 5.5 : 4}
                fill="#FFFFFF"
                stroke="#7138E8"
                strokeWidth="2.5"
                className="transition-all duration-150"
              />
              <text
                x={pt.x}
                y={height - 6}
                textAnchor="middle"
                className={`text-[11px] fill-current font-semibold ${
                  isHovered ? 'text-[#7138E8]' : 'text-muted'
                }`}
              >
                {pt.label}
              </text>
              {/* Invisible hit zone */}
              <rect
                x={pt.x - plotW / (series.length * 2 || 2)}
                y={pad.top}
                width={plotW / (series.length || 1)}
                height={plotH + 22}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          );
        })}
      </svg>

      {hoveredIdx !== null && series[hoveredIdx] && (
        <div className="mt-2 inline-flex items-center gap-4 px-3.5 py-1.5 rounded-xl bg-main border border-main text-xs font-medium animate-fade-in">
          <span className="font-bold text-text-main">{series[hoveredIdx].fullLabel}</span>
          <span className="text-[#7138E8] font-semibold">
            Total: {series[hoveredIdx].total}
          </span>
          <span className="text-violet-500 font-semibold">
            Upcoming: {series[hoveredIdx].upcoming}
          </span>
        </div>
      )}
    </div>
  );
}

export default function Dashboard({ setPage }) {
  const [events, setEvents] = useState([]);
  const [documentsCount, setDocumentsCount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState('6m');

  const fetchDashboardData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [eventsRes, analyticsRes, docsRes] = await Promise.all([
        axios.get('http://localhost:8000/events/'),
        axios.get('http://localhost:8000/analytics/').catch(() => ({ data: null })),
        axios.get('http://localhost:8000/documents/').catch(() => ({ data: [] })),
      ]);

      setEvents(Array.isArray(eventsRes.data) ? eventsRes.data : []);

      const totalDocs =
        analyticsRes?.data?.total_documents ??
        (Array.isArray(docsRes.data) ? docsRes.data.length : 0);
      setDocumentsCount(totalDocs);
    } catch (err) {
      console.error('Dashboard load error:', err);
      setError('Could not load dashboard metrics from the backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const upcomingEvents = useMemo(() => {
    return events
      .filter((e) => isUpcomingEvent(e.date))
      .sort((a, b) => {
        const da = parseEventDate(a.date) || new Date(0);
        const db = parseEventDate(b.date) || new Date(0);
        return da - db;
      });
  }, [events]);

  const distinctSpeakers = useMemo(() => {
    return new Set(
      events
        .map((e) => String(e.speaker || '').trim())
        .filter((s) => s && !s.toLowerCase().includes('not found'))
    ).size;
  }, [events]);

  const chartSeries = useMemo(() => {
    const now = new Date();
    const months = [];

    if (period === 'year') {
      for (let m = 0; m < 12; m++) {
        months.push(new Date(now.getFullYear(), m, 1));
      }
    } else {
      const count = period === '12m' ? 12 : 6;
      for (let i = count - 1; i >= 0; i--) {
        months.push(new Date(now.getFullYear(), now.getMonth() - i, 1));
      }
    }

    return months.map((mDate) => {
      const m = mDate.getMonth();
      const y = mDate.getFullYear();
      const matching = events.filter((ev) => {
        const d = parseEventDate(ev.date);
        return d && d.getMonth() === m && d.getFullYear() === y;
      });
      const upcomingInMonth = matching.filter((ev) => isUpcomingEvent(ev.date)).length;
      return {
        key: `${y}-${m}`,
        label: mDate.toLocaleString('en-US', { month: 'short' }),
        fullLabel: mDate.toLocaleString('en-US', { month: 'long', year: 'numeric' }),
        total: matching.length,
        upcoming: upcomingInMonth,
      };
    });
  }, [events, period]);

  const kpis = [
    {
      label: 'Total Events',
      value: events.length,
      sub: 'Indexed across all departments',
      icon: CalendarDays,
      iconBg: 'bg-purple-100 text-[#7138E8] dark:bg-purple-900/40 dark:text-purple-300',
      accentPath: 'M2 28 C 18 28, 22 14, 38 18 C 52 22, 60 8, 78 6',
    },
    {
      label: 'Total Documents',
      value: documentsCount ?? 0,
      sub: 'Uploaded notices & circulars',
      icon: FileText,
      iconBg: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300',
      accentPath: 'M2 24 C 20 26, 30 12, 46 16 C 60 20, 66 10, 78 8',
    },
    {
      label: 'Total Speakers',
      value: distinctSpeakers,
      sub: 'Distinct experts & guests',
      icon: Users,
      iconBg: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300',
      accentPath: 'M2 26 C 18 20, 28 24, 44 14 C 58 6, 68 12, 78 7',
    },
    {
      label: 'Upcoming Events',
      value: upcomingEvents.length,
      sub: 'Scheduled ahead',
      icon: Clock,
      iconBg: 'bg-violet-100 text-violet-600 dark:bg-violet-900/40 dark:text-violet-300',
      accentPath: 'M2 30 C 16 24, 28 18, 44 20 C 58 22, 66 10, 78 5',
    },
  ];

  return (
    <div className="space-y-6 animate-slide-up">
      {/* Welcome Banner */}
      <section className="relative rounded-[18px] overflow-hidden bg-gradient-to-r from-[#321078] via-[#5422B8] to-[#7138E8] text-white shadow-xl shadow-[#321078]/15">
        <div className="grid grid-cols-1 md:grid-cols-12 items-center">
          <div className="md:col-span-7 p-6 sm:p-8 lg:px-10 lg:py-8 relative z-10">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-white/15 text-purple-100 border border-white/20 mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              NMIT Colloquium Admin
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
              Welcome Back, Admin! 👋
            </h1>
            <p className="text-sm sm:text-base text-purple-100/90 mt-2 max-w-xl">
              Manage NMIT Colloquium AI events, documents and campus knowledge.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setPage('events')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#321078] hover:bg-purple-50 font-bold text-sm shadow-lg shadow-black/15 active:scale-[0.98] transition-all"
              >
                <span>Go to Events</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPage('upload')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white border border-white/20 font-semibold text-sm transition-all"
              >
                Upload Document
              </button>
            </div>
          </div>

          <div className="md:col-span-5 h-40 sm:h-48 md:h-full relative overflow-hidden">
            <img
              src={campusBanner}
              alt="NMIT Campus Academic Building"
              className="w-full h-full object-cover object-center"
            />
            <div className="hidden md:block absolute inset-y-0 left-0 w-28 bg-gradient-to-r from-[#6731DC] via-[#6731DC]/70 to-transparent" />
            <div className="md:hidden absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-[#6731DC] to-transparent" />
          </div>
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div className="card p-4 border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-red-700 dark:text-red-300">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p className="text-sm font-medium">{error}</p>
          </div>
          <button
            type="button"
            onClick={fetchDashboardData}
            className="btn-secondary text-xs py-2 px-3 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Statistics Cards */}
      <section aria-label="Key Statistics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {kpis.map((kpi) => (
          <KpiCard key={kpi.label} {...kpi} loading={loading} />
        ))}
      </section>

      {/* Event Analytics + Scheduled Colloquiums */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Event Analytics Chart */}
        <div className="lg:col-span-7 card p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-[#7138E8] dark:text-purple-300 flex items-center justify-center">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-text-main">Event Analytics</h2>
                <p className="text-xs text-muted">Total vs. upcoming colloquiums</p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="hidden sm:flex items-center gap-3 text-xs text-muted font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#7138E8]" />
                  Total Events
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-violet-400" />
                  Upcoming
                </span>
              </div>

              <select
                aria-label="Select analytics time period"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                className="form-input !w-auto !py-1.5 !px-3 text-xs font-semibold cursor-pointer"
              >
                {PERIOD_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <EventAnalyticsChart series={chartSeries} loading={loading} />
        </div>

        {/* Scheduled Colloquiums */}
        <div className="lg:col-span-5 card p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-[#7138E8] dark:text-purple-300 flex items-center justify-center">
                <CalendarDays className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-text-main">Scheduled Colloquiums</h2>
                <p className="text-xs text-muted">Upcoming campus sessions</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPage('events')}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#7138E8] hover:text-[#321078] dark:text-purple-300 dark:hover:text-white transition-colors"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="space-y-3 flex-1">
              {[1, 2, 3].map((i) => (
                <div key={i} className="p-3.5 rounded-2xl border border-main flex items-center gap-3">
                  <Skeleton className="w-11 h-11 shrink-0" type="rect" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
              ))}
            </div>
          ) : upcomingEvents.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
              <div className="w-12 h-12 rounded-2xl bg-main border border-main flex items-center justify-center text-muted mb-3">
                <CalendarDays className="w-6 h-6 opacity-60" />
              </div>
              <p className="text-sm font-bold text-text-main">No Upcoming Colloquiums</p>
              <p className="text-xs text-muted mt-1 max-w-xs">
                Upload a notice or circular to schedule upcoming campus events.
              </p>
            </div>
          ) : (
            <div className="space-y-3 flex-1">
              {upcomingEvents.slice(0, 4).map((ev) => {
                const thisWeek = isThisWeekEvent(ev.date);
                return (
                  <div
                    key={ev.id || `${ev.topic}-${ev.date}`}
                    className="p-3.5 rounded-2xl bg-main/60 hover:bg-main border border-main transition-all flex items-start justify-between gap-3 group"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#321078] to-[#7138E8] text-white flex items-center justify-center shrink-0 text-xs font-extrabold shadow-sm">
                        {(ev.department || 'NM').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-text-main truncate group-hover:text-[#7138E8] transition-colors">
                          {ev.topic}
                        </p>
                        <p className="text-xs text-muted mt-0.5 truncate">
                          {ev.date} · {ev.time || 'Time TBA'}
                        </p>
                        <div className="flex items-center gap-1.5 text-[11px] text-muted mt-1 truncate">
                          <MapPin className="w-3 h-3 shrink-0 text-[#7138E8]" />
                          <span className="truncate">{ev.venue || 'Venue TBA'}</span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`badge shrink-0 ${
                        thisWeek
                          ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                          : 'badge-green'
                      }`}
                    >
                      {thisWeek ? 'This Week' : 'Upcoming'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
