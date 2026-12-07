import React from 'react';
import {
  formatDateBadge,
  formatEventTime,
  getCategoryVisual,
  inferEventCategory,
} from '../utils/eventUtils';

export function EventCardSkeleton() {
  return (
    <div className="bg-white rounded-2xl border border-violet-100/80 shadow-sm overflow-hidden animate-pulse">
      <div className="h-36 bg-violet-100/70" />
      <div className="p-5 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-xl bg-violet-100 shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-4 bg-slate-200 rounded w-4/5" />
            <div className="h-3 bg-slate-100 rounded w-3/5" />
          </div>
        </div>
        <div className="h-3 bg-slate-100 rounded w-full" />
        <div className="h-3 bg-slate-100 rounded w-2/3" />
        <div className="pt-2 flex justify-end">
          <div className="h-8 bg-slate-100 rounded-xl w-28" />
        </div>
      </div>
    </div>
  );
}

export default function EventCard({
  event,
  timing,
  onSelect,
}) {
  const category = inferEventCategory(event);
  const visual = getCategoryVisual(category);
  const dateBadge = formatDateBadge(event.date);
  const timeText = formatEventTime(event.time);
  const rawStatus = String(event.status || '').toLowerCase();
  const isCancelled = rawStatus === 'cancelled' || rawStatus === 'canceled';
  const isPostponed = rawStatus === 'postponed';

  const statusBadge = (() => {
    if (isCancelled) return { label: 'Cancelled', cls: 'bg-rose-100 text-rose-700' };
    if (isPostponed) return { label: 'Postponed', cls: 'bg-amber-100 text-amber-800' };
    if (timing === 'current') return { label: 'Happening Now', cls: 'bg-emerald-100 text-emerald-700' };
    if (timing === 'past') return { label: 'Completed', cls: 'bg-slate-100 text-slate-600' };
    return { label: 'Upcoming', cls: 'bg-violet-100 text-violet-700' };
  })();

  return (
    <article
      onClick={() => onSelect(event)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(event);
        }
      }}
      className="group bg-white rounded-2xl border border-violet-100/90 shadow-sm hover:shadow-xl hover:shadow-violet-900/10 hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex flex-col cursor-pointer focus:outline-none focus:ring-4 focus:ring-violet-500/20"
    >
      {/* Cover Visual Banner */}
      <div className={`relative h-36 bg-gradient-to-br ${visual.gradient} p-4 flex flex-col justify-between overflow-hidden`}>
        <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/10 blur-xl group-hover:scale-125 transition-transform duration-500" />
        <div className="absolute right-4 bottom-3 opacity-15 text-white pointer-events-none select-none font-black text-3xl tracking-tighter">
          {visual.tag}
        </div>

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${visual.badge}`}>
            {category}
          </span>
          <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${statusBadge.cls}`}>
            {statusBadge.label}
          </span>
        </div>

        <div className="relative z-10">
          <p className={`text-[11px] font-bold uppercase tracking-widest ${visual.accentText} line-clamp-1`}>
            {event.department || 'NMIT Colloquium'}
          </p>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          {/* Date Pill + Title */}
          <div className="flex items-start gap-3">
            <div className="w-12 shrink-0 rounded-xl bg-violet-50 border border-violet-100 py-1.5 text-center">
              <p className="text-[10px] font-extrabold text-violet-600 uppercase tracking-wider leading-none">
                {dateBadge.monthShort}
              </p>
              <p className="text-lg font-extrabold text-slate-900 leading-tight mt-0.5">
                {dateBadge.day}
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm sm:text-[15px] font-bold text-slate-900 leading-snug line-clamp-2 group-hover:text-violet-700 transition-colors">
                {event.topic || 'Untitled Colloquium'}
              </h3>
              {event.speaker && (
                <p className="text-xs text-slate-500 font-medium mt-0.5 truncate">
                  By {event.speaker}
                </p>
              )}
            </div>
          </div>

          {/* Venue & Time */}
          <div className="space-y-1.5 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <svg className="text-violet-500 shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span className="truncate">{event.venue || 'Venue TBA'}</span>
            </div>
            <div className="flex items-center gap-2">
              <svg className="text-violet-500 shrink-0" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <span className="truncate">{dateBadge.full} · {timeText}</span>
            </div>
          </div>

          {/* Short Description */}
          <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
            {event.abstract && event.abstract !== 'No abstract available'
              ? event.abstract
              : 'Join NMIT faculty and students for this academic colloquium session.'}
          </p>
        </div>

        {/* Footer Action */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            {isCancelled
              ? 'Event Cancelled'
              : timing === 'current'
              ? 'Live Session'
              : timing === 'past'
              ? 'Event Ended'
              : 'Scheduled'}
          </span>

          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 border border-violet-200 group-hover:bg-violet-50 px-3.5 py-1.5 rounded-xl transition-colors">
            Learn More
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </span>
        </div>
      </div>
    </article>
  );
}
