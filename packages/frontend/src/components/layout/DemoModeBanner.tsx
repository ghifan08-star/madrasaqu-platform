// ========================================================================
// DemoModeBanner Component
// Top persistent bar indicating interactive demo mode with actions:
// - CTA: Ajukan Akun Madrasah (WhatsApp)
// - Reset Data Demo
// - Keluar ke Halaman Login
// ========================================================================

import React from 'react';
import { Sparkles, MessageCircle, RotateCcw, LogOut, ExternalLink, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';

interface DemoModeBannerProps {
  onReset?: () => void;
  onExit?: () => void;
}

export const DemoModeBanner: React.FC<DemoModeBannerProps> = ({ onReset, onExit }) => {
  const { resetDemoData, exitDemoMode } = useAuth();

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

  return (
    <div className="w-full bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white shadow-md relative z-40 px-3 md:px-5 py-2 transition-all">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-2.5">
        {/* Left Side: Status & Mode Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/15 border border-white/20 text-white text-[10px] font-bold uppercase tracking-wider shrink-0">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400"></span>
            </span>
            <span>Mode Demo</span>
          </div>

          <div className="flex items-center gap-2 truncate">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0 hidden sm:inline-block" />
            <span className="text-xs font-semibold text-white tracking-tight truncate">
              Anda sedang dalam Mode Demo Interaktif (Data Contoh — Tanpa Login)
            </span>
            <span className="hidden lg:inline text-[11px] text-blue-100 opacity-90 truncate">
              • Yayasan Pendidikan Islam Al-Falah / MA Al-Falah Nusantara
            </span>
          </div>
        </div>

        {/* Right Side: 3 Action Buttons */}
        <div className="flex items-center flex-wrap justify-end gap-2 shrink-0">
          {/* 1. Primary CTA: Ajukan Akun Madrasah via WhatsApp */}
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 active:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            title="Buka WhatsApp untuk pengajuan akun resmi madrasah"
          >
            <MessageCircle className="w-3.5 h-3.5 fill-white" />
            <span>Ajukan Akun Madrasah</span>
            <ExternalLink className="w-3 h-3 opacity-80" />
          </a>

          {/* 2. Reset Data Demo Button */}
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 active:bg-white/30 text-white text-xs font-semibold transition-all border border-white/20 cursor-pointer"
            title="Kembalikan data simulasi demo ke kondisi awal"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset Data Demo</span>
            <span className="sm:hidden">Reset</span>
          </button>

          {/* 3. Exit to Login Screen Button */}
          <button
            type="button"
            onClick={handleExit}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-500/80 hover:bg-rose-600 active:bg-rose-700 text-white text-xs font-semibold transition-all border border-rose-400/40 cursor-pointer"
            title="Keluar dari mode demo dan kembali ke layar login"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Keluar ke Halaman Login</span>
            <span className="sm:hidden">Keluar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
