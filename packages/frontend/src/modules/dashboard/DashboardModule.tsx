// ========================================================================
// DashboardModule - Madrasaqu Rich Animated Analytics Dashboard
// Inspired by TailAdmin & Clerio/ChatFlow Modern Blue & White Aesthetics
// Includes:
// - Compact Greeting Header with Date & Campus Info
// - 4 KPI Metric Cards with Count-Up Animations & Badges
// - 12-Month Rounded Bar Chart for SPP Revenue
// - Semi-Circle Radial Target Gauge with Live Progress
// - Smooth Spline Area Chart for Attendance Trends + Donut Status Chart
// - Recent SPP Transactions Table + Quick Action Shortcuts
// ========================================================================

import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  GraduationCap,
  Users,
  CreditCard,
  CalendarCheck,
  UserCheck,
  UserPlus,
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  School,
  MapPin,
  Clock,
  Sparkles,
  BookOpen,
  Receipt,
  Calendar,
  Layers,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  FileSpreadsheet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { api } from '../../api/client.js';
import { useCurrency } from '../../utils/currency.js';
import { Badge } from '../../components/common/Badge.js';
import { useTheme } from '../../context/ThemeContext.js';
import { usePermission } from '../../hooks/usePermission.js';

// ------------------------------------------------------------------------
// Custom Count-Up Animation Hook
// Smoothly animates numbers from 0 to target with ease-out cubic curve
// ------------------------------------------------------------------------
function useCountUp(target: number, duration: number = 1000): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (target <= 0) {
      setValue(0);
      return;
    }

    let startTimestamp: number | null = null;
    let animationFrameId: number;

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const elapsed = timestamp - startTimestamp;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(easeProgress * target * 10) / 10);

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(step);
      } else {
        setValue(target);
      }
    };

    animationFrameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationFrameId);
  }, [target, duration]);

  return value;
}

// ------------------------------------------------------------------------
// Types
// ------------------------------------------------------------------------
interface TransactionItem {
  id: string;
  studentName: string;
  studentNis: string;
  className: string;
  feeTitle: string;
  paymentDate: string;
  paymentMethod: string;
  amount: number;
  status: 'LUNAS' | 'CICILAN' | 'MENUNGGU';
}

interface MonthlyRevenueItem {
  month: string;
  amount: number;
  target: number;
  percentage: number;
}

export const DashboardModule: React.FC = () => {
  const { userContext, activeBranch, isDemoMode } = useAuth();
  const { format } = useCurrency();
  const { openTab } = useWorkspace();
  const { isDark } = useTheme();
  const { hasPermission } = usePermission();

  // Loading & Refresh State
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const hasOperationalRole = userContext?.roles?.some(role =>
    ['SCHOOL_DIRECTOR', 'SCHOOL_ADMIN', 'BRANCH_ADMIN', 'SUPER_ADMIN', 'TEACHER'].includes(role.code));
  const isStudent = !isDemoMode && (userContext?.roles?.some(role => role.code === 'STUDENT') ||
    (!hasOperationalRole && userContext?.user_type_code === 'STUDENT'));
  const isParent = !isDemoMode && !hasOperationalRole &&
    (userContext?.user_type_code === 'PARENT' || userContext?.roles?.some(role => role.code === 'PARENT'));
  const isTeacherOnly = !isDemoMode && userContext?.roles?.some((role: any) => role.code === 'TEACHER') && !userContext?.roles?.some((role: any) => ['SCHOOL_DIRECTOR', 'SCHOOL_ADMIN', 'BRANCH_ADMIN', 'SUPER_ADMIN'].includes(role.code));

  // Active Tab for Attendance Area Chart: 'semua' | 'siswa' | 'guru'
  const [attendanceTab, setAttendanceTab] = useState<'semua' | 'siswa' | 'guru'>('semua');

  // Hover state for Bar Chart Tooltip
  const [hoveredBarIndex, setHoveredBarIndex] = useState<number | null>(null);

  // Hover state for Area Chart Point Tooltip
  const [hoveredAreaPoint, setHoveredAreaPoint] = useState<{ x: number; y: number; label: string; rate: number } | null>(null);

  // Dashboard Data State
  const [kpiData, setKpiData] = useState(() => isDemoMode ? {
    activeStudents: 1280,
    monthCollection: 148500000,
    attendanceRate: 96.8,
    ppdbApplicants: 342,
    targetAmount: 189000000,
    overdueAmount: 40500000,
  } : { activeStudents: 0, monthCollection: 0, attendanceRate: 0, ppdbApplicants: 0, targetAmount: 0, overdueAmount: 0 });
  const [userDataAvailable, setUserDataAvailable] = useState(isDemoMode);
  const [financialDataAvailable, setFinancialDataAvailable] = useState(isDemoMode);
  const [paymentsDataAvailable, setPaymentsDataAvailable] = useState(isDemoMode);

  const [monthlyRevenues, setMonthlyRevenues] = useState<MonthlyRevenueItem[]>(isDemoMode ? [
    { month: 'Jan', amount: 112000000, target: 120000000, percentage: 93 },
    { month: 'Feb', amount: 124500000, target: 125000000, percentage: 99 },
    { month: 'Mar', amount: 118000000, target: 125000000, percentage: 94 },
    { month: 'Apr', amount: 156000000, target: 140000000, percentage: 111 },
    { month: 'Mei', amount: 108000000, target: 130000000, percentage: 83 },
    { month: 'Jun', amount: 98000000, target: 120000000, percentage: 81 },
    { month: 'Jul', amount: 165000000, target: 150000000, percentage: 110 },
    { month: 'Agu', amount: 142000000, target: 140000000, percentage: 101 },
    { month: 'Sep', amount: 138000000, target: 140000000, percentage: 98 },
    { month: 'Okt', amount: 145000000, target: 145000000, percentage: 100 },
    { month: 'Nov', amount: 148500000, target: 150000000, percentage: 99 },
    { month: 'Des', amount: 135000000, target: 140000000, percentage: 96 },
  ] : []);

  const [recentTransactions, setRecentTransactions] = useState<TransactionItem[]>(isDemoMode ? [
    {
      id: 'tx-1',
      studentName: 'Muhammad Farhan Al-Ghifari',
      studentNis: '20241001',
      className: 'X-IPA 1',
      feeTitle: 'SPP Bulan November 2026',
      paymentDate: 'Hari ini, 10:24',
      paymentMethod: 'Virtual Account BCA',
      amount: 450000,
      status: 'LUNAS',
    },
    {
      id: 'tx-2',
      studentName: 'Aisyah Nur Rahmah',
      studentNis: '20241042',
      className: 'XI-IPA 2',
      feeTitle: 'Infaq Sarpras & Gedung',
      paymentDate: 'Hari ini, 09:15',
      paymentMethod: 'Tunai Kasir',
      amount: 750000,
      status: 'LUNAS',
    },
    {
      id: 'tx-3',
      studentName: 'Fathur Rahman Hakim',
      studentNis: '20230819',
      className: 'XII-IPS 1',
      feeTitle: 'SPP + Biaya Ujian Akhir',
      paymentDate: 'Kemarin, 14:40',
      paymentMethod: 'Transfer Mandiri',
      amount: 600000,
      status: 'CICILAN',
    },
    {
      id: 'tx-4',
      studentName: 'Siti Sarah Zulaikha',
      studentNis: '20241105',
      className: 'X-Agama 1',
      feeTitle: 'SPP Bulan November 2026',
      paymentDate: 'Kemarin, 11:05',
      paymentMethod: 'QRIS Madrasaqu',
      amount: 450000,
      status: 'LUNAS',
    },
    {
      id: 'tx-5',
      studentName: 'Ahmad Bilal Al-Ayyubi',
      studentNis: '20250912',
      className: 'X-IPA 3',
      feeTitle: 'Pendaftaran Ulang Siswa Baru',
      paymentDate: '20 Nov, 16:30',
      paymentMethod: 'Virtual Account BSI',
      amount: 1200000,
      status: 'LUNAS',
    },
  ] : []);
  const [totalTeachers, setTotalTeachers] = useState(0);

  // Fetch real data from backend endpoints when available
  useEffect(() => {
    async function loadData() {
      if (isStudent || isParent) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const [usersRes, teacherStudentsRes, feesRes, paymentsRes] = await Promise.all([
          hasPermission('users.view') ? api.get<any[]>('/users').catch(() => null) : Promise.resolve(null),
          isTeacherOnly ? api.get<any[]>('/people/students').catch(() => null) : Promise.resolve(null),
          hasPermission('fees.read') ? api.get<any>('/fees/dashboard').catch(() => null) : Promise.resolve(null),
          hasPermission('fees.read') ? api.get<any[]>('/fees/receipts').catch(() => null) : Promise.resolve(null),
        ]);
        setUserDataAvailable(isDemoMode || Array.isArray(usersRes) || Array.isArray(teacherStudentsRes));
        setFinancialDataAvailable(isDemoMode || feesRes !== null);
        setPaymentsDataAvailable(isDemoMode || Array.isArray(paymentsRes));

        const totalStudents = isDemoMode
          ? (Array.isArray(usersRes) && usersRes.length > 50
            ? usersRes.filter((u: any) => u.user_type_code === 'STUDENT' || u.user_type?.code === 'STUDENT').length || 1280
            : 1280)
          : isTeacherOnly && Array.isArray(teacherStudentsRes)
            ? teacherStudentsRes.length
            : Array.isArray(usersRes)
              ? usersRes.filter((u: any) => u.user_type_code === 'STUDENT' || u.user_type?.code === 'STUDENT').length
              : 0;
        setTotalTeachers(Array.isArray(usersRes)
          ? usersRes.filter((u: any) => u.user_type_code === 'TEACHER' || u.user_type?.code === 'TEACHER').length
          : 0);

        let collectionMonth = isDemoMode ? 148500000 : 0;
        let targetTotal = isDemoMode ? 189000000 : 0;
        let overdueTotal = isDemoMode ? 40500000 : 0;

        if (feesRes) {
          const monthValue = Number(feesRes.month_collection ?? feesRes.monthCollection ?? 0);
          const targetValue = Number(feesRes.total_demand ?? feesRes.totalDemand ?? 0);
          const overdueValue = Number(feesRes.total_overdue ?? feesRes.totalOverdue ?? 0);
          if (!isDemoMode || monthValue > 0) collectionMonth = monthValue;
          if (!isDemoMode || targetValue > 0) targetTotal = targetValue;
          if (!isDemoMode || overdueValue > 0) overdueTotal = overdueValue;
        }

        setKpiData({
          activeStudents: totalStudents,
          monthCollection: collectionMonth,
          attendanceRate: isDemoMode ? 96.8 : 0,
          ppdbApplicants: isDemoMode ? 342 : 0,
          targetAmount: targetTotal,
          overdueAmount: overdueTotal,
        });

        if (Array.isArray(paymentsRes) && paymentsRes.length > 0) {
          const mappedTx: TransactionItem[] = paymentsRes.slice(0, 5).map((r: any, idx: number) => ({
            id: r.id || `tx-${idx}`,
            studentName: r.student?.full_name ||
              [r.student?.first_name, r.student?.last_name].filter(Boolean).join(' ') ||
              (isDemoMode ? `Siswa Terdaftar #${idx + 1}` : 'Siswa'),
            studentNis: r.admission_number || r.roll_number || (isDemoMode ? `2024${1000 + idx}` : '—'),
            className: [r.class_name, r.section_name].filter(Boolean).join(' • ') || (isDemoMode ? 'X-IPA 1' : '—'),
            feeTitle: 'Pembayaran biaya pendidikan',
            paymentDate: r.receipt_date || r.payment?.payment_date || (isDemoMode ? 'Hari ini' : '—'),
            paymentMethod: r.payment?.payment_mode || (isDemoMode ? 'Virtual Account' : '—'),
            amount: Number(r.total_amount || (isDemoMode ? 450000 : 0)),
            status: r.payment?.status === 'SUCCESS' ? 'LUNAS' : r.payment?.status === 'PARTIAL' ? 'CICILAN' : 'MENUNGGU',
          }));
          setRecentTransactions(mappedTx);
        } else if (!isDemoMode) {
          setRecentTransactions([]);
        }
      } catch (err) {
        console.warn('[Dashboard] Fallback data active:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [userContext?.school_id, activeBranch?.id, refreshKey, isStudent, isParent, isTeacherOnly]);

  // Target Gauge Completion Ratio
  const targetPercentage = useMemo(() => {
    if (kpiData.targetAmount <= 0) return 0;
    const pct = Math.round((kpiData.monthCollection / kpiData.targetAmount) * 1000) / 10;
    return Math.min(Math.max(pct, 10), 100);
  }, [kpiData.monthCollection, kpiData.targetAmount]);

  // Animated KPI numbers
  const animatedStudents = useCountUp(kpiData.activeStudents, 1100);
  const animatedRevenue = useCountUp(kpiData.monthCollection, 1200);
  const animatedAttendance = useCountUp(kpiData.attendanceRate, 1000);
  const animatedPpdb = useCountUp(kpiData.ppdbApplicants, 1100);
  const animatedGaugePct = useCountUp(targetPercentage, 1300);

  if (isStudent) {
    return (
      <div className="max-w-3xl mx-auto mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Selamat datang, {userContext?.username || 'Siswa'}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Jadwal pribadi belum tersedia di portal siswa. Hubungi sekolah untuk informasi jadwal pelajaran.</p>
      </div>
    );
  }

  if (isParent) {
    return (
      <div className="max-w-3xl mx-auto mt-8 space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Selamat datang, {userContext?.username || 'Orang Tua / Wali'}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Portal Wali Murid menampilkan pengumuman sekolah dan informasi terkait putra/putri Anda sesuai hak akses yang aktif.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => openTab('communication_inbox', 'Kotak Masuk', 'Inbox')}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
            >
              <span>Buka Kotak Masuk & Pengumuman</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // SVG Gauge Arc Calculation
  // Arc of 180 degrees from (25, 100) to (175, 100) with radius 75
  const arcRadius = 70;
  const arcLength = Math.PI * arcRadius; // ~219.9
  const animatedDashoffset = arcLength * (1 - Math.min(animatedGaugePct, 100) / 100);

  // Formatted Current Date in Indonesian
  const formattedToday = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date());
    } catch {
      return 'Minggu, 22 November 2026';
    }
  }, []);

  // Attendance Trend Data Points (7 Hari Pembelajaran Aktif)
  const attendanceTrendPoints = useMemo(() => {
    if (attendanceTab === 'siswa') {
      return [
        { label: 'Sen', rate: 97.2, count: 1244 },
        { label: 'Sel', rate: 98.1, count: 1256 },
        { label: 'Rab', rate: 96.4, count: 1234 },
        { label: 'Kam', rate: 97.8, count: 1252 },
        { label: 'Jum', rate: 95.9, count: 1228 },
        { label: 'Sab', rate: 96.8, count: 1239 },
        { label: 'Senin (Hari ini)', rate: 97.5, count: 1248 },
      ];
    }
    if (attendanceTab === 'guru') {
      return [
        { label: 'Sen', rate: 99.0, count: 48 },
        { label: 'Sel', rate: 100.0, count: 49 },
        { label: 'Rab', rate: 98.0, count: 47 },
        { label: 'Kam', rate: 100.0, count: 49 },
        { label: 'Jum', rate: 98.0, count: 47 },
        { label: 'Sab', rate: 99.0, count: 48 },
        { label: 'Senin (Hari ini)', rate: 100.0, count: 49 },
      ];
    }
    // Semua
    return [
      { label: 'Sen', rate: 97.3, count: 1292 },
      { label: 'Sel', rate: 98.2, count: 1305 },
      { label: 'Rab', rate: 96.5, count: 1281 },
      { label: 'Kam', rate: 97.9, count: 1301 },
      { label: 'Jum', rate: 96.0, count: 1275 },
      { label: 'Sab', rate: 96.9, count: 1287 },
      { label: 'Senin (Hari ini)', rate: 97.6, count: 1297 },
    ];
  }, [attendanceTab]);

  // Computed dynamic points for attendance chart with 100% exact mathematical alignment
  const attendanceChartData = useMemo(() => {
    const raw = attendanceTrendPoints;
    const n = raw.length;
    const startX = 35;
    const endX = 565;
    const stepX = (endX - startX) / (n - 1);

    // Compute coordinates: map rate between 94% (bottom = 150) and 100.5% (top = 40)
    const pts = raw.map((item, i) => {
      const x = startX + i * stepX;
      const clampedRate = Math.max(94, Math.min(100.5, item.rate));
      const y = 150 - ((clampedRate - 94) / (100.5 - 94)) * 110;
      return { x, y, item };
    });

    // Build Catmull-Rom spline converted to cubic Bézier
    let linePath = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(n - 1, i + 2)];

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      linePath += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }

    const areaPath = `${linePath} L ${pts[n - 1].x.toFixed(1)} 195 L ${pts[0].x.toFixed(1)} 195 Z`;

    return { pts, linePath, areaPath };
  }, [attendanceTrendPoints]);

  return (
    <div className="space-y-6 pb-8 font-sans">
      {/* -------------------------------------------------------------------- */}
      {/* 1. Header Salam Ringkas di Pojok Atas ala TailAdmin */}
      {/* -------------------------------------------------------------------- */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-theme-xs transition-colors">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20 ring-4 ring-blue-50 dark:ring-blue-950/50 shrink-0">
            <School className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg md:text-xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                Assalamu’alaikum, {userContext?.username || 'Pimpinan'}!
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
              <span>{formattedToday}</span>
              <span className="text-slate-300 dark:text-slate-600">•</span>
              <span className="font-semibold text-blue-600 dark:text-blue-400">{userContext?.school_name || 'Madrasaqu Digital Platform'}</span>
              {activeBranch && (
                <>
                  <span className="text-slate-300 dark:text-slate-600">•</span>
                  <span className="text-slate-600 dark:text-slate-300 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                    {activeBranch.location_name}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap sm:flex-nowrap pt-2.5 sm:pt-0 border-t border-slate-100 dark:border-slate-800 sm:border-0 shrink-0">
          <button
            type="button"
            onClick={() => setRefreshKey(k => k + 1)}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700/80 border border-slate-200/80 dark:border-slate-700 hover:border-blue-200 dark:hover:border-blue-700 rounded-xl transition-all shadow-2xs"
            title="Muat ulang data statistik"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600 dark:text-blue-400' : ''}`} />
            <span>Segarkan</span>
          </button>

          {(isDemoMode || (hasPermission('fees.read') && hasPermission('fees.payments.create'))) && <button
            type="button"
            onClick={() => openTab('fee_collection', 'Loket Pembayaran SPP', 'CreditCard')}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-xl transition-all shadow-sm shadow-blue-500/20"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Input SPP</span>
          </button>}
        </div>
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* 2. 4 Kartu KPI Sejajar dengan Animasi Count-Up & Lencana Persentase */}
      {/* -------------------------------------------------------------------- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 md:gap-5">
        {/* KPI 1: Total Siswa Aktif */}
        <div className="card-clean-hover p-4 sm:p-5 relative overflow-hidden group">
          {/* Baris 1: Header Judul Penuh + Ikon */}
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-relaxed">
              Total Siswa Aktif
            </span>
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-2xs">
              <GraduationCap className="w-4.5 h-4.5" />
            </div>
          </div>

          {/* Baris 2: Angka Utama */}
          <div className="mt-2.5">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight tabular-nums whitespace-nowrap">
              {userDataAvailable ? animatedStudents.toLocaleString('id-ID') : 'Belum tersedia'}
            </h2>
          </div>

          {/* Baris 3: Badge Persentase + Keterangan */}
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-lg border border-emerald-100 dark:border-emerald-800 shrink-0">
              <ArrowUpRight className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span>{isDemoMode ? '+8.4%' : 'Data saat ini'}</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Siswa terdaftar aktif</span>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>{isDemoMode ? <>Rombel Belajar: <strong className="text-slate-700 dark:text-slate-200">32 Rombel</strong></> : <>Jumlah Guru: <strong className="text-slate-700 dark:text-slate-200">{userDataAvailable ? totalTeachers.toLocaleString('id-ID') : 'Belum tersedia'}</strong></>}</span>
            <span className="text-blue-600 dark:text-blue-400 font-medium tabular-nums">{isDemoMode ? '99.2% Terverifikasi' : 'Data master'}</span>
          </div>
        </div>

        {/* KPI 2: Realisasi SPP Bulan Ini */}
        <div className="card-clean-hover p-4 sm:p-5 relative overflow-hidden group">
          {/* Baris 1: Header Judul Penuh + Ikon */}
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-relaxed">
              Realisasi SPP Bulan Ini
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-2xs">
              <CreditCard className="w-4.5 h-4.5" />
            </div>
          </div>

          {/* Baris 2: Angka Utama */}
          <div className="mt-2.5">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight tabular-nums whitespace-nowrap">
              {!isDemoMode && !financialDataAvailable ? 'Belum tersedia' : format(animatedRevenue)}
            </h2>
          </div>

          {/* Baris 3: Badge Persentase + Keterangan */}
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-lg border border-emerald-100 dark:border-emerald-800 shrink-0">
              <ArrowUpRight className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span>{isDemoMode ? '+12.1%' : 'Realisasi tersedia'}</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Target: {!isDemoMode && !financialDataAvailable ? 'Belum tersedia' : format(kpiData.targetAmount)}</span>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>{isDemoMode ? <>Kasir Masuk: <strong className="text-slate-700 dark:text-slate-200">894 Kuitansi</strong></> : <>Tunggakan: <strong>{financialDataAvailable ? format(kpiData.overdueAmount) : 'Belum tersedia'}</strong></>}</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-medium tabular-nums">{targetPercentage}% Capaian</span>
          </div>
        </div>

        {/* KPI 3: Tingkat Kehadiran */}
        <div className="card-clean-hover p-4 sm:p-5 relative overflow-hidden group">
          {/* Baris 1: Header Judul Penuh + Ikon */}
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-relaxed">
              Tingkat Kehadiran
            </span>
            <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-2xs">
              <CalendarCheck className="w-4.5 h-4.5" />
            </div>
          </div>

          {/* Baris 2: Angka Utama */}
          <div className="mt-2.5">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight tabular-nums whitespace-nowrap">
              {isDemoMode ? `${animatedAttendance.toFixed(1)}%` : 'Belum tersedia'}
            </h2>
          </div>

          {/* Baris 3: Badge Persentase + Keterangan */}
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-lg border border-emerald-100 dark:border-emerald-800 shrink-0">
              <ArrowUpRight className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span>{isDemoMode ? '+2.3%' : 'Presensi aktual belum tertaut'}</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Presensi harian madrasah</span>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>{isDemoMode ? <>Siswa Hadir: <strong className="text-slate-700 dark:text-slate-200">1.239 Siswa</strong></> : 'Data presensi belum tersedia'}</span>
            <span className="text-sky-600 dark:text-sky-400 font-medium tabular-nums">{isDemoMode ? 'Guru: 100%' : '—'}</span>
          </div>
        </div>

        {/* KPI 4: Pendaftar PPDB */}
        <div className="card-clean-hover p-4 sm:p-5 relative overflow-hidden group">
          {/* Baris 1: Header Judul Penuh + Ikon */}
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-relaxed">
              Pendaftar PPDB
            </span>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform shadow-2xs">
              <UserPlus className="w-4.5 h-4.5" />
            </div>
          </div>

          {/* Baris 2: Angka Utama */}
          <div className="mt-2.5">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight tabular-nums whitespace-nowrap">
              {isDemoMode ? animatedPpdb.toLocaleString('id-ID') : 'Belum tersedia'}
            </h2>
          </div>

          {/* Baris 3: Badge Persentase + Keterangan */}
          <div className="mt-2 flex items-center gap-2 flex-wrap">
            <div className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-lg border border-emerald-100 dark:border-emerald-800 shrink-0">
              <ArrowUpRight className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span>{isDemoMode ? '+15.7%' : 'PPDB aktual belum tertaut'}</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">{isDemoMode ? 'Target kuota: 400 calon siswa' : 'Sumber PPDB belum tersedia'}</span>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>{isDemoMode ? <>Lulus Berkas: <strong className="text-slate-700 dark:text-slate-200">286 Siswa</strong></> : '—'}</span>
            <span className="text-indigo-600 dark:text-indigo-400 font-medium tabular-nums">{isDemoMode ? '85.5% Terisi' : '—'}</span>
          </div>
        </div>
      </div>

      {isDemoMode && <>
      {/* -------------------------------------------------------------------- */}
      {/* 3. Baris Utama: Diagram Batang SPP (Kiri) + Semi-Circle Gauge (Kanan) */}
      {/* -------------------------------------------------------------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Diagram Batang Pemasukan SPP (12 Bulan) - 7 Kolom */}
        <div className="lg:col-span-7 card-clean p-5 md:p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Penerimaan SPP Bulanan
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                Realisasi kas SPP tahun berjalan (Januari – Desember)
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="w-3 h-3 rounded-full bg-blue-600 inline-block" />
                <span>Realisasi Kas</span>
              </div>
            </div>
          </div>

          {/* SVG Animated Rounded Bar Chart ala _ui_ref */}
          <div className="relative pt-6 pb-2 overflow-x-auto">
            <div className="h-52 min-w-[500px] sm:min-w-0 flex items-end justify-between gap-1.5 md:gap-2.5 px-2">
              {monthlyRevenues.map((item, idx) => {
                // Bar height proportional to max amount (165jt)
                const maxVal = 175000000;
                const heightPct = Math.min(Math.round((item.amount / maxVal) * 100), 100);
                const isHovered = hoveredBarIndex === idx;

                return (
                  <div
                    key={item.month}
                    className="flex-1 flex flex-col items-center justify-end h-full relative group cursor-pointer"
                    onMouseEnter={() => setHoveredBarIndex(idx)}
                    onMouseLeave={() => setHoveredBarIndex(null)}
                  >
                    {/* Tooltip on Hover */}
                    {isHovered && (
                      <div className="absolute -top-16 z-30 px-3 py-1.5 rounded-xl bg-slate-900 text-white text-[11px] shadow-theme-lg whitespace-nowrap animate-in fade-in duration-150 pointer-events-none border border-slate-700">
                        <div className="font-bold text-blue-300">{item.month} 2026</div>
                        <div className="font-mono text-white font-semibold">{format(item.amount)}</div>
                        <div className="text-[10px] text-slate-400">Target: {item.percentage}% tercapai</div>
                      </div>
                    )}

                    {/* Percentage text above bar */}
                    <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 mb-1 opacity-80 group-hover:opacity-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      {item.percentage}%
                    </span>

                    {/* Background Bar Track */}
                    <div className="w-full max-w-[26px] h-full flex items-end bg-slate-100/70 dark:bg-slate-800/80 rounded-lg overflow-hidden">
                      {/* Active Blue Bar that grows from bottom */}
                      <div
                        className={`w-full rounded-lg transition-all duration-700 ease-out ${
                          isHovered
                            ? 'bg-blue-700 shadow-md shadow-blue-500/30'
                            : idx === 10 // November (current month)
                            ? 'bg-gradient-to-t from-blue-700 to-blue-500 ring-2 ring-blue-300 dark:ring-blue-700'
                            : 'bg-gradient-to-t from-blue-600 to-sky-400 hover:from-blue-700 hover:to-blue-500'
                        }`}
                        style={{
                          height: loading ? '0%' : `${heightPct}%`,
                          minHeight: '8px',
                        }}
                      />
                    </div>

                    {/* Month Label */}
                    <span className={`text-xs mt-2 font-medium transition-colors ${
                      isHovered || idx === 10 ? 'text-blue-600 dark:text-blue-400 font-bold' : 'text-slate-500 dark:text-slate-400'
                    }`}>
                      {item.month}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Rata-rata Penerimaan: <strong className="text-slate-700 dark:text-slate-200 whitespace-nowrap tabular-nums">Rp&nbsp;132.850.000 / bln</strong></span>
            <span className="text-blue-600 dark:text-blue-400 font-semibold cursor-pointer hover:underline" onClick={() => openTab('fee_reports', 'Laporan Rekonsiliasi SPP', 'FileSpreadsheet')}>
              Buka Laporan SPP Lengkap →
            </span>
          </div>
        </div>

        {/* Diagram Target Pelunasan SPP (Semi-Circle Radial Gauge) - 5 Kolom */}
        <div className="lg:col-span-5 card-clean p-5 md:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Target Pelunasan SPP
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                Bulan berjalan (November 2026)
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold text-xs border border-blue-200 dark:border-blue-800">
              Nov 2026
            </span>
          </div>

          {/* Semi-Circle Radial Gauge ala _ui_ref monthly-target */}
          <div className="relative flex flex-col items-center justify-center my-4">
            <svg viewBox="0 0 200 120" className="w-64 h-36 overflow-visible">
              <defs>
                <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#38BDF8" />
                  <stop offset="100%" stopColor="#2563EB" />
                </linearGradient>
              </defs>

              {/* Background Arc */}
              <path
                d="M 30 105 A 70 70 0 0 1 170 105"
                fill="none"
                stroke={isDark ? '#334155' : '#F1F5F9'}
                strokeWidth="16"
                strokeLinecap="round"
              />

              {/* Foreground Animated Progress Arc */}
              <path
                d="M 30 105 A 70 70 0 0 1 170 105"
                fill="none"
                stroke="url(#gaugeGradient)"
                strokeWidth="16"
                strokeLinecap="round"
                strokeDasharray={arcLength}
                strokeDashoffset={loading ? arcLength : animatedDashoffset}
                className="transition-all duration-1000 ease-out"
              />
            </svg>

            {/* Percentage Display in Center */}
            <div className="absolute inset-x-0 bottom-1 sm:bottom-2 flex flex-col items-center justify-center text-center">
              <div className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight tabular-nums">
                {animatedGaugePct.toFixed(1)}%
              </div>
              <span className="mt-0.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] sm:text-xs font-semibold border border-emerald-100 dark:border-emerald-800">
                <ArrowUpRight className="w-3 h-3" />
                +8.2% vs bln lalu
              </span>
            </div>
          </div>

          <p className="text-center text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed mb-4">
            Alhamdulillah, realisasi SPP bulan ini mencapai <strong className="text-slate-800 dark:text-slate-200 font-semibold">{format(kpiData.monthCollection)}</strong>, berada di jalur target optimal.
          </p>

          {/* 3 Metrics Bottom Stats Grid ala _ui_ref */}
          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-center">
            <div className="px-1">
              <span className="text-[11px] text-slate-400 dark:text-slate-500 block truncate">Target Tagihan</span>
              <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 mt-0.5 tabular-nums whitespace-nowrap">
                Rp&nbsp;189&nbsp;Jt
              </p>
            </div>
            <div className="border-x border-slate-100 dark:border-slate-800 px-1">
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold block truncate">Terbayar</span>
              <p className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-300 mt-0.5 tabular-nums whitespace-nowrap">
                Rp&nbsp;148.5&nbsp;Jt
              </p>
            </div>
            <div className="px-1">
              <span className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold block truncate">Tunggakan</span>
              <p className="text-xs sm:text-sm font-bold text-amber-700 dark:text-amber-300 mt-0.5 tabular-nums whitespace-nowrap">
                Rp&nbsp;40.5&nbsp;Jt
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* 4. Grafik Area Tren Kehadiran (Kiri) + Donut Status SPP (Kanan) */}
      {/* -------------------------------------------------------------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Grafik Area Gradasi Biru Tren Kehadiran - 8 Kolom */}
        <div className="lg:col-span-8 card-clean p-5 md:p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Tren Kehadiran & Partisipasi Harian
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                Persentase absensi harian kelas dan staf madrasah
              </p>
            </div>

            {/* Filter Tabs ala _ui_ref statistics-chart */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setAttendanceTab('semua')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  attendanceTab === 'semua'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Semua
              </button>
              <button
                type="button"
                onClick={() => setAttendanceTab('siswa')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  attendanceTab === 'siswa'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Siswa
              </button>
              <button
                type="button"
                onClick={() => setAttendanceTab('guru')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  attendanceTab === 'guru'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Guru & Staf
              </button>
            </div>
          </div>

          {/* SVG Smooth Curve Area Chart with 100% exact math coordinate alignment */}
          <div className="relative pt-6 pb-2 overflow-x-auto">
            <div className="h-52 min-w-[500px] sm:min-w-0 w-full relative">
              {hoveredAreaPoint && (
                <div
                  className="absolute pointer-events-none z-20 px-2.5 py-1 bg-slate-900 text-white text-[11px] font-semibold rounded-lg shadow-lg -translate-x-1/2 -translate-y-full mb-2 transition-all duration-150 border border-slate-700"
                  style={{
                    left: `${(hoveredAreaPoint.x / 600) * 100}%`,
                    top: `${(hoveredAreaPoint.y / 200) * 100}%`,
                  }}
                >
                  <span className="text-slate-300 mr-1.5">{hoveredAreaPoint.label}:</span>
                  <span className="text-emerald-400 font-bold tabular-nums">{hoveredAreaPoint.rate}%</span>
                </div>
              )}

              <svg viewBox="0 0 600 200" className="w-full h-full overflow-visible" preserveAspectRatio="none">
                <defs>
                  {/* Blue Area Fill Gradient */}
                  <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563EB" stopOpacity={isDark ? 0.35 : 0.25} />
                    <stop offset="100%" stopColor="#2563EB" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Grid Lines */}
                <line x1="20" y1="40" x2="580" y2="40" stroke={isDark ? '#334155' : '#F1F5F9'} strokeWidth="1" strokeDasharray="4 4" />
                <line x1="20" y1="95" x2="580" y2="95" stroke={isDark ? '#334155' : '#F1F5F9'} strokeWidth="1" strokeDasharray="4 4" />
                <line x1="20" y1="150" x2="580" y2="150" stroke={isDark ? '#334155' : '#F1F5F9'} strokeWidth="1" strokeDasharray="4 4" />

                {/* Smooth Area Path */}
                <path
                  d={attendanceChartData.areaPath}
                  fill="url(#areaGradient)"
                  className="transition-all duration-700 ease-out"
                />

                {/* Smooth Stroke Line */}
                <path
                  d={attendanceChartData.linePath}
                  fill="none"
                  stroke="#2563EB"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  className="transition-all duration-700 ease-out"
                />

                {/* Interactive Points 100% attached on line curve */}
                {attendanceChartData.pts.map((pt, i) => (
                  <g
                    key={i}
                    className="cursor-pointer group"
                    onMouseEnter={() => setHoveredAreaPoint({ x: pt.x, y: pt.y, label: pt.item.label, rate: pt.item.rate })}
                    onMouseLeave={() => setHoveredAreaPoint(null)}
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r="5"
                      fill={isDark ? '#0F172A' : '#FFFFFF'}
                      stroke="#2563EB"
                      strokeWidth="3"
                      className="group-hover:r-7 transition-all duration-150"
                    />
                  </g>
                ))}
              </svg>

              {/* X-Axis Labels */}
              <div className="flex justify-between text-xs text-slate-400 dark:text-slate-500 mt-2 px-1">
                {attendanceChartData.pts.map(pt => (
                  <span key={pt.item.label} className="text-center font-medium">
                    {pt.item.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Tingkat Kehadiran Rata-rata 7 Hari: <strong className="text-slate-700 dark:text-slate-200">97.2%</strong>
            </span>
            <span
              className="text-blue-600 dark:text-blue-400 font-semibold cursor-pointer hover:underline"
              onClick={() => openTab('attendance_dashboard', 'Dasbor Analitik Presensi', 'TrendingUp')}
            >
              Buka Rekapitulasi Presensi →
            </span>
          </div>
        </div>

        {/* Diagram Donat Komposisi Status SPP - 4 Kolom */}
        <div className="lg:col-span-4 card-clean p-5 md:p-6 flex flex-col justify-between">
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Status Pembayaran SPP
            </h3>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              Komposisi 1.280 tagihan bulan ini
            </p>
          </div>

          {/* SVG Donut Chart */}
          <div className="relative flex items-center justify-center py-4">
            <svg viewBox="0 0 160 160" className="w-40 h-40 transform -rotate-90">
              {/* Radius 58 -> Circumference = 2 * PI * 58 = 364.4 */}
              {/* Segment 1: Lunas 68% -> 247.8 */}
              <circle
                cx="80"
                cy="80"
                r="58"
                fill="none"
                stroke="#10B981"
                strokeWidth="18"
                strokeDasharray="247.8 364.4"
                strokeDashoffset="0"
                className="transition-all duration-1000 ease-out"
              />
              {/* Segment 2: Cicilan 22% -> 80.2 */}
              <circle
                cx="80"
                cy="80"
                r="58"
                fill="none"
                stroke="#2563EB"
                strokeWidth="18"
                strokeDasharray="80.2 364.4"
                strokeDashoffset="-247.8"
                className="transition-all duration-1000 ease-out"
              />
              {/* Segment 3: Belum Bayar 10% -> 36.4 */}
              <circle
                cx="80"
                cy="80"
                r="58"
                fill="none"
                stroke="#F59E0B"
                strokeWidth="18"
                strokeDasharray="36.4 364.4"
                strokeDashoffset="-328"
                className="transition-all duration-1000 ease-out"
              />
            </svg>

            {/* Donut Center Content */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="text-xl font-black text-slate-900 dark:text-slate-100 font-mono tracking-tight">
                {animatedStudents.toLocaleString('id-ID')}
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-semibold uppercase">Total Siswa</span>
            </div>
          </div>

          {/* Donut Legend */}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span className="text-slate-700 dark:text-slate-300 font-medium">Lunas Penuh</span>
              </div>
              <div className="font-mono text-slate-900 dark:text-slate-100 font-bold">
                870 Siswa <span className="text-slate-400 dark:text-slate-500 font-normal">(68%)</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                <span className="text-slate-700 dark:text-slate-300 font-medium">Mencicil</span>
              </div>
              <div className="font-mono text-slate-900 dark:text-slate-100 font-bold">
                282 Siswa <span className="text-slate-400 dark:text-slate-500 font-normal">(22%)</span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                <span className="text-slate-700 dark:text-slate-300 font-medium">Belum Bayar</span>
              </div>
              <div className="font-mono text-slate-900 dark:text-slate-100 font-bold">
                128 Siswa <span className="text-slate-400 dark:text-slate-500 font-normal">(10%)</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      </>}
      {/* -------------------------------------------------------------------- */}
      {/* 5. Baris Bawah: Transaksi SPP Terbaru (Kiri) + Akses Cepat Ringkas (Kanan) */}
      {/* -------------------------------------------------------------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Tabel Transaksi SPP Terbaru ala recent-orders _ui_ref - 8 Kolom */}
        <div className="lg:col-span-8 card-clean p-5 md:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                Transaksi Pembayaran SPP Terbaru
              </h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                5 transaksi penerimaan kasir & virtual account terakhir
              </p>
            </div>
            <button
              type="button"
              onClick={() => openTab('fee_receipts', 'Kuitansi & Bukti Bayar', 'Receipt')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:underline flex items-center gap-1"
            >
              <span>Lihat Semua Kuitansi</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[620px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-2 min-w-[170px] whitespace-nowrap">Siswa & Rombel</th>
                  <th className="py-3 px-2 min-w-[150px] whitespace-nowrap">Pos Pembayaran</th>
                  <th className="py-3 px-2 min-w-[140px] whitespace-nowrap">Metode / Waktu</th>
                  <th className="py-3 px-2 whitespace-nowrap">Nominal</th>
                  <th className="py-3 px-2 text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-sans">
                {recentTransactions.length === 0 ? <tr><td colSpan={5} className="py-8 text-center text-slate-500">{paymentsDataAvailable ? 'Belum ada transaksi pembayaran untuk ditampilkan.' : 'Data transaksi belum tersedia untuk hak akses ini.'}</td></tr> : recentTransactions.map(tx => (
                  <tr key={tx.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/40 transition-colors group">
                    <td className="py-3 px-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 flex items-center justify-center font-bold text-xs shrink-0">
                          {tx.studentName.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors whitespace-nowrap">
                            {tx.studentName}
                          </p>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium tabular-nums whitespace-nowrap">
                            {tx.studentNis} • {tx.className}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-2 text-slate-600 dark:text-slate-300 font-medium whitespace-nowrap">
                      {tx.feeTitle}
                    </td>

                    <td className="py-3 px-2 whitespace-nowrap">
                      <div className="text-slate-700 dark:text-slate-300 font-medium whitespace-nowrap">{tx.paymentMethod}</div>
                      <div className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums whitespace-nowrap">{tx.paymentDate}</div>
                    </td>

                    <td className="py-3 px-2 font-bold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                      {format(tx.amount)}
                    </td>

                    <td className="py-3 px-2 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                          tx.status === 'LUNAS'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : tx.status === 'CICILAN'
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                        }`}
                      >
                        {tx.status === 'LUNAS' && <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />}
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
            <span>{isDemoMode ? 'Sistem Kasir Terintegrasi Real-Time' : 'Ringkasan pembayaran operasional'}</span>
            <span className="font-mono text-emerald-700 dark:text-emerald-400 font-semibold">{isDemoMode ? 'Tercatat di Buku Kasir Harian' : ''}</span>
          </div>
        </div>

        {/* Akses Cepat Modul Utama - 4 Kolom */}
        <div className="lg:col-span-4 card-clean p-5 md:p-6 flex flex-col justify-between">
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Akses Cepat Modul
            </h3>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              Buka menu harian langsung dalam tab
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 py-3">
            {(isDemoMode || (hasPermission('fees.read') && hasPermission('fees.payments.create'))) && <button
              type="button"
              onClick={() => openTab('fee_collection', 'Loket Pembayaran SPP', 'CreditCard')}
              className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-slate-800/60 transition-all text-left group"
            >
              <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform">
                <CreditCard className="w-4 h-4" />
              </div>
              <div className="font-bold text-xs text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                Input SPP
              </div>
              <div className="text-[10px] text-slate-400 dark:text-slate-500">Loket kasir siswa</div>
            </button>}

            {(isDemoMode || hasPermission('users.view')) && <button
              type="button"
              onClick={() => openTab('students', 'Data Induk Siswa', 'GraduationCap')}
              className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-slate-800/60 transition-all text-left group"
            >
              <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform">
                <GraduationCap className="w-4 h-4" />
              </div>
              <div className="font-bold text-xs text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                Data Siswa
              </div>
              <div className="text-[10px] text-slate-400 dark:text-slate-500">Biodata & rombel</div>
            </button>}

            {(isDemoMode || hasPermission('attendance.students.read')) && <button
              type="button"
              onClick={() => openTab('student_attendance', 'Presensi Harian Siswa', 'UserCheck')}
              className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-slate-800/60 transition-all text-left group"
            >
              <div className="w-8 h-8 rounded-lg bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform">
                <UserCheck className="w-4 h-4" />
              </div>
              <div className="font-bold text-xs text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                Presensi
              </div>
              <div className="text-[10px] text-slate-400 dark:text-slate-500">Absensi harian</div>
            </button>}

            {(isDemoMode || (hasPermission('exams.read') && hasPermission('exams.marks.read'))) && <button
              type="button"
              onClick={() => openTab('marks_entry', 'Input Nilai & Asesmen Guru', 'Edit3')}
              className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-slate-800/60 transition-all text-left group"
            >
              <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform">
                <BookOpen className="w-4 h-4" />
              </div>
              <div className="font-bold text-xs text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                Buku Nilai
              </div>
              <div className="text-[10px] text-slate-400 dark:text-slate-500">Asesmen & rapor</div>
            </button>}

            {(isDemoMode || hasPermission('users.create') || hasPermission('users.update') || hasPermission('academics.manage') || hasPermission('students.class_assign')) && <button
              type="button"
              onClick={() => openTab('admissions', 'PPDB & Calon Siswa', 'UserPlus')}
              className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-slate-800/60 transition-all text-left group"
            >
              <div className="w-8 h-8 rounded-lg bg-purple-100 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform">
                <UserPlus className="w-4 h-4" />
              </div>
              <div className="font-bold text-xs text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                Pendaftar PPDB
              </div>
              <div className="text-[10px] text-slate-400 dark:text-slate-500">Siswa baru</div>
            </button>}

            {(isDemoMode || hasPermission('classes.view')) && <button
              type="button"
              onClick={() => openTab('student_timetable', 'Jadwal Pelajaran Siswa', 'CalendarRange')}
              className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-slate-800/60 transition-all text-left group"
            >
              <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform">
                <Calendar className="w-4 h-4" />
              </div>
              <div className="font-bold text-xs text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                Jadwal Belajar
              </div>
              <div className="text-[10px] text-slate-400 dark:text-slate-500">Roster kelas</div>
            </button>}
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Ruang Kerja Madrasaqu
            </span>
            <span className="font-mono text-blue-700 dark:text-blue-300 font-semibold" title="Mendukung banyak tab workspace terbuka bersamaan">Tab Kerja Multitasking</span>
          </div>
        </div>
      </div>
    </div>
  );
};
