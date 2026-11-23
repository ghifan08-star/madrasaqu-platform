// ========================================================================
// LoginScreen Component - Madrasaqu Identity
// Modern SaaS Sign-in with Clean Anonymous Form, Slender Demo Mode & Single Promo Link
// ========================================================================

import React, { useState } from 'react';
import { ArrowRight, Sparkles, ArrowLeft, Shield } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { Button } from '../common/Button.js';
import { Input } from '../common/Input.js';

export const LoginScreen: React.FC = () => {
  const { login, enterDemoMode } = useAuth();
  const [schoolId, setSchoolId] = useState('');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(schoolId.trim(), userId.trim(), password);
    } catch (err: any) {
      setError(err.message || 'Gagal masuk. Silakan periksa kembali kredensial Anda.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex flex-col justify-center py-10 sm:px-6 lg:px-8 relative overflow-hidden transition-colors">
      {/* Background Decorative Accent */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-b from-blue-50/80 via-blue-50/30 dark:from-blue-950/30 dark:via-transparent to-transparent pointer-events-none" />
      <div className="absolute top-20 left-1/2 -translate-x-1/2 w-96 h-96 bg-blue-400/10 dark:bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top Navigation: Tautan Bersih Kembali ke Halaman Utama Promosi */}
      <div className="w-full max-w-md mx-auto mb-4 px-4 flex items-center justify-between relative z-10">
        <a
          href="https://madrasaqu.lulusinkuy.com/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 shadow-theme-xs hover:shadow-theme-sm group"
        >
          <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
          <span>Kembali ke Halaman Utama</span>
        </a>

        <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
          Portal Aplikasi v1.0
        </span>
      </div>

      {/* Brand Header: Logo dan Tagline Center Sempurna Secara Horizontal */}
      <div className="w-full max-w-md mx-auto relative z-10 text-center flex flex-col items-center justify-center">
        <div className="flex justify-center items-center mb-3">
          <img
            src="/images/logo-madrasaqu-horizontal.svg"
            alt="Madrasaqu"
            className="h-11 sm:h-12 w-auto object-contain drop-shadow-xs"
          />
        </div>
        <p className="text-center text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed px-4">
          Solusi Sistem Digital untuk Sekolah, Madrasah, Yayasan, dan Lembaga Pendidikan
        </p>
      </div>

      {/* Card Utama: Form Login Akun Lembaga di Bagian Atas & Mode Demo Ramping di Bawah */}
      <div className="mt-6 w-full max-w-md mx-auto relative z-10 px-4 sm:px-0">
        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-md py-7 px-6 sm:px-8 shadow-[0_8px_30px_rgb(15,45,98,0.06)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.35)] rounded-2xl border border-slate-200/80 dark:border-slate-800 transition-colors">
          
          {/* Header Form Login Utama */}
          <div className="mb-5 pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 tracking-tight flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Masuk ke Akun Lembaga</span>
              </h2>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                Masukkan kredensial resmi sekolah atau madrasah Anda
              </p>
            </div>
            <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-full border border-blue-200/60 dark:border-blue-800 shrink-0">
              Akses Resmi
            </span>
          </div>

          <form className="space-y-4" onSubmit={handleSubmit}>
            {error && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-xl text-rose-800 dark:text-rose-300 text-xs font-medium">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                KODE SEKOLAH / LEMBAGA
              </label>
              <Input
                required
                value={schoolId}
                onChange={e => setSchoolId(e.target.value)}
                placeholder="Contoh: KODE-SEKOLAH"
                className="uppercase tracking-wide font-mono focus:border-blue-500 focus:ring-blue-500/20"
              />
              <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block">
                Pengenal unik konteks sekolah atau madrasah Anda
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                NAMA PENGGUNA (USER ID)
              </label>
              <Input
                required
                autoComplete="username"
                value={userId}
                onChange={e => setUserId(e.target.value)}
                placeholder="Masukkan username atau User ID"
                className="focus:border-blue-500 focus:ring-blue-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                KATA SANDI
              </label>
              <Input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="focus:border-blue-500 focus:ring-blue-500/20"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full mt-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold py-2.5 shadow-sm shadow-blue-500/20 cursor-pointer"
              loading={loading}
              icon={<ArrowRight className="w-4 h-4" />}
            >
              Masuk ke Sistem Madrasaqu
            </Button>
          </form>

          {/* Garis Pemisah Antara Form Resmi dan Mode Demo */}
          <div className="relative my-6 text-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-100 dark:border-slate-800" />
            </div>
            <div className="relative inline-block bg-white dark:bg-slate-900 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Atau Eksplorasi Cepat
            </div>
          </div>

          {/* Komponen Sekunder: Coba Langsung Mode Demo (Ramping & Light Glassmorphism) */}
          <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50/80 dark:bg-slate-800/60 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 transition-colors">
            <div className="flex items-center justify-between gap-3 flex-wrap sm:flex-nowrap">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Sparkles className="w-4 h-4 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <span>Mode Demo Interaktif</span>
                    <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-100/70 dark:bg-blue-950/80 px-1.5 py-0.2 rounded border border-blue-200/60 dark:border-blue-800">
                      Tanpa Login
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    Coba langsung fitur dengan data MA Al-Falah Nusantara
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={enterDemoMode}
                className="w-full sm:w-auto shrink-0 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs font-semibold shadow-xs hover:shadow-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
              >
                <span>Coba Mode Demo</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Navigation: Tautan Bersih Tunggal Kembali ke Halaman Utama Promosi */}
      <div className="mt-8 text-center relative z-10 pb-4">
        <a
          href="https://madrasaqu.lulusinkuy.com/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors group px-4 py-2 rounded-xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 shadow-theme-xs hover:shadow-theme-sm"
        >
          <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
          <span>Kembali ke Halaman Utama (madrasaqu.lulusinkuy.com)</span>
        </a>
      </div>
    </div>
  );
};
