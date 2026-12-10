// ========================================================================
// Header Component - Madrasaqu Modern TailAdmin Design
// Top navigation bar: Quick Search, Notifications, Theme Toggler, and User Profile
// ========================================================================

import React, { useEffect, useState } from 'react';
import {
  School,
  Search,
  Bell,
  Sun,
  Moon,
  Menu,
  Monitor,
  Smartphone,
  Laptop,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { useTheme } from '../../context/ThemeContext.js';
import { api } from '../../api/client.js';
import { BranchSelector } from './BranchSelector.js';
import { UserMenu } from './UserMenu.js';
import { Badge } from '../common/Badge.js';

interface HeaderProps {
  onToggleMobileMenu?: () => void;
  compact?: boolean;
  workspaceMode: 'automatic' | 'desktop' | 'mobile';
  onWorkspaceModeChange: (mode: 'automatic' | 'desktop' | 'mobile') => void;
}

export const Header: React.FC<HeaderProps> = ({ onToggleMobileMenu, compact = false, workspaceMode, onWorkspaceModeChange }) => {
  const { userContext, isDemoMode } = useAuth();
  const { openTab } = useWorkspace();
  const [unreadCount, setUnreadCount] = useState<number>(0);

  // Theme state from ThemeContext
  const { isDark, toggleTheme } = useTheme();

  // Unread inbox notifications
  useEffect(() => {
    const checkUnread = async () => {
      try {
        const res = await api.get<any[]>('/communication/inbox/me', { readStatus: 'UNREAD' });
        if (Array.isArray(res)) {
          setUnreadCount(res.length);
        }
      } catch (err) {
        // quiet fallback
      }
    };
    checkUnread();
  }, []);

  return (
    <header className={`${compact ? 'min-h-[104px] py-2 grid grid-cols-[minmax(0,1fr)_auto] gap-y-1' : 'h-16 flex items-center justify-between'} mt-3 mx-3 lg:ml-3 lg:mr-4 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 shadow-[0_4px_20px_rgb(15,45,98,0.04)] dark:shadow-[0_4px_20px_rgb(0,0,0,0.35)] px-3 sm:px-4 md:px-6 gap-x-2 sm:gap-x-4 shrink-0 z-30 transition-colors`}>
      {compact && (
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 h-11">
          <img src="/images/icon-madrasaqu.svg" alt="" className="w-8 h-8 rounded-lg object-contain" />
          <div className="min-w-0 leading-tight">
            <span className="block whitespace-nowrap font-bold text-sm max-[359px]:text-xs text-[#0F2D62] dark:text-white">Madrasa<span className="text-[#2563EB]">qu</span></span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[145px]">
              {userContext?.is_super_admin && !isDemoMode ? 'Platform Madrasaqu' : userContext?.school_name || 'Platform Madrasaqu'}
            </span>
          </div>
        </div>
      )}
      {/* Left: Mobile Hamburger & Logo + Quick Search Bar ala _ui_ref */}
      <div className={`flex items-center gap-2 sm:gap-3 flex-1 min-w-0 ${compact ? 'col-span-2 row-start-2 max-w-none' : 'max-w-md'}`}>
        {/* Mobile Hamburger Toggle Button */}
        <button
          type="button"
          onClick={onToggleMobileMenu}
          className={`${compact ? 'flex' : 'hidden'} items-center justify-center min-w-11 min-h-11 -ml-1 rounded-xl text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 focus-visible:outline-blue-600 transition-colors shrink-0`}
          aria-label="Buka navigasi menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Mobile Brand Logo */}
        <div className="hidden items-center gap-1.5 shrink-0">
          <img
            src="/images/icon-madrasaqu.svg"
            alt="Madrasaqu"
            className="w-7 h-7 rounded-lg object-contain shadow-2xs"
          />
          <span className="font-bold text-sm text-[#0F2D62] dark:text-white hidden sm:inline">
            Madrasa<span className="text-[#2563EB]">qu</span>
          </span>
        </div>

        <button type="button" onClick={() => window.dispatchEvent(new Event('madrasaqu_open_palette'))} aria-label="Buka pencarian global dan perintah" aria-keyshortcuts="Meta+K Control+K" className="w-full min-w-0 flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-300 text-xs text-left focus-visible:outline-blue-600">
          <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate flex-1">Cari modul, tindakan, siswa...</span>
          <kbd className="hidden sm:inline">⌘K</kbd>
        </button>
        {compact && <UserMenu compact />}
      </div>

      {/* Right: Tenant/Branch Badge (Desktop), Notification, Dark Mode Toggle, Profile Dropdown */}
      <div className={`flex items-center gap-1.5 sm:gap-2.5 md:gap-3 shrink-0 ${compact ? 'col-start-2 row-start-1' : ''}`}>
        <div className="relative flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 focus-within:outline focus-within:outline-2 focus-within:outline-blue-600" title={`Mode tampilan: ${workspaceMode === 'automatic' ? 'Otomatis' : workspaceMode === 'desktop' ? 'Desktop' : 'Mobile'}`}>
          {workspaceMode === 'automatic' ? <Monitor className="w-4 h-4" aria-hidden="true" /> : workspaceMode === 'desktop' ? <Laptop className="w-4 h-4" aria-hidden="true" /> : <Smartphone className="w-4 h-4" aria-hidden="true" />}
          <ChevronDown className="w-3 h-3 ml-0.5" aria-hidden="true" />
          <select aria-label="Mode tampilan workspace" value={workspaceMode} onChange={event => onWorkspaceModeChange(event.target.value as HeaderProps['workspaceMode'])} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer">
          <option value="automatic">Otomatis</option>
          <option value="desktop">Desktop</option>
          <option value="mobile">Mobile</option>
          </select>
        </div>
        {/* Active School / Branch Pill (Desktop only) */}
        <div className="hidden xl:flex items-center gap-2">
          <div className="flex items-center gap-2 px-2 py-1.5 text-slate-700 dark:text-slate-200">
            <School className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <div className="text-left">
              <span className="font-semibold text-xs text-slate-800 dark:text-slate-200 leading-tight block truncate max-w-[160px]">
                {userContext?.school_name || 'Madrasaqu Core'}
              </span>
            </div>
            {userContext?.school_code && (
              <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500" aria-label={`Kode lembaga ${userContext.school_code}`}>
                {userContext.school_code}
              </span>
            )}
          </div>
        </div>

        {/* Branch Selector (Desktop only) */}
        <div className="hidden xl:flex items-center">
          <BranchSelector />
        </div>

        {/* Vertical Divider (Desktop only) */}
        <div className="hidden xl:block h-6 w-px bg-slate-200 dark:bg-slate-800" />

        {/* Clean Theme Toggle Button */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Alihkan tema gelap/terang"
          className="relative w-11 h-11 lg:w-9 lg:h-9 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-all shadow-theme-xs hover:shadow-theme-sm"
          title={isDark ? 'Mode Terang' : 'Mode Gelap'}
        >
          {isDark ? (
            <Sun className="w-4 h-4 text-amber-400" />
          ) : (
            <Moon className="w-4 h-4 text-slate-600" />
          )}
        </button>

        {/* Notification Bell */}
        <button
          type="button"
          onClick={() => openTab('communication_inbox', 'Pesan & Kotak Masuk', 'Inbox')}
          aria-label="Kotak masuk notifikasi"
          className="relative w-11 h-11 lg:w-9 lg:h-9 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 flex items-center justify-center transition-all shadow-theme-xs hover:shadow-theme-sm"
          title="Kotak Masuk Notifikasi"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-600" />
            </span>
          )}
        </button>

        {/* User Profile Dropdown Menu */}
        {!compact && <UserMenu />}
      </div>
    </header>
  );
};
