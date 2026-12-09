import React, { useEffect, useRef, useState } from 'react';
import { Search, Star } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.js';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { usePermission } from '../../hooks/usePermission.js';

export interface WorkspaceModule { key: string; label: string; iconName: string; category: string }
interface PersonResult { id: string; name: string; code?: string }
const actions = [
  { label: 'Tambah siswa', module: 'students', permission: 'users.create' },
  { label: 'Import data siswa', module: 'students', permission: 'users.create' },
  { label: 'Tambah guru / pegawai', module: 'staff', permission: 'users.create' },
  { label: 'Import guru / pegawai', module: 'staff', permission: 'users.create' },
  { label: 'Input presensi siswa', module: 'student_attendance', permission: 'attendance.students.update' },
  { label: 'Pembayaran SPP', module: 'fee_collection', permission: 'fees.payments.create' },
  { label: 'Laporan keuangan', module: 'fee_reports', permission: 'fees.read' },
];

export function WorkspacePalette({ modules }: { modules: WorkspaceModule[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const { userContext } = useAuth();
  const { openTab, activeTabId, tabs } = useWorkspace();
  const { hasPermission } = usePermission();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const [people, setPeople] = useState<{ students: PersonResult[]; staff: PersonResult[] }>({ students: [], staff: [] });
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  const storageKey = `madrasaqu.workspace.05a:${import.meta.env.MODE}:${userContext?.school_id || 'platform'}:${userContext?.user_id || 'anonymous'}`;
  const [preferences, setPreferences] = useState<{ favorites: string[]; recent: string[] }>({ favorites: [], recent: [] });
  const canSearchPeople = hasPermission('users.view') && Boolean(userContext?.school_id);
  const canSearchStudents = modules.some(module => module.key === 'students');
  const canSearchStaff = modules.some(module => module.key === 'staff');

  useEffect(() => {
    dialog.current?.close();
    setQuery(''); setPage(1); setPeople({ students: [], staff: [] }); setHasMore(false);
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) || '{}');
      setPreferences({ favorites: Array.isArray(value.favorites) ? value.favorites : [], recent: Array.isArray(value.recent) ? value.recent : [] });
    } catch { setPreferences({ favorites: [], recent: [] }); }
  }, [storageKey]);

  const save = (next: { favorites: string[]; recent: string[] }) => {
    setPreferences(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  };
  const visit = (key: string) => save({ ...preferences, recent: [key, ...preferences.recent.filter(item => item !== key)].slice(0, 8) });
  useEffect(() => {
    const key = tabs.find(tab => tab.id === activeTabId)?.moduleKey;
    if (key && modules.some(module => module.key === key)) {
      setPreferences(prev => {
        const next = { ...prev, recent: [key, ...prev.recent.filter(item => item !== key)].slice(0, 8) };
        localStorage.setItem(storageKey, JSON.stringify(next));
        return next;
      });
    }
  }, [activeTabId, tabs, storageKey]);

  useEffect(() => {
    const open = () => { dialog.current?.showModal(); setSelected(0); requestAnimationFrame(() => input.current?.focus()); };
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); open(); }
    };
    window.addEventListener('madrasaqu_open_palette', open);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('madrasaqu_open_palette', open); window.removeEventListener('keydown', onKey); };
  }, []);

  useEffect(() => {
    if (query.trim().length < 2 || !canSearchPeople || (!canSearchStudents && !canSearchStaff)) { setPeople({ students: [], staff: [] }); setHasMore(false); setLoading(false); return; }
    let stale = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      setError(false);
      try {
        const [students, staff] = await Promise.all([
          canSearchStudents ? api.get<PersonResult[]>('/people/search', { q: query.trim(), kind: 'students', page }) : Promise.resolve([]),
          canSearchStaff ? api.get<PersonResult[]>('/people/search', { q: query.trim(), kind: 'staff', page }) : Promise.resolve([]),
        ]);
        if (!stale) {
          setPeople(previous => page === 1 ? { students, staff } : { students: [...previous.students, ...students], staff: [...previous.staff, ...staff] });
          setHasMore((students.length === 8 || staff.length === 8) && page < 20);
        }
      } catch { if (!stale) setError(true); }
      finally { if (!stale) setLoading(false); }
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [query, page, version, userContext?.school_id, userContext?.user_id, canSearchPeople, canSearchStudents, canSearchStaff]);

  const term = query.trim().toLocaleLowerCase('id-ID');
  const availableActions = userContext?.school_id ? actions.filter(action => modules.some(module => module.key === action.module) && hasPermission(action.permission)) : [];
  const matchedModules = term ? modules.filter(module => `${module.label} ${module.category}`.toLocaleLowerCase('id-ID').includes(term)).slice(0, 12) : [
    ...preferences.favorites.map(key => modules.find(module => module.key === key)).filter((item): item is WorkspaceModule => Boolean(item)),
    ...preferences.recent.map(key => modules.find(module => module.key === key)).filter((item): item is WorkspaceModule => Boolean(item)),
  ].filter((item, index, list) => list.findIndex(other => other.key === item.key) === index).slice(0, 12);
  const matchedActions = (term ? availableActions.filter(action => action.label.toLocaleLowerCase('id-ID').includes(term)) : availableActions).slice(0, 6);
  const results = [
    ...matchedModules.map(module => ({ id: `module:${module.key}`, label: module.label, detail: module.category, module })),
    ...matchedActions.map(action => ({ id: `action:${action.label}`, label: action.label, detail: 'Tindakan', module: modules.find(module => module.key === action.module)! })),
    ...people.students.map(person => ({ id: `student:${person.id}`, label: person.name, detail: `Siswa${person.code ? ` · ${person.code}` : ''}`, module: modules.find(module => module.key === 'students')! })),
    ...people.staff.map(person => ({ id: `staff:${person.id}`, label: person.name, detail: `Guru / Staf${person.code ? ` · ${person.code}` : ''}`, module: modules.find(module => module.key === 'staff')! })),
  ].filter(result => result.module);
  const choose = (index: number) => {
    const result = results[index]; if (!result || !modules.some(module => module.key === result.module.key)) return;
    const action = result.id.startsWith('action:') ? result.label : undefined;
    const personSearch = result.id.startsWith('student:') || result.id.startsWith('staff:') ? result.label : undefined;
    openTab(result.module.key, result.module.label, result.module.iconName, action ? { workspaceAction: action } : personSearch ? { workspaceSearch: personSearch } : undefined, personSearch ? { searchQuery: personSearch } : undefined);
    if (action) setTimeout(() => window.dispatchEvent(new CustomEvent('madrasaqu_workspace_action', { detail: { module: result.module.key, action } })), 0);
    visit(result.module.key);
    dialog.current?.close(); setQuery('');
  };

  return <dialog ref={dialog} aria-label="Pencarian global dan perintah" onClose={() => { setQuery(''); setPage(1); setPeople({ students: [], staff: [] }); }} onClick={event => { if (event.target === dialog.current) dialog.current?.close(); }} className="workspace-palette w-[min(38rem,calc(100vw-2rem))] max-h-[min(42rem,calc(100vh-2rem))] p-0 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xl backdrop:bg-slate-950/60">
    <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex items-center gap-3">
      <Search className="w-5 h-5 text-blue-600" aria-hidden="true" />
      <input ref={input} autoFocus maxLength={80} aria-label="Cari modul, tindakan, siswa, guru atau pegawai" value={query} onChange={event => { setQuery(event.target.value); setPage(1); setPeople({ students: [], staff: [] }); setHasMore(false); setSelected(0); }} onKeyDown={event => {
        if (event.key === 'ArrowDown') { event.preventDefault(); setSelected(value => Math.min(value + 1, results.length - 1)); }
        if (event.key === 'ArrowUp') { event.preventDefault(); setSelected(value => Math.max(0, value - 1)); }
        if (event.key === 'Enter') { event.preventDefault(); if (!event.nativeEvent.isComposing && event.nativeEvent.keyCode !== 229) choose(selected); }
      }} placeholder="Cari modul, tindakan, siswa, guru..." className="w-full bg-transparent outline-none text-sm" />
      <button type="button" onClick={() => dialog.current?.close()} aria-label="Tutup pencarian" className="text-xs text-slate-500 dark:text-slate-300">Esc</button>
    </div>
    <div className="overflow-y-auto max-h-[34rem] p-2">
      <span className="sr-only" aria-live="polite">{!loading && query.trim().length >= 2 ? `${results.length} hasil pencarian` : ''}</span>
      {loading && <p className="p-3 text-sm text-slate-500">Mencari data...</p>}
      {error && <div className="p-3 text-sm text-rose-600">Pencarian data gagal. <button type="button" onClick={() => setVersion(value => value + 1)} className="underline">Coba lagi</button></div>}
      {results.length === 0 && !loading && <p className="p-3 text-sm text-slate-500">{query.trim().length < 2 ? 'Ketik minimal dua karakter untuk mencari data.' : 'Tidak ada hasil.'}</p>}
      {results.map((result, index) => <div key={result.id} className={`flex items-center rounded-xl ${selected === index ? 'bg-blue-50 dark:bg-blue-950' : ''}`}>
        <button type="button" onMouseEnter={() => setSelected(index)} onClick={() => choose(index)} className="flex-1 min-w-0 p-3 text-left focus-visible:outline-blue-600">
          <span className="block text-sm font-medium truncate">{result.label}</span><span className="text-xs text-slate-500 dark:text-slate-400">{result.detail}</span>
        </button>
        {result.id.startsWith('module:') && <button type="button" aria-label={`${preferences.favorites.includes(result.module.key) ? 'Hapus favorit' : 'Tambah favorit'} ${result.label}`} onClick={() => save({ ...preferences, favorites: preferences.favorites.includes(result.module.key) ? preferences.favorites.filter(key => key !== result.module.key) : [...preferences.favorites, result.module.key].slice(0, 12) })} className="p-3 focus-visible:outline-blue-600"><Star className={`w-4 h-4 ${preferences.favorites.includes(result.module.key) ? 'fill-amber-400 text-amber-400' : 'text-slate-400'}`} /></button>}
      </div>)}
      {hasMore && !loading && <button type="button" onClick={() => setPage(value => value + 1)} className="w-full p-3 text-sm text-blue-700 dark:text-blue-300 focus-visible:outline-blue-600">Tampilkan hasil berikutnya</button>}
    </div>
    <p className="px-4 py-2 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">↑ ↓ pilih · Enter buka · Esc tutup · tindakan membuka modul untuk input manual</p>
  </dialog>;
}
