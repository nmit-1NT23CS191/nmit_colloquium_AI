import React, { useState, useRef } from 'react';
import axios from 'axios';
import BrandingPanel from '../components/login/BrandingPanel';
import LoginForm from '../components/login/LoginForm';
import Footer from '../components/login/Footer';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Login({ setAuth }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const emailInputRef = useRef(null);

  const validateEmail = (val) => {
    const trimmed = val.trim();
    if (!trimmed) return 'College Email ID is required.';
    if (!EMAIL_REGEX.test(trimmed)) return 'Please enter a valid college email address (e.g., name@nmit.edu).';
    return '';
  };

  const validatePassword = (val) => {
    if (!val) return 'Password is required.';
    return '';
  };

  const handleEmailChange = (val) => {
    setEmail(val);
    setError('');
    if (fieldErrors.email) {
      setFieldErrors((prev) => ({ ...prev, email: validateEmail(val) }));
    }
  };

  const handlePasswordChange = (val) => {
    setPassword(val);
    setError('');
    if (fieldErrors.password) {
      setFieldErrors((prev) => ({ ...prev, password: validatePassword(val) }));
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    const emailErr = validateEmail(email);
    const pwdErr = validatePassword(password);

    if (emailErr || pwdErr) {
      setFieldErrors({ email: emailErr, password: pwdErr });
      return;
    }

    setFieldErrors({ email: '', password: '' });
    setLoading(true);
    setError('');

    try {
      const normalizedEmail = email.trim();
      const res = await axios.post('http://localhost:8000/login', {
        email: normalizedEmail,
        password,
      });

      const role = res.data?.role;
      if (role === 'admin' || role === 'super-admin') {
        const authData = {
          role,
          user: res.data.user?.email || normalizedEmail,
          token: res.data.token,
          full_name:
            res.data.user?.full_name ||
            (role === 'super-admin' ? 'Super Administrator' : 'Colloquium Administrator'),
        };
        localStorage.setItem('nmit_admin_auth', JSON.stringify(authData));
        localStorage.setItem('user_role', role);
        setAuth(authData);
      } else if (role === 'user') {
        setError(
          'This account has Student/User access. Please use the Student Colloquium Portal (port 5174) or sign in with an Admin account.'
        );
      } else {
        setError('Access denied. Admin or Super-Admin privileges required.');
      }
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Invalid credentials. Please verify your email and password.'
      );
    } finally {
      setLoading(false);
    }
  };

  const focusLoginEmail = () => {
    emailInputRef.current?.focus();
    emailInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="min-h-screen flex flex-col justify-between relative overflow-x-hidden bg-gradient-to-br from-[#F2ECFF] via-[#EAE2FF] to-[#DFD4FF]">
      {/* Crisp Diagonal Light Lavender & White Gradient Ribbons */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute -top-24 -left-32 w-[78vw] h-[26vh] -rotate-[26deg] opacity-70"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,255,255,0.65) 0%, rgba(237,233,254,0.35) 55%, rgba(255,255,255,0) 100%)',
          }}
        />
        <div
          className="absolute -top-8 left-[32%] w-[62vw] h-[3px] -rotate-[26deg] bg-white/75"
        />
        <div
          className="absolute top-[18%] -right-24 w-[70vw] h-[34vh] -rotate-[26deg] opacity-60"
          style={{
            background:
              'linear-gradient(90deg, rgba(196,181,253,0.18) 0%, rgba(255,255,255,0.58) 55%, rgba(167,139,250,0.22) 100%)',
          }}
        />
        <div
          className="absolute bottom-[18%] -left-16 w-[55vw] h-[22vh] -rotate-[26deg] opacity-45"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,255,255,0.55) 0%, rgba(221,214,254,0.2) 100%)',
          }}
        />
      </div>

      {/* Main Centered Two-Column Login Container */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
        <div className="w-full max-w-[1040px] rounded-[20px] overflow-hidden bg-white shadow-[0_28px_70px_-18px_rgba(50,16,120,0.28)] border border-white/80 flex flex-col lg:flex-row animate-slide-up">
          {/* Left Branding & Campus Image Section (60%) */}
          <section aria-label="NMIT Colloquium AI Overview" className="w-full lg:w-[60%]">
            <BrandingPanel />
          </section>

          {/* Right White Login Panel (40%) */}
          <section aria-label="Sign In Form" className="w-full lg:w-[40%]">
            <LoginForm
              email={email}
              password={password}
              onEmailChange={handleEmailChange}
              onPasswordChange={handlePasswordChange}
              onEmailBlur={() =>
                setFieldErrors((prev) => ({ ...prev, email: validateEmail(email) }))
              }
              onPasswordBlur={() =>
                setFieldErrors((prev) => ({ ...prev, password: validatePassword(password) }))
              }
              fieldErrors={fieldErrors}
              error={error}
              loading={loading}
              onSubmit={handleLogin}
              emailInputRef={emailInputRef}
            />
          </section>
        </div>
      </main>

      {/* Dark Purple Footer */}
      <Footer onFocusLogin={focusLoginEmail} />
    </div>
  );
}
