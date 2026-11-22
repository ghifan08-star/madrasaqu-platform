// ========================================================================
// LoginScreen Component - Madrasaqu Identity
// Modern SaaS Sign-in with bright blue theme & clean white card
// ========================================================================

import React, { useState } from 'react';
import { School, ArrowRight, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { Button } from '../common/Button.js';
import { Input } from '../common/Input.js';

export const LoginScreen: React.FC = () => {
  const { login } = useAuth();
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
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background Decorative Accent */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-7xl h-96 bg-gradient-to-b from-blue-50/80 via-blue-50/30 to-transparent pointer-events-none" />
      <div className="absolute top-20 left-1/2 -translate-x-1/2 w-96 h-96 bg-blue-400/10 rounded-full blur-3xl pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 text-center">
        <div className="flex justify-center mb-3">
          <img
            src="/images/logo-madrasaqu-horizontal.svg"
            alt="Madrasaqu"
            className="h-12 w-auto object-contain drop-shadow-xs"
          />
        </div>
        <p className="text-center text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
          Solusi Sistem Digital untuk Sekolah, Madrasah, Yayasan, dan Lembaga Pendidikan
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-white py-8 px-6 shadow-theme-md rounded-2xl sm:px-10 border border-slate-200/80">
          <form className="space-y-4" onSubmit={handleSubmit}>
            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-medium">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                KODE SEKOLAH / LEMBAGA
              </label>
              <Input
                required
                value={schoolId}
                onChange={e => setSchoolId(e.target.value)}
                placeholder="misal: MAK-ALH-001"
                className="uppercase tracking-wide font-mono focus:border-blue-500 focus:ring-blue-500/20"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">
                Pengenal unik konteks sekolah atau madrasah Anda
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                NAMA PENGGUNA (USER ID)
              </label>
              <Input
                required
                value={userId}
                onChange={e => setUserId(e.target.value)}
                placeholder="misal: kepala.alhikmah"
                className="focus:border-blue-500 focus:ring-blue-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                KATA SANDI
              </label>
              <Input
                type="password"
                required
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

          {/* Quick Demo Personas (Saklar Keamanan Produksi) */}
          {showDemoAccounts && (
            <div className="mt-6 pt-5 border-t border-slate-100">
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2.5 flex items-center justify-between">
                <span>Akun Uji Coba Cepat:</span>
                <span className="text-[10px] text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full font-semibold border border-emerald-100">
                  Demo Aktif
                </span>
              </div>
              <div className="space-y-1.5">
                {/* 1. Platform Super Admin */}
                <button
                  type="button"
                  onClick={() => quickSwitch('MAK-ALH-001', 'ghifan.superadmin')}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-purple-50/60 hover:border-purple-200 border border-slate-200/80 transition-all flex items-center justify-between text-xs text-slate-700 group cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900 group-hover:text-purple-600 transition-colors">
                        Ghifan Adi Salas Anhar
                      </span>
                      <span className="text-[10px] text-purple-700 font-medium bg-purple-50 px-1.5 py-0.5 rounded-md border border-purple-100">
                        Platform Super Admin
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">ID: MAK-ALH-001 • Akses Tertinggi Lintas Lembaga</div>
                  </div>
                  <UserCheck className="w-4 h-4 text-slate-400 group-hover:text-purple-600 transition-colors" />
                </button>

                {/* 2. Yayasan / Kepala Lembaga */}
                <button
                  type="button"
                  onClick={() => quickSwitch('MAK-ALH-001', 'kepala.alhikmah')}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-blue-50/60 hover:border-blue-200 border border-slate-200/80 transition-all flex items-center justify-between text-xs text-slate-700 group cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors">
                        H. Ahmad Fauzan, M.Pd.I
                      </span>
                      <span className="text-[10px] text-blue-700 font-medium bg-blue-50 px-1.5 py-0.5 rounded-md border border-blue-100">
                        Yayasan / Kepala Lembaga
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">ID: MAK-ALH-001 • Pimpinan MAK Al-Hikmah</div>
                  </div>
                  <UserCheck className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors" />
                </button>

                {/* 3. Admin Cabang / Tata Usaha */}
                <button
                  type="button"
                  onClick={() => quickSwitch('MAK-ALH-001', 'admin.alhikmah')}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-sky-50/60 hover:border-sky-200 border border-slate-200/80 transition-all flex items-center justify-between text-xs text-slate-700 group cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900 group-hover:text-sky-600 transition-colors">
                        Siti Nurhaliza, S.Kom
                      </span>
                      <span className="text-[10px] text-sky-700 font-medium bg-sky-50 px-1.5 py-0.5 rounded-md border border-sky-100">
                        Admin Cabang / TU
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">ID: MAK-ALH-001 • Tata Usaha Kampus Pusat</div>
                  </div>
                  <UserCheck className="w-4 h-4 text-slate-400 group-hover:text-sky-600 transition-colors" />
                </button>

                {/* 4. Guru / Wali Kelas */}
                <button
                  type="button"
                  onClick={() => quickSwitch('MAK-ALH-001', 'guru.alhikmah')}
                  className="w-full text-left p-2.5 rounded-xl hover:bg-emerald-50/60 hover:border-emerald-200 border border-slate-200/80 transition-all flex items-center justify-between text-xs text-slate-700 group cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-900 group-hover:text-emerald-600 transition-colors">
                        Muhammad Ridwan, S.Pd.I
                      </span>
                      <span className="text-[10px] text-emerald-700 font-medium bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-100">
                        Guru / Wali Kelas
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">ID: MAK-ALH-001 • Pengajar Fikih & Wali Kelas XI</div>
                  </div>
                  <UserCheck className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 transition-colors" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
