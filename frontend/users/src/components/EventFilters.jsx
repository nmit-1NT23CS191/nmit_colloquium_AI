import React from 'react';
import { EVENT_CATEGORIES } from '../utils/eventUtils';

const TABS = [
  {
    id: 'upcoming',
    label: 'Upcoming Events',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <rect width="18" height="18" x="3" y="4" rx="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
  },
  {
    id: 'current',
    label: 'Current Events',
    icon: <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />,
  },
  {
    id: 'past',
    label: 'Past Events',
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </svg>
    ),
  },
];

export default function EventFilters({
  statusFilter,
  onStatusChange,
  categoryFilter,
  onCategoryChange,
  counts = { upcoming: 0, current: 0, past: 0 },
  categories = EVENT_CATEGORIES,
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      {/* Three Selectable Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Event timing filters">
        {TABS.map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onStatusChange(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 ${
                active
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-md shadow-violet-600/25'
                  : 'bg-white text-slate-600 border border-violet-100 hover:border-violet-300 hover:text-violet-700 shadow-xs'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span
                className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full ${
                  active ? 'bg-white/20 text-white' : 'bg-violet-50 text-violet-700'
                }`}
              >
                {counts[tab.id] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Category Filter Dropdown */}
      <div className="flex items-center gap-2 shrink-0">
        <label htmlFor="category-filter" className="sr-only">
          Filter by category
        </label>
        <div className="relative">
          <select
            id="category-filter"
            value={categoryFilter}
            onChange={(e) => onCategoryChange(e.target.value)}
            className="appearance-none bg-white border border-violet-200/80 hover:border-violet-400 focus:border-violet-500 rounded-xl pl-3.5 pr-9 py-2 text-xs sm:text-sm font-semibold text-slate-700 shadow-xs outline-none focus:ring-4 focus:ring-violet-500/10 cursor-pointer transition-all"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <svg
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </div>
      </div>
    </div>
  );
}
