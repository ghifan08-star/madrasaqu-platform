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

export const Header: React.FC = () => {
  const { userContext } = useAuth();
  const { openTab } = useWorkspace();
  const [unreadCount, setUnreadCount] = useState<number>(0);

  // Theme state (light / dark)
  const [isDark, setIsDark] = useState<boolean>(() => {
    return localStorage.getItem('madrasaqu_theme') === 'dark' ||
      document.documentElement.classList.contains('dark');
  });

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    if (nextDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('madrasaqu_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('madrasaqu_theme', 'light');
    }
  };

  useEffect(() => {
    if (localStorage.getItem('madrasaqu_theme') === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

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
    <header className="h-16 mt-3 mx-3 lg:ml-3 lg:mr-4 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-[0_4px_20px_rgb(15,45,98,0.04)] px-4 md:px-6 flex items-center justify-between gap-4 shrink-0 z-30">
      {/* Left: Quick Search Bar ala _ui_ref */}
      <div className="flex items-center gap-3 flex-1 max-w-md">
        <div className="relative w-full">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            onFocus={() => setIsSearchFocused(true)}
            placeholder="Cari modul, siswa, SPP, atau kelas..."
            className="w-full pl-9 pr-14 py-2 bg-slate-50/80 hover:bg-slate-100/80 focus:bg-white text-xs text-slate-800 placeholder-slate-400 rounded-xl border border-slate-200/80 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
          />
          <div className="absolute inset-y-0 right-0 pr-2.5 flex items-center pointer-events-none">
            <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 bg-white border border-slate-200 rounded-md shadow-2xs">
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
              <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl border border-slate-200 shadow-theme-lg z-50 p-2 max-h-80 overflow-y-auto">
                <div className="px-2.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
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
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left hover:bg-blue-50/70 text-slate-700 hover:text-blue-700 transition-colors group"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="p-1 rounded-lg bg-slate-100 text-slate-500 group-hover:bg-blue-100 group-hover:text-blue-600 transition-colors">
                          <Layers className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-xs font-medium text-slate-800 group-hover:text-blue-600">
                          {item.label}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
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

      {/* Right: Tenant/Branch Badge, Notification, Dark Mode Toggle, Profile Dropdown */}
      <div className="flex items-center gap-2.5 md:gap-3">
        {/* Active School / Branch Pill */}
        <div className="hidden lg:flex items-center gap-2">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <School className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="text-left">
              <span className="font-semibold text-xs text-slate-800 leading-tight block truncate max-w-[160px]">
                {userContext?.school_name || 'Madrasaqu Core'}
              </span>
            </div>
            {userContext?.school_code && (
              <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                {userContext.school_code}
              </span>
            )}
          </div>
        </div>

        {/* Branch Selector */}
        <BranchSelector />

        {/* Vertical Divider */}
        <div className="h-6 w-px bg-slate-200" />

        {/* Clean Theme Toggle Button */}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Alihkan tema gelap/terang"
          className="relative w-9 h-9 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 flex items-center justify-center transition-all shadow-theme-xs hover:shadow-theme-sm"
          title={isDark ? 'Mode Terang' : 'Mode Gelap'}
        >
          {isDark ? (
            <Sun className="w-4 h-4 text-amber-500" />
          ) : (
            <Moon className="w-4 h-4 text-slate-600" />
          )}
        </button>

        {/* Notification Bell */}
        <button
          type="button"
          onClick={() => openTab('communication_inbox', 'Pesan & Kotak Masuk', 'Inbox')}
          className="relative w-9 h-9 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-slate-600 hover:text-blue-600 flex items-center justify-center transition-all shadow-theme-xs hover:shadow-theme-sm"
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
