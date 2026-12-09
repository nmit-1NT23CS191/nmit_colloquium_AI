import React from 'react';
import { GraduationCap, Mail } from 'lucide-react';

export default function EmailInput({ value, onChange, onBlur, error, inputRef }) {
  return (
    <div>
      <label
        htmlFor="college-email"
        className="flex items-center gap-2 text-xs font-bold text-[#1E1645] tracking-wide mb-2"
      >
        <GraduationCap className="w-4 h-4 text-[#321078]" />
        <span>College Email ID</span>
      </label>
      <div className="relative">
        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          ref={inputRef}
          id="college-email"
          type="email"
          required
          autoComplete="email"
          placeholder="example@nmit.edu"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'college-email-error' : undefined}
          className={`w-full bg-white border rounded-xl pl-10 pr-4 py-3 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition-all ${
            error
              ? 'border-red-400 focus:border-red-500 focus:ring-4 focus:ring-red-500/10'
              : 'border-slate-200 focus:border-[#7138E8] focus:ring-4 focus:ring-[#7138E8]/12'
          }`}
        />
      </div>
      {error && (
        <p id="college-email-error" className="text-[11px] font-medium text-red-600 mt-1.5">
          {error}
        </p>
      )}
    </div>
  );
}
