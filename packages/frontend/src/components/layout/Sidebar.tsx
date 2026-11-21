// ========================================================================
// Sidebar Component - Madrasaqu Clean White & Bright Blue Accordion UI
// Accordion pattern: clicking one category smoothly expands its submenu
// and automatically closes other categories.
// Strictly evaluates dynamic permissions via usePermission hook.
// Integrates with WorkspaceContext (openTab) without altering keys/routes.
// ========================================================================

import React, { useState } from 'react';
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
  School,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { usePermission } from '../../hooks/usePermission.js';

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

export const Sidebar: React.FC = () => {
  const { openTab, activeTabId, tabs } = useWorkspace();
  const { hasPermission, isSuperAdmin } = usePermission();

  // Find active module key from current tab
  const activeModuleKey = tabs.find(t => t.id === activeTabId)?.moduleKey;

  // Single active expanded category accordion state
  const [openCategoryId, setOpenCategoryId] = useState<string | null>('DASHBOARD');

  // Toggle category with accordion behavior (closing any previously open category)
  const handleCategoryClick = (categoryId: string, hasSingleItem: boolean, singleItem?: NavItem) => {
    if (hasSingleItem && singleItem) {
      openTab(singleItem.key, singleItem.label, singleItem.iconName);
      setOpenCategoryId(categoryId);
      return;
    }

    setOpenCategoryId(prev => (prev === categoryId ? null : categoryId));
  };

  const handleItemClick = (item: NavItem) => {
    openTab(item.key, item.label, item.iconName);
  };

  // High-Level Category Hierarchy with Formal Indonesian Education Terminology
  const categories: NavCategory[] = [
    {
      id: 'DASHBOARD',
      title: 'Dasbor Utama',
      shortLabel: 'Dasbor',
      icon: <LayoutDashboard className="w-4 h-4" />,
      items: [
        {
          key: 'dashboard',
          label: 'Ringkasan Dasbor',
          iconName: 'LayoutDashboard',
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
      ],
    },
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
          label: 'Alokasi Jam & Muatan',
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

  // Helper to filter permitted items dynamically
  const filterItem = (item: NavItem) => {
    if (item.superAdminOnly && !isSuperAdmin) return false;
    if (item.permission && !hasPermission(item.permission)) return false;
    return true;
  };

  return (
    <aside
      className="w-64 bg-white text-slate-700 flex flex-col shrink-0 border-r border-slate-200/80 h-screen select-none shadow-theme-xs z-30"
      role="navigation"
      aria-label="Navigasi Utama Madrasaqu"
    >
      {/* Brand Header */}
      <div className="h-16 flex items-center px-5 border-b border-slate-200/80 justify-between shrink-0 bg-white">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-md shadow-blue-500/20 ring-4 ring-blue-50">
            <School className="w-5 h-5" />
          </div>
          <div className="flex flex-col">
            <span className="font-extrabold text-slate-900 text-base tracking-tight font-sans">
              Madrasaqu
            </span>
            <span className="text-[10px] text-slate-400 font-medium tracking-tight -mt-0.5">
              Sistem Digital Terpadu
            </span>
          </div>
        </div>
      </div>

      {/* Accordion Navigation */}
      <nav className="flex-1 py-4 px-3 space-y-1.5 overflow-y-auto scrollbar-thin">
        <div className="px-2 pb-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
          Menu Aplikasi
        </div>

        {categories.map(cat => {
          const visibleItems = cat.items.filter(filterItem);
          if (visibleItems.length === 0) return null;

          const isExpanded = openCategoryId === cat.id;
          const hasSingleItem = visibleItems.length === 1;
          const containsActiveTab = visibleItems.some(i => i.key === activeModuleKey);

          return (
            <div key={cat.id} className="rounded-xl overflow-hidden transition-colors">
              {/* Category Header Accordion Trigger */}
              <button
                type="button"
                onClick={() =>
                  handleCategoryClick(cat.id, hasSingleItem, visibleItems[0])
                }
                className={`sidebar-menu-btn ${
                  containsActiveTab || isExpanded
                    ? 'text-blue-700 bg-blue-50/70 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`p-1 rounded-lg transition-colors shrink-0 ${
                      containsActiveTab || isExpanded
                        ? 'text-blue-600 bg-white shadow-2xs'
                        : 'text-slate-400'
                    }`}
                  >
                    {cat.icon}
                  </span>
                  <span className="truncate text-xs tracking-tight">
                    {cat.title}
                  </span>
                </div>

                {!hasSingleItem && (
                  <span className="text-slate-400 shrink-0 ml-1">
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isExpanded ? 'rotate-180 text-blue-600' : ''
                      }`}
                    />
                  </span>
                )}
              </button>

              {/* Sub-menu Collapsible Accordion Drawer */}
              {isExpanded && !hasSingleItem && (
                <div className="pl-4 pr-1 py-1 space-y-0.5 accordion-animate-down border-l-2 border-blue-100 ml-4.5 my-1">
                  {visibleItems.map(item => {
                    const isItemActive = activeModuleKey === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleItemClick(item)}
                        className={`sidebar-subitem-btn group ${
                          isItemActive
                            ? 'bg-blue-50 text-blue-700 font-semibold shadow-2xs rounded-lg'
                            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`shrink-0 transition-colors ${
                            isItemActive
                              ? 'text-blue-600'
                              : 'text-slate-400 group-hover:text-blue-600'
                          }`}
                        >
                          {item.icon}
                        </span>
                        <span className="truncate flex-1 text-left">
                          {item.label}
                        </span>
                        {isItemActive && (
                          <div className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0 mr-1" />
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
      <div className="p-3.5 border-t border-slate-200/80 bg-slate-50/50 shrink-0">
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-semibold text-slate-700">Madrasaqu Platform</span>
          <span className="px-1.5 py-0.5 rounded-md bg-blue-100/60 text-blue-700 font-mono text-[10px] font-bold">
            v1.0
          </span>
        </div>
        <p className="text-[10px] text-slate-400 mt-0.5 truncate">
          Solusi Digital Sekolah & Madrasah
        </p>
      </div>
    </aside>
  );
};
