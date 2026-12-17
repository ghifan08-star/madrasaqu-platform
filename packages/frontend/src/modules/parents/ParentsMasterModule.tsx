import { translateRelationship } from '../../utils/localization.js';
// ========================================================================
// ParentsMasterModule Component
// Dedicated Operational Master for Parents & Guardians
// Built strictly on Universal Users Table (user_type = 'PARENT')
// Supports normalized M:N parent-child relationships & optional login access
// ========================================================================

import React, { useEffect, useState } from 'react';
import {
  Users,
  Search,
  Plus,
  Filter,
  GraduationCap,
  Building,
  Eye,
  Link,
  Unlink,
  CheckCircle,
  XCircle,
  Key,
  Shield,
  Phone,
  Mail,
  HeartHandshake,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { usePermission } from '../../hooks/usePermission.js';
import { api } from '../../api/client.js';
import { User, Location } from '../../types/index.js';
import { Card } from '../../components/common/Card.js';
import { Badge } from '../../components/common/Badge.js';
import { Button } from '../../components/common/Button.js';
import { Modal } from '../../components/common/Modal.js';
import { Input } from '../../components/common/Input.js';
import { UserProfileDrawer } from '../../components/profile/UserProfileDrawer.js';

interface ParentsMasterModuleProps {
  tabId: string;
}

export const ParentsMasterModule: React.FC<ParentsMasterModuleProps> = ({ tabId }) => {
  const { hasAnyPermission } = usePermission();
  const { userContext, activeBranch, isDemoMode } = useAuth();
  const canLink = isDemoMode || hasAnyPermission(['users.update', 'parents.manage']);
  const { tabs, updateTabState } = useWorkspace();


  const currentTab = tabs.find(t => t.id === tabId);
  const initialSearch = currentTab?.state.searchQuery || '';
  const initialLocation = currentTab?.state.filters?.locationId || '';
  const initialStatus = currentTab?.state.filters?.status || '';

  const [search, setSearch] = useState(initialSearch);
  const [selectedLocation, setSelectedLocation] = useState(initialLocation);
  const [selectedStatus, setSelectedStatus] = useState(initialStatus);

  const [parents, setParents] = useState<User[]>([]);
  const [studentsList, setStudentsList] = useState<User[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState(true);

  // Selected parent for profile slide-over drawer
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  // Add Parent Modal state
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [parentForm, setParentForm] = useState({
    first_name: '',
    middle_name: '',
    last_name: '',
    email: '',
    phone: '',
    location_id: '',
    create_login_access: false,
    login_username: '',
    login_password: '',
    confirm_password: '',
    login_status: 'ACTIVE' as 'ACTIVE' | 'DISABLED',
    link_student_id: '',
    relationship_type: 'FATHER',
    is_emergency_contact: true,
  });

  // Hubungkan siswa Modal state
  const [isLinkOpen, setIsLinkOpen] = useState(false);
  const [linkParent, setLinkParent] = useState<User | null>(null);
  const [linkStudentId, setLinkStudentId] = useState('');
  const [linkRelType, setLinkRelType] = useState('FATHER');
  const [linkEmergency, setLinkEmergency] = useState(false);
  const [linkSubmitting, setLinkSubmitting] = useState(false);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    updateTabState(tabId, { searchQuery: val });
  };

  const handleLocationChange = (val: string) => {
    setSelectedLocation(val);
    updateTabState(tabId, { filters: { ...currentTab?.state.filters, locationId: val } });
  };

  const handleStatusChange = (val: string) => {
    setSelectedStatus(val);
    updateTabState(tabId, { filters: { ...currentTab?.state.filters, status: val } });
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const [parentsData, locsData, studentsData] = await Promise.all([
        api.get<User[]>('/people/parents', {
          search: search || undefined,
          location_id: selectedLocation || undefined,
          status: selectedStatus || undefined,
        }).catch(err => {
          console.error('Failed to load parents list', err);
          return [] as User[];
        }),
        api.get<Location[]>('/locations').catch(err => {
          console.error('Failed to load locations', err);
          return [] as Location[];
        }),
        api.get<User[]>('/people/students').catch(err => {
          console.error('Failed to load students for parent linking', err);
          return [] as User[];
        }),
      ]);

      setParents(parentsData || []);
      setLocations(locsData || []);
      setStudentsList(studentsData || []);
    } catch (err: any) {
      console.error('Failed to load parents master data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [search, selectedLocation, selectedStatus]);

  const handleAddParent = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (parentForm.create_login_access) {
      if (!parentForm.login_username || parentForm.login_username.trim().length < 3) {
        setErrorMessage('Username must be at least 3 characters when login access is enabled.');
        return;
      }
      if (!parentForm.login_password || parentForm.login_password.length < 6) {
        setErrorMessage('Password must be at least 6 characters long.');
        return;
      }
      if (parentForm.login_password !== parentForm.confirm_password) {
        setErrorMessage('Passwords do not match.');
        return;
      }
    }

    try {
      setAddSubmitting(true);
      const payload: any = {
        first_name: parentForm.first_name,
        middle_name: parentForm.middle_name || undefined,
        last_name: parentForm.last_name || undefined,
        email: parentForm.email,
        phone: parentForm.phone || undefined,
        location_id: parentForm.location_id || activeBranch?.id || locations[0]?.id,
        create_login_access: parentForm.create_login_access,
        username: parentForm.create_login_access ? parentForm.login_username.trim() : undefined,
        login_password: parentForm.create_login_access ? parentForm.login_password : undefined,
        login_status: parentForm.create_login_access ? parentForm.login_status : undefined,
      };

      if (parentForm.link_student_id) {
        payload.student_links = [
          {
            student_user_id: parentForm.link_student_id,
            relationship_type: parentForm.relationship_type,
            is_emergency_contact: parentForm.is_emergency_contact,
          },
        ];
      }

      await api.post('/people/parents', payload);
      setIsAddOpen(false);
      setParentForm({
        first_name: '',
        middle_name: '',
        last_name: '',
        email: '',
        phone: '',
        location_id: '',
        create_login_access: false,
        login_username: '',
        login_password: '',
        confirm_password: '',
        login_status: 'ACTIVE',
        link_student_id: '',
        relationship_type: 'FATHER',
        is_emergency_contact: true,
      });
      loadData();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to create parent/guardian record');
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleQuickLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkParent || !linkStudentId) return;

    try {
      setLinkSubmitting(true);
      await api.post(`/people/parents/${linkParent.id}/students`, {
        student_user_id: linkStudentId,
        relationship_type: linkRelType,
        is_emergency_contact: linkEmergency,
      });
      setIsLinkOpen(false);
      setLinkParent(null);
      setLinkStudentId('');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to link student');
    } finally {
      setLinkSubmitting(false);
    }
  };

  const handleUnlink = async (parentUserId: string, studentUserId: string) => {
    if (!confirm('Putuskan hubungan siswa ini dengan orang tua atau wali?')) return;
    try {
      await api.delete(`/people/parents/${parentUserId}/students/${studentUserId}`);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Gagal memutus hubungan dengan siswa');
    }
  };

  // Metrics calculation
  const totalParents = parents.length;
  const linkedStudentsCount = parents.reduce((acc, p) => acc + (p.children?.length || 0), 0);
  const activeLoginsCount = parents.filter(p => p.login_access?.has_login).length;
  const multiChildCount = parents.filter(p => (p.children?.length || 0) > 1).length;

  return (
    <div className="space-y-6">
      {/* Header & Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-blue-50 text-blue-700 rounded-lg">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900">Data Orang Tua / Wali</h1>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 font-semibold border border-blue-200">
                Daftar Wali Terhubung
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Direktori induk orang tua dan wali santri dengan pemetaan hubungan multi-anak (siswa binaan).
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          {canLink && <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setLinkParent(parents[0] || null);
              setIsLinkOpen(true);
            }}
            disabled={parents.length === 0 || studentsList.length === 0}
            className="flex items-center space-x-2"
          >
            <Link className="w-4 h-4" />
            <span>Hubungkan Siswa</span>
          </Button>}

          {(isDemoMode || hasAnyPermission(['users.create', 'parents.manage'])) && <Button
            variant="primary"
            size="sm"
            onClick={() => setIsAddOpen(true)}
            className="flex items-center space-x-2"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Orang Tua / Wali</span>
          </Button>}
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Wali</div>
          <div className="text-2xl font-bold text-slate-800 mt-1">{totalParents}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Siswa Terhubung</div>
          <div className="text-2xl font-bold text-blue-600 mt-1">{linkedStudentsCount}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Akun Login Aktif</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{activeLoginsCount}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Keluarga Multi-Anak</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{multiChildCount}</div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-3 flex-1 min-w-[280px] max-w-md">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Cari nama orang tua, email, telepon, anak..."
              value={search}
              onChange={e => handleSearchChange(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white"
            />
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <select
            value={selectedLocation}
            onChange={e => handleLocationChange(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Semua Cabang</option>
            {locations.map(loc => (
              <option key={loc.id} value={loc.id}>
                {loc.location_name}
              </option>
            ))}
          </select>

          <select
            value={selectedStatus}
            onChange={e => handleStatusChange(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Semua Status</option>
            <option value="ACTIVE">Aktif</option>
            <option value="INACTIVE">Nonaktif</option>
          </select>
        </div>
      </div>

      {/* Main Table Area */}
      <div>
        {loading ? (
          <div className="flex justify-center items-center h-64 text-slate-400 text-sm">
            Memuat direktori orang tua dan wali...
          </div>
        ) : parents.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-xl border border-slate-200 p-8 shadow-sm">
            <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-800">Tidak Ada Data Orang Tua / Wali</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {search || selectedLocation
                ? 'Coba sesuaikan kata kunci pencarian atau filter cabang Anda.'
                : 'Klik "Tambah Orang Tua / Wali" untuk mendaftarkan wali pertama.'}
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider">
                  <th className="py-3 px-4">Orang Tua / Wali</th>
                  <th className="py-3 px-4">Informasi Kontak</th>
                  <th className="py-3 px-4">Siswa Terhubung</th>
                  <th className="py-3 px-4">Cabang</th>
                  <th className="py-3 px-4">Akses Login</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parents.map(parent => {
                  const hasLogin = parent.login_access?.has_login;
                  const primaryLocation = parent.locations?.[0]?.location_name || 'Semua Cabang';
                  const children = parent.children || [];

                  return (
                    <tr key={parent.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-medium text-slate-900">
                        <div className="flex items-center space-x-2">
                          <div className="w-7 h-7 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
                            {parent.first_name?.[0]?.toUpperCase() || 'P'}
                            {parent.last_name?.[0]?.toUpperCase() || ''}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900">
                              {parent.first_name} {parent.last_name || ''}
                            </div>
                            <div className="text-[11px] text-slate-400">ID: {parent.username}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-slate-600">
                        <div className="flex items-center space-x-1.5 text-slate-600">
                          <Mail className="w-3 h-3 text-slate-400" />
                          <span>{parent.email}</span>
                        </div>
                        {parent.phone && (
                          <div className="flex items-center space-x-1.5 text-slate-500 mt-0.5">
                            <Phone className="w-3 h-3 text-slate-400" />
                            <span>{parent.phone}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        {children.length === 0 ? (
                          <span className="text-slate-400 italic">Belum ada siswa terhubung</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5 max-w-md">
                            {children.map((c, idx) => {
                              const child = (c as any).child || (c as any).user;
                              if (!child) return null;
                              const classInfo = child?.student_profile?.class_name || '';
                              const secInfo = child?.student_profile?.section_name || '';
                              return (
                                <span
                                  key={child.id || idx}
                                  className="inline-flex items-center space-x-1 bg-indigo-50 border border-indigo-200 text-indigo-700 px-2 py-0.5 rounded text-[11px]"
                                >
                                  <GraduationCap className="w-3 h-3" />
                                  <span className="font-medium">
                                    {child.first_name || 'Student'} {child.last_name || ''}
                                  </span>
                                  {classInfo && (
                                    <span className="text-indigo-500 font-normal">
                                      ({classInfo}
                                      {secInfo ? `-${secInfo}` : ''})
                                    </span>
                                  )}
                                  <span className="text-slate-500 font-normal capitalize">
                                    • {translateRelationship(c.relationship_type)}
                                  </span>
                                  {canLink && <button
                                    onClick={e => {
                                      e.stopPropagation();
                                      if (child.id) {
                                        handleUnlink(parent.id, child.id);
                                      }
                                    }}
                                    title="Putuskan hubungan dengan siswa"
                                    className="text-slate-400 hover:text-red-600 ml-1"
                                  >
                                    <Unlink className="w-2.5 h-2.5" />
                                  </button>}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-slate-600">
                        <span className="inline-flex items-center space-x-1 text-slate-600">
                          <Building className="w-3 h-3 text-slate-400" />
                          <span>{primaryLocation}</span>
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        {hasLogin ? (
                          <Badge variant="emerald" className="flex items-center space-x-1 w-max">
                            <CheckCircle className="w-3 h-3 text-emerald-600" />
                            <span>Login Aktif</span>
                          </Badge>
                        ) : (
                          <Badge variant="slate" className="flex items-center space-x-1 w-max">
                            <XCircle className="w-3 h-3 text-slate-400" />
                            <span>Tanpa Login</span>
                          </Badge>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <Badge
                          variant={parent.status === 'ACTIVE' ? 'emerald' : 'slate'}
                          className="capitalize"
                        >
                          {parent.status?.toLowerCase() || 'active'}
                        </Badge>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end space-x-1">
                          {canLink && <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setLinkParent(parent);
                              setIsLinkOpen(true);
                            }}
                            title="Hubungkan siswa"
                            className="p-1 h-7 text-indigo-600 hover:bg-indigo-50"
                          >
                            <Link className="w-3.5 h-3.5" />
                          </Button>}

                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedUserId(parent.id)}
                            title="Lihat profil lengkap"
                            className="p-1 h-7 text-slate-600 hover:bg-slate-100"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </div>
        )}
      </div>

      {/* Add Parent / Guardian Modal */}
      <Modal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title="Daftarkan Orang Tua / Wali"
      >
        <form onSubmit={handleAddParent} className="space-y-4 text-xs">
          {errorMessage && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg">
              {errorMessage}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Depan *</label>
              <Input
                type="text"
                required
                value={parentForm.first_name}
                onChange={e => setParentForm({ ...parentForm, first_name: e.target.value })}
                placeholder="contoh: Abdul"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nama Belakang</label>
              <Input
                type="text"
                value={parentForm.last_name}
                onChange={e => setParentForm({ ...parentForm, last_name: e.target.value })}
                placeholder="contoh: Rahman"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Alamat Email *</label>
              <Input
                type="email"
                required
                value={parentForm.email}
                onChange={e => setParentForm({ ...parentForm, email: e.target.value })}
                placeholder="misal: orangtua.siswa@gmail.com"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Nomor Telepon</label>
              <Input
                type="tel"
                value={parentForm.phone}
                onChange={e => setParentForm({ ...parentForm, phone: e.target.value })}
                placeholder="contoh: 081234567890"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Cabang / Lokasi</label>
            <select
              value={parentForm.location_id}
              onChange={e => setParentForm({ ...parentForm, location_id: e.target.value })}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700"
            >
              <option value="">Pilih Cabang (utama sebagai bawaan)</option>
              {locations.map(l => (
                <option key={l.id} value={l.id}>
                  {l.location_name} ({l.location_code})
                </option>
              ))}
            </select>
          </div>

          {/* Hubungkan siswa Selection Section */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div className="font-semibold text-slate-800 flex items-center space-x-1.5">
              <GraduationCap className="w-4 h-4 text-indigo-600" />
              <span>Hubungkan Siswa (Anak)</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Siswa</label>
                <select
                  value={parentForm.link_student_id}
                  onChange={e => setParentForm({ ...parentForm, link_student_id: e.target.value })}
                  className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700"
                >
                  <option value="">-- Pilih Siswa (Opsional) --</option>
                  {studentsList.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.first_name} {s.last_name || ''} ({s.student_profile?.admission_number} - {s.student_profile?.class_name})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Relationship</label>
                <select
                  value={parentForm.relationship_type}
                  onChange={e => setParentForm({ ...parentForm, relationship_type: e.target.value })}
                  className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700"
                >
                  <option value="FATHER">Ayah</option>
                  <option value="MOTHER">Ibu</option>
                  <option value="GUARDIAN">Guardian</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
            </div>

            <label className="flex items-center space-x-2 text-slate-700 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={parentForm.is_emergency_contact}
                onChange={e => setParentForm({ ...parentForm, is_emergency_contact: e.target.checked })}
                className="w-4 h-4 text-indigo-600 rounded"
              />
              <span>Set as Emergency Contact</span>
            </label>
          </div>

          {/* Create Login Access Section */}
          <div className="p-3 bg-indigo-50/50 border border-indigo-100 rounded-lg space-y-3">
            <label className="flex items-center space-x-2 text-slate-800 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={parentForm.create_login_access}
                onChange={e => setParentForm({ ...parentForm, create_login_access: e.target.checked })}
                className="w-4 h-4 text-indigo-600 rounded"
              />
              <span>Buat Akses Login untuk Pengguna Ini</span>
            </label>

            {parentForm.create_login_access && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between text-[11px] text-slate-500 bg-white p-2 rounded border border-indigo-100">
                  <span>Konteks Kode Sekolah:</span>
                  <span className="font-mono font-bold text-indigo-700">
                    {userContext?.school_id_code || activeBranch?.school_id_code || '-'}
                  </span>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Username / Login ID *</label>
                  <Input
                    required={parentForm.create_login_access}
                    value={parentForm.login_username}
                    onChange={e => setParentForm({ ...parentForm, login_username: e.target.value.toLowerCase() })}
                    placeholder="Min. 3 karakter, contoh: wali.ahmad"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Password *</label>
                    <Input
                      type="password"
                      autoComplete="new-password"
                      required={parentForm.create_login_access}
                      value={parentForm.login_password}
                      onChange={e => setParentForm({ ...parentForm, login_password: e.target.value })}
                      placeholder="Minimal 6 karakter"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Confirm Password *</label>
                    <Input
                      type="password"
                      autoComplete="new-password"
                      required={parentForm.create_login_access}
                      value={parentForm.confirm_password}
                      onChange={e => setParentForm({ ...parentForm, confirm_password: e.target.value })}
                      placeholder="Masukkan ulang kata sandi"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">Status Login Awal</label>
                  <select
                    value={parentForm.login_status}
                    onChange={e => setParentForm({ ...parentForm, login_status: e.target.value as any })}
                    className="w-full text-xs bg-white border border-slate-200 rounded-lg px-3 py-2 text-slate-700"
                  >
                    <option value="ACTIVE">AKTIF (dapat langsung masuk)</option>
                    <option value="DISABLED">DISABLED (Login suspended)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end space-x-2 pt-3 border-t border-slate-200">
            <Button variant="ghost" size="sm" onClick={() => setIsAddOpen(false)} type="button">
              Batal
            </Button>
            <Button variant="primary" size="sm" type="submit" disabled={addSubmitting}>
              {addSubmitting ? 'Menyimpan...' : 'Daftarkan Orang Tua / Wali'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Quick Hubungkan siswa Modal */}
      <Modal
        isOpen={isLinkOpen}
        onClose={() => setIsLinkOpen(false)}
        title={`Hubungkan siswa to Parent: ${linkParent?.first_name || ''} ${linkParent?.last_name || ''}`}
      >
        <form onSubmit={handleQuickLink} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Pilih Siswa (Anak) *</label>
            <select
              required
              value={linkStudentId}
              onChange={e => setLinkStudentId(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700"
            >
              <option value="">-- Pilih Siswa --</option>
              {studentsList.map(s => (
                <option key={s.id} value={s.id}>
                  {s.first_name} {s.last_name || ''} ({s.student_profile?.admission_number} - {s.student_profile?.class_name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Relationship Type</label>
            <select
              value={linkRelType}
              onChange={e => setLinkRelType(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700"
            >
              <option value="FATHER">Ayah</option>
              <option value="MOTHER">Ibu</option>
              <option value="GUARDIAN">Guardian</option>
              <option value="OTHER">Other</option>
            </select>
          </div>

          <label className="flex items-center space-x-2 text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={linkEmergency}
              onChange={e => setLinkEmergency(e.target.checked)}
              className="w-4 h-4 text-indigo-600 rounded"
            />
            <span>Set as Emergency Contact</span>
          </label>

          <div className="flex justify-end space-x-2 pt-3 border-t border-slate-200">
            <Button variant="ghost" size="sm" onClick={() => setIsLinkOpen(false)} type="button">
              Batal
            </Button>
            <Button variant="primary" size="sm" type="submit" disabled={linkSubmitting}>
              {linkSubmitting ? 'Linking...' : 'Confirm Link'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* User Profile Drawer */}
      <UserProfileDrawer
        userId={selectedUserId}
        onClose={() => setSelectedUserId(null)}
        onUpdated={loadData}
      />
    </div>
  );
};
