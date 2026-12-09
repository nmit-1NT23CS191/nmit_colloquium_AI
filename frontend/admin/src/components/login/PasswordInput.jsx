import React, { useState } from 'react';
import { Lock, Eye, EyeOff } from 'lucide-react';

export default function PasswordInput({ value, onChange, onBlur, error }) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div>
      <label
        htmlFor="login-password"
        className="flex items-center gap-2 text-xs font-bold text-[#1E1645] tracking-wide mb-2"
      >
        <Lock className="w-3.5 h-3.5 text-[#321078]" />
        <span>Password</span>
      </label>
      <div className="relative">
        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id="login-password"
          type={showPassword ? 'text' : 'password'}
          required
          autoComplete="current-password"
          placeholder="Enter your password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'login-password-error' : undefined}
          className={`w-full bg-white border rounded-xl pl-10 pr-11 py-3 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition-all ${
            error
              ? 'border-red-400 focus:border-red-500 focus:ring-4 focus:ring-red-500/10'
              : 'border-slate-200 focus:border-[#7138E8] focus:ring-4 focus:ring-[#7138E8]/12'
          }`}
        />
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          title={showPassword ? 'Hide password' : 'Show password'}
          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#7138E8] transition-colors rounded-lg"
        >
          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {error && (
        <p id="login-password-error" className="text-[11px] font-medium text-red-600 mt-1.5">
          {error}
        </p>
      )}
    </div>
  );
}
