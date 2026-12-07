import React, { useState } from 'react';
import axios from 'axios';
import heroImage from '../assets/nitte-logo.jpg';

function HeroImageBadge({ size = 'sm', className = '' }) {
  const badgeSize = size === 'lg' ? 'w-16 h-16' : size === 'xl' ? 'w-40 h-40' : 'w-10 h-10';

  return (
    <div className={`${badgeSize} rounded-2xl bg-white border border-blue-100 shadow-[0_12px_28px_-14px_rgba(15,23,42,0.2)] overflow-hidden p-1.5 ${className}`}>
      <img src={heroImage} alt="NMIT hero image" className="w-full h-full object-contain" />
    </div>
  );
}

export default function Login({ setAuth }) {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd]   = useState(false);
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [activePreset, setActivePreset] = useState(null);

  const fillCredentials = (type) => {
    setActivePreset(type);
    setError('');
    if (type === 'super-admin') {
      setEmail('superadmin@nmit.edu');
      setPassword('superadmin123');
    } else if (type === 'admin') {
      setEmail('admin@nmit.edu');
      setPassword('admin123');
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await axios.post('http://localhost:8000/login', { email, password });
      if (res.data.role === 'admin' || res.data.role === 'super-admin') {
        const authData = {
          role: res.data.role,
          user: res.data.user?.email || email,
          token: res.data.token,
          full_name: res.data.user?.full_name || (res.data.role === 'super-admin' ? 'Super Administrator' : 'Colloquium Administrator')
        };
        localStorage.setItem('nmit_admin_auth', JSON.stringify(authData));
        localStorage.setItem('user_role', res.data.role);
        setAuth(authData);
      } else {
        setError('Access denied. Admin or Super-Admin privileges required.');
      }
    } catch (err) {
      setError(err.response?.data?.detail || 'Invalid credentials. Please verify your email and password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex font-sans overflow-hidden bg-white">

      {/* ── Left branding panel ── */}
      <div className="hidden lg:flex w-1/2 relative flex-col justify-between p-10 overflow-hidden bg-[#243385]">
        <div className="absolute top-[-14%] right-[-10%] w-72 h-72 bg-white/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-[-12%] left-[-10%] w-64 h-64 bg-black/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute inset-0 opacity-[0.10] pointer-events-none bg-[linear-gradient(rgba(255,255,255,0.10)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.10)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(circle_at_center,black,transparent_84%)]" />

        {/* Hero header */}
        <div className="relative z-10 flex items-center gap-3">
          <HeroImageBadge />
          <div>
            <p className="text-white font-extrabold text-base leading-none">NMIT Colloquium</p>
            <p className="text-white/80 text-xs font-medium mt-0.5">Academic Event Intelligence Platform</p>
          </div>
        </div>

        {/* Hero illustration area */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-5 lg:px-8">
          <div className="mb-7 w-full flex flex-col items-center">
            <HeroImageBadge size="xl" className="hero-logo-image mb-5" />
            <h2 className="text-4xl xl:text-5xl text-white leading-tight tracking-tight max-w-2xl drop-shadow-sm text-center">
              <span className="block font-medium uppercase text-2xl mt-1">NITTE MEENAKSHI INSTITUTE OF TECHNOLOGY</span>
              <span className="block font-semibold uppercase mt-1">COLLOQUIUM AI</span>
            </h2>
          </div>
          <p className="text-white/90 text-sm leading-relaxed mt-2 max-w-md text-center">
           <b> Wonder What's Happening? Just Ask!</b>
            <br />
            Discover events, get instant answers through voice or text, and stay connected to everything happening around you.
          </p>
        </div>

        {/* Bottom indicators */}
        <div className="relative z-10 flex items-center justify-between text-xs text-white/70 border-t border-white/10 pt-4">
          <span>Role-Based Access Control Active</span>
          <span>FastAPI + MongoDB + Qdrant</span>
        </div>
      </div>

      {/* ── Right login form ── */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-5 sm:p-8 bg-white">
        <div className="w-full max-w-[420px] rounded-[1.75rem] bg-white border border-slate-100 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.12)] p-6 sm:p-8">

          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-2 mb-6">
            <HeroImageBadge />
            <div>
              <p className="font-bold text-slate-800 uppercase leading-none">NITTE NMIT</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Colloquium Management</p>
            </div>
          </div>

          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Sign In</h1>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            Log in with your Super-Admin or Administrator credentials.
          </p>

          {/* Quick Demo Credentials Toggle */}
          <div className="mb-6 p-2 bg-slate-50 rounded-2xl border border-slate-100">
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2 mb-1.5">
              Quick Select Role:
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => fillCredentials('super-admin')}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all text-left ${
                  activePreset === 'super-admin'
                    ? 'bg-purple-600 text-white shadow-sm shadow-purple-500/30'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${activePreset === 'super-admin' ? 'bg-white' : 'bg-purple-500'}`} />
                <div>
                  <p className="leading-tight">Super Admin</p>
                  <p className={`text-[10px] font-normal ${activePreset === 'super-admin' ? 'text-purple-100' : 'text-slate-400'}`}>Full Control</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => fillCredentials('admin')}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all text-left ${
                  activePreset === 'admin'
                    ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/30'
                    : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${activePreset === 'admin' ? 'bg-white' : 'bg-indigo-500'}`} />
                <div>
                  <p className="leading-tight">Dept Admin</p>
                  <p className={`text-[10px] font-normal ${activePreset === 'admin' ? 'text-indigo-100' : 'text-slate-400'}`}>Upload & Manage Events</p>
                </div>
              </button>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            {/* Email / User ID */}
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1.5">
                Login ID / Email Address
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect width="20" height="16" x="2" y="4" rx="2"/>
                    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>
                  </svg>
                </span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="superadmin@nmit.edu or admin@nmit.edu"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 transition-all font-medium"
                  value={email}
                  onChange={e => {
                    setEmail(e.target.value);
                    setActivePreset(null);
                  }}
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-xs font-bold text-slate-600 uppercase tracking-wider">
                  Password
                </label>
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>
                  </svg>
                </span>
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  placeholder="••••••••"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-10 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10 transition-all font-mono"
                  value={password}
                  onChange={e => {
                    setPassword(e.target.value);
                    setActivePreset(null);
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(!showPwd)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    {showPwd
                      ? <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></>
                      : <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>}
                  </svg>
                </button>
              </div>
            </div>

            {/* Error banner */}
            {error && (
              <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-xl animate-fade-in">
                <div className="w-1.5 h-1.5 bg-red-500 rounded-full shrink-0" />
                <p className="text-xs text-red-600 font-medium">{error}</p>
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold rounded-xl shadow-md shadow-indigo-500/20 transition-all flex items-center justify-center gap-2 text-sm mt-2"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Verifying Credentials...
                </>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center">
            <p className="text-xs text-slate-400">
              Only the <strong className="text-purple-600 font-bold">Super Admin</strong> has rights to create and manage accounts.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}