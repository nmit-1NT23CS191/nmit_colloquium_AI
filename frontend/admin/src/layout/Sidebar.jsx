import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard,
  UploadCloud,
  CalendarDays,
  BarChart3,
  FolderOpen,
  History,
  Users,
  LogOut,
  X,
} from 'lucide-react';
import campusBanner from '../assets/campus-banner.jpg';
import sparqLogo from '../assets/sparq-logo.jpg';

const NAV = [
  { id: 'dashboard', labelKey: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'upload', labelKey: 'upload_document', label: 'Upload Document', icon: UploadCloud },
  { id: 'events', labelKey: 'events', label: 'Events', icon: CalendarDays },
  { id: 'analytics', labelKey: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'files', labelKey: 'file_manager', label: 'File Manager', icon: FolderOpen },
  { id: 'logs', labelKey: 'activity_logs', label: 'Activity Logs', icon: History },
];

const USER_MANAGEMENT_ITEM = {
  id: 'users',
  labelKey: 'user_management',
  label: 'User Management',
  isSuper: true,
  icon: Users,
};

export default function Sidebar({ setPage, currentPage, onLogout, isOpen, onClose, auth }) {
  const { t } = useTranslation();
  const isSuperAdmin =
    auth?.role === 'super-admin' || localStorage.getItem('user_role') === 'super-admin';
  const navItems = isSuperAdmin ? [...NAV, USER_MANAGEMENT_ITEM] : NAV;

  const handleNavClick = (id) => {
    setPage(id);
    if (onClose) onClose();
  };

  return (
    <aside
      aria-label="Admin Navigation Sidebar"
      className={`fixed lg:static inset-y-0 left-0 z-50 w-64 shrink-0 flex flex-col justify-between
        text-white shadow-2xl lg:shadow-xl
        bg-gradient-to-b from-[#321078] via-[#260B60] to-[#17063E]
        transition-transform duration-300 ease-out
        ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
    >
      {/* Top Brand + Nav */}
      <div className="flex flex-col flex-1 min-h-0">
        <div className="flex items-center justify-between px-5 pt-6 pb-5 border-b border-white/10">
          <button
            type="button"
            onClick={() => handleNavClick('dashboard')}
            className="flex items-center gap-3 text-left group"
          >
            <div className="w-11 h-11 rounded-full overflow-hidden bg-white shadow-lg ring-2 ring-amber-300/40 shrink-0 group-hover:scale-105 transition-transform">
              <img
                src={sparqLogo}
                alt="NMIT SparQ AI Logo"
                className="w-full h-full object-cover scale-[1.14]"
              />
            </div>
            <div>
              <p className="text-sm font-extrabold text-white leading-tight tracking-tight">
                {t('nmit_colloquium')}
              </p>
              <span className="inline-block mt-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15 text-purple-100 border border-white/15">
                {isSuperAdmin ? 'Super Admin' : 'Admin Panel'}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="lg:hidden p-1.5 rounded-xl text-purple-200 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3.5 py-5 space-y-1 overflow-y-auto custom-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`nav-item w-full text-left flex items-center justify-between ${
                  isActive ? 'nav-item-active' : ''
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 transition-transform duration-200 ${
                      isActive ? 'text-white scale-105' : 'text-purple-200/80'
                    }`}
                  />
                  <span className="truncate">{t(item.labelKey) || item.label}</span>
                </span>
                {item.isSuper && (
                  <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-md bg-white/15 text-purple-100 border border-white/20 shrink-0">
                    Super
                  </span>
                )}
              </button>
            );
          })}

          {/* Logout inside primary nav flow + anchored cleanly */}
          <div className="pt-3 mt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                if (onClose) onClose();
                onLogout();
              }}
              className="nav-item w-full text-left text-rose-200 hover:bg-rose-500/20 hover:text-white"
            >
              <LogOut className="w-[18px] h-[18px] shrink-0 text-rose-300" />
              <span>{t('logout')}</span>
            </button>
          </div>
        </nav>
      </div>

      {/* Bottom NMIT Campus Card */}
      <div className="p-4 pt-2 border-t border-white/10 shrink-0">
        <div className="rounded-2xl overflow-hidden bg-white/10 border border-white/15 backdrop-blur-sm">
          <div className="h-24 w-full overflow-hidden relative">
            <img
              src={campusBanner}
              alt="NMIT Bengaluru Campus"
              loading="lazy"
              className="w-full h-full object-cover opacity-90"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#17063E] via-[#17063E]/25 to-transparent" />
          </div>
          <div className="px-3 py-2.5 text-center">
            <p className="text-xs font-bold text-white tracking-wide">NMIT Bengaluru</p>
            <p className="text-[11px] text-purple-200/80 mt-0.5">Learn • Innovate • Excel</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
