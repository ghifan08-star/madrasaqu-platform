// ========================================================================
// LoginScreen Component - Madrasaqu Identity
// Modern SaaS Sign-in with Interactive Demo Sandbox & promotional link
// ========================================================================

import React, { useState } from 'react';
import { School, ArrowRight, UserCheck, Sparkles, Play, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { Button } from '../common/Button.js';
import { Input } from '../common/Input.js';

export const LoginScreen: React.FC = () => {
  const { login, enterDemoMode } = useAuth();
  const [schoolId, setSchoolId] = useState('MAK-ALH-001');
  const [userId, setUserId] = useState('kepala.alhikmah');
  const [password, setPassword] = useState('Madrasaqu2026!');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showDemoAccounts = import.meta.env.VITE_ENABLE_DEMO_LOGIN !== 'false';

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

  const quickSwitch = (sId: string, uId: string) => {
    setSchoolId(sId);
    setUserId(uId);
    setPassword('Madrasaqu2026!');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-slate-950 flex flex-col justify-center py-10 sm:px-6 lg:px-8 relative overflow-hidden transition-colors">
      {/* Background Decorative Accent */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-b from-blue-50/80 via-blue-50/30 dark:from-blue-950/30 dark:via-transparent to-transparent pointer-events-none" />
      <div className="absolute top-20 left-1/2 -translate-x-1/2 w-96 h-96 bg-blue-400/10 dark:bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

      {/* Top Navigation: Kembali ke Halaman Utama Promosi */}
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

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 text-center">
        <div className="flex justify-center mb-3">
          <img
            src="/images/logo-madrasaqu-horizontal.svg"
            alt="Madrasaqu"
            className="h-12 w-auto object-contain drop-shadow-xs"
          />
        </div>
        <p className="text-center text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
          Solusi Sistem Digital untuk Sekolah, Madrasah, Yayasan, dan Lembaga Pendidikan
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-white dark:bg-slate-900 py-8 px-6 shadow-theme-md rounded-2xl sm:px-10 border border-slate-200/80 dark:border-slate-800 transition-colors">
          
          {/* Mode Demo Interaktif Card (Client-Side Dummy Sandbox) */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-blue-500/10 via-indigo-500/5 to-teal-500/10 border-2 border-blue-500/30 dark:border-blue-500/40 shadow-theme-sm relative overflow-hidden">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-500/25">
                <Sparkles className="w-5 h-5 text-amber-300" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1 flex-wrap">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Coba Langsung Mode Demo
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                    Tanpa Login & Tanpa Akun
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-3.5">
                  Jelajahi langsung dasbor interaktif, grafik SPP, kesiswaan, absensi, dan pengaturan dengan data contoh <strong>MA Al-Falah Nusantara</strong> tanpa perlu login manual.
                </p>
                <button
                  type="button"
                  onClick={enterDemoMode}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 active:from-blue-800 active:to-indigo-800 text-white text-xs font-bold shadow-md shadow-blue-600/20 flex items-center justify-center gap-2 transition-all hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-white shrink-0" />
                  <span className="truncate">Masuk Akun Demo (Lihat Dashboard Tanpa Login)</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>
          </div>

          {/* Pemisah Antara Mode Demo dan Form Login Akun Resmi */}
          <div className="relative my-6 text-center">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200 dark:border-slate-800" />
            </div>
            <div className="relative inline-block bg-white dark:bg-slate-900 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Atau Masuk dengan Akun Lembaga Anda
            </div>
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
                placeholder="misal: MAK-ALH-001"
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
                placeholder="misal: kepala.alhikmah"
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

          {/* Quick Login Akun Staf Contoh (Super Admin Disembunyikan Demi Keamanan) */}
          {showDemoAccounts && (
            <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2.5 flex items-center justify-between">
                <span>Isi Otomatis Akun Sekolah Terdaftar:</span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full font-semibold border border-emerald-100 dark:border-emerald-800">
                  Akun Siap Pakai
                </span>
              </div>
              <div className="space-y-1.5">
                {/* 1. Yayasan / Kepala Lembaga */}
                <button
                  type="button"
                  onClick={() => quickSwitch('MAK-ALH-001', 'kepala.alhikmah')}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-blue-50/60 dark:hover:bg-blue-950/30 hover:border-blue-200 dark:hover:border-blue-800 border border-slate-200/80 dark:border-slate-800 transition-all flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 group cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        H. Ahmad Fauzan, M.Pd.I
                      </span>
                      <span className="text-[10px] text-blue-700 dark:text-blue-300 font-medium bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded-md border border-blue-100 dark:border-blue-800">
                        Kepala Lembaga
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">ID: MAK-ALH-001 • Pimpinan MAK Al-Hikmah</div>
                  </div>
                  <UserCheck className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors" />
                </button>

                {/* 2. Admin Cabang / Tata Usaha */}
                <button
                  type="button"
                  onClick={() => quickSwitch('MAK-ALH-001', 'admin.alhikmah')}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-sky-50/60 dark:hover:bg-sky-950/30 hover:border-sky-200 dark:hover:border-sky-800 border border-slate-200/80 dark:border-slate-800 transition-all flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 group cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                        Siti Nurhaliza, S.Kom
                      </span>
                      <span className="text-[10px] text-sky-700 dark:text-sky-300 font-medium bg-sky-50 dark:bg-sky-950/60 px-1.5 py-0.5 rounded-md border border-sky-100 dark:border-sky-800">
                        Admin Cabang / TU
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">ID: MAK-ALH-001 • Tata Usaha Kampus Pusat</div>
                  </div>
                  <UserCheck className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors" />
                </button>

                {/* 3. Guru / Wali Kelas */}
                <button
                  type="button"
                  onClick={() => quickSwitch('MAK-ALH-001', 'guru.alhikmah')}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 hover:border-emerald-200 dark:hover:border-emerald-800 border border-slate-200/80 dark:border-slate-800 transition-all flex items-center justify-between text-xs text-slate-700 dark:text-slate-200 group cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                        Muhammad Ridwan, S.Pd.I
                      </span>
                      <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-medium bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded-md border border-emerald-100 dark:border-emerald-800">
                        Guru / Wali Kelas
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">ID: MAK-ALH-001 • Pengajar Fikih & Wali Kelas XI</div>
                  </div>
                  <UserCheck className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Navigation: Kembali ke Halaman Utama Promosi */}
      <div className="mt-8 text-center relative z-10 pb-4">
        <a
          href="https://madrasaqu.lulusinkuy.com/"
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors group px-4 py-2 rounded-xl bg-white/60 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 shadow-theme-xs hover:shadow-theme-sm"
        >
          <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-1" />
          <span>← Kembali ke Halaman Utama (madrasaqu.lulusinkuy.com)</span>
        </a>
      </div>
    </div>
  );
};
