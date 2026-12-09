// ========================================================================
// Demo Sandbox Module (Client-Side Interactive Sandbox)
// Simulates fully functional workspace without connecting to production DB
// ========================================================================

import { UserContext, Location } from '../types/index.js';
import { showToast } from '../components/common/Toast.js';

export const DEMO_STORAGE_KEY = 'sms_demo_mode';
export const DEMO_DATA_KEY = 'sms_demo_sandbox_data';

export function isDemoModeActive(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(DEMO_STORAGE_KEY) === 'true';
}

export function setDemoModeActive(active: boolean) {
  if (typeof window === 'undefined') return;
  if (active) {
    localStorage.setItem(DEMO_STORAGE_KEY, 'true');
    initDemoSandboxData();
  } else {
    localStorage.removeItem(DEMO_STORAGE_KEY);
    localStorage.removeItem(DEMO_DATA_KEY);
  }
}

// ------------------------------------------------------------------------
// Demo Institution & User Context
// ------------------------------------------------------------------------
export const DEMO_SCHOOL_ID = 'demo-school-alfalah';
export const DEMO_SCHOOL_NAME = 'MA Al-Falah Nusantara';
export const DEMO_SCHOOL_CODE = 'MAF-ALF-001';
export const DEMO_YAYASAN_NAME = 'Yayasan Pendidikan Islam Al-Falah';

export const DEMO_BRANCHES: Location[] = [
  {
    id: 'loc-alfalah-01',
    school_id: DEMO_SCHOOL_ID,
    location_code: 'KMP-01',
    location_name: 'Kampus Utama Al-Falah',
    name: 'Kampus Utama Al-Falah',
    address: 'Jl. Raya Nusantara No. 10, Jagakarsa',
    city: 'Jakarta Selatan',
    state: 'DKI Jakarta',
    phone: '081298765499',
    email: 'info@alfalahnusantara.sch.id',
    status: 'ACTIVE',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'loc-alfalah-02',
    school_id: DEMO_SCHOOL_ID,
    location_code: 'KMP-02',
    location_name: 'Kampus 2 — Asrama & Vokasi',
    name: 'Kampus 2 — Asrama & Vokasi',
    address: 'Jl. Pesantren Modern No. 5',
    city: 'Bogor',
    state: 'Jawa Barat',
    phone: '081298765498',
    email: 'asrama@alfalahnusantara.sch.id',
    status: 'ACTIVE',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  },
];

export const DEMO_USER_CONTEXT: UserContext = {
  user_id: 'demo-user-admin-alfalah',
  school_id: DEMO_SCHOOL_ID,
  school_id_code: DEMO_SCHOOL_CODE,
  school_name: DEMO_SCHOOL_NAME,
  school_code: DEMO_SCHOOL_CODE,
  username: 'Admin Demo Al-Falah',
  email: 'demo@madrasaqu.com',
  user_type_code: 'SCHOOL_ADMIN',
  is_super_admin: false,
  is_school_super_admin: false,
  roles: [
    { id: 'role-demo-admin', code: 'SCHOOL_ADMIN', name: 'Administrator Sekolah (Demo)' },
  ],
  permissions: [
    'dashboard.view',
    'locations.view', 'locations.manage',
    'users.view', 'users.create', 'users.update', 'users.delete',
    'roles.view', 'roles.manage', 'user_roles.view', 'user_roles.manage', 'access_scope.view', 'access_scope.manage',
    'students.view', 'students.create', 'students.update', 'students.class_assign', 'students.import',
    'staff.view', 'staff.create', 'staff.update',
    'admissions.view', 'admissions.manage',
    'academics.view', 'academics.manage', 'academic_sessions.view', 'academic_sessions.manage',
    'classes.view', 'classes.manage', 'sections.view', 'sections.manage', 'subjects.view', 'subjects.manage',
    'timetables.view', 'timetables.manage',
    'attendance.view', 'attendance.manage', 'attendance.mark',
    'fees.view', 'fees.collect', 'fees.manage', 'fees.heads.view', 'fees.heads.manage',
    'fees.structures.view', 'fees.structures.create', 'fees.structures.update', 'fees.structures.delete',
    'fees.demands.view', 'fees.demands.generate', 'fees.payments.collect', 'fees.refunds.create',
    'exams.view', 'exams.manage', 'marks.view', 'marks.manage',
    'communication.view', 'communication.send',
    'transport.view', 'transport.manage',
    'inventory.view', 'inventory.manage',
    'assets.view', 'assets.manage',
    'library.view', 'library.manage',
    'audit.view', 'features.view', 'settings.view', 'settings.manage',
  ].map(code => ({
    id: `demo-perm-${code}`,
    code,
    name: code,
    module: code.split('.')[0].toUpperCase(),
    action: code.split('.').slice(1).join('.') || 'view',
    scope_code: 'ALL_LOCATIONS',
    hierarchy_level: 100,
  })),
  permitted_location_ids: ['loc-alfalah-01', 'loc-alfalah-02'],
  active_location_id: 'loc-alfalah-01',
  location_id: 'loc-alfalah-01',
  currency: 'IDR',
  currency_symbol: 'Rp ',
  currency_position: 'BEFORE',
  decimal_places: 0,
  timezone: 'Asia/Jakarta',
  date_format: 'DD/MM/YYYY',
  time_format: '24h',
  locale: 'id-ID',
};

// ------------------------------------------------------------------------
// Initial Dummy Sandbox Seed
// ------------------------------------------------------------------------
function getInitialSeed() {
  return {
    tags: [
      { id: 'tag-1', school_id: DEMO_SCHOOL_ID, code: 'TAG-WK', name: 'Wali Kelas', color: '#3b82f6', description: 'Guru dengan tanggung jawab wali kelas' },
      { id: 'tag-2', school_id: DEMO_SCHOOL_ID, code: 'TAG-ASR', name: 'Pembina Asrama', color: '#10b981', description: 'Ustadz pembina santri mukim di asrama' },
      { id: 'tag-3', school_id: DEMO_SCHOOL_ID, code: 'TAG-GP', name: 'Guru Penggerak', color: '#f59e0b', description: 'Fasilitator inovasi pembelajaran kurikulum merdeka' },
      { id: 'tag-4', school_id: DEMO_SCHOOL_ID, code: 'TAG-TFZ', name: 'Santri Tahfiz', color: '#8b5cf6', description: 'Peserta program tahfiz Al-Qur\'an 30 juz' },
    ],
    labels: [
      { id: 'lbl-1', school_id: DEMO_SCHOOL_ID, code: 'LBL-SPP', name: 'SPP Lancar', color: '#10b981', description: 'Kewajiban SPP terbayar lunas tepat waktu' },
      { id: 'lbl-2', school_id: DEMO_SCHOOL_ID, code: 'LBL-DUE', name: 'Tunggakan SPP', color: '#ef4444', description: 'Memerlukan tindak lanjut bagian tata usaha' },
      { id: 'lbl-3', school_id: DEMO_SCHOOL_ID, code: 'LBL-BSW', name: 'Penerima Beasiswa', color: '#06b6d4', description: 'Penerima beasiswa prestasi yayasan' },
    ],
    categories: [
      { id: 'cat-1', school_id: DEMO_SCHOOL_ID, code: 'CAT-GURU', name: 'Dewan Guru & Pendidik', applicable_user_type: 'STAFF', description: 'Tenaga pendidik kurikulum umum & agama' },
      { id: 'cat-2', school_id: DEMO_SCHOOL_ID, code: 'CAT-TU', name: 'Tenaga Kependidikan / TU', applicable_user_type: 'STAFF', description: 'Staf administrasi, keuangan, & logistik' },
      { id: 'cat-3', school_id: DEMO_SCHOOL_ID, code: 'CAT-REG', name: 'Siswa Reguler', applicable_user_type: 'STUDENT', description: 'Siswa harian non-asrama' },
      { id: 'cat-4', school_id: DEMO_SCHOOL_ID, code: 'CAT-MKM', name: 'Santri Mukim Asrama', applicable_user_type: 'STUDENT', description: 'Siswa yang tinggal di asrama madrasah' },
    ],
    subcategories: [
      { id: 'sub-1', school_id: DEMO_SCHOOL_ID, category_id: 'cat-1', code: 'SUB-IPA', name: 'Rumpun Sains & Teknologi', description: 'Guru Matematika, Fisika, Biologi, Komputer' },
      { id: 'sub-2', school_id: DEMO_SCHOOL_ID, category_id: 'cat-1', code: 'SUB-AGM', name: 'Rumpun Keislaman & Bahasa', description: 'Guru Fikih, Akidah Akhlak, Bahasa Arab' },
      { id: 'sub-3', school_id: DEMO_SCHOOL_ID, category_id: 'cat-2', code: 'SUB-FIN', name: 'Bagian Administrasi Keuangan', description: 'Kasir loket dan akuntansi yayasan' },
    ],
    sessions: [
      { id: 'ses-1', school_id: DEMO_SCHOOL_ID, session_code: '2026/2027', session_name: 'Tahun Ajaran 2026/2027', name: '2026/2027 Ganjil', start_date: '2026-07-15', end_date: '2027-06-20', is_current: true, status: 'ACTIVE' },
      { id: 'ses-2', school_id: DEMO_SCHOOL_ID, session_code: '2025/2026', session_name: 'Tahun Ajaran 2025/2026', name: '2025/2026 Genap', start_date: '2025-07-15', end_date: '2026-06-20', is_current: false, status: 'INACTIVE' },
    ],
    classes: [
      { id: 'cls-1', school_id: DEMO_SCHOOL_ID, class_code: 'X-RPL', class_name: 'Kelas X RPL', display_name: 'Kelas X RPL', name: 'X RPL', sequence_order: 1, status: 'ACTIVE' },
      { id: 'cls-2', school_id: DEMO_SCHOOL_ID, class_code: 'X-TKJ', class_name: 'Kelas X TKJ', display_name: 'Kelas X TKJ', name: 'X TKJ', sequence_order: 2, status: 'ACTIVE' },
      { id: 'cls-3', school_id: DEMO_SCHOOL_ID, class_code: 'XI-RPL', class_name: 'Kelas XI RPL', display_name: 'Kelas XI RPL', name: 'XI RPL', sequence_order: 3, status: 'ACTIVE' },
      { id: 'cls-4', school_id: DEMO_SCHOOL_ID, class_code: 'XII-RPL', class_name: 'Kelas XII RPL', display_name: 'Kelas XII RPL', name: 'XII RPL', sequence_order: 4, status: 'ACTIVE' },
    ],
    sections: [
      { id: 'sec-1', school_id: DEMO_SCHOOL_ID, section_code: 'A', section_name: 'Rombel A', name: 'Rombel A', capacity: 36, status: 'ACTIVE' },
      { id: 'sec-2', school_id: DEMO_SCHOOL_ID, section_code: 'B', section_name: 'Rombel B', name: 'Rombel B', capacity: 36, status: 'ACTIVE' },
    ],
    designations: [
      { id: 'des-1', school_id: DEMO_SCHOOL_ID, code: 'DES-HEAD', name: 'Kepala Madrasah', description: 'Pimpinan satuan pendidikan' },
      { id: 'des-2', school_id: DEMO_SCHOOL_ID, code: 'DES-GURU', name: 'Guru Mata Pelajaran', description: 'Tenaga pendidik' },
      { id: 'des-3', school_id: DEMO_SCHOOL_ID, code: 'DES-TU', name: 'Kepala Tata Usaha', description: 'Administrasi dan persuratan' },
      { id: 'des-4', school_id: DEMO_SCHOOL_ID, code: 'DES-ASR', name: 'Pembina Asrama Santri', description: 'Pengasuhan santri asrama' },
    ],
    roles: [
      { id: 'role-1', code: 'SUPER_ADMIN', name: 'Platform Super Admin' },
      { id: 'role-2', code: 'SCHOOL_ADMIN', name: 'Kepala Lembaga / Yayasan' },
      { id: 'role-3', code: 'TEACHER', name: 'Guru & Tenaga Pendidik' },
      { id: 'role-4', code: 'BRANCH_ADMIN', name: 'Tata Usaha Cabang' },
    ],
    students: [
      {
        id: 'std-1',
        first_name: 'Muhammad Farhan',
        last_name: 'Al-Farisi',
        username: 'farhan.al-farisi',
        email: 'farhan.siswa@alfalah.sch.id',
        phone: '081211223301',
        gender: 'MALE',
        status: 'ACTIVE',
        student_profile: {
          admission_number: '26271001',
          roll_number: '1001',
          class_name: 'X RPL',
          section_name: 'Rombel A',
          parent_name: 'Bapak Suryanto',
          house: 'Al-Khawarizmi',
          stream: 'Rekayasa Perangkat Lunak',
        },
      },
      {
        id: 'std-2',
        first_name: 'Siti Aisyah',
        last_name: 'Azzahra',
        username: 'aisyah.azzahra',
        email: 'aisyah.siswa@alfalah.sch.id',
        phone: '081211223302',
        gender: 'FEMALE',
        status: 'ACTIVE',
        student_profile: {
          admission_number: '26271002',
          roll_number: '1002',
          class_name: 'X RPL',
          section_name: 'Rombel A',
          parent_name: 'Bapak Bambang Pamungkas',
          house: 'Fatimah Az-Zahra',
          stream: 'Rekayasa Perangkat Lunak',
        },
      },
      {
        id: 'std-3',
        first_name: 'Ahmad Fauzi',
        last_name: 'Rahman',
        username: 'fauzi.rahman',
        email: 'fauzi.siswa@alfalah.sch.id',
        phone: '081211223303',
        gender: 'MALE',
        status: 'ACTIVE',
        student_profile: {
          admission_number: '26271003',
          roll_number: '1003',
          class_name: 'X TKJ',
          section_name: 'Rombel A',
          parent_name: 'Bapak Hendra Wijaya',
          house: 'Ibnu Sina',
          stream: 'Teknik Komputer & Jaringan',
        },
      },
      {
        id: 'std-4',
        first_name: 'Annisa',
        last_name: 'Rahmawati',
        username: 'annisa.rahmawati',
        email: 'annisa.siswa@alfalah.sch.id',
        phone: '081211223304',
        gender: 'FEMALE',
        status: 'ACTIVE',
        student_profile: {
          admission_number: '26271004',
          roll_number: '1004',
          class_name: 'X TKJ',
          section_name: 'Rombel A',
          parent_name: 'Ibu Sri Wahyuni',
          house: 'Fatimah Az-Zahra',
          stream: 'Teknik Komputer & Jaringan',
        },
      },
      {
        id: 'std-5',
        first_name: 'Dimas Rizky',
        last_name: 'Pratama',
        username: 'dimas.pratama',
        email: 'dimas.siswa@alfalah.sch.id',
        phone: '081211223305',
        gender: 'MALE',
        status: 'ACTIVE',
        student_profile: {
          admission_number: '26271005',
          roll_number: '1005',
          class_name: 'XI RPL',
          section_name: 'Rombel A',
          parent_name: 'Bapak Joko Susilo',
          house: 'Al-Biruni',
          stream: 'Rekayasa Perangkat Lunak',
        },
      },
      {
        id: 'std-6',
        first_name: 'Nabila Putri',
        last_name: 'Syakirah',
        username: 'nabila.syakirah',
        email: 'nabila.siswa@alfalah.sch.id',
        phone: '081211223306',
        gender: 'FEMALE',
        status: 'ACTIVE',
        student_profile: {
          admission_number: '26271006',
          roll_number: '1006',
          class_name: 'XI RPL',
          section_name: 'Rombel A',
          parent_name: 'Ibu Ratna Juwita',
          house: 'Aisyah Humaira',
          stream: 'Rekayasa Perangkat Lunak',
        },
      },
      {
        id: 'std-7',
        first_name: 'Fajar',
        last_name: 'Maulana',
        username: 'fajar.maulana',
        email: 'fajar.siswa@alfalah.sch.id',
        phone: '081211223307',
        gender: 'MALE',
        status: 'ACTIVE',
        student_profile: {
          admission_number: '26271007',
          roll_number: '2001',
          class_name: 'XII RPL',
          section_name: 'Rombel A',
          parent_name: 'Bapak Agus Setiawan',
          house: 'Al-Khawarizmi',
          stream: 'Rekayasa Perangkat Lunak',
        },
      },
      {
        id: 'std-8',
        first_name: 'Zahra Nur',
        last_name: 'Haliza',
        username: 'zahra.haliza',
        email: 'zahra.siswa@alfalah.sch.id',
        phone: '081211223308',
        gender: 'FEMALE',
        status: 'ACTIVE',
        student_profile: {
          admission_number: '26271008',
          roll_number: '2002',
          class_name: 'XII RPL',
          section_name: 'Rombel A',
          parent_name: 'Ibu Nurul Hidayah',
          house: 'Aisyah Humaira',
          stream: 'Rekayasa Perangkat Lunak',
        },
      },
    ],
    staff: [
      {
        id: 'stf-1',
        first_name: 'H. Ahmad Fauzan',
        last_name: 'M.Pd.I',
        username: 'kepala.alfalah',
        email: 'kepala@alfalah.sch.id',
        phone: '081298765401',
        gender: 'MALE',
        status: 'ACTIVE',
        staff_profile: {
          employee_code: 'EMP-001',
          designation: 'Kepala Madrasah',
          department: 'Pimpinan Lembaga',
        },
      },
      {
        id: 'stf-2',
        first_name: 'Siti Nurhaliza',
        last_name: 'S.Kom',
        username: 'tu.alfalah',
        email: 'tu@alfalah.sch.id',
        phone: '081298765402',
        gender: 'FEMALE',
        status: 'ACTIVE',
        staff_profile: {
          employee_code: 'EMP-002',
          designation: 'Kepala Tata Usaha',
          department: 'Administrasi & Keuangan',
        },
      },
      {
        id: 'stf-3',
        first_name: 'Muhammad Ridwan',
        last_name: 'S.Pd.I',
        username: 'ridwan.alfalah',
        email: 'ridwan@alfalah.sch.id',
        phone: '081298765403',
        gender: 'MALE',
        status: 'ACTIVE',
        staff_profile: {
          employee_code: 'EMP-003',
          designation: 'Guru Fikih & Wali Kelas',
          department: 'Pendidikan Keislaman',
        },
      },
      {
        id: 'stf-4',
        first_name: 'Nurul Hidayati',
        last_name: 'S.Pd',
        username: 'nurul.alfalah',
        email: 'nurul@alfalah.sch.id',
        phone: '081298765404',
        gender: 'FEMALE',
        status: 'ACTIVE',
        staff_profile: {
          employee_code: 'EMP-004',
          designation: 'Guru Bahasa Arab',
          department: 'Bahasa & Sastra',
        },
      },
      {
        id: 'stf-5',
        first_name: 'Bambang Purnomo',
        last_name: 'S.T',
        username: 'bambang.alfalah',
        email: 'bambang@alfalah.sch.id',
        phone: '081298765405',
        gender: 'MALE',
        status: 'ACTIVE',
        staff_profile: {
          employee_code: 'EMP-005',
          designation: 'Guru Rekayasa Perangkat Lunak',
          department: 'Kejuruan TI',
        },
      },
    ],
    inbox: [
      { id: 'inb-1', title: 'Pemberitahuan Ujian Akhir Semester Ganjil 2026', body: 'Kepada seluruh civitas akademika MA Al-Falah Nusantara, UAS akan dimulai 1 Desember 2026.', sender_name: 'Pimpinan Madrasah', sent_at: '2026-11-20T08:00:00Z', is_read: false },
      { id: 'inb-2', title: 'Pengingat Batas Pembayaran SPP Bulan November', body: 'Mohon bagi wali santri yang belum menyelesaikan administrasi SPP untuk dapat melunasi melalui Loket Kasir atau Virtual Account BSI.', sender_name: 'Bagian Keuangan & SPP', sent_at: '2026-11-18T10:30:00Z', is_read: true },
    ],
  };
}

export function initDemoSandboxData() {
  if (typeof window === 'undefined') return;
  const existing = localStorage.getItem(DEMO_DATA_KEY);
  if (!existing) {
    localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(getInitialSeed()));
  }
}

export function getDemoData(): ReturnType<typeof getInitialSeed> {
  if (typeof window === 'undefined') return getInitialSeed();
  try {
    const raw = localStorage.getItem(DEMO_DATA_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  const seed = getInitialSeed();
  localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(seed));
  return seed;
}

export function saveDemoData(data: any) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(data));
}

export function resetDemoData() {
  if (typeof window === 'undefined') return;
  const seed = getInitialSeed();
  localStorage.setItem(DEMO_DATA_KEY, JSON.stringify(seed));
  showToast('Data simulasi demo berhasil di-reset ke kondisi awal.', 'success', 3500);
}

// ------------------------------------------------------------------------
// Simulated API Router for Demo Sandbox
// ------------------------------------------------------------------------
export async function handleDemoRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const url = endpoint.split('?')[0];
  const data = getDemoData();

  // Artificial ultra-fast responsiveness (10-30ms) for realistic UX
  await new Promise(r => setTimeout(r, 20));

  // 1. Mutation Handlers (POST, PUT, DELETE) -> Friendly Sandbox Toast
  if (method === 'POST' || method === 'PUT' || method === 'DELETE') {
    let bodyObj: any = {};
    if (options.body && typeof options.body === 'string') {
      try {
        bodyObj = JSON.parse(options.body);
      } catch {}
    }

    // Friendly Toast as specified in prompt
    showToast(
      'Mode Demo Interaktif: Perubahan hanya simulasi di layar Anda dan tidak disimpan ke database.',
      'demo',
      4500
    );

    // Dynamic local state update for common taxonomies
    if (url.includes('/people/tags')) {
      if (method === 'POST') {
        const newTag = { id: `tag-${Date.now()}`, school_id: DEMO_SCHOOL_ID, ...bodyObj };
        data.tags.push(newTag);
        saveDemoData(data);
        return newTag as unknown as T;
      }
      if (method === 'DELETE') {
        const id = url.split('/').pop();
        data.tags = data.tags.filter(t => t.id !== id);
        saveDemoData(data);
        return { success: true } as unknown as T;
      }
    }

    if (url.includes('/people/labels')) {
      if (method === 'POST') {
        const newLabel = { id: `lbl-${Date.now()}`, school_id: DEMO_SCHOOL_ID, ...bodyObj };
        data.labels.push(newLabel);
        saveDemoData(data);
        return newLabel as unknown as T;
      }
      if (method === 'DELETE') {
        const id = url.split('/').pop();
        data.labels = data.labels.filter(l => l.id !== id);
        saveDemoData(data);
        return { success: true } as unknown as T;
      }
    }

    if (url.includes('/people/categories')) {
      if (method === 'POST') {
        const newCat = { id: `cat-${Date.now()}`, school_id: DEMO_SCHOOL_ID, ...bodyObj };
        data.categories.push(newCat);
        saveDemoData(data);
        return newCat as unknown as T;
      }
      if (method === 'DELETE') {
        const id = url.split('/').pop();
        data.categories = data.categories.filter(c => c.id !== id);
        saveDemoData(data);
        return { success: true } as unknown as T;
      }
    }

    if (url.includes('/people/students')) {
      if (method === 'POST') {
        const newStudent = {
          id: `std-${Date.now()}`,
          first_name: bodyObj.first_name || 'Calon',
          last_name: bodyObj.last_name ?? 'Siswa',
          username: bodyObj.username || `siswa.${Date.now()}`,
          email: bodyObj.email || 'siswa@alfalah.sch.id',
          phone: bodyObj.phone || '0812000000',
          gender: bodyObj.gender || 'MALE',
          status: 'ACTIVE',
          student_profile: {
            admission_number: bodyObj.admission_number || `${Date.now()}`.slice(-8),
            roll_number: bodyObj.roll_number ?? '1099',
            class_name: bodyObj.class_name || 'X RPL',
            section_name: bodyObj.section_name || 'Rombel A',
            parent_name: bodyObj.parent_name || 'Wali Siswa',
            house: bodyObj.house || 'Al-Khawarizmi',
            stream: bodyObj.stream || 'RPL',
          },
        };
        data.students.unshift(newStudent);
        saveDemoData(data);
        return newStudent as unknown as T;
      }
    }

    // Generic safe response
    return {
      success: true,
      id: bodyObj.id || `demo-${Date.now()}`,
      ...bodyObj,
    } as unknown as T;
  }

  // 2. Query Handlers (GET) -> Rich Offline Realistic Mock Data
  if (url === '/auth/me') {
    return DEMO_USER_CONTEXT as unknown as T;
  }

  if (url === '/locations') {
    return DEMO_BRANCHES as unknown as T;
  }

  if (url.includes('/people/tags')) {
    return data.tags as unknown as T;
  }

  if (url.includes('/people/labels')) {
    return data.labels as unknown as T;
  }

  if (url.includes('/people/categories')) {
    return data.categories as unknown as T;
  }

  if (url.includes('/people/subcategories')) {
    return data.subcategories as unknown as T;
  }

  if (url.includes('/people/designations')) {
    return data.designations as unknown as T;
  }

  if (url === '/people/search') {
    const params = new URLSearchParams(endpoint.split('?')[1] || '');
    const term = (params.get('q') || '').toLocaleLowerCase('id-ID');
    const source: any[] = params.get('kind') === 'students' ? data.students : data.staff;
    const page = Math.max(1, Math.min(20, Number(params.get('page')) || 1));
    return source.filter(person => [person.first_name, person.last_name, params.get('kind') === 'students' ? person.student_profile?.admission_number : person.staff_profile?.employee_code].some(value => String(value || '').toLocaleLowerCase('id-ID').includes(term))).slice((page - 1) * 8, page * 8).map(person => ({ id: person.id, name: [person.first_name, person.last_name].filter(Boolean).join(' '), code: params.get('kind') === 'students' ? person.student_profile?.admission_number : person.staff_profile?.employee_code })) as unknown as T;
  }

  if (url.includes('/roles')) {
    return data.roles as unknown as T;
  }

  if (url.includes('/academics/sessions/current')) {
    return data.sessions[0] as unknown as T;
  }

  if (url.includes('/academics/sessions')) {
    return data.sessions as unknown as T;
  }

  if (url.includes('/academics/classes')) {
    return data.classes as unknown as T;
  }

  if (url.includes('/academics/sections')) {
    return data.sections as unknown as T;
  }

  if (url.includes('/people/students') || url.includes('/students')) {
    const search = new URLSearchParams(endpoint.split('?')[1] || '').get('search')?.toLocaleLowerCase('id-ID');
    return (search ? data.students.filter(person => `${person.first_name} ${person.last_name} ${person.student_profile?.admission_number || ''}`.toLocaleLowerCase('id-ID').includes(search)) : data.students) as unknown as T;
  }

  if (url.includes('/people/staff') || url.includes('/staff')) {
    const search = new URLSearchParams(endpoint.split('?')[1] || '').get('search')?.toLocaleLowerCase('id-ID');
    return (search ? data.staff.filter(person => `${person.first_name} ${person.last_name} ${person.staff_profile?.employee_code || ''}`.toLocaleLowerCase('id-ID').includes(search)) : data.staff) as unknown as T;
  }

  if (url.includes('/communication/inbox/me') || url.includes('/inbox')) {
    return data.inbox as unknown as T;
  }

  if (url.includes('/fees/dashboard')) {
    return {
      monthCollection: 148500000,
      totalDemand: 189000000,
      totalOverdue: 40500000,
      collectionRate: 78.6,
      totalReceipts: 894,
    } as unknown as T;
  }

  if (url.includes('/fees/payments')) {
    return [
      { id: 'p-1', student_name: 'Muhammad Farhan Al-Farisi', student_id: '26271001', class_name: 'X RPL', fee_head_name: 'SPP Bulan November 2026', payment_date: 'Hari ini, 10:24', payment_mode: 'Virtual Account BSI', total_amount: 450000, status: 'SUCCESS' },
      { id: 'p-2', student_name: 'Siti Aisyah Azzahra', student_id: '26271002', class_name: 'X RPL', fee_head_name: 'Infaq Sarpras & Gedung', payment_date: 'Hari ini, 09:15', payment_mode: 'Tunai Kasir', total_amount: 750000, status: 'SUCCESS' },
      { id: 'p-3', student_name: 'Ahmad Fauzi Rahman', student_id: '26271003', class_name: 'X TKJ', fee_head_name: 'SPP + Biaya Ujian', payment_date: 'Kemarin, 14:40', payment_mode: 'Transfer Bank', total_amount: 600000, status: 'PARTIAL' },
      { id: 'p-4', student_name: 'Annisa Rahmawati', student_id: '26271004', class_name: 'X TKJ', fee_head_name: 'SPP Bulan November 2026', payment_date: 'Kemarin, 11:05', payment_mode: 'QRIS Madrasaqu', total_amount: 450000, status: 'SUCCESS' },
      { id: 'p-5', student_name: 'Dimas Rizky Pratama', student_id: '26271005', class_name: 'XI RPL', fee_head_name: 'Iuran Asrama & Makan', payment_date: '20 Nov, 16:30', payment_mode: 'Virtual Account BCA', total_amount: 900000, status: 'SUCCESS' },
    ] as unknown as T;
  }

  if (url === '/users') {
    return [
      ...data.students.map((s, idx) => ({
        id: s.id,
        first_name: s.first_name,
        last_name: s.last_name,
        username: s.username,
        email: s.email,
        user_type_code: 'STUDENT',
        status: 'ACTIVE',
      })),
      ...data.staff.map((st, idx) => ({
        id: st.id,
        first_name: st.first_name,
        last_name: st.last_name,
        username: st.username,
        email: st.email,
        user_type_code: 'STAFF',
        status: 'ACTIVE',
      })),
    ] as unknown as T;
  }

  // Fallback: return empty array or safe mock object
  return [] as unknown as T;
}
