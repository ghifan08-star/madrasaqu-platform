// ========================================================================
// UserMenu Component - Madrasaqu TailAdmin Design
// Profile details, role badges, branch info, and logout
// ========================================================================

import React, { useState, useRef } from 'react';
import { LogOut, ChevronDown, Building, Key, Download } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { usePwa } from '../../context/PwaContext.js';
import { Badge } from '../common/Badge.js';
import { FloatingPortal } from '../common/FloatingPortal.js';

export const UserMenu: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { userContext, logout } = useAuth();
  const { installAvailable, isIos, isStandalone, install } = usePwa();
  const [isOpen, setIsOpen] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  if (!userContext) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Buka menu profil"
        aria-expanded={isOpen}
        className={`flex items-center gap-2.5 p-1.5 pr-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 transition-all shadow-theme-xs hover:shadow-theme-sm group ${compact ? 'min-h-11' : ''}`}
      >
        <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
          {userContext.username.slice(0, 2).toUpperCase()}
        </div>
        <div className={`${compact ? 'hidden' : 'hidden md:block'} text-left`}>
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-tight">
            {userContext.username}
          </div>
          <div className="text-[10px] text-slate-400 dark:text-slate-500 capitalize">
            {userContext.user_type_code.toLowerCase().replace('_', ' ')}
          </div>
        </div>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-300 transition-colors" />
      </button>

      <FloatingPortal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={triggerRef}
        width={280}
      >
        <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-850 rounded-t-2xl">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 font-bold flex items-center justify-center text-xs">
              {userContext.username.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-bold text-xs text-slate-900 dark:text-slate-100 truncate">{userContext.username}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{userContext.email}</div>
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1">
            {userContext.roles.map(r => (
              <Badge key={r.id} variant="primary" size="sm">
                {r.name}
              </Badge>
            ))}
            {userContext.is_super_admin && (
              <Badge variant="indigo" size="sm">
                Super Admin
              </Badge>
            )}
          </div>
        </div>

        <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
              <Building className="w-3 h-3 text-slate-400 dark:text-slate-500" /> Lembaga:
            </span>
            <span className="font-medium text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
              {userContext.school_name || 'Madrasaqu Core'}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
              <Key className="w-3 h-3 text-slate-400 dark:text-slate-500" /> Izin Akses:
            </span>
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {userContext.is_super_admin ? 'Akses Penuh' : `${userContext.permissions.length} modul`}
            </span>
          </div>
        </div>

        {!isStandalone && <div className="p-1.5 border-b border-slate-100 dark:border-slate-800">
          <button type="button" onClick={() => installAvailable ? void install() : setShowInstallGuide(value => !value)} className="w-full min-h-11 px-3 py-2 text-left text-xs text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex items-center gap-2 rounded-xl focus-visible:outline-2 focus-visible:outline-blue-600">
            <Download aria-hidden="true" className="w-4 h-4" /> Pasang Madrasaqu
          </button>
          {showInstallGuide && !installAvailable && <p className="px-3 pb-2 text-xs leading-5 text-slate-600 dark:text-slate-300">{isIos ? 'Di Safari, ketuk Bagikan lalu Tambah ke Layar Utama.' : 'Buka menu browser, lalu pilih Instal aplikasi atau Tambahkan ke layar utama jika tersedia.'}</p>}
        </div>}
        <div className="p-1.5">
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              logout();
            }}
            className="w-full px-3 py-2 text-left text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2 transition-colors font-semibold rounded-xl"
          >
            <LogOut className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
            Keluar dari Sistem
          </button>
        </div>
      </FloatingPortal>
    </>
  );
};
