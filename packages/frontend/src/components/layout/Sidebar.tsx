// ========================================================================
// Sidebar Component - Madrasaqu Clean White & Bright Blue Accordion UI
// Accordion pattern: clicking one category smoothly expands its submenu
// and automatically closes other categories.
// Strictly evaluates dynamic permissions via usePermission hook.
// Integrates with WorkspaceContext (openTab) without altering keys/routes.
// ========================================================================

import React, { useState, useRef, useEffect } from 'react';
import {
  LayoutDashboard,
  Building,
  MapPin,
  Users,
  GraduationCap,
  Briefcase,
  Award,
  Tag,
  FolderTree,
  Calendar,
  Layers,
  BookOpen,
  UserCheck,
  UserCog,
  Grid,
  Building2,
  CalendarCheck,
  Key,
  Shield,
  Sparkles,
  HeartHandshake,
  CalendarRange,
  Clock,
  TrendingUp,
  FileSpreadsheet,
  CreditCard,
  Receipt,
  Percent,
  RotateCcw,
  FileText,
  AlertCircle,
  Edit3,
  Printer,
  MessageSquare,
  Send,
  Bell,
  BookmarkCheck,
  Inbox,
  Bus,
  Radio,
  Navigation,
  Boxes,
  Package,
  ArrowDownLeft,
  ArrowUpRight,
  SlidersHorizontal,
  ShoppingBag,
  FileBarChart,
  Wrench,
  Archive,
  ArrowLeftRight,
  Copy,
  ShieldAlert,
  UserPlus,
  Sliders,
  ToggleRight,
  ClipboardList,
  ShieldCheck,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  School,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { useAuth } from '../../context/AuthContext.js';
import { usePermission } from '../../hooks/usePermission.js';
import { WorkspacePalette, WorkspaceModule } from './WorkspacePalette.js';

interface SidebarProps {
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  forceCollapsedOnNarrow?: boolean;
}

interface NavItem {
  key: string;
  label: string;
  iconName: string;
  icon: React.ReactNode;
  permission?: string;
  superAdminOnly?: boolean;
}

interface NavCategory {
  id: string;
  title: string;
  shortLabel: string;
  icon: React.ReactNode;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({ isMobileOpen = false, onCloseMobile, forceCollapsedOnNarrow = false }) => {
  const { openTab, activeTabId, tabs } = useWorkspace();
  const { hasPermission, isSuperAdmin } = usePermission();
  const { userContext, activeBranch } = useAuth();

  // Find active module key from current tab
  const activeModuleKey = tabs.find(t => t.id === activeTabId)?.moduleKey;

  // Single active expanded category accordion state
  const [openCategoryId, setOpenCategoryId] = useState<string | null>('DASHBOARD');

  // Desktop starts collapsed; pointer hover and the arrow control temporarily change width.
  const [isExpanded, setIsExpanded] = useState(false);
  const [supportsHover, setSupportsHover] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches
  );
  const closeSidebarTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerInsideRef = useRef(false);
  const pointerActivationRef = useRef(false);
  const isCollapsed = !isExpanded && !isMobileOpen;
  useEffect(() => { if (forceCollapsedOnNarrow) setIsExpanded(false); }, [forceCollapsedOnNarrow]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
    const updateHoverSupport = () => setSupportsHover(mediaQuery.matches);
    updateHoverSupport();
    mediaQuery.addEventListener('change', updateHoverSupport);
    return () => mediaQuery.removeEventListener('change', updateHoverSupport);
  }, []);

  useEffect(() => () => {
    if (closeSidebarTimeoutRef.current) clearTimeout(closeSidebarTimeoutRef.current);
  }, []);

  const cancelScheduledClose = () => {
    if (closeSidebarTimeoutRef.current) {
      clearTimeout(closeSidebarTimeoutRef.current);
      closeSidebarTimeoutRef.current = null;
    }
  };

  const scheduleSidebarClose = () => {
    cancelScheduledClose();
    closeSidebarTimeoutRef.current = setTimeout(() => {
      if (!pointerInsideRef.current) {
        setIsExpanded(false);
      }
      closeSidebarTimeoutRef.current = null;
    }, 180);
  };

  // Super Admin Platform Owner mode toggle
  const [isPlatformMode, setIsPlatformMode] = useState<boolean>(() => {
    if (!isSuperAdmin) return false;
    const saved = localStorage.getItem('madrasaqu_platform_mode');
    return saved !== null ? saved === 'true' : true;
  });

  useEffect(() => {
    const handleModeSwitch = (e: any) => {
      if (e?.detail?.mode === 'school') {
        setIsPlatformMode(false);
        localStorage.setItem('madrasaqu_platform_mode', 'false');
      } else if (e?.detail?.mode === 'platform') {
        setIsPlatformMode(true);
        localStorage.setItem('madrasaqu_platform_mode', 'true');
      }
    };
    window.addEventListener('madrasaqu_switch_mode', handleModeSwitch);
    return () => window.removeEventListener('madrasaqu_switch_mode', handleModeSwitch);
  }, []);

  // Scroll detection for ultra-thin auto-hiding scrollbar
  const [isScrolling, setIsScrolling] = useState(false);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleScroll = () => {
    setIsScrolling(true);
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }
    scrollTimeoutRef.current = setTimeout(() => {
      setIsScrolling(false);
    }, 800);
  };

  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  const toggleCollapse = () => {
    cancelScheduledClose();
    setIsExpanded(prev => !prev);
  };

  // Toggle category with accordion behavior (closing any previously open category)
  const handleCategoryClick = (categoryId: string, hasSingleItem: boolean, singleItem?: NavItem) => {
    // Pointer and keyboard focus normally expand first; retain a temporary fallback for activation.
    if (isCollapsed) {
      setIsExpanded(true);
      setOpenCategoryId(categoryId);
      if (hasSingleItem && singleItem) {
        openTab(singleItem.key, singleItem.label, singleItem.iconName);
        if (isMobileOpen) {
          onCloseMobile?.();
        }
      }
      return;
    }

    if (hasSingleItem && singleItem) {
      openTab(singleItem.key, singleItem.label, singleItem.iconName);
      setOpenCategoryId(categoryId);
      if (isMobileOpen) {
        onCloseMobile?.();
      }
      return;
    }

    setOpenCategoryId(prev => (prev === categoryId ? null : categoryId));
  };

  const handleItemClick = (item: NavItem) => {
    openTab(item.key, item.label, item.iconName);
    if (isMobileOpen) {
      onCloseMobile?.();
    }
  };

  // High-Level Category Hierarchy with Formal Indonesian Education Terminology
  const categories: NavCategory[] = [
    {
      id: 'DASHBOARD',
      title: 'Dasbor Utama',
      shortLabel: 'Dasbor',
      icon: <LayoutDashboard className="w-4 h-4" />,
      items: [
        { key: 'school_setup', label: 'Panduan Persiapan Sekolah', iconName: 'ClipboardList', icon: <FileSpreadsheet className="w-4 h-4" />, permission: 'locations.view' },
        {
          key: 'dashboard',
          label: 'Ringkasan Dasbor',
          iconName: 'LayoutDashboard',
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
      ],
    },
    ...(isSuperAdmin ? [
      {
        id: 'PLATFORM_OWNER',
        title: 'Tata Kelola Platform SaaS',
        shortLabel: 'Platform',
        icon: <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
        items: [
          {
            key: 'schools',
            label: 'Manajemen Tenant & Klien',
            iconName: 'Building',
            icon: <Building className="w-4 h-4" />,
            superAdminOnly: true,
          },
        ],
      }
    ] : []),
    {
      id: 'TENANT',
      title: 'Profil Lembaga & Cabang',
      shortLabel: 'Lembaga',
      icon: <Building className="w-4 h-4" />,
      items: [
        {
          key: 'schools',
          label: 'Data Lembaga / Yayasan',
          iconName: 'Building',
          icon: <Building className="w-4 h-4" />,
          permission: 'schools.view',
          superAdminOnly: true,
        },
        {
          key: 'locations',
          label: 'Lokasi & Kampus Cabang',
          iconName: 'MapPin',
          icon: <MapPin className="w-4 h-4" />,
          permission: 'locations.view',
        },
      ],
    },
    {
      id: 'PEOPLE',
      title: 'Kesiswaan & Staf',
      shortLabel: 'Kesiswaan',
      icon: <Users className="w-4 h-4" />,
      items: [
        {
          key: 'admissions',
          label: 'PPDB & Calon Siswa',
          iconName: 'UserPlus',
          icon: <UserPlus className="w-4 h-4" />,
          permission: 'users.view',
        },
        {
          key: 'students',
          label: 'Data Induk Siswa',
          iconName: 'GraduationCap',
          icon: <GraduationCap className="w-4 h-4" />,
          permission: 'users.view',
        },
        {
          key: 'staff',
          label: 'Guru & Tenaga Kependidikan',
          iconName: 'Briefcase',
          icon: <Briefcase className="w-4 h-4" />,
          permission: 'users.view',
        },
        {
          key: 'parents',
          label: 'Data Orang Tua / Wali',
          iconName: 'HeartHandshake',
          icon: <HeartHandshake className="w-4 h-4" />,
          permission: 'users.view',
        },
        {
          key: 'designations',
          label: 'Jabatan & Struktur Staf',
          iconName: 'Award',
          icon: <Award className="w-4 h-4" />,
          permission: 'users.view',
        },
        {
          key: 'categories_types',
          label: 'Kategori & Klasifikasi',
          iconName: 'FolderTree',
          icon: <FolderTree className="w-4 h-4" />,
          permission: 'users.view',
        },
        {
          key: 'tags_labels',
          label: 'Label & Tag Entitas',
          iconName: 'Tag',
          icon: <Tag className="w-4 h-4" />,
          permission: 'users.view',
        },
      ],
    },
    {
      id: 'ACADEMIC',
      title: 'Kelas & Rombel',
      shortLabel: 'Akademik',
      icon: <BookOpen className="w-4 h-4" />,
      items: [
        {
          key: 'academic_sessions',
          label: 'Tahun Ajaran & Sesi Akademik',
          iconName: 'Calendar',
          icon: <Calendar className="w-4 h-4" />,
          permission: 'academic_sessions.view',
        },
        {
          key: 'classes_master',
          label: 'Tingkat & Jenjang Kelas',
          iconName: 'Layers',
          icon: <Layers className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'sections_master',
          label: 'Rombongan Belajar (Rombel)',
          iconName: 'Grid',
          icon: <Grid className="w-4 h-4" />,
          permission: 'sections.view',
        },
        {
          key: 'class_section_setup',
          label: 'Penyusunan Kelas & Rombel',
          iconName: 'Building2',
          icon: <Building2 className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'subjects_master',
          label: 'Mata Pelajaran & Kurikulum',
          iconName: 'BookOpen',
          icon: <BookOpen className="w-4 h-4" />,
          permission: 'subjects.view',
        },
        {
          key: 'subject_groups',
          label: 'Kelompok Mata Pelajaran',
          iconName: 'FolderTree',
          icon: <FolderTree className="w-4 h-4" />,
          permission: 'subject_groups.view',
        },
        {
          key: 'subject_offerings',
          label: 'Alokasi Jam & Muatan', /* label: 'Subject & Offering' */
          iconName: 'Sparkles',
          icon: <Sparkles className="w-4 h-4" />,
          permission: 'subjects.view',
        },
        {
          key: 'student_assignments',
          label: 'Penempatan Rombel Siswa',
          iconName: 'UserCheck',
          icon: <UserCheck className="w-4 h-4" />,
          permission: 'students.class_assign',
        },
        {
          key: 'teacher_assignments',
          label: 'Penugasan Guru Mengajar',
          iconName: 'UserCog',
          icon: <UserCog className="w-4 h-4" />,
          permission: 'teacher_assignments.view',
        },
        {
          key: 'teaching_schedule',
          label: 'Jadwal Mengajar Guru',
          iconName: 'CalendarCheck',
          icon: <CalendarCheck className="w-4 h-4" />,
          permission: 'teacher_assignments.view',
        },
        {
          key: 'timetable_config',
          label: 'Konfigurasi Jam Pelajaran',
          iconName: 'Clock',
          icon: <Clock className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'student_timetable',
          label: 'Jadwal Pelajaran Siswa',
          iconName: 'CalendarRange',
          icon: <CalendarRange className="w-4 h-4" />,
          permission: 'classes.view',
        },
      ],
    },
    {
      id: 'ATTENDANCE',
      title: 'Absensi & Presensi',
      shortLabel: 'Presensi',
      icon: <CalendarCheck className="w-4 h-4" />,
      items: [
        {
          key: 'student_attendance',
          label: 'Presensi Harian Siswa',
          iconName: 'UserCheck',
          icon: <UserCheck className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'staff_attendance',
          label: 'Presensi Guru & Staf',
          iconName: 'Briefcase',
          icon: <Briefcase className="w-4 h-4" />,
          permission: 'users.view',
        },
        {
          key: 'attendance_history',
          label: 'Riwayat & Log Kehadiran',
          iconName: 'Clock',
          icon: <Clock className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'attendance_dashboard',
          label: 'Dasbor Analitik Presensi',
          iconName: 'TrendingUp',
          icon: <TrendingUp className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'attendance_reports',
          label: 'Rekapitulasi & Laporan',
          iconName: 'FileSpreadsheet',
          icon: <FileSpreadsheet className="w-4 h-4" />,
          permission: 'classes.view',
        },
      ],
    },
    {
      id: 'FINANCE',
      title: 'SPP & Keuangan',
      shortLabel: 'Keuangan',
      icon: <CreditCard className="w-4 h-4" />,
      items: [
        {
          key: 'fee_dashboard',
          label: 'Dasbor Kasir & Keuangan',
          iconName: 'TrendingUp',
          icon: <TrendingUp className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'fee_heads',
          label: 'Pos Tarif & Pos Pembayaran',
          iconName: 'Tag',
          icon: <Tag className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'fee_structures',
          label: 'Struktur Biaya & Tarif SPP',
          iconName: 'Layers',
          icon: <Layers className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'fee_assignment',
          label: 'Tagihan SPP & Kewajiban Siswa',
          iconName: 'FileText',
          icon: <FileText className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'fee_collection',
          label: 'Loket Pembayaran SPP',
          iconName: 'CreditCard',
          icon: <CreditCard className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'fee_receipts',
          label: 'Kuitansi & Bukti Bayar',
          iconName: 'Receipt',
          icon: <Receipt className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'fee_outstanding',
          label: 'Tunggakan & Buku Piutang',
          iconName: 'AlertCircle',
          icon: <AlertCircle className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'fee_discounts',
          label: 'Keringanan & Beasiswa',
          iconName: 'Percent',
          icon: <Percent className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'fee_refunds',
          label: 'Pengembalian Dana (Refund)',
          iconName: 'RotateCcw',
          icon: <RotateCcw className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'fee_reports',
          label: 'Laporan Rekonsiliasi SPP',
          iconName: 'FileSpreadsheet',
          icon: <FileSpreadsheet className="w-4 h-4" />,
          permission: 'classes.view',
        },
      ],
    },
    {
      id: 'EXAMS',
      title: 'Rapor & Nilai',
      shortLabel: 'Penilaian',
      icon: <Award className="w-4 h-4" />,
      items: [
        {
          key: 'exam_dashboard',
          label: 'Dasbor Evaluasi Belajar',
          iconName: 'Award',
          icon: <Award className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'exam_master',
          label: 'Master Agenda Ujian',
          iconName: 'FileText',
          icon: <FileText className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'exam_structure',
          label: 'Bobot Penilaian & Komponen',
          iconName: 'Layers',
          icon: <Layers className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'exam_schedule',
          label: 'Jadwal Pelaksanaan Ujian',
          iconName: 'Calendar',
          icon: <Calendar className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'marks_entry',
          label: 'Input Nilai & Asesmen Guru',
          iconName: 'Edit3',
          icon: <Edit3 className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'exam_results',
          label: 'Leger Nilai & Peringkat',
          iconName: 'TrendingUp',
          icon: <TrendingUp className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'report_cards',
          label: 'Cetak Lembar Rapor',
          iconName: 'Printer',
          icon: <Printer className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'exam_reports',
          label: 'Statistik & Analisis Hasil',
          iconName: 'FileSpreadsheet',
          icon: <FileSpreadsheet className="w-4 h-4" />,
          permission: 'classes.view',
        },
      ],
    },
    {
      id: 'COMMUNICATION',
      title: 'Pusat Komunikasi',
      shortLabel: 'Komunikasi',
      icon: <MessageSquare className="w-4 h-4" />,
      items: [
        {
          key: 'communication_dashboard',
          label: 'Dasbor Komunikasi',
          iconName: 'MessageSquare',
          icon: <MessageSquare className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'announcements_notices',
          label: 'Pengumuman & Surat Edaran',
          iconName: 'Bell',
          icon: <Bell className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'compose_communication',
          label: 'Kirim Siaran & Pemberitahuan',
          iconName: 'Send',
          icon: <Send className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'communication_templates',
          label: 'Templat Pesan & Naskah',
          iconName: 'BookmarkCheck',
          icon: <BookmarkCheck className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'communication_history',
          label: 'Riwayat Pesan Keluar',
          iconName: 'Clock',
          icon: <Clock className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'delivery_reports',
          label: 'Status Pengiriman Pesan',
          iconName: 'TrendingUp',
          icon: <TrendingUp className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'communication_inbox',
          label: 'Kotak Masuk Saya',
          iconName: 'Inbox',
          icon: <Inbox className="w-4 h-4" />,
          permission: 'users.view',
        },
      ],
    },
    {
      id: 'TRANSPORT',
      title: 'Transportasi & Armada',
      shortLabel: 'Armada',
      icon: <Bus className="w-4 h-4" />,
      items: [
        {
          key: 'transport_dashboard',
          label: 'Dasbor Transportasi',
          iconName: 'Bus',
          icon: <Bus className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'vehicle_master',
          label: 'Data Armada & Kendaraan',
          iconName: 'Bus',
          icon: <Bus className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'driver_staff',
          label: 'Pengemudi & Petugas Armada',
          iconName: 'UserCheck',
          icon: <UserCheck className="w-4 h-4" />,
          permission: 'users.view',
        },
        {
          key: 'route_master',
          label: 'Master Rute Perjalanan',
          iconName: 'Navigation',
          icon: <Navigation className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'route_stops',
          label: 'Titik Halte & Penjemputan',
          iconName: 'MapPin',
          icon: <MapPin className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'student_transport',
          label: 'Alokasi Jemputan Siswa',
          iconName: 'Users',
          icon: <Users className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'daily_trips',
          label: 'Catatan Rute Harian',
          iconName: 'Clock',
          icon: <Clock className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'gps_tracking',
          label: 'Telemetri & GPS Armada',
          iconName: 'Radio',
          icon: <Radio className="w-4 h-4" />,
          permission: 'classes.view',
        },
        {
          key: 'transport_reports',
          label: 'Laporan Layanan Armada',
          iconName: 'FileSpreadsheet',
          icon: <FileSpreadsheet className="w-4 h-4" />,
          permission: 'classes.view',
        },
      ],
    },
    {
      id: 'INVENTORY',
      title: 'Inventaris & Logistik',
      shortLabel: 'Logistik',
      icon: <Package className="w-4 h-4" />,
      items: [
        {
          key: 'inventory_dashboard',
          label: 'Dasbor Logistik',
          iconName: 'LayoutDashboard',
          icon: <LayoutDashboard className="w-4 h-4" />,
          permission: 'inventory.dashboard.view',
        },
        {
          key: 'sku_master',
          label: 'Master Barang & Barcode',
          iconName: 'Tag',
          icon: <Tag className="w-4 h-4" />,
          permission: 'inventory.sku.view',
        },
        {
          key: 'inventory_categories',
          label: 'Kategori Barang',
          iconName: 'FolderTree',
          icon: <FolderTree className="w-4 h-4" />,
          permission: 'inventory.taxonomy.manage',
        },
        {
          key: 'inventory_subcategories',
          label: 'Subkategori Barang',
          iconName: 'Layers',
          icon: <Layers className="w-4 h-4" />,
          permission: 'inventory.taxonomy.manage',
        },
        {
          key: 'inventory_uoms',
          label: 'Satuan Ukuran (UOM)',
          iconName: 'Sliders',
          icon: <Sliders className="w-4 h-4" />,
          permission: 'inventory.taxonomy.manage',
        },
        {
          key: 'inventory_brands',
          label: 'Merek & Pabrikan',
          iconName: 'Award',
          icon: <Award className="w-4 h-4" />,
          permission: 'inventory.taxonomy.manage',
        },
        {
          key: 'inventory_vendors',
          label: 'Pemasok & Vendor',
          iconName: 'Building',
          icon: <Building className="w-4 h-4" />,
          permission: 'inventory.vendor.manage',
        },
        {
          key: 'inventory_opening_stock',
          label: 'Saldo Awal Stok Gudang',
          iconName: 'Boxes',
          icon: <Boxes className="w-4 h-4" />,
          permission: 'inventory.stock.view',
        },
        {
          key: 'inventory_stock_in',
          label: 'Penerimaan Barang Masuk',
          iconName: 'ArrowDownLeft',
          icon: <ArrowDownLeft className="w-4 h-4" />,
          permission: 'inventory.stock.manage',
        },
        {
          key: 'inventory_stock_out',
          label: 'Pengeluaran Barang Keluar',
          iconName: 'ArrowUpRight',
          icon: <ArrowUpRight className="w-4 h-4" />,
          permission: 'inventory.stock.manage',
        },
        {
          key: 'inventory_stock_adjustment',
          label: 'Penyesuaian & Opname Stok',
          iconName: 'SlidersHorizontal',
          icon: <SlidersHorizontal className="w-4 h-4" />,
          permission: 'inventory.stock.manage',
        },
        {
          key: 'inventory_stock_ledger',
          label: 'Buku Mutasi Barang',
          iconName: 'FileSpreadsheet',
          icon: <FileSpreadsheet className="w-4 h-4" />,
          permission: 'inventory.ledger.view',
        },
        {
          key: 'inventory_reports',
          label: 'Laporan Rekap Logistik',
          iconName: 'FileBarChart',
          icon: <FileBarChart className="w-4 h-4" />,
          permission: 'inventory.reports.view',
        },
      ],
    },
    {
      id: 'ORDERS',
      title: 'Pengadaan & Koperasi',
      shortLabel: 'Pesanan',
      icon: <ShoppingBag className="w-4 h-4" />,
      items: [
        {
          key: 'purchase_orders',
          label: 'Pesanan Pembelian (PO)',
          iconName: 'ShoppingBag',
          icon: <ShoppingBag className="w-4 h-4" />,
          permission: 'inventory.purchase_order.view',
        },
        {
          key: 'sales_orders',
          label: 'Kasir Toko / Koperasi',
          iconName: 'Receipt',
          icon: <Receipt className="w-4 h-4" />,
          permission: 'inventory.sales_order.view',
        },
      ],
    },
    {
      id: 'ASSETS',
      title: 'Aset & Sarana Prasarana',
      shortLabel: 'Sarpras',
      icon: <Boxes className="w-4 h-4" />,
      items: [
        {
          key: 'assets_dashboard',
          label: 'Dasbor Sarpras & Fasilitas',
          iconName: 'LayoutDashboard',
          icon: <LayoutDashboard className="w-4 h-4" />,
          permission: 'assets.dashboard.view',
        },
        {
          key: 'assets_master',
          label: 'Daftar Induk Sarpras',
          iconName: 'Boxes',
          icon: <Boxes className="w-4 h-4" />,
          permission: 'assets.master.view',
        },
        {
          key: 'assets_categories',
          label: 'Klasifikasi & Golongan Aset',
          iconName: 'FolderTree',
          icon: <FolderTree className="w-4 h-4" />,
          permission: 'assets.category.manage',
        },
        {
          key: 'assets_locations',
          label: 'Tata Ruang & Gedung Kampus',
          iconName: 'Building2',
          icon: <Building2 className="w-4 h-4" />,
          permission: 'assets.master.view',
        },
        {
          key: 'assets_assignment',
          label: 'Penanggung Jawab & Peminjam',
          iconName: 'UserCheck',
          icon: <UserCheck className="w-4 h-4" />,
          permission: 'assets.assignment.manage',
        },
        {
          key: 'assets_movement',
          label: 'Mutasi & Pemindahan Barang',
          iconName: 'ArrowLeftRight',
          icon: <ArrowLeftRight className="w-4 h-4" />,
          permission: 'assets.movement.manage',
        },
        {
          key: 'assets_maintenance',
          label: 'Jadwal Perawatan & Servis',
          iconName: 'Wrench',
          icon: <Wrench className="w-4 h-4" />,
          permission: 'assets.maintenance.manage',
        },
        {
          key: 'assets_disposal',
          label: 'Penghapusan & Lelang Aset',
          iconName: 'Archive',
          icon: <Archive className="w-4 h-4" />,
          permission: 'assets.disposal.manage',
        },
        {
          key: 'assets_reports',
          label: 'Laporan Audit Inventaris',
          iconName: 'FileSpreadsheet',
          icon: <FileSpreadsheet className="w-4 h-4" />,
          permission: 'assets.reports.view',
        },
      ],
    },
    {
      id: 'LIBRARY',
      title: 'Perpustakaan Digital',
      shortLabel: 'Pustaka',
      icon: <BookmarkCheck className="w-4 h-4" />,
      items: [
        {
          key: 'library_dashboard',
          label: 'Dasbor Perpustakaan',
          iconName: 'LayoutDashboard',
          icon: <LayoutDashboard className="w-4 h-4" />,
          permission: 'library.dashboard.view',
        },
        {
          key: 'library_books',
          label: 'Katalog Buku & Pustaka',
          iconName: 'BookOpen',
          icon: <BookOpen className="w-4 h-4" />,
          permission: 'library.books.view',
        },
        {
          key: 'library_copies',
          label: 'Eksemplar Fisik & Barcode',
          iconName: 'Copy',
          icon: <Copy className="w-4 h-4" />,
          permission: 'library.copies.manage',
        },
        {
          key: 'library_categories',
          label: 'Klasifikasi & Kategori Buku',
          iconName: 'FolderTree',
          icon: <FolderTree className="w-4 h-4" />,
          permission: 'library.books.manage',
        },
        {
          key: 'library_authors',
          label: 'Daftar Pengarang / Penulis',
          iconName: 'Users',
          icon: <Users className="w-4 h-4" />,
          permission: 'library.books.manage',
        },
        {
          key: 'library_publishers',
          label: 'Daftar Penerbit',
          iconName: 'Building',
          icon: <Building className="w-4 h-4" />,
          permission: 'library.books.manage',
        },
        {
          key: 'library_members',
          label: 'Keanggotaan Perpustakaan',
          iconName: 'UserCheck',
          icon: <UserCheck className="w-4 h-4" />,
          permission: 'library.members.manage',
        },
        {
          key: 'library_circulation',
          label: 'Sirkulasi (Peminjaman & Pengembalian)',
          iconName: 'RotateCcw',
          icon: <RotateCcw className="w-4 h-4" />,
          permission: 'library.issue.manage',
        },
        {
          key: 'library_reservations',
          label: 'Antrean Reservasi Buku',
          iconName: 'BookmarkCheck',
          icon: <BookmarkCheck className="w-4 h-4" />,
          permission: 'library.reservation.manage',
        },
        {
          key: 'library_fines',
          label: 'Denda & Keterlambatan',
          iconName: 'CreditCard',
          icon: <CreditCard className="w-4 h-4" />,
          permission: 'library.fines.manage',
        },
        {
          key: 'library_lost_damaged',
          label: 'Buku Rusak & Penggantian',
          iconName: 'ShieldAlert',
          icon: <ShieldAlert className="w-4 h-4" />,
          permission: 'library.copies.manage',
        },
        {
          key: 'library_reports',
          label: 'Laporan Kunjungan & Sirkulasi',
          iconName: 'FileSpreadsheet',
          icon: <FileSpreadsheet className="w-4 h-4" />,
          permission: 'library.reports.view',
        },
      ],
    },
    {
      id: 'SETTINGS',
      title: 'Pengaturan & Keamanan',
      shortLabel: 'Pengaturan',
      icon: <Sliders className="w-4 h-4" />,
      items: [
        {
          key: 'settings',
          label: 'Profil Lembaga / Yayasan',
          iconName: 'Sliders',
          icon: <Sliders className="w-4 h-4" />,
          permission: 'settings.view',
        },
        {
          key: 'features',
          label: 'Konfigurasi Fitur & Modul',
          iconName: 'ToggleRight',
          icon: <ToggleRight className="w-4 h-4" />,
          permission: 'features.view',
        },
        {
          key: 'users',
          label: 'Manajemen Pengguna & Akun',
          iconName: 'Users',
          icon: <Users className="w-4 h-4" />,
          permission: 'users.view',
        },
        {
          key: 'roles_master',
          label: 'Peran Pengguna (Roles)',
          iconName: 'Shield',
          icon: <Shield className="w-4 h-4" />,
          permission: 'roles.view',
        },
        {
          key: 'rights_master',
          label: 'Kewenangan (Rights)',
          iconName: 'Key',
          icon: <Key className="w-4 h-4" />,
          permission: 'roles.view',
        },
        {
          key: 'role_rights',
          label: 'Matriks Hak Akses Peran',
          iconName: 'ShieldCheck',
          icon: <ShieldCheck className="w-4 h-4" />,
          permission: 'roles.view',
        },
        {
          key: 'user_roles',
          label: 'Penetapan Peran Staf',
          iconName: 'UserCog',
          icon: <UserCog className="w-4 h-4" />,
          permission: 'roles.view',
        },
        {
          key: 'access_scope',
          label: 'Batasan & Cakupan Wilayah',
          iconName: 'MapPin',
          icon: <MapPin className="w-4 h-4" />,
          permission: 'roles.view',
        },
        {
          key: 'audit',
          label: 'Buku Audit & Jejak Keamanan',
          iconName: 'ClipboardList',
          icon: <ClipboardList className="w-4 h-4" />,
          permission: 'audit.view',
        },
      ],
    },
  ];

  // Dedicated Platform Owner Categories (Streamlined SaaS Governance Mode)
  const platformCategories: NavCategory[] = [
    {
      id: 'PLATFORM_GOVERNANCE',
      title: 'Tata Kelola Platform SaaS',
      shortLabel: 'Platform',
      icon: <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      items: [
        {
          key: 'schools',
          label: 'Manajemen Tenant & Klien',
          iconName: 'Building',
          icon: <Building className="w-4 h-4" />,
          superAdminOnly: true,
        },
        {
          key: 'locations',
          label: 'Lokasi & Kampus Cabang Global',
          iconName: 'MapPin',
          icon: <MapPin className="w-4 h-4" />,
          permission: 'locations.view',
        },
      ],
    },
    {
      id: 'PLATFORM_USERS',
      title: 'Manajemen Pengguna Platform',
      shortLabel: 'Pengguna',
      icon: <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      items: [
        {
          key: 'staff',
          label: 'Pengguna & Administrator',
          iconName: 'Briefcase',
          icon: <Briefcase className="w-4 h-4" />,
          permission: 'users.view',
        },
        {
          key: 'roles_permissions',
          label: 'Hak Akses & Peran Global',
          iconName: 'Key',
          icon: <Key className="w-4 h-4" />,
          permission: 'roles.view',
        },
      ],
    },
    {
      id: 'PLATFORM_SYSTEM',
      title: 'Pengaturan Sistem Global',
      shortLabel: 'Sistem',
      icon: <Sliders className="w-4 h-4 text-slate-600 dark:text-slate-400" />,
      items: [
        {
          key: 'settings_structure',
          label: 'Konfigurasi Platform SaaS',
          iconName: 'Sliders',
          icon: <Sliders className="w-4 h-4" />,
          permission: 'settings.view',
        },
        {
          key: 'audit',
          label: 'Buku Audit & Jejak Keamanan',
          iconName: 'ClipboardList',
          icon: <ClipboardList className="w-4 h-4" />,
          permission: 'audit.view',
        },
      ],
    },
  ];

  const categoriesToRender = (isSuperAdmin && isPlatformMode) ? platformCategories : categories;

  // Helper to filter permitted items dynamically
  const filterItem = (item: NavItem) => {
    if (item.superAdminOnly && !isSuperAdmin) return false;
    if (item.permission && !hasPermission(item.permission)) return false;
    return true;
  };
  const paletteModules: WorkspaceModule[] = categoriesToRender.flatMap(category => category.items.filter(filterItem).map(item => ({ key: item.key, label: item.label, iconName: item.iconName, category: category.title })));

  return (
    <>
      <WorkspacePalette modules={paletteModules} />
      {/* Mobile Backdrop Overlay */}
      {isMobileOpen && (
        <div
          className="workspace-mobile-backdrop fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-40 lg:hidden transition-opacity duration-300"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        data-open={isMobileOpen}
        data-collapsed={isCollapsed}
        className={`workspace-sidebar fixed inset-y-0 left-0 z-50 h-full w-72 max-w-[85vw] transform transition-transform duration-300 ease-in-out motion-reduce:transition-none ${
          isMobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
        } lg:relative lg:inset-auto lg:z-20 lg:translate-x-0 lg:my-3 lg:ml-3 lg:h-[calc(100vh-1.5rem)] ${
          isCollapsed ? 'lg:w-[76px]' : 'lg:w-64'
        } lg:flex-none lg:transition-[width] lg:duration-300 lg:ease-in-out motion-reduce:lg:transition-none shrink-0 select-none overflow-visible`}
        role="navigation"
        aria-label="Navigasi Utama Madrasaqu"
        onPointerDown={() => {
          pointerActivationRef.current = true;
        }}
        onPointerUp={() => {
          pointerActivationRef.current = false;
        }}
        onPointerCancel={() => {
          pointerActivationRef.current = false;
        }}
        onPointerEnter={event => {
          const enteredToggle = event.target instanceof Element && event.target.closest('[data-sidebar-toggle]');
          if (supportsHover && !forceCollapsedOnNarrow && event.pointerType === 'mouse' && !enteredToggle) {
            pointerInsideRef.current = true;
            cancelScheduledClose();
            setIsExpanded(true);
          }
        }}
        onPointerLeave={event => {
          if (event.pointerType === 'mouse') {
            pointerInsideRef.current = false;
            scheduleSidebarClose();
          }
        }}
        onFocusCapture={() => {
          if (supportsHover && !forceCollapsedOnNarrow && !pointerActivationRef.current) {
            cancelScheduledClose();
            setIsExpanded(true);
          }
        }}
        onBlurCapture={event => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) scheduleSidebarClose();
        }}
      >
        {/* Keep the manual desktop toggle available alongside automatic hover behavior. */}
        <button
          type="button"
          data-sidebar-toggle
          onClick={toggleCollapse}
          title={isExpanded ? 'Ciutkan Sidebar' : 'Perluas Sidebar'}
          aria-label={isExpanded ? 'Ciutkan Sidebar' : 'Perluas Sidebar'}
          aria-expanded={isExpanded}
          className="workspace-sidebar-toggle hidden lg:flex absolute -right-3.5 top-5 z-50 w-7 h-7 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-md hover:border-blue-400 hover:text-blue-600 dark:hover:text-blue-400 text-slate-500 dark:text-slate-400 items-center justify-center transition-all cursor-pointer hover:scale-105 active:scale-95"
        >
          {isExpanded ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </button>

        {/* Floating Island Panel Card */}
        <div className="w-full h-full flex flex-col bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 shadow-[0_8px_30px_rgb(15,45,98,0.06)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.35)] lg:rounded-2xl overflow-hidden transition-colors">
          {/* Brand Header */}
          <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200/80 dark:border-slate-800 shrink-0 bg-white/60 dark:bg-slate-900/60">
            {!isCollapsed ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/images/icon-madrasaqu.svg"
                  alt="Madrasaqu"
                  className="w-9 h-9 rounded-xl shadow-2xs shrink-0 object-contain"
                />
                <div className="flex items-baseline text-xl font-bold tracking-tight leading-none select-none">
                  <span className="text-[#0F2D62] dark:text-white transition-colors">Madrasa</span>
                  <span className="text-[#2563EB]">qu</span>
                </div>
              </div>
            ) : (
              <div className="w-full flex items-center justify-center">
                <img
                  src="/images/icon-madrasaqu.svg"
                  alt="Madrasaqu"
                  className="w-9 h-9 rounded-xl shadow-2xs object-contain"
                />
              </div>
            )}

            {/* Close Button on Mobile Drawer */}
            <button
              type="button"
              onClick={onCloseMobile}
              className="workspace-mobile-only lg:hidden p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Tutup navigasi"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Mobile Drawer School / Branch Badge Info */}
          <div className="workspace-mobile-only lg:hidden px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <School className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">{userContext?.school_name || 'Madrasaqu Digital'}</span>
            </div>
            {activeBranch && (
              <div className="flex items-center gap-1.5 text-[11px] text-teal-600 dark:text-teal-400 mt-1 pl-6 font-medium">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{activeBranch.location_name}</span>
              </div>
            )}
          </div>

          {/* Super Admin Platform Mode Switcher Banner */}
          {isSuperAdmin && !isCollapsed && (
            <div className="mx-3 mt-2.5 mb-1 p-2 lg:mt-[3.5rem] bg-blue-50/70 dark:bg-blue-950/40 rounded-xl border border-blue-200/60 dark:border-blue-900/50 flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${isPlatformMode ? 'bg-blue-600 animate-pulse' : 'bg-emerald-500'}`} />
                <span className="font-bold text-[11px] text-slate-800 dark:text-slate-200 truncate">
                  {isPlatformMode ? 'Mode Pemilik Platform' : 'Mode Pantau Sekolah'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPlatformMode(prev => {
                    const next = !prev;
                    localStorage.setItem('madrasaqu_platform_mode', String(next));
                    return next;
                  });
                }}
                className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0 cursor-pointer ml-1"
              >
                {isPlatformMode ? 'Buka Sekolah →' : '← Tata Kelola'}
              </button>
            </div>
          )}

        {/* Accordion Navigation with Ultra-Thin Auto-Hide Scrollbar */}
        <nav
          onScroll={handleScroll}
          className={`flex-1 py-3 ${!isCollapsed && !isSuperAdmin ? 'lg:pt-[3.5rem]' : ''} ${
            isCollapsed ? 'px-2' : 'px-3'
          } space-y-1.5 overflow-y-auto sidebar-scroll-container ${
            isScrolling ? 'is-scrolling' : ''
          } [scrollbar-gutter:stable] overflow-x-hidden`}
        >
          {!isCollapsed ? (
            <div className="px-2 pb-1 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider flex items-center justify-between">
              <span>{isSuperAdmin && isPlatformMode ? 'Tata Kelola Platform SaaS' : 'Menu Operasional'}</span>
              {isSuperAdmin && isPlatformMode && (
                <span className="text-[9px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-100/70 dark:bg-blue-900/60 px-1.5 py-0.2 rounded">
                  SaaS Mode
                </span>
              )}
            </div>
          ) : (
            <div className="h-1" />
          )}

          {categoriesToRender.map(cat => {
            const visibleItems = cat.items.filter(filterItem);
            if (visibleItems.length === 0) return null;

            const isExpanded = openCategoryId === cat.id;
            const hasSingleItem = visibleItems.length === 1;
            const isSingleActive = hasSingleItem && visibleItems[0].key === activeModuleKey;
            const containsActiveTab = visibleItems.some(i => i.key === activeModuleKey);

            // Collapsed Mode Item with Tooltip
            if (isCollapsed) {
              const isCollapsedActive = containsActiveTab || isExpanded;
              return (
                <div key={cat.id} className="relative group/tooltip flex justify-center">
                  <button
                    type="button"
                    onClick={() =>
                      handleCategoryClick(cat.id, hasSingleItem, visibleItems[0])
                    }
                    className={`relative flex items-center justify-center w-11 h-11 rounded-xl transition-all duration-200 cursor-pointer ${
                      isCollapsedActive
                        ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/20'
                        : 'text-slate-400 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
                    }`}
                    aria-label={cat.title}
                  >
                    <span className="transition-colors">
                      {cat.icon}
                    </span>
                  </button>

                  {/* Modern Dark Flyout Tooltip */}
                  <div className="pointer-events-none opacity-0 group-hover/tooltip:opacity-100 transition-opacity duration-200 absolute left-full ml-3 top-1/2 -translate-y-1/2 z-50 px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-xl whitespace-nowrap flex items-center gap-1.5 border border-slate-700">
                    <span>{cat.title}</span>
                    {!hasSingleItem && (
                      <span className="text-[10px] text-blue-300 font-normal">({visibleItems.length})</span>
                    )}
                  </div>
                </div>
              );
            }

            // Expanded Mode - Single Item Category (Direct Action Pill)
            if (hasSingleItem) {
              const singleItem = visibleItems[0];
              return (
                <div key={cat.id}>
                  <button
                    type="button"
                    onClick={() => handleItemClick(singleItem)}
                    className={`flex items-center justify-between w-full px-3 py-2.5 rounded-xl text-xs transition-all duration-200 cursor-pointer ${
                      isSingleActive
                        ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/20 font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`shrink-0 transition-colors ${isSingleActive ? 'text-white' : 'text-slate-400 dark:text-slate-500'}`}>
                        {singleItem.icon}
                      </span>
                      <span className="truncate tracking-tight">
                        {cat.title}
                      </span>
                    </div>
                  </button>
                </div>
              );
            }

            // Expanded Mode - Multi-Item Category with Accordion Drawer
            return (
              <div key={cat.id} className="rounded-xl overflow-hidden transition-colors">
                {/* Category Header Accordion Trigger */}
                <button
                  type="button"
                  onClick={() =>
                    handleCategoryClick(cat.id, hasSingleItem, visibleItems[0])
                  }
                  className={`flex items-center justify-between w-full px-3 py-2.5 rounded-xl text-xs transition-all duration-200 cursor-pointer ${
                    containsActiveTab
                      ? 'bg-blue-50/70 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-semibold'
                      : isExpanded
                      ? 'bg-slate-100/80 dark:bg-slate-800/80 text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80 font-medium'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`shrink-0 transition-colors ${
                        containsActiveTab
                          ? 'text-blue-600 dark:text-blue-400'
                          : isExpanded
                          ? 'text-slate-700 dark:text-slate-200'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {cat.icon}
                    </span>
                    <span className="truncate tracking-tight">
                      {cat.title}
                    </span>
                  </div>

                  <span className={`shrink-0 ml-1 transition-transform duration-200 ${
                    containsActiveTab ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'
                  }`}>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {/* Sub-menu Collapsible Accordion Drawer */}
                {isExpanded && (
                  <div className="pl-3 pr-1 py-1 space-y-1 accordion-animate-down border-l-2 border-slate-200/80 dark:border-slate-700 ml-4.5 my-1">
                    {visibleItems.map(item => {
                      const isItemActive = activeModuleKey === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleItemClick(item)}
                          className={`flex items-center gap-2.5 w-full px-3 py-2 rounded-xl text-xs transition-all duration-200 text-left cursor-pointer ${
                            isItemActive
                              ? 'bg-gradient-to-r from-blue-600 to-blue-500 text-white shadow-md shadow-blue-600/20 font-semibold'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/80 font-medium'
                          }`}
                        >
                          <span
                            className={`shrink-0 transition-colors ${
                              isItemActive ? 'text-white' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {item.icon}
                          </span>
                          <span className="truncate flex-1">
                            {item.label}
                          </span>
                          {isItemActive && (
                            <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0 ml-auto" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Sidebar Footer Info */}
        <div className={`p-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 shrink-0 transition-all ${isCollapsed ? 'flex justify-center' : ''}`}>
          {!isCollapsed ? (
            <div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-slate-700 dark:text-slate-200">Madrasaqu Platform</span>
                <span className="px-1.5 py-0.5 rounded-md bg-blue-100/80 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono text-[10px] font-bold">
                  v1.0
                </span>
              </div>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                Solusi Digital Sekolah & Madrasah
              </p>
            </div>
          ) : (
            <span className="px-1.5 py-0.5 rounded-md bg-blue-100/80 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono text-[9px] font-bold" title="Madrasaqu v1.0">
              v1.0
            </span>
          )}
        </div>
      </div>
    </aside>
  </>
  );
};
