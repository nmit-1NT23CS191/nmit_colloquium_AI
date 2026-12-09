import React from 'react';
import { LogIn, ShieldCheck, AlertCircle } from 'lucide-react';
import EmailInput from './EmailInput';
import PasswordInput from './PasswordInput';

export default function LoginForm({
  email,
  password,
  onEmailChange,
  onPasswordChange,
  onEmailBlur,
  onPasswordBlur,
  fieldErrors,
  error,
  loading,
  onSubmit,
  emailInputRef,
}) {
  return (
    <div className="bg-white p-7 sm:p-10 lg:px-10 lg:py-11 flex flex-col justify-center h-full">
      {/* Header */}
      <div>
        <h2 className="text-2xl sm:text-[26px] font-extrabold text-[#1D1148] tracking-tight leading-tight">
          Sign In
        </h2>
        <p className="text-[13px] text-slate-500 mt-1">Use your official university credentials</p>
        <div className="mt-3 w-8 h-[3px] rounded-full bg-gradient-to-r from-[#7138E8] to-[#9E77FF]" />
      </div>

      {/* Form */}
      <form onSubmit={onSubmit} noValidate className="mt-7 space-y-5">
        <EmailInput
          value={email}
          onChange={onEmailChange}
          onBlur={onEmailBlur}
          error={fieldErrors.email}
          inputRef={emailInputRef}
        />

        <PasswordInput
          value={password}
          onChange={onPasswordChange}
          onBlur={onPasswordBlur}
          error={fieldErrors.password}
        />

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3 bg-red-50 border border-red-200 rounded-xl animate-fade-in"
          >
            <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
            <p className="text-xs text-red-700 font-medium leading-relaxed">{error}</p>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 px-5 rounded-xl font-bold text-sm text-white
            bg-gradient-to-r from-[#5B21B6] via-[#7138E8] to-[#8B5CF6]
            hover:from-[#4C1D95] hover:via-[#632AD8] hover:to-[#7C3AED]
            shadow-[0_10px_24px_-6px_rgba(113,56,232,0.55)]
            hover:shadow-[0_14px_28px_-6px_rgba(113,56,232,0.65)]
            active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed
            transition-all duration-150 flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <span className="w-4 h-4 border-2 border-white/35 border-t-white rounded-full animate-spin" />
              <span>Verifying Credentials...</span>
            </>
          ) : (
            <>
              <LogIn className="w-4 h-4" />
              <span>Login</span>
            </>
          )}
        </button>
      </form>

      {/* Divider */}
      <div className="my-6 flex items-center gap-3">
        <div className="h-px flex-1 bg-slate-200" />
        <span className="text-xs font-semibold text-slate-400 lowercase">or</span>
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      {/* Role Determination Notice */}
      <div className="flex items-start gap-2.5 text-slate-500 px-1">
        <div className="w-5 h-5 rounded-full bg-[#7138E8]/12 flex items-center justify-center shrink-0 mt-0.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#7138E8] fill-[#7138E8]/15" />
        </div>
        <p className="text-xs leading-relaxed">
          Access level is determined automatically based on institution&apos;s role.
        </p>
      </div>
    </div>
  );
}
