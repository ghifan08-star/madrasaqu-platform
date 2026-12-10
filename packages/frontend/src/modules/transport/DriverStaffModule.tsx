import { formatIndonesianDate } from '../../utils/date.js';
// ========================================================================
// Driver / Transport Staff Module
// Assign Staff / Faculty Users to Fleet Vehicles with License Validation
// ========================================================================

import React, { useState, useEffect } from 'react';
import {
  UserCheck,
  Bus,
  Search,
  Plus,
  AlertCircle,
  CheckCircle2,
  Calendar,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { Card } from '../../components/common/Card.js';
import { Button } from '../../components/common/Button.js';
import { Badge } from '../../components/common/Badge.js';
import { Modal } from '../../components/common/Modal.js';
import { api } from '../../api/client.js';
import { usePermission } from '../../hooks/usePermission.js';
import { Vehicle, VehicleDriverAssignment, User } from '../../types/index.js';

interface DriverStaffModuleProps {
  tabId: string;
}

export const DriverStaffModule: React.FC<DriverStaffModuleProps> = ({ tabId }) => {
  const { hasPermission, isSuperAdmin } = usePermission();
  const canAssignDriver = isSuperAdmin || hasPermission('transport.driver.assign');

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [availableStaff, setAvailableStaff] = useState<any[]>([]);
  const [schoolStaff, setSchoolStaff] = useState<User[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState<boolean>(false);
  const [isCertifyModalOpen, setIsCertifyModalOpen] = useState<boolean>(false);
  const [certifyForm, setCertifyForm] = useState({
    user_id: '',
    license_number: '',
    license_type: 'SIM_B1',
    license_expiry: '',
    contact_number: '',
    notes: '',
  });
  const [certifyError, setCertifyError] = useState<string>('');
  const [certifying, setCertifying] = useState<boolean>(false);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [assignmentHistory, setAssignmentHistory] = useState<VehicleDriverAssignment[]>([]);
  const [historyVehicle, setHistoryVehicle] = useState<Vehicle | null>(null);

  // Form
  const [driverUserId, setDriverUserId] = useState<string>('');
  const [licenseNumber, setLicenseNumber] = useState<string>('');
  const [licenseExpiry, setLicenseExpiry] = useState<string>('');
  const [startDate, setStartDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [formError, setFormError] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [vRes, staffRes, directoryStaffRes] = await Promise.all([
        api.get<any>('/transport/vehicles', { status: 'ACTIVE', limit: 100 }),
        api.get<any[]>('/transport/drivers/available'),
        canAssignDriver ? api.get<User[]>('/people/staff').catch(() => []) : Promise.resolve([]),
      ]);
      const vList: Vehicle[] = Array.isArray(vRes) ? vRes : (vRes?.data || []);
      setVehicles(vList);
      if (staffRes) setAvailableStaff(staffRes);
      if (Array.isArray(directoryStaffRes)) setSchoolStaff(directoryStaffRes);
    } catch (err) {
      console.error('Error loading driver data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCertify = () => {
    setCertifyForm({
      user_id: schoolStaff[0]?.id || '',
      license_number: '',
      license_type: 'SIM_B1',
      license_expiry: '',
      contact_number: '',
      notes: '',
    });
    setCertifyError('');
    setIsCertifyModalOpen(true);
  };

  const handleCertifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!certifyForm.user_id || !certifyForm.license_number.trim() || certifyForm.license_number.trim().length < 3) {
      setCertifyError('Pilih pegawai dan masukkan nomor SIM minimal 3 karakter.');
      return;
    }
    try {
      setCertifying(true);
      setCertifyError('');
      await api.post('/transport/drivers/profile', {
        user_id: certifyForm.user_id,
        license_number: certifyForm.license_number.trim(),
        license_type: certifyForm.license_type,
        license_expiry: certifyForm.license_expiry || undefined,
        contact_number: certifyForm.contact_number || undefined,
        notes: certifyForm.notes || undefined,
        status: 'ACTIVE',
      });
      setIsCertifyModalOpen(false);
      await loadData();
    } catch (err: any) {
      setCertifyError(err.message || 'Gagal mendaftarkan profil pengemudi tersertifikasi.');
    } finally {
      setCertifying(false);
    }
  };

  const handleCloseModal = () => {
    setIsAssignModalOpen(false);
    setSaving(false);
    setFormError('');
  };

  const handleOpenAssign = (v: Vehicle) => {
    setSelectedVehicle(v);
    setSaving(false);
    setDriverUserId(v.current_driver?.id || '');
    setLicenseNumber(v.current_driver_assignment?.license_number || '');
    setLicenseExpiry(v.current_driver_assignment?.license_expiry || '');
    setStartDate(new Date().toISOString().split('T')[0]);
    setFormError('');
    setIsAssignModalOpen(true);
  };

  const handleViewHistory = async (v: Vehicle) => {
    setHistoryVehicle(v);
    try {
      const res = await api.get<VehicleDriverAssignment[]>(`/transport/vehicles/${v.id}/drivers`);
      if (res) {
        setAssignmentHistory(res);
      }
    } catch (err) {
      console.error('Failed to load driver history:', err);
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle || !driverUserId) {
      setFormError('Please select a driver from the staff directory.');
      return;
    }

    try {
      setSaving(true);
      await api.post<VehicleDriverAssignment>(
        `/transport/vehicles/${selectedVehicle.id}/assign-driver`,
        {
          driver_user_id: driverUserId,
          license_number: licenseNumber,
          license_expiry: licenseExpiry || undefined,
          start_date: startDate,
        }
      );

      setIsAssignModalOpen(false);
      loadData();
    } catch (err: any) {
      setFormError(err.message || 'Error assigning driver');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Pengemudi dan Pegawai Transportasi</h1>
            <p className="text-xs text-slate-500">
              Tugaskan pegawai yang berwenang sebagai pengemudi dan pantau masa berlaku SIM.
            </p>
          </div>
        </div>
        {canAssignDriver && (
          <Button
            variant="primary"
            size="sm"
            onClick={handleOpenCertify}
            icon={<Plus className="w-4 h-4" />}
          >
            Sertifikasi Pengemudi Transportasi
          </Button>
        )}
      </div>

      {/* Fleet Driver Assignments Table */}
      <Card className="bg-white border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/75 text-slate-600 font-semibold">
                <th className="p-3">Kendaraan</th>
                <th className="p-3">Assigned Route</th>
                <th className="p-3">Pengemudi Saat Ini</th>
                <th className="p-3">Driving License</th>
                <th className="p-3">License Expiry</th>
                <th className="p-3">Assigned Since</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {loading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    Memuat penugasan pengemudi...
                  </td>
                </tr>
              ) : vehicles.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    Belum ada kendaraan aktif dalam armada.
                  </td>
                </tr>
              ) : (
                vehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{v.vehicle_number}</div>
                      <div className="text-2xs font-mono text-slate-400">{v.registration_number}</div>
                    </td>
                    <td className="p-3">
                      {v.current_route ? (
                        <div>
                          <div className="font-medium text-slate-800">{v.current_route.route_name}</div>
                          <div className="text-2xs text-slate-400">{v.current_route.route_code}</div>
                        </div>
                      ) : (
                        <span className="text-slate-400 italic text-2xs">Unassigned</span>
                      )}
                    </td>
                    <td className="p-3">
                      {v.current_driver ? (
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-teal-100 text-teal-800 flex items-center justify-center font-bold text-2xs">
                            {v.current_driver.first_name?.[0] || 'D'}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900">
                              {`${v.current_driver.first_name || ''} ${v.current_driver.last_name || ''}`.trim() ||
                                v.current_driver.username}
                            </div>
                            <div className="text-2xs text-slate-400">{v.current_driver.email}</div>
                          </div>
                        </div>
                      ) : (
                        <Badge variant="amber">Belum Ada Pengemudi</Badge>
                      )}
                    </td>
                    <td className="p-3 font-mono text-slate-700">
                      {v.current_driver_assignment?.license_number || (
                        <span className="text-slate-400 italic text-2xs">Belum ditentukan</span>
                      )}
                    </td>
                    <td className="p-3">
                      {v.current_driver_assignment?.license_expiry ? (
                        <span className="font-mono text-xs">
                          {formatIndonesianDate(v.current_driver_assignment.license_expiry)}
                        </span>
                      ) : (
                        <span className="text-slate-400 italic text-2xs">N/A</span>
                      )}
                    </td>
                    <td className="p-3 text-slate-500">
                      {v.current_driver_assignment?.start_date
                        ? formatIndonesianDate(v.current_driver_assignment.start_date)
                        : '—'}
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {canAssignDriver && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleOpenAssign(v)}
                            icon={<UserCheck className="w-3.5 h-3.5" />}
                          >
                            {v.current_driver ? 'Change Driver' : 'Assign Driver'}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleViewHistory(v)}
                          icon={<Clock className="w-3.5 h-3.5" />}
                        >
                          History
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Certify Transport Driver Modal */}
      {isCertifyModalOpen && (
        <Modal
          isOpen={true}
          onClose={() => !certifying && setIsCertifyModalOpen(false)}
          title="Register Certified Transport Driver"
        >
          <form onSubmit={handleCertifySubmit} className="space-y-4">
            {certifyError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{certifyError}</span>
              </div>
            )}

            <div>
              <label className="block text-2xs font-bold text-slate-700 uppercase mb-1">
                Pegawai *
              </label>
              <select
                value={certifyForm.user_id}
                onChange={(e) => setCertifyForm({ ...certifyForm, user_id: e.target.value })}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                required
              >
                <option value="">-- Pilih Pegawai --</option>
                {schoolStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {`${s.first_name || ''} ${s.last_name || ''}`.trim() || s.username} ({s.staff_profile?.employee_code || s.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-2xs font-bold text-slate-700 uppercase mb-1">
                  Driving License Number *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  placeholder="contoh: SIM-B1-2026-001"
                  value={certifyForm.license_number}
                  onChange={(e) => setCertifyForm({ ...certifyForm, license_number: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md font-mono"
                />
              </div>
              <div>
                <label className="block text-2xs font-bold text-slate-700 uppercase mb-1">
                  License Type
                </label>
                <select
                  value={certifyForm.license_type}
                  onChange={(e) => setCertifyForm({ ...certifyForm, license_type: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                >
                  <option value="SIM_B1">SIM B1 (Bus / Commercial)</option>
                  <option value="SIM_B2">SIM B2 (Kendaraan Berat)</option>
                  <option value="SIM_A">SIM A (Kendaraan Ringan)</option>
                  <option value="COMMERCIAL_HEAVY">Commercial Heavy</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-2xs font-bold text-slate-700 uppercase mb-1">
                  Masa Berlaku SIM
                </label>
                <input
                  type="date"
                  value={certifyForm.license_expiry}
                  onChange={(e) => setCertifyForm({ ...certifyForm, license_expiry: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-2xs font-bold text-slate-700 uppercase mb-1">
                  Contact Phone
                </label>
                <input
                  type="text"
                  placeholder="08..."
                  value={certifyForm.contact_number}
                  onChange={(e) => setCertifyForm({ ...certifyForm, contact_number: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button variant="secondary" size="sm" type="button" onClick={() => setIsCertifyModalOpen(false)}>
                Batal
              </Button>
              <Button variant="primary" size="sm" type="submit" disabled={certifying}>
                {certifying ? 'Saving...' : 'Save Certified Driver'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Driver Assignment Modal */}
      {isAssignModalOpen && selectedVehicle && (
        <Modal
          isOpen={true}
          onClose={handleCloseModal}
          title={`Assign Driver to ${selectedVehicle.vehicle_number} (${selectedVehicle.registration_number})`}
        >
          <form onSubmit={handleAssignSubmit} className="space-y-4">
            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <label className="block text-2xs font-bold text-slate-700 uppercase mb-1">
                Pilih Pengemudi yang Memenuhi Syarat *
              </label>
              <select
                value={driverUserId}
                onChange={(e) => {
                  const uid = e.target.value;
                  setDriverUserId(uid);
                  const s = availableStaff.find((st) => st.id === uid);
                  if (s?.driver_profile?.license_number) {
                    setLicenseNumber(s.driver_profile.license_number);
                  }
                  if (s?.driver_profile?.license_expiry) {
                    setLicenseExpiry(s.driver_profile.license_expiry);
                  }
                }}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                required
              >
                <option value="">-- Pilih Pengemudi --</option>
                {availableStaff.length === 0 ? (
                  <option value="" disabled>Belum ada pengemudi yang memenuhi syarat.</option>
                ) : (
                  availableStaff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {`${s.first_name || ''} ${s.last_name || ''}`.trim() || s.username} ({s.employee_code || s.email})
                      {s.driver_profile?.license_number ? ` — Lic: ${s.driver_profile.license_number}` : ''}
                    </option>
                  ))
                )}
              </select>
              {availableStaff.length === 0 && (
                <div className="mt-1.5 flex items-center justify-between gap-2 text-2xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
                  <span>
                    Belum ada pengemudi yang memenuhi syarat. Pegawai harus memiliki sertifikasi pengemudi transportasi yang aktif.
                  </span>
                  {canAssignDriver && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsAssignModalOpen(false);
                        handleOpenCertify();
                      }}
                      className="font-semibold underline shrink-0"
                    >
                      Daftarkan Pengemudi
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-2xs font-bold text-slate-700 uppercase mb-1">
                  Driving License Number
                </label>
                <input
                  type="text"
                  placeholder="contoh: nomor SIM sesuai dokumen"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md font-mono"
                />
              </div>

              <div>
                <label className="block text-2xs font-bold text-slate-700 uppercase mb-1">
                  Masa Berlaku SIM
                </label>
                <input
                  type="date"
                  value={licenseExpiry}
                  onChange={(e) => setLicenseExpiry(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div>
              <label className="block text-2xs font-bold text-slate-700 uppercase mb-1">
                Tanggal Mulai Penugasan
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button variant="secondary" size="sm" type="button" onClick={handleCloseModal}>
                Batal
              </Button>
              <Button variant="primary" size="sm" type="submit" disabled={saving}>
                {saving ? 'Assigning...' : 'Save Assignment'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Driver Assignment History Modal */}
      {historyVehicle && (
        <Modal
          isOpen={true}
          onClose={() => setHistoryVehicle(null)}
          title={`Driver Assignment History: ${historyVehicle.vehicle_number}`}
        >
          <div className="space-y-3">
            {assignmentHistory.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Belum ada riwayat penugasan pengemudi untuk kendaraan ini.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {assignmentHistory.map((h) => (
                  <div key={h.id} className="py-3 flex items-start justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-900">
                        {h.driver
                          ? `${h.driver.first_name || ''} ${h.driver.last_name || ''}`.trim() || h.driver.username
                          : 'Driver ID: ' + h.driver_user_id}
                      </div>
                      <div className="text-2xs text-slate-500 font-mono">
                        License: {h.license_number || 'N/A'} (Exp: {h.license_expiry || 'N/A'})
                      </div>
                      <div className="text-2xs text-slate-400">
                        Duration: {formatIndonesianDate(h.start_date)} —{' '}
                        {h.end_date ? formatIndonesianDate(h.end_date) : 'Present'}
                      </div>
                    </div>
                    <Badge variant={h.status === 'ACTIVE' ? 'emerald' : 'slate'}>{h.status}</Badge>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end pt-2">
              <Button variant="secondary" size="sm" onClick={() => setHistoryVehicle(null)}>
                Tutup
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
