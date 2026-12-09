import React, { useState, useRef, useEffect } from 'react';
import {
  Info,
  Link2,
  ChevronDown,
  Mail,
  ShieldCheck,
  Scale,
  HeartHandshake,
  MessageSquare,
  ExternalLink,
  X,
  MapPin,
  Phone,
  CheckCircle2,
  Send,
} from 'lucide-react';
import NmitShieldLogo from './NmitShieldLogo';

const getUsersPortalUrl = () => {
  if (typeof window === 'undefined') return 'http://localhost:5174';
  const port = window.location.port === '5174' ? '5175' : '5174';
  return `${window.location.protocol}//${window.location.hostname}:${port}`;
};

const QUICK_LINKS = [
  {
    label: 'NMIT Official Website',
    href: 'https://www.nmit.ac.in/',
    external: true,
  },
  {
    label: 'Student Colloquium Portal',
    href: getUsersPortalUrl(),
    external: true,
  },
  {
    label: 'Campus Location (Google Maps)',
    href: 'https://maps.google.com/?q=Nitte+Meenakshi+Institute+of+Technology,+Yelahanka,+Bengaluru',
    external: true,
  },
  {
    label: 'Sign In to Admin Portal',
    action: 'focus-login',
  },
];

const MODAL_CONTENT = {
  about: {
    title: 'About NMIT Colloquium AI',
    subtitle: 'Nitte Meenakshi Institute of Technology (NMIT), Bengaluru',
    body: (
      <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
        <p>
          <strong className="text-[#1E1248]">NMIT Colloquium AI</strong> is an AI-enabled centralized
          campus event intelligence and management system built for{' '}
          <strong className="text-[#1E1248]">Nitte Meenakshi Institute of Technology</strong>.
        </p>
        <p>
          It helps faculty, department administrators, and students publish event circulars, extract
          structured colloquium schedules automatically, and explore campus talks through hybrid
          semantic search.
        </p>
        <div className="pt-2 flex flex-wrap gap-3">
          <a
            href="https://www.nmit.ac.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7138E8] hover:underline"
          >
            Visit Official NMIT Website
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    ),
  },
  contact: {
    title: 'Contact Us',
    subtitle: 'Institutional Administration & Technical Support',
    body: (
      <div className="space-y-3.5 text-sm text-slate-600">
        <div className="flex items-start gap-3 p-3 rounded-xl bg-[#F8F7FF] border border-purple-100">
          <MapPin className="w-4 h-4 text-[#7138E8] shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#1E1248] text-xs uppercase tracking-wider">Campus Address</p>
            <p className="text-xs mt-0.5 leading-relaxed">
              Nitte Meenakshi Institute of Technology, P.B. No. 6429, Yelahanka, Bengaluru – 560064,
              Karnataka, India.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3 p-3 rounded-xl bg-[#F8F7FF] border border-purple-100">
          <Mail className="w-4 h-4 text-[#7138E8] shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#1E1248] text-xs uppercase tracking-wider">Email Support</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-xs">
              <a href="mailto:admin@nmit.edu" className="text-[#7138E8] font-semibold hover:underline">
                admin@nmit.edu
              </a>
              <a href="mailto:info@nmit.ac.in" className="text-[#7138E8] font-semibold hover:underline">
                info@nmit.ac.in
              </a>
            </div>
          </div>
        </div>
        <div className="flex items-start gap-3 p-3 rounded-xl bg-[#F8F7FF] border border-purple-100">
          <Phone className="w-4 h-4 text-[#7138E8] shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#1E1248] text-xs uppercase tracking-wider">Official Portal</p>
            <a
              href="https://www.nmit.ac.in/contact-us/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-[#7138E8] font-semibold hover:underline mt-0.5"
            >
              nmit.ac.in/contact-us
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>
    ),
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'Institutional Data & Access Governance',
    body: (
      <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
        <p>
          NMIT Colloquium AI processes official institutional credentials strictly for role-based
          authentication (<code className="text-xs bg-purple-50 px-1.5 py-0.5 rounded text-[#321078]">super-admin</code>,{' '}
          <code className="text-xs bg-purple-50 px-1.5 py-0.5 rounded text-[#321078]">admin</code>, and{' '}
          <code className="text-xs bg-purple-50 px-1.5 py-0.5 rounded text-[#321078]">user</code>) and audit logging.
        </p>
        <p>
          Uploaded colloquium circulars and event records are indexed solely within campus-managed
          MongoDB and Qdrant collections. Administrative actions are logged for institutional
          accountability and are not shared with external third parties.
        </p>
      </div>
    ),
  },
  disclaimer: {
    title: 'Legal Disclaimer',
    subtitle: 'Event Notices & AI Extraction Accuracy',
    body: (
      <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
        <p>
          Event schedules, speaker profiles, and venue announcements displayed in NMIT Colloquium AI
          are compiled from official department circulars and notices.
        </p>
        <p>
          While automated extraction assists administrators in indexing notices quickly, department
          coordinators remain responsible for verifying final event timings, room allocations, and
          rescheduling notices before publication.
        </p>
      </div>
    ),
  },
  services: {
    title: 'NMIT Services',
    subtitle: 'Connected Campus & Academic Resources',
    body: (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        {[
          {
            name: 'NMIT Official Portal',
            desc: 'Academic calendar, circulars & institutional announcements',
            href: 'https://www.nmit.ac.in/',
          },
          {
            name: 'Colloquium Explorer',
            desc: 'Browse upcoming talks & register via campus portal',
            href: getUsersPortalUrl(),
          },
          {
            name: 'Department Notices',
            desc: 'Official academic events across CSE, AI & DS, ECE & more',
            href: 'https://www.nmit.ac.in/academics/',
          },
          {
            name: 'Campus Directory',
            desc: 'Institutional contact points & campus map',
            href: 'https://www.nmit.ac.in/contact-us/',
          },
        ].map((svc) => (
          <a
            key={svc.name}
            href={svc.href}
            target="_blank"
            rel="noopener noreferrer"
            className="p-3.5 rounded-xl bg-[#F8F7FF] hover:bg-purple-100/70 border border-purple-100 transition-colors flex flex-col justify-between gap-1.5"
          >
            <span className="font-bold text-[#1E1248] inline-flex items-center justify-between gap-1">
              {svc.name}
              <ExternalLink className="w-3.5 h-3.5 text-[#7138E8] shrink-0" />
            </span>
            <span className="text-slate-600 leading-relaxed">{svc.desc}</span>
          </a>
        ))}
      </div>
    ),
  },
};

export default function Footer({ onFocusLogin }) {
  const [quickLinksOpen, setQuickLinksOpen] = useState(false);
  const [activeModal, setActiveModal] = useState(null);
  const [formCategory, setFormCategory] = useState('General');
  const [formEmail, setFormEmail] = useState('');
  const [formMessage, setFormMessage] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState('');
  const quickLinksRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (quickLinksRef.current && !quickLinksRef.current.contains(e.target)) {
        setQuickLinksOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        setQuickLinksOpen(false);
        setActiveModal(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const openModal = (key) => {
    setQuickLinksOpen(false);
    setSubmittedNotice('');
    setFormMessage('');
    setFormCategory(key === 'grievances' ? 'Access / Credential Issue' : 'UI & Experience');
    setActiveModal(key);
  };

  const handleInteractiveSubmit = (e) => {
    e.preventDefault();
    if (!formMessage.trim()) return;
    const label = activeModal === 'grievances' ? 'Grievance ticket' : 'Feedback';
    setSubmittedNotice(
      `${label} recorded locally for review (${formCategory}). For urgent assistance, email admin@nmit.edu.`
    );
    setFormMessage('');
  };

  const modalInfo = activeModal ? MODAL_CONTENT[activeModal] : null;
  const isFormModal = activeModal === 'grievances' || activeModal === 'feedback';

  return (
    <>
      <footer className="w-full rounded-t-[18px] bg-gradient-to-r from-[#1D0952] via-[#270E6E] to-[#1F0A59] text-white shadow-[0_-10px_30px_-15px_rgba(26,8,71,0.5)] relative z-20">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-y-2.5 gap-x-3">
          {/* Left: NMIT Logo & Name */}
          <button
            type="button"
            onClick={() => openModal('about')}
            className="flex items-center gap-2.5 text-left hover:opacity-90 transition-opacity shrink-0 pr-3 lg:border-r lg:border-white/20"
          >
            <NmitShieldLogo className="w-7 h-7 shrink-0" />
            <div>
              <p className="text-xs font-extrabold leading-none tracking-tight">NMIT</p>
              <p className="text-[10px] text-purple-200/90 leading-tight mt-0.5">
                Nitte Meenakshi Institute
                <br className="hidden xl:inline" /> of Technology
              </p>
            </div>
          </button>

          {/* Center: Working Navigation Links */}
          <nav
            aria-label="Footer Navigation"
            className="flex flex-wrap items-center gap-x-1 gap-y-1 text-[11px] font-medium text-purple-100/95"
          >
            <button
              type="button"
              onClick={() => openModal('about')}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
            >
              <Info className="w-3.5 h-3.5 text-purple-200" />
              <span>About Us</span>
            </button>

            {/* Quick Links Dropdown */}
            <div className="relative" ref={quickLinksRef}>
              <button
                type="button"
                onClick={() => setQuickLinksOpen((v) => !v)}
                aria-expanded={quickLinksOpen}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
              >
                <Link2 className="w-3.5 h-3.5 text-purple-200" />
                <span>Quick Links</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform duration-150 ${
                    quickLinksOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {quickLinksOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-60 bg-white text-slate-800 rounded-2xl shadow-2xl border border-purple-100 p-1.5 z-50 animate-scale-in">
                  {QUICK_LINKS.map((item) =>
                    item.external ? (
                      <a
                        key={item.label}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setQuickLinksOpen(false)}
                        className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-[#F8F7FF] hover:text-[#321078] transition-colors"
                      >
                        <span>{item.label}</span>
                        <ExternalLink className="w-3.5 h-3.5 text-[#7138E8]" />
                      </a>
                    ) : (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          setQuickLinksOpen(false);
                          if (onFocusLogin) onFocusLogin();
                        }}
                        className="w-full text-left flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-[#F8F7FF] hover:text-[#321078] transition-colors"
                      >
                        <span>{item.label}</span>
                      </button>
                    )
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => openModal('contact')}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-purple-200" />
              <span>Contact Us</span>
            </button>

            <button
              type="button"
              onClick={() => openModal('privacy')}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-purple-200" />
              <span>Privacy Policy</span>
            </button>

            <button
              type="button"
              onClick={() => openModal('disclaimer')}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
            >
              <Scale className="w-3.5 h-3.5 text-purple-200" />
              <span>Legal Disclaimer</span>
            </button>

            <button
              type="button"
              onClick={() => openModal('grievances')}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
            >
              <HeartHandshake className="w-3.5 h-3.5 text-purple-200" />
              <span>Grievances</span>
            </button>

            <button
              type="button"
              onClick={() => openModal('feedback')}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5 text-purple-200" />
              <span>Feedback</span>
            </button>

            <span className="h-3.5 w-px bg-white/20 mx-1 hidden sm:inline-block" aria-hidden="true" />

            <button
              type="button"
              onClick={() => openModal('services')}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg hover:bg-white/10 hover:text-white transition-colors"
            >
              <span>NMIT Services</span>
            </button>
          </nav>

          {/* Right: Copyright */}
          <div className="text-[11px] text-purple-100/90 border-l border-white/20 pl-3 hidden md:block shrink-0">
            © 2026 All rights reserved | Built by{' '}
            <span className="font-semibold text-[#C4B5FD]">Team Karunadu</span>
          </div>
          <div className="text-[11px] text-purple-100/90 md:hidden w-full text-center pt-1.5 border-t border-white/15">
            © 2026 All rights reserved | Built by{' '}
            <span className="font-semibold text-[#C4B5FD]">Team Karunadu</span>
          </div>
        </div>
      </footer>

      {/* Working Footer Modal */}
      {activeModal && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="absolute inset-0 bg-[#17063E]/60 backdrop-blur-sm animate-fade-in"
            onClick={() => setActiveModal(null)}
          />
          <div className="relative bg-white rounded-2xl shadow-2xl border border-purple-100 w-full max-w-lg overflow-hidden animate-scale-in text-slate-800">
            <div className="h-1.5 bg-gradient-to-r from-[#321078] via-[#7138E8] to-[#A78BFA]" />
            <div className="p-6">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <h3 className="text-lg font-extrabold text-[#1E1248]">
                    {isFormModal
                      ? activeModal === 'grievances'
                        ? 'Submit a Grievance'
                        : 'Share Your Feedback'
                      : modalInfo?.title}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isFormModal
                      ? 'NMIT Colloquium AI Institutional Support'
                      : modalInfo?.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  aria-label="Close dialog"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {isFormModal ? (
                submittedNotice ? (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 space-y-2">
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Submitted</span>
                    </div>
                    <p className="text-xs leading-relaxed">{submittedNotice}</p>
                    <a
                      href={`mailto:admin@nmit.edu?subject=${encodeURIComponent(
                        `NMIT Colloquium AI ${activeModal === 'grievances' ? 'Grievance' : 'Feedback'}`
                      )}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#7138E8] hover:underline pt-1"
                    >
                      Open in Email Client (admin@nmit.edu)
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                ) : (
                  <form onSubmit={handleInteractiveSubmit} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        Category
                      </label>
                      <select
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value)}
                        className="w-full bg-[#F8F7FF] border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#7138E8]"
                      >
                        {activeModal === 'grievances' ? (
                          <>
                            <option>Access / Credential Issue</option>
                            <option>Incorrect Event Details</option>
                            <option>Technical / Portal Bug</option>
                          </>
                        ) : (
                          <>
                            <option>UI & Experience</option>
                            <option>AI Assistant Accuracy</option>
                            <option>Feature Suggestion</option>
                          </>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        Your Email (optional)
                      </label>
                      <input
                        type="email"
                        placeholder="example@nmit.edu"
                        value={formEmail}
                        onChange={(e) => setFormEmail(e.target.value)}
                        className="w-full bg-[#F8F7FF] border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#7138E8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        Details <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        required
                        rows={3}
                        placeholder={
                          activeModal === 'grievances'
                            ? 'Describe the issue you encountered...'
                            : 'Share your suggestions or comments...'
                        }
                        value={formMessage}
                        onChange={(e) => setFormMessage(e.target.value)}
                        className="w-full bg-[#F8F7FF] border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#7138E8] resize-none"
                      />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setActiveModal(null)}
                        className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#5B21B6] to-[#7138E8] text-white text-xs font-bold shadow-sm"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Submit
                      </button>
                    </div>
                  </form>
                )
              ) : (
                modalInfo?.body
              )}

              {!isFormModal && (
                <div className="mt-5 pt-4 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2 rounded-xl bg-[#321078] hover:bg-[#4E1BB8] text-white text-xs font-bold transition-colors"
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
