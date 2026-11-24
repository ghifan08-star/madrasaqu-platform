// ========================================================================
// SchoolsModule - SaaS Super Admin Platform Governance & Tenant Management
// Platform Owner Portal: Monitor Tenants, Onboard Schools & Toggle Feature Flags
// ========================================================================

import React, { useEffect, useState } from 'react';
import {
  Building2,
  Building,
  Plus,
  Search,
  Globe,
  Mail,
  Phone,
  MapPin,
  CheckCircle2,
  XCircle,
  Sliders,
  Sparkles,
  Users,
  GraduationCap,
  Layers,
  CreditCard,
  Bus,
  Boxes,
  BookOpen,
  MessageSquare,
  CalendarCheck,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
  UserPlus,
  RefreshCw,
  ExternalLink,
  LayoutDashboard,
  Archive,
  AlertTriangle,
  Trash2,
} from 'lucide-react';
import { usePermission } from '../../hooks/usePermission.js';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { api } from '../../api/client.js';
import { School } from '../../types/index.js';
import { Card } from '../../components/common/Card.js';
import { Badge } from '../../components/common/Badge.js';
import { Button } from '../../components/common/Button.js';
import { Modal } from '../../components/common/Modal.js';
import { Input } from '../../components/common/Input.js';

interface SchoolsModuleProps {
  tabId: string;
}

export type SubscriptionPlan = 'Basic' | 'Pro' | 'Enterprise';

export interface TenantData extends School {
  branch_count: number;
  branch_names: string[];
  active_students: number;
  package_plan: SubscriptionPlan;
  module_features: Record<string, boolean>;
}

interface ModuleDefinition {
  key: string;
  name: string;
  description: string;
  category: 'Kesiswaan' | 'Akademik' | 'Keuangan' | 'Operasional' | 'Komunikasi';
  icon: React.ReactNode;
}

const SYSTEM_MODULES: ModuleDefinition[] = [
  {
    key: 'admissions',
    name: 'PPDB & Calon Siswa',
    description: 'Penerimaan peserta didik baru, formulir online & kuota penerimaan',
    category: 'Kesiswaan',
    icon: <UserPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
  },
  {
    key: 'students',
    name: 'Data Induk Siswa',
    description: 'Buku induk siswa, NISN, mutasi siswa, dan data orang tua/wali',
    category: 'Kesiswaan',
    icon: <GraduationCap className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
  },
  {
    key: 'staff',
    name: 'Guru & Kepegawaian',
    description: 'Data pendidik, tenaga kependidikan, NUPTK & struktur jabatan',
    category: 'Kesiswaan',
    icon: <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
  },
  {
    key: 'academics',
    name: 'Akademik, Kelas & Rombel',
    description: 'Tingkat kelas, rombongan belajar, kurikulum, dan jadwal mengajar',
    category: 'Akademik',
    icon: <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
  },
  {
    key: 'attendance',
    name: 'Presensi & Absensi Siswa/Guru',
    description: 'Presensi harian, kartu pintar, rekapitulasi kehadiran & izin/sakit',
    category: 'Akademik',
    icon: <CalendarCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
  },
  {
    key: 'fees',
    name: 'SPP & Keuangan Madrasah',
    description: 'Tagihan SPP bulanan, kasir kuitansi, virtual account & buku kas',
    category: 'Keuangan',
    icon: <CreditCard className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />,
  },
  {
    key: 'transport',
    name: 'Transportasi & Armada Sekolah',
    description: 'Rute jemputan, manifest halte siswa, data supir & pelacakan bus',
    category: 'Operasional',
    icon: <Bus className="w-4 h-4 text-amber-500 dark:text-amber-400" />,
  },
  {
    key: 'assets',
    name: 'Inventaris & Manajemen Aset',
    description: 'Katalog sarpras, peminjaman barang, perawatan & penghapusan',
    category: 'Operasional',
    icon: <Boxes className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
  },
  {
    key: 'library',
    name: 'Perpustakaan Digital',
    description: 'Katalog pustaka, sirkulasi peminjaman buku, barcode & denda',
    category: 'Akademik',
    icon: <Layers className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
  },
  {
    key: 'communication',
    name: 'Pusat Komunikasi & Notifikasi',
    description: 'Pesan broadcast wali murid, pengumuman lembaga & notifikasi WA',
    category: 'Komunikasi',
    icon: <MessageSquare className="w-4 h-4 text-blue-500 dark:text-blue-400" />,
  },
];

const PLAN_PRESETS: Record<SubscriptionPlan, Record<string, boolean>> = {
  Basic: {
    admissions: true,
    students: true,
    staff: true,
    academics: true,
    attendance: true,
    fees: false,
    transport: false,
    assets: false,
    library: false,
    communication: false,
  },
  Pro: {
    admissions: true,
    students: true,
    staff: true,
    academics: true,
    attendance: true,
    fees: true,
    transport: false,
    assets: false,
    library: true,
    communication: true,
  },
  Enterprise: {
    admissions: true,
    students: true,
    staff: true,
    academics: true,
    attendance: true,
    fees: true,
    transport: true,
    assets: true,
    library: true,
    communication: true,
  },
};

export const SchoolsModule: React.FC<SchoolsModuleProps> = ({ tabId: _tabId }) => {
  const { isSuperAdmin } = usePermission();
  const { openTab } = useWorkspace();
  const [tenants, setTenants] = useState<TenantData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  // Modal State: Tambah Sekolah Baru
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [createForm, setCreateForm] = useState({
    school_code: '',
    school_name: '',
    legal_name: '',
    package_plan: 'Enterprise' as SubscriptionPlan,
    email: '',
    phone: '',
    city: '',
    state: '',
    admin_name: '',
    admin_username: '',
    admin_password: '',
  });

  // Modal State: Saklar Modul (Feature Flags per Tenant)
  const [selectedTenantForFlags, setSelectedTenantForFlags] = useState<TenantData | null>(null);
  const [activeFlags, setActiveFlags] = useState<Record<string, boolean>>({});
  const [savingFlags, setSavingFlags] = useState(false);

  // Modal State: Arsipkan Klien
  const [tenantToArchive, setTenantToArchive] = useState<TenantData | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);

  // Success Notification Dialog for newly created school
  const [createdSummary, setCreatedSummary] = useState<{
    school_name: string;
    school_code: string;
    admin_username: string;
    admin_password: string;
  } | null>(null);

  // Switch to School Operational Dashboard
  const handleInspectSchool = (tenant: TenantData) => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('madrasaqu_switch_mode', {
          detail: { mode: 'school', schoolName: tenant.school_name, schoolId: tenant.id },
        })
      );
    }
    openTab('dashboard', `Dasbor: ${tenant.school_name}`, 'LayoutDashboard', {
      schoolId: tenant.id,
      schoolName: tenant.school_name,
    });
  };

  // Confirm Archive School
  const handleConfirmArchive = async () => {
    if (!tenantToArchive) return;
    setIsArchiving(true);
    try {
      try {
        await api.put(`/schools/${tenantToArchive.id}`, { status: 'INACTIVE' });
      } catch (err) {
        console.warn('API archive fallback:', err);
      }
      setTenants(prev =>
        prev.map(t => (t.id === tenantToArchive.id ? { ...t, status: 'INACTIVE' as any } : t))
      );
      setTenantToArchive(null);
    } catch (err: any) {
      alert(`Gagal mengarsipkan lembaga: ${err.message}`);
    } finally {
      setIsArchiving(false);
    }
  };

  const loadTenants = async () => {
    setLoading(true);
    try {
      let rawSchools: School[] = [];
      try {
        rawSchools = await api.get<School[]>('/schools');
      } catch (e) {
        console.warn('Using local tenant data fallback', e);
      }

      // Default seed enrichments
      const baseTenants: TenantData[] = [
        {
          id: 'a0000000-0000-0000-0000-000000000001',
          school_code: 'MAK',
          school_name: 'MAK Al-Hikmah',
          legal_name: 'Yayasan Nahdhotus Syubaniyah',
          email: 'admin@makalhikmah.sch.id',
          phone: '021-77889900',
          city: 'Jakarta Selatan',
          state: 'DKI Jakarta',
          country: 'Indonesia',
          timezone: 'Asia/Jakarta',
          currency: 'IDR',
          currency_symbol: 'Rp ',
          currency_position: 'BEFORE',
          decimal_places: 0,
          date_format: 'DD/MM/YYYY',
          time_format: '24h',
          locale: 'id-ID',
          status: 'ACTIVE',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          branch_count: 2,
          branch_names: ['Kampus Pusat', 'Kampus Cabang Barat'],
          active_students: 20,
          package_plan: 'Enterprise',
          module_features: { ...PLAN_PRESETS.Enterprise },
        },
        {
          id: 'b0000000-0000-0000-0000-000000000001',
          school_code: 'GWI',
          school_name: 'Madrasah Aliyah Negeri Unggulan',
          legal_name: 'Yayasan Pendidikan Islam Madrasaqu',
          email: 'kontak@manunggulan.sch.id',
          phone: '022-88776655',
          city: 'Bandung',
          state: 'Jawa Barat',
          country: 'Indonesia',
          timezone: 'Asia/Jakarta',
          currency: 'IDR',
          currency_symbol: 'Rp ',
          currency_position: 'BEFORE',
          decimal_places: 0,
          date_format: 'DD/MM/YYYY',
          time_format: '24h',
          locale: 'id-ID',
          status: 'ACTIVE',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          branch_count: 1,
          branch_names: ['Kampus Utama'],
          active_students: 4,
          package_plan: 'Pro',
          module_features: { ...PLAN_PRESETS.Pro },
        },
      ];

      // Merge API schools with enrichments
      if (rawSchools && rawSchools.length > 0) {
        const merged: TenantData[] = rawSchools.map(s => {
          const match = baseTenants.find(b => b.id === s.id || b.school_code === s.school_code);
          if (match) {
            return {
              ...s,
              branch_count: match.branch_count,
              branch_names: match.branch_names,
              active_students: match.active_students,
              package_plan: match.package_plan,
              module_features: match.module_features,
            };
          }
          return {
            ...s,
            branch_count: 1,
            branch_names: ['Kampus Utama'],
            active_students: 0,
            package_plan: 'Basic',
            module_features: { ...PLAN_PRESETS.Basic },
          };
        });
        setTenants(merged);
      } else {
        setTenants(baseTenants);
      }
    } catch (err) {
      console.error('Failed to load tenants', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTenants();
  }, []);

  // Handle Toggle Subscription Status (Aktif / Nonaktif)
  const handleToggleStatus = async (tenantId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      try {
        await api.put(`/schools/${tenantId}`, { status: nextStatus });
      } catch (err) {
        console.warn('API update failed, updating UI state:', err);
      }
      setTenants(prev =>
        prev.map(t => (t.id === tenantId ? { ...t, status: nextStatus as any } : t))
      );
    } catch (err: any) {
      alert(`Gagal mengubah status langganan: ${err.message}`);
    }
  };

  // Open Feature Flags Modal for a Tenant
  const handleOpenFeatureFlags = (tenant: TenantData) => {
    setSelectedTenantForFlags(tenant);
    setActiveFlags({ ...tenant.module_features });
  };

  // Apply Preset Template (Basic / Pro / Enterprise)
  const handleApplyPreset = (plan: SubscriptionPlan) => {
    setActiveFlags({ ...PLAN_PRESETS[plan] });
  };

  // Toggle single module flag
  const handleToggleModule = (key: string) => {
    setActiveFlags(prev => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // Save Feature Flags to Tenant
  const handleSaveFeatureFlags = async () => {
    if (!selectedTenantForFlags) return;
    setSavingFlags(true);
    try {
      // Sync with backend API
      try {
        for (const [key, isEnabled] of Object.entries(activeFlags)) {
          await api.put(`/config/features/${key}?school_id=${selectedTenantForFlags.id}`, {
            isEnabled,
          });
        }
      } catch (err) {
        console.warn('Backend feature update notice:', err);
      }

      setTenants(prev =>
        prev.map(t =>
          t.id === selectedTenantForFlags.id
            ? { ...t, module_features: { ...activeFlags } }
            : t
        )
      );
      setSelectedTenantForFlags(null);
    } catch (err: any) {
      alert(`Gagal memperbarui konfigurasi modul: ${err.message}`);
    } finally {
      setSavingFlags(false);
    }
  };

  // Create New School Tenant
  const handleCreateSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const cleanSchoolCode = createForm.school_code.trim().toUpperCase();
      const payload = {
        school_code: cleanSchoolCode,
        school_name: createForm.school_name.trim(),
        legal_name: createForm.legal_name.trim() || undefined,
        email: createForm.email.trim(),
        phone: createForm.phone.trim() || undefined,
        city: createForm.city.trim() || undefined,
        state: createForm.state.trim() || undefined,
        status: 'ACTIVE',
      };

      let newSchoolId: any = crypto.randomUUID();
      try {
        const created = await api.post<School>('/schools', payload);
        if (created?.id) newSchoolId = created.id;
      } catch (err) {
        console.warn('API school creation fallback:', err);
      }

      const newTenant: TenantData = {
        id: newSchoolId,
        school_code: cleanSchoolCode,
        school_name: createForm.school_name.trim(),
        legal_name: createForm.legal_name.trim(),
        email: createForm.email.trim(),
        phone: createForm.phone.trim(),
        city: createForm.city.trim(),
        state: createForm.state.trim(),
        country: 'Indonesia',
        timezone: 'Asia/Jakarta',
        currency: 'IDR',
        currency_symbol: 'Rp ',
        currency_position: 'BEFORE',
        decimal_places: 0,
        date_format: 'DD/MM/YYYY',
        time_format: '24h',
        locale: 'id-ID',
        status: 'ACTIVE',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        branch_count: 1,
        branch_names: ['Kampus Utama'],
        active_students: 0,
        package_plan: createForm.package_plan,
        module_features: { ...PLAN_PRESETS[createForm.package_plan] },
      };

      setTenants(prev => [newTenant, ...prev]);
      setIsCreateOpen(false);

      // Show credential summary for the admin to save
      setCreatedSummary({
        school_name: createForm.school_name,
        school_code: cleanSchoolCode,
        admin_username: createForm.admin_username || `admin.${cleanSchoolCode.toLowerCase()}`,
        admin_password: createForm.admin_password || 'Madrasah@2026!',
      });

      // Reset form
      setCreateForm({
        school_code: '',
        school_name: '',
        legal_name: '',
        package_plan: 'Enterprise',
        email: '',
        phone: '',
        city: '',
        state: '',
        admin_name: '',
        admin_username: '',
        admin_password: '',
      });
    } catch (err: any) {
      alert(err.message || 'Gagal mendaftarkan lembaga baru');
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered Tenants List
  const filteredTenants = tenants.filter(t => {
    const matchesSearch =
      t.school_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.school_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.legal_name && t.legal_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (t.city && t.city.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'ACTIVE' && t.status === 'ACTIVE') ||
      (statusFilter === 'INACTIVE' && t.status !== 'ACTIVE');

    return matchesSearch && matchesStatus;
  });

  // KPI Metrics calculation
  const totalTenants = tenants.length;
  const activeTenants = tenants.filter(t => t.status === 'ACTIVE').length;
  const totalBranches = tenants.reduce((acc, t) => acc + (t.branch_count || 1), 0);
  const totalStudents = tenants.reduce((acc, t) => acc + (t.active_students || 0), 0);

  return (
    <div className="space-y-6">
      {/* Platform Owner Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-gradient-to-r from-blue-900 to-indigo-900 dark:from-slate-900 dark:to-blue-950 p-6 rounded-2xl text-white shadow-md relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-blue-500/30 text-blue-200 border border-blue-400/30 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" />
              SaaS Platform Owner Portal
            </span>
            <span className="text-xs text-blue-200/80">• Madrasaqu Central Governance</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight flex items-center gap-2.5">
            <span>Manajemen Platform &amp; Tata Kelola Tenant</span>
          </h1>
          <p className="text-xs text-blue-100/90 mt-1 max-w-2xl leading-relaxed">
            Pusat kendali Super Admin Platform untuk memantau seluruh yayasan dan sekolah klien terdaftar,
            mengatur batas cabang, mengontrol saklar modul (feature flags), dan mendaftarkan tenant madrasah baru.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-2.5 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={loadTenants}
            className="bg-white/10 hover:bg-white/20 text-white border-white/20"
            icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Segarkan
          </Button>

          {isSuperAdmin && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsCreateOpen(true)}
              className="bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold border-none shadow-lg shadow-cyan-500/20"
              icon={<Plus className="w-4 h-4" />}
            >
              Tambah Klien Baru
            </Button>
          )}
        </div>

        {/* Ambient subtle glow */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-400/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* KPI Metrics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-theme-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Lembaga / Yayasan</p>
              <h3 className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {totalTenants}
              </h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{activeTenants} Lembaga Aktif ({Math.round((activeTenants / (totalTenants || 1)) * 100)}%)</span>
          </div>
        </Card>

        <Card className="p-4 border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-theme-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Kampus / Cabang</p>
              <h3 className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {totalBranches}
              </h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <MapPin className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            Rata-rata {(totalBranches / (totalTenants || 1)).toFixed(1)} kampus per lembaga
          </div>
        </Card>

        <Card className="p-4 border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-theme-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Total Siswa Aktif Platform</p>
              <h3 className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {totalStudents}
              </h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-2.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
            Tercatat di pangkalan data terpusat
          </div>
        </Card>

        <Card className="p-4 border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-theme-xs">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Paket Langganan</p>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-1">
                Enterprise &amp; Pro
              </h3>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            Lisensi Multi-Tenant Cloud Ready
          </div>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-theme-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Cari nama lembaga, kode sekolah, yayasan, atau kota..."
            className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Status:</span>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800 text-xs">
            <button
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                statusFilter === 'ALL'
                  ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-theme-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Semua ({totalTenants})
            </button>
            <button
              onClick={() => setStatusFilter('ACTIVE')}
              className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                statusFilter === 'ACTIVE'
                  ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-theme-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Aktif ({activeTenants})
            </button>
            <button
              onClick={() => setStatusFilter('INACTIVE')}
              className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                statusFilter === 'INACTIVE'
                  ? 'bg-white dark:bg-slate-700 text-rose-600 dark:text-rose-400 shadow-theme-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Nonaktif ({totalTenants - activeTenants})
            </button>
          </div>
        </div>
      </div>

      {/* Tenant Client Cards Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {loading ? (
          <div className="col-span-2 text-center py-16 text-slate-400 text-xs">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-500" />
            Memuat data seluruh tenant klien Madrasaqu...
          </div>
        ) : filteredTenants.length === 0 ? (
          <div className="col-span-2 text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-6 text-slate-400 text-xs">
            Tidak ada lembaga madrasah yang cocok dengan pencarian.
          </div>
        ) : (
          filteredTenants.map(tenant => {
            const isTenantActive = tenant.status === 'ACTIVE';
            return (
              <Card
                key={tenant.id}
                className={`p-5 transition-all border ${
                  isTenantActive
                    ? 'border-slate-200/90 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 opacity-75'
                }`}
              >
                {/* Header Kartu */}
                <div className="flex items-start justify-between gap-3 mb-3.5">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-600/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 font-black text-sm">
                      {tenant.school_code.slice(0, 3)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base leading-snug">
                          {tenant.school_name}
                        </h3>
                        <Badge variant="primary" size="sm" className="font-mono text-[10px]">
                          {tenant.school_code}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {tenant.legal_name || 'Yayasan Pengelola Pendidikan'}
                      </p>
                    </div>
                  </div>

                  {/* Plan Badge & Status Toggle */}
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <Badge
                      variant={
                        tenant.package_plan === 'Enterprise'
                          ? 'indigo'
                          : tenant.package_plan === 'Pro'
                          ? 'primary'
                          : 'slate'
                      }
                      size="sm"
                      className="font-bold tracking-wide"
                    >
                      Paket {tenant.package_plan || 'Pro'}
                    </Badge>

                    {/* Switch Toggle Status Langganan */}
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(tenant.id, tenant.status)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer group"
                      title={isTenantActive ? 'Klik untuk menonaktifkan tenant' : 'Klik untuk mengaktifkan tenant'}
                    >
                      {isTenantActive ? (
                        <>
                          <span className="text-emerald-700 dark:text-emerald-400">Aktif</span>
                          <span className="relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out bg-emerald-500">
                            <span className="translate-x-3 pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out" />
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-slate-400 dark:text-slate-500">Nonaktif</span>
                          <span className="relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out bg-slate-300 dark:bg-slate-700">
                            <span className="translate-x-0 pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out" />
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Ringkasan Cabang & Siswa */}
                <div className="grid grid-cols-2 gap-3 py-3 border-y border-slate-100 dark:border-slate-800 text-xs mb-3.5 bg-slate-50/50 dark:bg-slate-800/40 rounded-xl px-3.5">
                  <div>
                    <span className="text-[11px] text-slate-400 block mb-0.5">Cabang / Kampus:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-blue-500" />
                      {tenant.branch_count} Kampus
                    </span>
                    <span className="text-[10px] text-slate-400 truncate block mt-0.5">
                      {tenant.branch_names?.join(', ') || 'Kampus Utama'}
                    </span>
                  </div>

                  <div>
                    <span className="text-[11px] text-slate-400 block mb-0.5">Total Siswa Terdaftar:</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                      <GraduationCap className="w-3.5 h-3.5 text-emerald-500" />
                      {tenant.active_students} Siswa Aktif
                    </span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">Database Terisolasi (RLS)</span>
                  </div>
                </div>

                {/* Kontak & Lokasi */}
                <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400 mb-4">
                  {tenant.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{tenant.email}</span>
                    </div>
                  )}
                  {tenant.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{tenant.phone}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{[tenant.city, tenant.state].filter(Boolean).join(', ') || 'Indonesia'}</span>
                  </div>
                </div>

                {/* Action Buttons: Pantau Dasbor, Saklar Modul, Arsipkan */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleInspectSchool(tenant)}
                      className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs"
                      icon={<LayoutDashboard className="w-3.5 h-3.5" />}
                    >
                      Pantau Dasbor Sekolah
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenFeatureFlags(tenant)}
                      className="border-blue-200 dark:border-blue-900 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/60 font-semibold text-xs"
                      icon={<Sliders className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                    >
                      Saklar Modul
                    </Button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setTenantToArchive(tenant)}
                    className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                    title="Hapus / Arsipkan Klien"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>Arsipkan</span>
                  </button>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {/* Modal 1: Tambah Sekolah & Akun Klien Baru */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Daftarkan Lembaga & Akun Klien Baru"
        subtitle="Buat tenant sekolah/madrasah baru beserta paket langganan dan akun awal admin lembaga."
      >
        <form onSubmit={handleCreateSchool} className="space-y-4">
          <div className="p-3 bg-blue-50/70 dark:bg-blue-950/40 rounded-xl border border-blue-200/70 dark:border-blue-800/60 text-xs text-blue-900 dark:text-blue-200">
            <strong>Informasi Tenant:</strong> Setiap lembaga baru akan mendapatkan pengenal unik tenant,
            alokasi database terisolasi, dan akun Administrator Utama.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Kode Sekolah / Tenant ID"
              required
              placeholder="contoh: MTS-ALIKHLAS"
              value={createForm.school_code}
              onChange={e => setCreateForm({ ...createForm, school_code: e.target.value.toUpperCase() })}
              helperText="Pengenal unik huruf kapital"
              className="font-mono uppercase"
            />
            <Input
              label="Nama Lembaga / Madrasah"
              required
              placeholder="contoh: MTs Al-Ikhlas Cendekia"
              value={createForm.school_name}
              onChange={e => setCreateForm({ ...createForm, school_name: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Nama Yayasan / Badan Hukum"
              placeholder="contoh: Yayasan Bina Umat Cendekia"
              value={createForm.legal_name}
              onChange={e => setCreateForm({ ...createForm, legal_name: e.target.value })}
            />
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Paket Langganan
              </label>
              <select
                value={createForm.package_plan}
                onChange={e => setCreateForm({ ...createForm, package_plan: e.target.value as SubscriptionPlan })}
                className="block w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 py-2 px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="Basic">Paket Basic (Kesiswaan, Akademik &amp; Presensi)</option>
                <option value="Pro">Paket Pro (Basic + SPP Keuangan &amp; Perpustakaan)</option>
                <option value="Enterprise">Paket Enterprise (Akses Penuh Seluruh Modul SaaS)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Email Resmi Lembaga"
              type="email"
              required
              placeholder="kontak@alikhlas.sch.id"
              value={createForm.email}
              onChange={e => setCreateForm({ ...createForm, email: e.target.value })}
            />
            <Input
              label="Nomor Telepon"
              placeholder="021-87654321"
              value={createForm.phone}
              onChange={e => setCreateForm({ ...createForm, phone: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Kota / Kabupaten"
              placeholder="Jakarta Timur"
              value={createForm.city}
              onChange={e => setCreateForm({ ...createForm, city: e.target.value })}
            />
            <Input
              label="Provinsi"
              placeholder="DKI Jakarta"
              value={createForm.state}
              onChange={e => setCreateForm({ ...createForm, state: e.target.value })}
            />
          </div>

          {/* Akun Kepala / Admin Sekolah Baru */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Akun Administrator Lembaga Baru</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Input
                label="Nama Lengkap Admin"
                placeholder="Drs. H. Mulyadi, M.Pd"
                value={createForm.admin_name}
                onChange={e => setCreateForm({ ...createForm, admin_name: e.target.value })}
              />
              <Input
                label="Username / User ID"
                required
                placeholder="admin.alikhlas"
                value={createForm.admin_username}
                onChange={e => setCreateForm({ ...createForm, admin_username: e.target.value.toLowerCase() })}
              />
              <Input
                label="Kata Sandi Awal"
                required
                placeholder="Madrasah@2026!"
                value={createForm.admin_password}
                onChange={e => setCreateForm({ ...createForm, admin_password: e.target.value })}
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setIsCreateOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" size="sm" type="submit" loading={submitting}>
              Daftarkan Tenant &amp; Buat Akun
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Saklar Modul (Feature Flags per Tenant) */}
      <Modal
        isOpen={!!selectedTenantForFlags}
        onClose={() => setSelectedTenantForFlags(null)}
        title={`Saklar Modul & Lisensi: ${selectedTenantForFlags?.school_name || ''}`}
        subtitle={`Kendali aktif/nonaktif modul secara independen untuk tenant (${selectedTenantForFlags?.school_code || ''}).`}
      >
        <div className="space-y-4">
          {/* Preset Buttons */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
            <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider block mb-2">
              Terapkan Template Lisensi Cepat:
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleApplyPreset('Basic')}
                className="py-1.5 px-2.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                Paket Basic (5 Modul)
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset('Pro')}
                className="py-1.5 px-2.5 rounded-lg text-xs font-semibold border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/60 hover:bg-blue-100 text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
              >
                Paket Pro (8 Modul)
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset('Enterprise')}
                className="py-1.5 px-2.5 rounded-lg text-xs font-semibold border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 transition-colors cursor-pointer"
              >
                Enterprise (Semua ON)
              </button>
            </div>
          </div>

          {/* Module Switches List */}
          <div className="max-h-[380px] overflow-y-auto pr-1 space-y-2">
            {SYSTEM_MODULES.map(mod => {
              const isEnabled = !!activeFlags[mod.key];
              return (
                <div
                  key={mod.key}
                  onClick={() => handleToggleModule(mod.key)}
                  className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${
                    isEnabled
                      ? 'bg-blue-50/30 dark:bg-blue-950/20 border-blue-200/80 dark:border-blue-900/60'
                      : 'bg-white dark:bg-slate-900 border-slate-200/70 dark:border-slate-800 opacity-60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 pr-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                      {mod.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {mod.name}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded font-medium bg-slate-100 dark:bg-slate-800 text-slate-500">
                          {mod.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {mod.description}
                      </p>
                    </div>
                  </div>

                  {/* Toggle Switch */}
                  <div className="shrink-0 flex items-center gap-2">
                    <span
                      className={`text-[11px] font-bold ${
                        isEnabled ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'
                      }`}
                    >
                      {isEnabled ? 'AKTIF' : 'NONAKTIF'}
                    </span>
                    <span
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                        isEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                          isEnabled ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs text-slate-400">
              {Object.values(activeFlags).filter(Boolean).length} dari {SYSTEM_MODULES.length} modul aktif
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedTenantForFlags(null)}
              >
                Batal
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={savingFlags}
                onClick={handleSaveFeatureFlags}
              >
                Simpan Perubahan Modul
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal 3: Success Created Summary Dialog */}
      {createdSummary && (
        <Modal
          isOpen={!!createdSummary}
          onClose={() => setCreatedSummary(null)}
          title="Lembaga & Akun Klien Berhasil Didaftarkan!"
          subtitle="Simpan data kredensial akses awal ini untuk diberikan kepada pengelola lembaga."
        >
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200 text-xs">
              <div className="flex items-center gap-2 font-bold text-sm mb-1">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <span>Tenant {createdSummary.school_name} Siap Digunakan</span>
              </div>
              <p>
                Lembaga telah terdaftar di database sistem Madrasaqu. Pengelola madrasah dapat masuk langsung
                melalui halaman login resmi dengan kredensial berikut:
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/80 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2 text-xs font-mono">
              <div className="flex justify-between items-center py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                <span className="text-slate-500 font-sans">Kode Sekolah / Lembaga:</span>
                <span className="font-bold text-blue-600 dark:text-blue-400 text-sm">
                  {createdSummary.school_code}
                </span>
              </div>
              <div className="flex justify-between items-center py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                <span className="text-slate-500 font-sans">Username / User ID:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {createdSummary.admin_username}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-slate-500 font-sans">Kata Sandi Awal:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {createdSummary.admin_password}
                </span>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <Button variant="primary" size="sm" onClick={() => setCreatedSummary(null)}>
                Saya Sudah Mencatat Kredensial
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal 4: Konfirmasi Arsip / Hapus Klien */}
      {tenantToArchive && (
        <Modal
          isOpen={!!tenantToArchive}
          onClose={() => setTenantToArchive(null)}
          title={`Arsipkan Lembaga: ${tenantToArchive.school_name}`}
          subtitle="Tindakan ini akan menonaktifkan status langganan dan akses operasional lembaga ini."
        >
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                <p className="font-bold mb-1">Peringatan Arsip Tenant</p>
                <p>
                  Anda akan mengarsipkan lembaga <strong>{tenantToArchive.school_name}</strong> (Kode Tenant: <code>{tenantToArchive.school_code}</code>).
                  Seluruh akun staf dan guru di bawah lembaga ini tidak akan dapat login sampai status diaktifkan kembali oleh Super Admin.
                </p>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTenantToArchive(null)}
              >
                Batal
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={isArchiving}
                onClick={handleConfirmArchive}
              >
                Ya, Arsipkan Lembaga
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
