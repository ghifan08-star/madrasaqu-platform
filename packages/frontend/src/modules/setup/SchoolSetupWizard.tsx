import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.js';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { usePermission } from '../../hooks/usePermission.js';
import { Button } from '../../components/common/Button.js';
import { Card } from '../../components/common/Card.js';

type Stage = { title: string; module: string; permission: string; importable: boolean; description: string };
const stages: Stage[] = [
  { title: 'Profil dan konfigurasi sekolah', module: 'locations', permission: 'locations.view', importable: false, description: 'Periksa identitas sekolah dan sedikitnya satu cabang aktif.' },
  { title: 'Tahun ajaran dan sesi akademik', module: 'academic_sessions', permission: 'academic_sessions.view', importable: false, description: 'Tambahkan periode akademik. Periode tidak diaktifkan otomatis.' },
  { title: 'Kelas dan rombel', module: 'classes_master', permission: 'classes.view', importable: true, description: 'Siapkan kelas, rombel, dan kombinasi penempatannya.' },
  { title: 'Mata pelajaran', module: 'subjects_master', permission: 'subjects.view', importable: true, description: 'Siapkan mata pelajaran yang diajarkan.' },
  { title: 'Guru dan pegawai', module: 'staff', permission: 'users.view', importable: true, description: 'Tambahkan guru dan pegawai tanpa membuat akses login.' },
  { title: 'Data siswa', module: 'students', permission: 'users.view', importable: true, description: 'Tambahkan siswa setelah relasi akademik tersedia.' },
  { title: 'Ringkasan kesiapan sekolah', module: 'school_setup', permission: 'locations.view', importable: false, description: 'Tinjau data yang sudah tersedia dan bagian yang masih perlu disiapkan.' },
];
type Counts = { locations: number; sessions: number; classes: number; sections: number; subjects: number; staff: number; students: number };
const empty: Counts = { locations: 0, sessions: 0, classes: 0, sections: 0, subjects: 0, staff: 0, students: 0 };

export function SchoolSetupWizard() {
  const { userContext, branches, isDemoMode } = useAuth();
  const { openTab } = useWorkspace();
  const { hasPermission } = usePermission();
  const [step, setStep] = useState(0);
  const [counts, setCounts] = useState<Counts>(empty);
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [error, setError] = useState('');
  const [unknown, setUnknown] = useState<string[]>([]);
  const can = (code: string) => hasPermission(code);
  const load = useCallback(async () => {
    if (!userContext?.school_id) {
      setLoading(false);
      return;
    }
    setLoading(true); setError('');
    const requests: [keyof Counts, string, string][] = [
      ['sessions', '/academics/sessions?includeInactive=true', 'academic_sessions.view'],
      ['classes', '/academics/classes?includeInactive=true', 'classes.view'],
      ['sections', '/academics/sections?includeInactive=true', 'sections.view'],
      ['subjects', '/academics/subjects?includeInactive=true', 'subjects.view'],
      ['staff', '/people/staff', 'users.view'],
      ['students', '/people/students', 'users.view'],
    ];
    const next = { ...empty, locations: branches.filter(item => item.status === 'ACTIVE').length };
    const failed: string[] = [];
    await Promise.all(requests.filter(([, , permission]) => can(permission)).map(async ([key, endpoint]) => {
      try { const data = await api.get<unknown>(endpoint); next[key] = Array.isArray(data) ? data.filter((item: any) => item.status !== 'INACTIVE').length : 0; }
      catch { failed.push(key); }
    }));
    setCounts(next); setUnknown(failed); setHasLoaded(true);
    if (failed.length) setError('Sebagian data belum dapat dibaca. Coba segarkan ringkasan.');
    setLoading(false);
  }, [userContext?.school_id, branches, userContext?.permissions]);
  useEffect(() => { void load(); }, [load]);
  const complete = [!!userContext?.school_name && counts.locations > 0, counts.sessions > 0, counts.classes > 0 && counts.sections > 0, counts.subjects > 0, counts.staff > 0, counts.students > 0];
  const accessible = [can('locations.view'), can('academic_sessions.view'), can('classes.view') && can('sections.view'), can('subjects.view'), can('users.view'), can('users.view')];
  const ready = complete.filter((done, index) => done && accessible[index]).length;
  const remaining = stages.slice(0, 6).filter((_, index) => accessible[index] && !complete[index]).map(stage => stage.title);
  const stage = stages[step];
  const openModule = (key: string, title: string) => openTab(key, title, 'ClipboardList');
  return <div className="space-y-5 pb-8">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">Panduan Persiapan Sekolah</h1><p className="mt-1 text-sm text-slate-500">Panduan opsional. Status dihitung dari data sekolah saat ini.</p></div><Button type="button" variant="outline" onClick={() => void load()} disabled={loading}>Segarkan status</Button></div>
    {isDemoMode && <p className="rounded-lg bg-amber-50 p-3 text-sm dark:bg-amber-950">Mode Demo hanya simulasi. Uji penyimpanan memerlukan akun operasional non-Demo.</p>}
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950">{error}</p>}
    <Card className="p-5"><div className="flex items-center justify-between gap-3"><strong className="text-sm">Progres data</strong><span role="status" className="text-sm">{loading || !hasLoaded ? 'Memuat status data sekolah...' : `${ready} dari ${accessible.filter(Boolean).length} tahap terisi`}</span></div><progress aria-label="Progres persiapan sekolah" value={hasLoaded ? ready : undefined} max={Math.max(1, accessible.filter(Boolean).length)} className="mt-3 w-full accent-blue-600"/><p className="mt-2 text-xs text-slate-500">Tahap tanpa izin tidak dihitung. Segarkan setelah mengubah data di modul lain.</p></Card>
    <div className="grid gap-4 lg:grid-cols-[15rem_1fr]"><nav aria-label="Tahapan persiapan sekolah" className="space-y-1">{stages.map((item, index) => <button key={item.title} type="button" onClick={() => setStep(index)} aria-current={step === index ? 'step' : undefined} className={`w-full rounded-lg px-3 py-3 text-left text-sm ${step === index ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 dark:bg-slate-800 dark:text-slate-100'}`}><span className="mr-2 font-semibold">{index + 1}.</span>{item.title}<span className="ml-2 text-xs">{index < 6 ? accessible[index] ? complete[index] ? '✓ Terisi' : 'Perlu diisi' : 'Tanpa akses' : ''}</span></button>)}</nav>
      <Card className="p-5"><h2 className="text-lg font-semibold">{stage.title}</h2><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{stage.description}</p>
        {step === 0 && <p className="mt-4 text-sm">Sekolah: <strong>{userContext?.school_name || 'Belum tersedia'}</strong> · Cabang aktif: <strong>{counts.locations}</strong></p>}
        {step === 1 && <p className="mt-4 text-sm">Sesi akademik: <strong>{counts.sessions}</strong></p>}
        {step === 2 && <p className="mt-4 text-sm">Kelas: <strong>{counts.classes}</strong> · Rombel: <strong>{counts.sections}</strong></p>}
        {step === 3 && <p className="mt-4 text-sm">Mata pelajaran: <strong>{counts.subjects}</strong></p>}
        {step === 4 && <p className="mt-4 text-sm">Guru/pegawai: <strong>{counts.staff}</strong></p>}
        {step === 5 && <p className="mt-4 text-sm">Siswa: <strong>{counts.students}</strong></p>}
        {step === 6 && <div className="mt-4 space-y-2 text-sm"><p>{remaining.length ? 'Masih perlu disiapkan:' : 'Seluruh tahap yang dapat diakses sudah terisi.'}</p><ul className="list-disc pl-5">{remaining.map(item => <li key={item}>{item}</li>)}</ul>{unknown.length > 0 && <p>Data belum terbaca: {unknown.join(', ')}.</p>}</div>}
        {step < 6 && accessible[step] && <div className="mt-5 flex flex-wrap gap-2"><Button type="button" onClick={() => openModule(stage.module, stage.title)}>Buka modul untuk input manual</Button>{stage.importable && <Button type="button" variant="outline" onClick={() => openModule(stage.module, stage.title)}>Buka modul untuk import Excel</Button>}{step === 2 && <><Button type="button" variant="outline" onClick={() => openModule('sections_master', 'Rombel')}>Buka modul rombel</Button><Button type="button" variant="outline" onClick={() => openModule('class_section_setup', 'Penyusunan Kelas & Rombel')}>Atur kombinasi</Button></>}</div>}
        {step < 6 && !accessible[step] && <p className="mt-4 text-sm text-amber-700">Akses ke modul ini memerlukan permission dari administrator sekolah.</p>}
        <div className="mt-8 flex flex-wrap gap-2 border-t pt-4"><Button type="button" variant="secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>Kembali</Button><Button type="button" disabled={step === 6} onClick={() => { setStep(step + 1); void load(); }}>Lanjut</Button><Button type="button" variant="outline" onClick={() => openTab('dashboard', 'Dasbor', 'LayoutDashboard')}>Lanjutkan nanti</Button></div>
      </Card></div>
  </div>;
}
