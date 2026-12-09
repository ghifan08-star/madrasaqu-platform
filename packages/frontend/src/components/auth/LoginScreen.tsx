// ========================================================================
// LoginScreen Component - Madrasaqu Identity
// Modern SaaS Sign-in with Clean Anonymous Form, Frosted Glass Demo Card & Single-Axis Alignment
// ========================================================================

import React, { useState } from 'react';
import { ArrowRight, Sparkles, ArrowLeft, ShieldCheck, Eye, EyeOff, Download } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { usePwa } from '../../context/PwaContext.js';
import { Button } from '../common/Button.js';
import { Input } from '../common/Input.js';

export const LoginScreen: React.FC = () => {
  const { login, enterDemoMode } = useAuth();
  const { installAvailable, isIos, isStandalone, install } = usePwa();
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [schoolId, setSchoolId] = useState('');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex flex-col justify-center py-10 px-4 sm:px-6 relative overflow-hidden transition-colors">
      {/* Ambient Soft Radial Glow Background Accents */}
      <div className="absolute top-1/4 -left-20 w-80 h-80 bg-blue-400/20 dark:bg-blue-600/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/3 -right-20 w-96 h-96 bg-cyan-400/15 dark:bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 left-1/2 -translate-x-1/2 w-[500px] h-64 bg-indigo-300/15 dark:bg-indigo-900/15 rounded-full blur-3xl pointer-events-none" />

      {/* Strict Single-Axis Alignment Container: Width 440px across all sections */}
      <div className="w-full max-w-[440px] mx-auto flex flex-col relative z-10">
        
        {/* Bar Navigasi Atas: Tautan Bersih Tunggal Kembali ke Halaman Utama Promosi */}
        <div className="w-full flex items-center justify-between mb-5">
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
        <div className="w-full mb-6 flex flex-col items-center text-center">
          <div className="flex justify-center items-center mb-3">
            <img
              src="/images/logo-madrasaqu-horizontal.svg"
              alt="Madrasaqu"
              className="h-11 sm:h-12 w-auto object-contain drop-shadow-xs"
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
            Solusi Sistem Digital untuk Sekolah, Madrasah, Yayasan, dan Lembaga Pendidikan
          </p>
        </div>

        {/* Kartu Login Utama: Form Resmi Akun Lembaga */}
        <div className="w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md py-6 px-6 sm:px-8 shadow-[0_8px_30px_rgb(15,45,98,0.06)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.35)] rounded-2xl border border-slate-200/80 dark:border-slate-800 transition-colors">
          <div className="mb-5 pb-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 tracking-tight flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 stroke-[2.2]" />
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
                value={schoolId}
                onChange={e => setSchoolId(e.target.value)}
                placeholder="Contoh: KODE-SEKOLAH"
                className="uppercase tracking-wide font-mono placeholder:normal-case placeholder:font-sans focus:border-blue-500 focus:ring-blue-500/20"
              />
              <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block">
                Pengenal unik sekolah atau madrasah. Kosongkan jika login sebagai Super Admin Global.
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
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="pr-10 focus:border-blue-500 focus:ring-blue-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(prev => !prev)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 transition-colors cursor-pointer"
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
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
        </div>

        {!isStandalone && <div className="mt-3 text-center">
          <button type="button" onClick={() => installAvailable ? void install() : setShowInstallGuide(value => !value)} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-xs font-semibold text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600 dark:text-blue-300 dark:hover:bg-blue-950/40"><Download aria-hidden="true" className="h-4 w-4" />Pasang aplikasi Madrasaqu</button>
          {showInstallGuide && !installAvailable && <p className="mx-auto max-w-sm px-3 text-xs leading-5 text-slate-600 dark:text-slate-300">{isIos ? 'Di Safari, ketuk Bagikan lalu Tambah ke Layar Utama.' : 'Buka menu browser, lalu pilih Instal aplikasi atau Tambahkan ke layar utama jika tersedia.'}</p>}
        </div>}

        {/* Kartu Mode Demo Frosted Glass Terpisah */}
        <div className="mt-4 rounded-2xl bg-white/65 dark:bg-slate-900/60 backdrop-blur-xl border border-white/80 dark:border-slate-700/60 shadow-lg shadow-slate-900/5 p-5 transition-all">
          {/* Baris Atas: Ikon kilau + judul di kiri, badge Tanpa Login di kanan */}
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-600/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Mode Demo Interaktif
              </span>
            </div>
            <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-full border border-blue-200/60 dark:border-blue-800/60 whitespace-nowrap shrink-0">
              Tanpa Login
            </span>
          </div>

          {/* Baris Tengah: Deskripsi singkat utuh terbaca */}
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
            Eksplorasi langsung dasbor &amp; seluruh modul dengan data contoh MA Al-Falah Nusantara.
          </p>

          {/* Baris Bawah: Tombol ramping full-width glass-indigo/blue tint */}
          <button
            type="button"
            onClick={enterDemoMode}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 bg-blue-600/10 hover:bg-blue-600 text-blue-700 hover:text-white dark:bg-blue-500/15 dark:text-blue-300 dark:hover:bg-blue-600 dark:hover:text-white border border-blue-200/70 dark:border-blue-500/30 transition-all cursor-pointer shadow-xs hover:shadow-md"
          >
            <span>Coba Mode Demo</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

      </div>
    </div>
  );
};
