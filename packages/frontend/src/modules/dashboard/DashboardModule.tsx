// ========================================================================
// DashboardModule - Madrasaqu Modern TailAdmin Design
// System overview, active tenant metrics, and workspace shortcuts
// ========================================================================

import React, { useEffect, useState } from 'react';
import {
  Users,
  MapPin,
  ShieldCheck,
  ToggleRight,
  School,
  CheckCircle2,
  Clock,
  Layers,
  GraduationCap,
  Briefcase,
  CreditCard,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { api } from '../../api/client.js';
import { Card } from '../../components/common/Card.js';
import { Badge } from '../../components/common/Badge.js';
import { Button } from '../../components/common/Button.js';

export const DashboardModule: React.FC = () => {
  const { userContext, activeBranch } = useAuth();
  const { openTab } = useWorkspace();
  const [stats, setStats] = useState({
    userCount: 0,
    locationCount: 0,
    featureCount: 0,
    auditCount: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadStats() {
      try {
        const [users, locs, audit] = await Promise.all([
          api.get<any[]>('/users').catch(() => []),
          api.get<any[]>('/locations').catch(() => []),
          api.get<{ total: number }>('/audit', { limit: 1 }).catch(() => ({ total: 0 })),
        ]);
        setStats({
          userCount: users.length,
          locationCount: locs.length,
          featureCount: 8,
          auditCount: audit.total,
        });
      } finally {
        setLoading(false);
      }
    }
    loadStats();
  }, [userContext?.school_id, activeBranch?.id]);

  return (
    <div className="space-y-6">
      {/* Welcome Banner - Modern Bright Blue ala _ui_ref */}
      <div
        className="rounded-2xl p-6 md:p-8 text-white shadow-theme-sm relative overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, #1E40AF 0%, #2563EB 50%, #0EA5E9 100%)',
        }}
      >
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-white border border-white/20 text-xs font-semibold mb-3.5 backdrop-blur-xs shadow-2xs">
            <School className="w-3.5 h-3.5 text-blue-200" />
            <span>{userContext?.school_name || 'Madrasaqu Digital Platform'}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white font-sans">
            Selamat Datang, {userContext?.username}!
          </h1>
          <p className="text-blue-100 text-xs md:text-sm mt-2 leading-relaxed">
            Solusi Sistem Digital untuk Sekolah, Madrasah, Yayasan, dan Lembaga Pendidikan dengan isolasi multi-tenant ketat, hak akses berbasis peran, dan ruang kerja multitasking.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-2 bg-white/10 border border-white/20 px-3 py-1.5 rounded-xl backdrop-blur-xs text-white">
              <MapPin className="w-3.5 h-3.5 text-blue-200 shrink-0" />
              <span>Kampus / Cabang: <strong className="font-semibold text-white">{activeBranch?.location_name || 'Semua Lokasi'}</strong></span>
            </div>
            <div className="flex items-center gap-2 bg-white/10 border border-white/20 px-3 py-1.5 rounded-xl backdrop-blur-xs text-white">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-200 shrink-0" />
              <span>Peran: <strong className="font-semibold text-white">{userContext?.roles.map(r => r.name).join(', ') || 'Super Admin'}</strong></span>
            </div>
          </div>
        </div>

        <div className="absolute -right-8 -bottom-8 opacity-10 pointer-events-none select-none" aria-hidden="true">
          <School className="w-72 h-72 text-white" />
        </div>
      </div>

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="hover:border-blue-300 hover:shadow-theme-md transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Pengguna Terdaftar</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-1">{loading ? '...' : stats.userCount}</h3>
              <p className="text-[11px] text-blue-600 font-medium mt-1">Direktori Siswa & Guru</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shadow-2xs">
              <Users className="w-6 h-6" />
            </div>
          </div>
        </Card>

        <Card className="hover:border-blue-300 hover:shadow-theme-md transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Kampus & Cabang</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-1">{loading ? '...' : stats.locationCount}</h3>
              <p className="text-[11px] text-sky-600 font-medium mt-1">Cakupan Multi-Lokasi</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shadow-2xs">
              <MapPin className="w-6 h-6" />
            </div>
          </div>
        </Card>

        <Card className="hover:border-blue-300 hover:shadow-theme-md transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Hak Akses Modul</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-1">
                {userContext?.is_super_admin ? 'Lengkap' : userContext?.permissions.length || 0}
              </h3>
              <p className="text-[11px] text-emerald-600 font-medium mt-1">Cakupan Data Aman</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-2xs">
              <ShieldCheck className="w-6 h-6" />
            </div>
          </div>
        </Card>

        <Card className="hover:border-blue-300 hover:shadow-theme-md transition-all">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Catatan Audit</p>
              <h3 className="text-2xl font-bold text-slate-900 mt-1">{loading ? '...' : stats.auditCount}</h3>
              <p className="text-[11px] text-amber-600 font-medium mt-1">Jejak Keamanan Sistem</p>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shadow-2xs">
              <Clock className="w-6 h-6" />
            </div>
          </div>
        </Card>
      </div>

      {/* Quick Launch & Multitasking Workspace Spotlight */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Card title="Akses Cepat Modul" description="Buka modul dalam ruang kerja tab tanpa kehilangan konteks data">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <button
                onClick={() => openTab('students', 'Data Induk Siswa', 'GraduationCap')}
                className="p-3.5 rounded-xl border border-slate-200/80 hover:border-blue-400 hover:bg-blue-50/50 transition-all text-left group"
              >
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                  <GraduationCap className="w-4 h-4" />
                </div>
                <div className="font-semibold text-xs text-slate-900 group-hover:text-blue-600 transition-colors">Data Induk Siswa</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Kelola biodata & rombel</div>
              </button>

              <button
                onClick={() => openTab('staff', 'Guru & Tenaga Kependidikan', 'Briefcase')}
                className="p-3.5 rounded-xl border border-slate-200/80 hover:border-blue-400 hover:bg-blue-50/50 transition-all text-left group"
              >
                <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div className="font-semibold text-xs text-slate-900 group-hover:text-blue-600 transition-colors">Guru & Staf</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Pendidik & administrasi</div>
              </button>

              <button
                onClick={() => openTab('fee_collection', 'Loket Pembayaran SPP', 'CreditCard')}
                className="p-3.5 rounded-xl border border-slate-200/80 hover:border-blue-400 hover:bg-blue-50/50 transition-all text-left group"
              >
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div className="font-semibold text-xs text-slate-900 group-hover:text-blue-600 transition-colors">SPP & Keuangan</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Kasir & tagihan siswa</div>
              </button>

              <button
                onClick={() => openTab('locations', 'Lokasi & Cabang', 'MapPin')}
                className="p-3.5 rounded-xl border border-slate-200/80 hover:border-blue-400 hover:bg-blue-50/50 transition-all text-left group"
              >
                <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="font-semibold text-xs text-slate-900 group-hover:text-blue-600 transition-colors">Kampus / Cabang</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Lokasi & gedung madrasah</div>
              </button>

              <button
                onClick={() => openTab('settings', 'Pengaturan Lembaga', 'Sliders')}
                className="p-3.5 rounded-xl border border-slate-200/80 hover:border-blue-400 hover:bg-blue-50/50 transition-all text-left group"
              >
                <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                  <ToggleRight className="w-4 h-4" />
                </div>
                <div className="font-semibold text-xs text-slate-900 group-hover:text-blue-600 transition-colors">Profil Lembaga</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Konfigurasi dinamis yayasan</div>
              </button>

              <button
                onClick={() => openTab('audit', 'Buku Audit Keamanan', 'ClipboardList')}
                className="p-3.5 rounded-xl border border-slate-200/80 hover:border-slate-400 hover:bg-slate-50 transition-all text-left group"
              >
                <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center mb-2 group-hover:scale-105 transition-transform">
                  <Clock className="w-4 h-4" />
                </div>
                <div className="font-semibold text-xs text-slate-900 group-hover:text-blue-600 transition-colors">Audit Sistem</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Jejak log operasional</div>
              </button>
            </div>
          </Card>
        </div>

        <div>
          <Card title="Ruang Kerja Multitasking" description="Fitur produktivitas multi-tab">
            <div className="space-y-3.5 text-xs text-slate-600">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">Hingga 10 Tab Aktif</strong>: Kelola berbagai proses secara simultan tanpa bolak-balik menu.
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">Preservasi Status Penuh</strong>: Input form, filter pencarian, dan halaman tersimpan saat berganti tab.
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-800">Proteksi Overflow</strong>: Dialog interaktif memungkinkan pemilihan tab yang diganti bila membuka tab ke-11.
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <div className="p-2.5 bg-blue-50/60 rounded-xl text-[11px] text-blue-700 flex items-center gap-2 border border-blue-100">
                  <Layers className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Klik kategori dan modul pada sidebar accordion di sebelah kiri untuk membuka tab baru!</span>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
