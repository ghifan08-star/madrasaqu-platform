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
  const { userContext } = useAuth();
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
    <header className="h-16 mt-3 mx-3 lg:ml-3 lg:mr-4 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 shadow-[0_4px_20px_rgb(15,45,98,0.04)] dark:shadow-[0_4px_20px_rgb(0,0,0,0.35)] px-3 sm:px-4 md:px-6 flex items-center justify-between gap-2 sm:gap-4 shrink-0 z-30 transition-colors">
      {/* Left: Mobile Hamburger & Logo + Quick Search Bar ala _ui_ref */}
      <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 max-w-md">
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
        <div className={`${compact ? 'flex' : 'hidden'} items-center gap-1.5 shrink-0`}>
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
      </div>

      {/* Right: Tenant/Branch Badge (Desktop), Notification, Dark Mode Toggle, Profile Dropdown */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 md:gap-3 shrink-0">
        <select aria-label="Mode tampilan workspace" value={workspaceMode} onChange={event => onWorkspaceModeChange(event.target.value as HeaderProps['workspaceMode'])} className="min-h-11 max-w-28 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs text-slate-700 dark:text-slate-100 focus-visible:outline-blue-600">
          <option value="automatic">Otomatis</option>
          <option value="desktop">Desktop</option>
          <option value="mobile">Mobile</option>
        </select>
        {/* Active School / Branch Pill (Desktop only) */}
        <div className="hidden xl:flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
            <School className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <div className="text-left">
              <span className="font-semibold text-xs text-slate-800 dark:text-slate-200 leading-tight block truncate max-w-[160px]">
                {userContext?.school_name || 'Madrasaqu Core'}
              </span>
            </div>
            {userContext?.school_code && (
              <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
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
          className="relative w-8.5 h-8.5 sm:w-9 sm:h-9 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-all shadow-theme-xs hover:shadow-theme-sm"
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
          className="relative w-8.5 h-8.5 sm:w-9 sm:h-9 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 flex items-center justify-center transition-all shadow-theme-xs hover:shadow-theme-sm"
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
        <UserMenu />
      </div>
    </header>
  );
};
