// ========================================================================
// FeeCollectionModule
// Real-Time Fee Collection POS, Line-Item Allocation & Instant Voucher Generation
// ========================================================================

import { printDocument } from '../../utils/printDocument.js';
import React, { useEffect, useState, useRef, useTransition } from 'react';
import {
  CreditCard,
  Search,
  UserCheck,
  CheckCircle,
  AlertCircle,
  Receipt,
  Printer,
  X,
  DollarSign,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { api } from '../../api/client.js';
import {
  StudentFeeDemand,
  FeePayment,
  FeeReceipt,
  PaymentMode,
  User,
  AcademicSession,
} from '../../types/index.js';
import { Card } from '../../components/common/Card.js';
import { Badge } from '../../components/common/Badge.js';
import { Button } from '../../components/common/Button.js';
import { Modal } from '../../components/common/Modal.js';
import { Input } from '../../components/common/Input.js';
import { useCurrency } from '../../utils/currency.js';
import { formatIndonesianDate, translateBillingPeriod, translatePaymentMode } from '../../utils/localization.js';

interface FeeCollectionModuleProps {
  tabId?: string;
}

interface StudentSearchResult {
  id: string;
  full_name: string;
  admission_number?: string;
  roll_number?: string;
  class_name?: string;
  section_name?: string;
  academic_session_id?: string;
  location_id?: string;
}

export const FeeCollectionModule: React.FC<FeeCollectionModuleProps> = () => {
  const { symbol, format } = useCurrency();
  const { activeBranch, userContext } = useAuth();
  const [, startTransition] = useTransition();

  const paymentRequestKey = useRef<{ payload: string; key: string } | null>(null);

  // Search State
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [searchResults, setSearchResults] = useState<StudentSearchResult[]>([]);
  const [searching, setSearching] = useState<boolean>(false);
  const [selectedStudent, setSelectedStudent] = useState<StudentSearchResult | null>(null);

  // Student Demands
  const [studentDemands, setStudentDemands] = useState<StudentFeeDemand[]>([]);
  const [loadingDemands, setLoadingDemands] = useState<boolean>(false);

  // Payment Form State
  const [allocations, setAllocations] = useState<{ [demandId: string]: number }>({});
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('UPI');
  const [paymentDate, setPaymentDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [transactionRef, setTransactionRef] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Receipt Modal State
  const [completedReceipt, setCompletedReceipt] = useState<FeeReceipt | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState<boolean>(false);

  // Handle student search
  useEffect(() => {
    if (!searchTerm.trim() || searchTerm.length < 2) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setSearching(true);
        // Query enrollments or users
        const enrollments = await api.get<any[]>('/academics/student-enrollments', {
          search: searchTerm.trim(),
          locationId: activeBranch?.id || undefined,
          status: 'ENROLLED',
        });

        if (enrollments && enrollments.length > 0) {
          const mapped: StudentSearchResult[] = enrollments.map((enr) => ({
            id: enr.student_user_id,
            full_name: enr.student ? `${enr.student.first_name} ${enr.student.last_name || ''}`.trim() : (enr.student?.full_name || 'Student'),
            admission_number: enr.admission_number,
            roll_number: enr.roll_number,
            class_name: enr.class?.name,
            section_name: enr.section?.name,
            academic_session_id: enr.academic_session_id,
            location_id: enr.location_id,
          }));
          setSearchResults(mapped);
        } else {
          setSearchResults([]);
        }
      } catch (err) {
        console.error('[FeeCollectionModule] Search error:', err);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchTerm, activeBranch?.id]);

  // Load demands when student is selected
  const handleSelectStudent = async (student: StudentSearchResult) => {
    paymentRequestKey.current = null;
    setSelectedStudent(student);
    setSearchTerm('');
    setSearchResults([]);
    setAllocations({});
    setErrorMessage(null);

    try {
      setLoadingDemands(true);
      const demands = await api.get<StudentFeeDemand[]>('/fees/demands', {
        studentUserId: student.id,
      });

      // Filter to active unpaid or partially paid
      const activeUnpaid = (demands || []).filter(
        (d) => d.status === 'UNPAID' || d.status === 'PARTIALLY_PAID' || d.status === 'OVERDUE'
      );
      setStudentDemands(activeUnpaid);
    } catch (err) {
      console.error('[FeeCollectionModule] Error loading student demands:', err);
    } finally {
      setLoadingDemands(false);
    }
  };

  const handleAllocationChange = (demandId: string, amount: number) => {
    const next = { ...allocations };
    if (amount <= 0 || isNaN(amount)) {
      delete next[demandId];
    } else {
      next[demandId] = amount;
    }
    setAllocations(next);
  };

  const handlePayFull = (demand: StudentFeeDemand) => {
    const outstanding = Math.max(0, demand.net_amount - demand.paid_amount);
    handleAllocationChange(demand.id, outstanding);
  };

  const handlePayAllOutstanding = () => {
    const next: { [demandId: string]: number } = {};
    for (const d of studentDemands) {
      const outstanding = Math.max(0, d.net_amount - d.paid_amount);
      if (outstanding > 0) {
        next[d.id] = outstanding;
      }
    }
    setAllocations(next);
  };

  const totalPaymentAmount = Object.values(allocations).reduce((acc, val) => acc + (val || 0), 0);

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) return;
    if (totalPaymentAmount <= 0) {
      setErrorMessage('Alokasikan nominal pembayaran ke minimal satu tagihan SPP.');
      return;
    }

    try {
      setSubmitting(true);
      setErrorMessage(null);

      const allocationPayload = Object.entries(allocations).map(([demand_id, amount]) => ({
        demand_id,
        amount: Math.round(amount * 100) / 100,
      }));

      const paymentPayload = {
        student_user_id: selectedStudent.id,
        academic_session_id: selectedStudent.academic_session_id || studentDemands[0]?.academic_session_id,
        location_id: selectedStudent.location_id || activeBranch?.id,
        payment_date: paymentDate,
        payment_mode: paymentMode,
        transaction_reference: transactionRef || undefined,
        remarks: remarks || undefined,
        allocations: allocationPayload,
      };
      const fingerprint = JSON.stringify(paymentPayload);
      if (paymentRequestKey.current?.payload !== fingerprint) {
        paymentRequestKey.current = { payload: fingerprint, key: crypto.randomUUID() };
      }
      const res = await api.post<{ payment: FeePayment; receipt: FeeReceipt }>('/fees/payments', paymentPayload,
        { idempotencyKey: paymentRequestKey.current.key });
      paymentRequestKey.current = null;

      // The POST returns the persisted receipt before its student and class
      // projections are hydrated. Read it back before printing the voucher.
      let receipt = res.receipt;
      try {
        receipt = await api.get<FeeReceipt>(`/fees/receipts/${res.receipt.id}`);
      } catch (readbackError) {
        console.error('[FeeCollectionModule] Receipt readback error:', readbackError);
      }
      setCompletedReceipt(receipt);
      setIsReceiptModalOpen(true);

      // Refresh student's demands
      handleSelectStudent(selectedStudent);
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal memproses pembayaran.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className={isReceiptModalOpen ? 'print:hidden space-y-6' : 'space-y-6'}>
      {/* Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-blue-600" />
            Kasir Pembayaran SPP & Tagihan
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Terima setoran pembayaran SPP siswa, alokasikan pos tagihan, dan cetak kuitansi resmi seketika.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Student Search & Account Details */}
        <div className="space-y-6">
          <Card className="p-4 space-y-3">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              1. Cari Siswa Terdaftar
            </label>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Cari nama siswa atau NIS..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-blue-500 font-medium"
              />
              {searching && (
                <RefreshCw className="w-3.5 h-3.5 absolute right-3 top-3 animate-spin text-slate-400" />
              )}
            </div>

            {/* Live Autocomplete Results */}
            {searchResults.length > 0 && (
              <div className="border border-slate-200 rounded-lg max-h-56 overflow-y-auto divide-y divide-slate-100 bg-white shadow-lg">
                {searchResults.map((st) => (
                  <div
                    key={st.id}
                    onClick={() => handleSelectStudent(st)}
                    className="p-2.5 hover:bg-blue-50 cursor-pointer text-xs transition-colors"
                  >
                    <p className="font-bold text-slate-900">{st.full_name}</p>
                    <p className="text-[11px] text-slate-500">
                      Kelas: {st.class_name} ({st.section_name}) | NIS: {st.admission_number || '—'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Selected Student Card */}
          {selectedStudent ? (
            <Card className="p-4 bg-gradient-to-br from-slate-900 to-blue-950 text-white space-y-3 rounded-xl">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                    Siswa Terpilih
                  </span>
                  <h3 className="text-base font-bold text-white mt-0.5">{selectedStudent.full_name}</h3>
                </div>
                <div className="p-2 bg-blue-800/60 rounded-lg text-blue-200">
                  <UserCheck className="w-5 h-5" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs pt-3 border-t border-blue-800/60">
                <div>
                  <span className="text-slate-400">Kelas & Rombel:</span>
                  <p className="font-semibold text-white">
                    {selectedStudent.class_name} - {selectedStudent.section_name}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">NIS / No. Induk:</span>
                  <p className="font-semibold font-mono text-white">{selectedStudent.admission_number || '—'}</p>
                </div>
              </div>

              <div className="pt-3 border-t border-blue-800/60 flex items-center justify-between">
                <div>
                  <span className="text-slate-400 text-[11px]">Tagihan Aktif:</span>
                  <p className="font-bold text-lg text-amber-400">{studentDemands.length} Tertunda</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="text-xs text-blue-300 hover:text-white underline"
                >
                  Batalkan Pilihan
                </button>
              </div>
            </Card>
          ) : (
            <div className="p-6 bg-slate-50 border border-dashed border-slate-300 rounded-xl text-center text-xs text-slate-400">
              Cari dan pilih siswa terdaftar di atas untuk memulai input pembayaran SPP.
            </div>
          )}
        </div>

        {/* Right Column: Pending Invoices & Collection POS */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div>
                <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  2. Pilih Tagihan SPP yang Dibayar
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tentukan nominal pembayaran per pos tagihan (otomatis terproteksi dari kelebihan bayar)
                </p>
              </div>

              {studentDemands.length > 0 && (
                <Button variant="secondary" size="sm" onClick={handlePayAllOutstanding} className="text-xs">
                  Bayar Semua Tagihan
                </Button>
              )}
            </div>

            {loadingDemands ? (
              <p className="text-xs text-slate-400 py-8 text-center">Memuat tagihan aktif...</p>
            ) : !selectedStudent ? (
              <p className="text-xs text-slate-400 py-8 text-center">
                Pilih siswa di sebelah kiri untuk melihat tagihan SPP aktif.
              </p>
            ) : studentDemands.length === 0 ? (
              <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-xl text-center text-xs text-emerald-800">
                <CheckCircle className="w-8 h-8 mx-auto mb-2 text-emerald-600" />
                <p className="font-bold text-sm">Lunas! Tidak Ada Tunggakan.</p>
                <p className="text-emerald-700 mt-1">Siswa ini telah melunasi seluruh tagihan yang diterbitkan.</p>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600 uppercase text-[11px]">
                      <tr>
                        <th className="px-3 py-2.5">No. Tagihan</th>
                        <th className="px-3 py-2.5">Pos & Periode</th>
                        <th className="px-3 py-2.5 text-right">Total Tagihan</th>
                        <th className="px-3 py-2.5 text-right">Terbayar</th>
                        <th className="px-3 py-2.5 text-right">Sisa</th>
                        <th className="px-3 py-2.5 text-right w-36">Bayar Sekarang ({symbol})</th>
                        <th className="px-3 py-2.5 text-center">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {studentDemands.map((d) => {
                        const due = Math.max(0, d.net_amount - d.paid_amount);
                        const allocated = allocations[d.id] || 0;
                        return (
                          <tr key={d.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2.5 font-mono font-bold text-indigo-600">
                              {d.demand_number}
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="font-semibold text-slate-900">{d.fee_head?.name || 'Biaya'}</p>
                              <p className="text-[10px] text-slate-500">{translateBillingPeriod(d.billing_period)}</p>
                            </td>
                            <td className="px-3 py-2.5 text-right text-slate-700 font-medium">
                              {format(d.net_amount)}
                            </td>
                            <td className="px-3 py-2.5 text-right text-emerald-700">
                              {format(d.paid_amount)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-bold text-amber-700">
                              {format(due)}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <input
                                type="number"
                                min="0"
                                max={due}
                                step="0.01"
                                placeholder="0.00"
                                value={allocated || ''}
                                onChange={(e) => handleAllocationChange(d.id, Number(e.target.value))}
                                className={`w-full px-2.5 py-1 text-right text-xs font-bold rounded border ${
                                  allocated > due
                                    ? 'border-rose-500 bg-rose-50 text-rose-700'
                                    : allocated > 0
                                    ? 'border-indigo-500 bg-indigo-50 text-indigo-900'
                                    : 'border-slate-200 text-slate-900'
                                }`}
                              />
                            </td>
                            <td className="px-3 py-2.5 text-center">
                              <button
                                type="button"
                                onClick={() => handlePayFull(d)}
                                className="text-[11px] text-indigo-600 font-semibold hover:underline"
                              >
                                Bayar penuh
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Settlement Form */}
                <form onSubmit={handleSubmitPayment} className="pt-4 border-t border-slate-200 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Metode Pembayaran *</label>
                      <select
                        value={paymentMode}
                        onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 font-medium"
                      >
                        <option value="UPI">UPI / Kode QR</option>
                        <option value="CASH">Tunai</option>
                        <option value="BANK_TRANSFER">Transfer Bank / NEFT</option>
                        <option value="CARD">Kartu Debit / Kredit</option>
                        <option value="CHEQUE">Cek / Giro</option>
                        <option value="OTHER">Lainnya</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Tanggal Pembayaran *</label>
                      <Input
                        type="date"
                        value={paymentDate}
                        onChange={(e) => setPaymentDate(e.target.value)}
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Transaction Ref / Cheque #
                      </label>
                      <Input
                        type="text"
                        placeholder="contoh: TRF-2026-001 atau CEK-0012"
                        value={transactionRef}
                        onChange={(e) => setTransactionRef(e.target.value)}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks (Optional)</label>
                    <Input
                      type="text"
                      placeholder="contoh: Dibayar oleh wali melalui transfer bank"
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                    />
                  </div>

                  {errorMessage && (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  {/* Summary Bar & Button */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-slate-900 text-white rounded-xl">
                    <div>
                      <span className="text-xs text-slate-400">Total Uang Diterima:</span>
                      <p className="text-2xl font-bold text-emerald-400 mt-0.5">
                        {format(totalPaymentAmount)}
                      </p>
                    </div>

                    <Button
                      type="submit"
                      disabled={submitting || totalPaymentAmount <= 0}
                      className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 py-2.5 text-xs flex items-center justify-center gap-2"
                    >
                      <ShieldCheck className="w-4 h-4" />
                      {submitting ? 'Memproses pembayaran…' : 'Terima Pembayaran dan Buat Kuitansi'}
                    </Button>
                  </div>
                </form>
              </div>
            )}
          </Card>
        </div>
      </div>
      </div>

      {/* Success Voucher Modal */}
      <Modal
        isOpen={isReceiptModalOpen}
        onClose={() => setIsReceiptModalOpen(false)}
        title="Kuitansi Pembayaran Diterbitkan"
      >
        {completedReceipt && (
          <div className="space-y-4 text-xs">
            <div className="print:hidden p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 flex items-center gap-3">
              <CheckCircle className="w-6 h-6 text-emerald-600 flex-shrink-0" />
              <div>
                <p className="font-bold text-sm">Pembayaran Berhasil!</p>
                <p className="text-xs text-emerald-700">
                  Bukti pembayaran #{completedReceipt.receipt_number} telah tersimpan.
                </p>
              </div>
            </div>

            {/* Printable Voucher Box */}
            <div className="p-5 border border-slate-300 rounded-xl bg-white space-y-4 print:border-none">
              <div className="text-center border-b pb-3 border-slate-200">
                <h3 className="text-base font-bold text-slate-900 uppercase">
                  {completedReceipt.school?.name || 'Madrasaqu'}
                </h3>
                <p className="text-[11px] text-slate-500">Bukti Pembayaran Biaya Pendidikan</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-slate-400">Nomor Kuitansi:</span>
                  <p className="font-bold font-mono text-slate-900">{completedReceipt.receipt_number}</p>
                </div>
                <div>
                  <span className="text-slate-400">Tanggal:</span>
                  <p className="font-bold text-slate-900">{formatIndonesianDate(completedReceipt.receipt_date)}</p>
                </div>
                <div>
                  <span className="text-slate-400">Siswa:</span>
                  <p className="font-bold text-slate-900">
                    {completedReceipt.student?.full_name ||
                      [completedReceipt.student?.first_name, completedReceipt.student?.last_name].filter(Boolean).join(' ') ||
                      selectedStudent?.full_name || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">NIS:</span>
                  <p className="font-bold font-mono text-slate-900">
                    {completedReceipt.admission_number || selectedStudent?.admission_number || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Kelas dan Rombel:</span>
                  <p className="font-bold text-slate-900">
                    {completedReceipt.class_name || selectedStudent?.class_name || '—'}
                    {(completedReceipt.section_name || selectedStudent?.section_name) &&
                      ` (${completedReceipt.section_name || selectedStudent?.section_name})`}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Metode Pembayaran:</span>
                  <p className="font-bold text-slate-900">
                    {translatePaymentMode(completedReceipt.payment?.payment_mode || paymentMode)}
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-between items-center text-sm font-bold">
                <span>Jumlah Diterima:</span>
                <span className="text-emerald-700 text-base">
                  {format(completedReceipt.total_amount)}
                </span>
              </div>

              <div className="pt-8 flex justify-between text-[10px] text-slate-600 border-t border-slate-100">
                <div>
                  <p className="mb-6 text-slate-500">Petugas / Kasir</p>
                  <div className="w-36 border-b border-slate-300 mb-1"></div>
                  <span className="font-semibold text-slate-800">
                    {completedReceipt.collector
                      ? [completedReceipt.collector.first_name, completedReceipt.collector.last_name].filter(Boolean).join(' ')
                      : 'Bendahara / Kasir'}
                  </span>
                </div>
                <div className="text-right">
                  <p className="mb-6 text-slate-500">Pengesahan Resmi</p>
                  <div className="w-36 border-b border-slate-300 mb-1 ml-auto"></div>
                  <span>Stempel & Tanda Tangan Lembaga</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 print:hidden">
              <Button
                variant="secondary"
                onClick={() => printDocument('Kuitansi', userContext?.school_code || userContext?.school_id_code, completedReceipt.receipt_number)}
                className="flex items-center gap-1.5 text-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak Bukti Pembayaran
              </Button>
              <Button onClick={() => setIsReceiptModalOpen(false)} className="text-xs">
                Selesai
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
