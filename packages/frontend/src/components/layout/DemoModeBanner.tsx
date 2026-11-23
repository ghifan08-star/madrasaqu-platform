// ========================================================================
// DemoModeBanner Component - Floating Glass Pill
// Unobtrusive, elegant floating glass pill at bottom-right corner:
// - Pulsing indicator + Mode Demo label (MA Al-Falah Nusantara)
// - CTA: Ajukan Akun (WhatsApp)
// - Reset Data Demo
// - Web Utama (https://madrasaqu.lulusinkuy.com/)
// - Keluar ke Layar Login
// - Minimizable to a tiny compact floating badge
// ========================================================================

import React, { useState } from 'react';
import {
  Sparkles,
  MessageCircle,
  RotateCcw,
  LogOut,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Globe,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';

interface DemoModeBannerProps {
  onReset?: () => void;
  onExit?: () => void;
}

export const DemoModeBanner: React.FC<DemoModeBannerProps> = ({ onReset, onExit }) => {
  const { resetDemoData, exitDemoMode } = useAuth();
  const [isMinimized, setIsMinimized] = useState(false);

  const handleReset = () => {
    if (onReset) onReset();
    else resetDemoData();
  };

  const handleExit = () => {
    if (onExit) onExit();
    else exitDemoMode();
  };

  const whatsappNumber = (import.meta as any).env?.VITE_WHATSAPP_CONTACT || '6281298765499';
  const whatsappText = encodeURIComponent(
    'Halo Tim Madrasaqu, saya sudah mencoba demo aplikasi dan tertarik mengajukan akun untuk lembaga kami.'
  );
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${whatsappText}`;

  // Collapsed Minimalist Badge
  if (isMinimized) {
    return (
      <div className="fixed bottom-4 right-4 z-40 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          className="flex items-center gap-2 px-3 py-2 rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 shadow-[0_8px_30px_rgb(15,45,98,0.12)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.5)] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:scale-105 active:scale-95 transition-all cursor-pointer group"
          title="Buka panel kontrol Mode Demo"
        >
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
          </span>
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
          <span>Mode Demo</span>
          <ChevronUp className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-500" />
        </button>
      </div>
    );
  }

  // Expanded Floating Glass Pill
  return (
    <div className="fixed bottom-4 right-4 z-40 animate-in fade-in slide-in-from-bottom-3 duration-200 max-w-[calc(100vw-2rem)]">
      <div className="flex items-center gap-2 sm:gap-2.5 p-1.5 sm:p-2 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 shadow-[0_10px_35px_rgb(15,45,98,0.14)] dark:shadow-[0_10px_35px_rgb(0,0,0,0.6)] text-xs transition-all">
        {/* Indicator + Label */}
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/80 text-amber-800 dark:text-amber-300 font-bold shrink-0">
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
          </span>
          <span className="text-[11px] uppercase tracking-wide">Mode Demo</span>
        </div>

        {/* Action 1: Ajukan Akun (WhatsApp) */}
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-semibold text-xs shadow-2xs hover:shadow-sm transition-all shrink-0"
          title="Ajukan akun resmi madrasah via WhatsApp"
        >
          <MessageCircle className="w-3.5 h-3.5 fill-white shrink-0" />
          <span className="hidden sm:inline">Ajukan Akun</span>
          <ExternalLink className="w-3 h-3 opacity-80 shrink-0 hidden sm:inline" />
        </a>

        {/* Action 2: Reset Data Demo */}
        <button
          type="button"
          onClick={handleReset}
          className="flex items-center gap-1 px-2 py-1.5 rounded-xl text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors font-medium shrink-0 cursor-pointer"
          title="Kembalikan data simulasi demo ke kondisi awal"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden md:inline">Reset Data</span>
        </button>

        {/* Action 3: Halaman Utama Promo */}
        <a
          href="https://madrasaqu.lulusinkuy.com/"
          className="flex items-center gap-1 px-2 py-1.5 rounded-xl text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors font-medium shrink-0"
          title="Kembali ke Website Utama Madrasaqu"
        >
          <Globe className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden lg:inline">Web Utama</span>
        </a>

        {/* Action 4: Keluar ke Login */}
        <button
          type="button"
          onClick={handleExit}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors font-semibold shrink-0 cursor-pointer"
          title="Keluar dari mode demo dan kembali ke layar login"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Keluar</span>
        </button>

        {/* Action 5: Minimize to floating badge */}
        <button
          type="button"
          onClick={() => setIsMinimized(true)}
          className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          title="Ciutkan indikator mode demo"
          aria-label="Ciutkan mode demo"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
