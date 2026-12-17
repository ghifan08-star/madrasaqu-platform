// ========================================================================
// FeeReceiptsModule
// Searchable Receipts Ledger & Printable Payment Vouchers
// ========================================================================

import { printDocument } from '../../utils/printDocument.js';
import { useAuth } from '../../context/AuthContext.js';
import React, { useEffect, useState } from 'react';
import { Receipt, Search, Calendar, Printer, Eye, RefreshCw, FileText, Download } from 'lucide-react';
import { api } from '../../api/client.js';
import { FeeReceipt } from '../../types/index.js';
import { Card } from '../../components/common/Card.js';
import { Badge } from '../../components/common/Badge.js';
import { Button } from '../../components/common/Button.js';
import { Modal } from '../../components/common/Modal.js';
import { Input } from '../../components/common/Input.js';
import { useCurrency } from '../../utils/currency.js';
import { formatIndonesianDate, translatePaymentMode, translateStatus } from '../../utils/localization.js';

const receiptStudentName = (receipt: FeeReceipt): string =>
  receipt.student?.full_name ||
  [receipt.student?.first_name, receipt.student?.last_name].filter(Boolean).join(' ') ||
  'Siswa';

interface FeeReceiptsModuleProps {
  tabId?: string;
}

export const FeeReceiptsModule: React.FC<FeeReceiptsModuleProps> = () => {
  const { userContext } = useAuth();
  const { symbol, format } = useCurrency();
  const [receipts, setReceipts] = useState<FeeReceipt[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Selected receipt for voucher viewing
  const [selectedReceipt, setSelectedReceipt] = useState<FeeReceipt | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  const loadReceipts = async () => {
    try {
      setLoading(true);
      const data = await api.get<FeeReceipt[]>('/fees/receipts', {
        search: searchQuery || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setReceipts(data || []);
    } catch (err) {
      console.error('[FeeReceiptsModule] Error loading receipts:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReceipts();
  }, [searchQuery, startDate, endDate]);

  const handleOpenVoucher = (r: FeeReceipt) => {
    setSelectedReceipt(r);
    setIsModalOpen(true);
  };

  const handlePrint = () => {
    printDocument('Kuitansi', userContext?.school_code || userContext?.school_id_code, selectedReceipt?.receipt_number);
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Receipt className="w-6 h-6 text-indigo-600" />
            Daftar Kuitansi dan Bukti Pembayaran
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Arsip bukti pembayaran. Lihat, cetak, dan audit transaksi sebelumnya.
          </p>
        </div>

        <Button variant="secondary" size="sm" onClick={loadReceipts} className="flex items-center gap-1.5 text-xs">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Segarkan Data
        </Button>
      </div>

      {/* Filters */}
      <div className="print:hidden flex flex-wrap items-center gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex-1 min-w-[200px] relative">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Cari nomor kuitansi atau nama siswa..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Calendar className="w-4 h-4 text-slate-400" />
          <span>Dari:</span>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="py-1 text-xs"
          />
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span>Sampai:</span>
          <Input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="py-1 text-xs"
          />
        </div>

        {(startDate || endDate || searchQuery) && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setStartDate('');
              setEndDate('');
              setSearchQuery('');
            }}
            className="text-xs"
          >
            Hapus Filter
          </Button>
        )}
      </div>

      {/* Receipts Table */}
      <Card className={`overflow-hidden border border-slate-200 shadow-sm ${isModalOpen ? 'print:hidden' : ''}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-100/70 border-b border-slate-200 font-semibold text-slate-600 uppercase text-[11px]">
              <tr>
                <th className="px-4 py-3">No. Kuitansi</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Nama Siswa</th>
                <th className="px-4 py-3">NIS</th>
                <th className="px-4 py-3">Kelas & Rombel</th>
                <th className="px-4 py-3">Metode Pembayaran</th>
                <th className="px-4 py-3 text-right">Nominal ({symbol})</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && receipts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Memuat arsip kuitansi...
                  </td>
                </tr>
              ) : receipts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    Tidak ada kuitansi yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                receipts.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-indigo-600">{r.receipt_number}</td>
                    <td className="px-4 py-3 text-slate-600">{formatIndonesianDate(r.receipt_date)}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {receiptStudentName(r)}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                      {r.admission_number || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {r.class_name ? (r.section_name ? `${r.class_name} (${r.section_name})` : r.class_name) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                        {translatePaymentMode(r.payment?.payment_mode || 'CASH')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900">
                      {format(r.total_amount)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <Badge variant={r.status === 'ACTIVE' ? 'success' : 'default'} size="sm">
                        {translateStatus(r.status)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => handleOpenVoucher(r)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold text-[11px] transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Lihat Bukti Pembayaran
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Voucher Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Rincian Bukti Pembayaran"
      >
        {selectedReceipt && (
          <div className="space-y-5 text-xs">
            {/* Printable Box */}
            <div className="p-6 border border-slate-300 rounded-xl bg-white space-y-4 shadow-xs print:border print:border-slate-300 print:shadow-none print:rounded-none">
              <div className="text-center border-b pb-4 border-slate-200">
                <h2 className="text-base font-bold text-slate-900 uppercase">
                  {selectedReceipt.school?.school_name || selectedReceipt.school?.name || 'Madrasaqu'}
                </h2>
                {selectedReceipt.location?.location_name && (
                  <p className="text-[11px] font-medium text-slate-600 mt-0.5">
                    {selectedReceipt.location.location_name}
                  </p>
                )}
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Kuitansi Resmi Pembayaran Biaya Pendidikan
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500">Nomor Kuitansi:</span>
                  <p className="font-mono font-bold text-indigo-700 text-sm">
                    {selectedReceipt.receipt_number}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Tanggal Pembayaran:</span>
                  <p className="font-semibold text-slate-900">{formatIndonesianDate(selectedReceipt.receipt_date)}</p>
                </div>
                <div>
                  <span className="text-slate-500">Nama Siswa:</span>
                  <p className="font-bold text-slate-900">
                    {receiptStudentName(selectedReceipt)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">NIS / Nomor Absen:</span>
                  <p className="font-mono font-semibold text-slate-900">
                    {selectedReceipt.admission_number || '—'}{' '}
                    {selectedReceipt.roll_number ? `(${selectedReceipt.roll_number})` : ''}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Kelas & Rombel:</span>
                  <p className="font-semibold text-slate-900">
                    {selectedReceipt.class_name
                      ? selectedReceipt.section_name
                        ? `${selectedReceipt.class_name} — ${selectedReceipt.section_name}`
                        : selectedReceipt.class_name
                      : '—'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Metode Pembayaran:</span>
                  <p className="font-semibold text-slate-900">
                    {translatePaymentMode(selectedReceipt.payment?.payment_mode || 'CASH')}{' '}
                    {selectedReceipt.payment?.transaction_reference ? (
                      <span className="font-mono text-[11px] text-slate-500">
                        [{selectedReceipt.payment.transaction_reference}]
                      </span>
                    ) : null}
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-between items-center bg-slate-50 p-3 rounded-lg">
                <span className="font-bold text-slate-800 text-sm">Total Pembayaran Diterima:</span>
                <span className="text-emerald-700 font-bold text-lg">
                  {format(selectedReceipt.total_amount)}
                </span>
              </div>

              <div className="pt-8 flex justify-between text-[11px] text-slate-600 border-t border-slate-100">
                <div>
                  <p className="mb-8 text-slate-500">Petugas / Kasir</p>
                  <div className="w-40 border-b border-slate-300 mb-1"></div>
                  <span className="font-semibold text-slate-800">
                    {selectedReceipt.collector
                      ? [selectedReceipt.collector.first_name, selectedReceipt.collector.last_name].filter(Boolean).join(' ')
                      : 'Bendahara / Kasir'}
                  </span>
                </div>
                <div className="text-right">
                  <p className="mb-8 text-slate-500">Pengesahan Resmi</p>
                  <div className="w-40 border-b border-slate-300 mb-1 ml-auto"></div>
                  <span className="text-slate-500">Stempel & Tanda Tangan Lembaga</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 print:hidden">
              <Button variant="secondary" onClick={handlePrint} className="flex items-center gap-1.5 text-xs">
                <Printer className="w-3.5 h-3.5" />
                Cetak Bukti Pembayaran
              </Button>
              <Button onClick={() => setIsModalOpen(false)} className="text-xs">
                Tutup
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
