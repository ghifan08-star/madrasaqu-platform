// ========================================================================
// Header Component - Madrasaqu Modern TailAdmin Design
// Top navigation bar: Quick Search, Notifications, Theme Toggler, and User Profile
// ========================================================================

import React, { useEffect, useState, useRef } from 'react';
import {
  School,
  Search,
  Bell,
  Sun,
  Moon,
  Command,
  X,
  Menu,
  Layers,
  GraduationCap,
  Users,
  CreditCard,
  CalendarCheck,
  Award,
  BookOpen,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { useTheme } from '../../context/ThemeContext.js';
import { api } from '../../api/client.js';
import { BranchSelector } from './BranchSelector.js';
import { UserMenu } from './UserMenu.js';
import { Badge } from '../common/Badge.js';

interface SearchResultItem {
  key: string;
  label: string;
  category: string;
  iconName: string;
}

interface HeaderProps {
  onToggleMobileMenu?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onToggleMobileMenu }) => {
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

  // Quick Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === 'Escape' && isSearchFocused) {
        setIsSearchFocused(false);
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchFocused]);

  // Quick Search Index
  const searchableModules: SearchResultItem[] = [
    { key: 'dashboard', label: 'Ringkasan Dasbor', category: 'Dasbor', iconName: 'LayoutDashboard' },
    { key: 'students', label: 'Data Induk Siswa', category: 'Kesiswaan', iconName: 'GraduationCap' },
    { key: 'staff', label: 'Guru & Tenaga Kependidikan', category: 'Kesiswaan', iconName: 'Briefcase' },
    { key: 'admissions', label: 'PPDB & Penerimaan Baru', category: 'Kesiswaan', iconName: 'UserPlus' },
    { key: 'classes_master', label: 'Daftar Kelas & Tingkat', category: 'Akademik', iconName: 'Layers' },
    { key: 'sections_master', label: 'Rombongan Belajar (Rombel)', category: 'Akademik', iconName: 'Grid' },
    { key: 'subjects_master', label: 'Mata Pelajaran & Kurikulum', category: 'Akademik', iconName: 'BookOpen' },
    { key: 'student_attendance', label: 'Presensi / Absensi Siswa', category: 'Presensi', iconName: 'UserCheck' },
    { key: 'staff_attendance', label: 'Presensi Guru & Staf', category: 'Presensi', iconName: 'Briefcase' },
    { key: 'fee_collection', label: 'Loket Pembayaran SPP', category: 'Keuangan', iconName: 'CreditCard' },
    { key: 'fee_structures', label: 'Struktur Tarif & Pos SPP', category: 'Keuangan', iconName: 'Layers' },
    { key: 'exam_results', label: 'Buku Nilai & Rapor', category: 'Ujian & Nilai', iconName: 'TrendingUp' },
    { key: 'report_cards', label: 'Cetak Lembar Rapor', category: 'Ujian & Nilai', iconName: 'Printer' },
    { key: 'communication_inbox', label: 'Pesan & Kotak Masuk', category: 'Pusat Komunikasi', iconName: 'Inbox' },
    { key: 'settings', label: 'Profil Lembaga / Yayasan', category: 'Pengaturan', iconName: 'Sliders' },
    { key: 'users', label: 'Manajemen Pengguna & Akun', category: 'Pengaturan', iconName: 'Users' },
  ];

  const filteredResults = searchQuery.trim()
    ? searchableModules.filter(
        m =>
          m.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
          m.category.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : [];

  return (
    <header className="h-16 mt-3 mx-3 lg:ml-3 lg:mr-4 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 shadow-[0_4px_20px_rgb(15,45,98,0.04)] dark:shadow-[0_4px_20px_rgb(0,0,0,0.35)] px-3 sm:px-4 md:px-6 flex items-center justify-between gap-2 sm:gap-4 shrink-0 z-30 transition-colors">
      {/* Left: Mobile Hamburger & Logo + Quick Search Bar ala _ui_ref */}
      <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 max-w-md">
        {/* Mobile Hamburger Toggle Button */}
        <button
          type="button"
          onClick={onToggleMobileMenu}
          className="lg:hidden p-2 -ml-1 rounded-xl text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none transition-colors shrink-0"
          aria-label="Buka navigasi menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Mobile Brand Logo */}
        <div className="flex items-center gap-1.5 lg:hidden shrink-0">
          <img
            src="/images/icon-madrasaqu.svg"
            alt="Madrasaqu"
            className="w-7 h-7 rounded-lg object-contain shadow-2xs"
          />
          <span className="font-bold text-sm text-[#0F2D62] dark:text-white hidden sm:inline">
            Madrasa<span className="text-[#2563EB]">qu</span>
          </span>
        </div>

        {/* Search Bar */}
        <div className="relative w-full min-w-0">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
            <Search className="w-4 h-4" />
          </div>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            onFocus={() => setIsSearchFocused(true)}
            placeholder="Cari modul, siswa, SPP..."
            className="w-full pl-9 pr-10 sm:pr-14 py-2 bg-slate-50/80 dark:bg-slate-800/80 hover:bg-slate-100/80 dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 rounded-xl border border-slate-200/80 dark:border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all truncate"
          />
          <div className="hidden sm:flex absolute inset-y-0 right-0 pr-2.5 items-center pointer-events-none">
            <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 dark:text-slate-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-2xs">
              <span className="text-[11px]">⌘</span>K
            </kbd>
          </div>

          {/* Quick Search Dropdown Results */}
          {isSearchFocused && filteredResults.length > 0 && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setIsSearchFocused(false)}
              />
              <div className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-theme-lg z-50 p-2 max-h-80 overflow-y-auto">
                <div className="px-2.5 py-1 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                  Hasil Pencarian Cepat
                </div>
                <div className="space-y-0.5 mt-1">
                  {filteredResults.map(item => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        openTab(item.key, item.label, item.iconName);
                        setIsSearchFocused(false);
                        setSearchQuery('');
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-blue-50/70 dark:hover:bg-blue-950/50 text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 transition-colors group"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:bg-blue-100 dark:group-hover:bg-blue-900/60 group-hover:text-blue-600 dark:group-hover:text-blue-300 transition-colors">
                          <Layers className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                          {item.label}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                        {item.category}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Right: Tenant/Branch Badge (Desktop), Notification, Dark Mode Toggle, Profile Dropdown */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 md:gap-3 shrink-0">
        {/* Active School / Branch Pill (Desktop only) */}
        <div className="hidden lg:flex items-center gap-2">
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
        <div className="hidden lg:flex items-center">
          <BranchSelector />
        </div>

        {/* Vertical Divider (Desktop only) */}
        <div className="hidden lg:block h-6 w-px bg-slate-200 dark:bg-slate-800" />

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
