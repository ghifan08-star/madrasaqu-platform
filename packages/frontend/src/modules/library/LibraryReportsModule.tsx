import { formatIndonesianDate } from '../../utils/date.js';
// ========================================================================
// Library Reports & Audit Module
// Comprehensive Compliance Registers, Physical Holdings Audit, Circulation
// History, Overdue Aging, and Fine Revenue Exports
// ========================================================================

import React, { useState, useEffect } from 'react';
import {
  FileSpreadsheet,
  Download,
  Search,
  Filter,
  RefreshCw,
  BookOpen,
  Copy,
  RotateCcw,
  Banknote,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { Card } from '../../components/common/Card.js';
import { Button } from '../../components/common/Button.js';
import { Input } from '../../components/common/Input.js';
import { Badge } from '../../components/common/Badge.js';
import { api } from '../../api/client.js';
import { useCurrency } from '../../utils/currency.js';
import { formatLocationDisplay } from '../../utils/locations.js';
import {
  LibraryBook,
  LibraryBookCopy,
  LibraryIssue,
  LibraryFine,
  LibraryLostDamaged,
  LibraryMember,
} from '../../types/index.js';

type ReportTab = 'BOOKS' | 'COPIES' | 'CIRCULATION' | 'OVERDUE' | 'FINES' | 'LOST_DAMAGED';

export const LibraryReportsModule: React.FC<{ tabId?: string }> = () => {
  const { symbol, format } = useCurrency();

  const [activeTab, setActiveTab] = useState<ReportTab>('BOOKS');
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [loadError, setLoadError] = useState<string>('');

  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [copies, setCopies] = useState<LibraryBookCopy[]>([]);
  const [issues, setIssues] = useState<LibraryIssue[]>([]);
  const [fines, setFines] = useState<LibraryFine[]>([]);
  const [lostDamaged, setLostDamaged] = useState<LibraryLostDamaged[]>([]);

  const fetchReportData = async () => {
    try {
      setLoading(true);
      setLoadError('');
      const [resBooks, resCopies, resIssues, resFines, resLost] = await Promise.all([
        api.get<LibraryBook[]>('/library/books'),
        api.get<LibraryBookCopy[]>('/library/copies'),
        api.get<LibraryIssue[]>('/library/issues'),
        api.get<LibraryFine[]>('/library/fines'),
        api.get<LibraryLostDamaged[]>('/library/lost-damaged'),
      ]);

      if (resBooks) setBooks(resBooks);
      if (resCopies) setCopies(resCopies);
      if (resIssues) setIssues(resIssues);
      if (resFines) setFines(resFines);
      if (resLost) setLostDamaged(resLost);
    } catch (err: any) {
      console.error('Error loading report datasets:', err);
      setLoadError('Data laporan gagal dimuat. Segarkan sebelum ekspor.');
      setBooks([]);
      setCopies([]);
      setIssues([]);
      setFines([]);
      setLostDamaged([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReportData();
  }, []);

  // CSV Export utility
  const exportToCSV = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const csvContent = [headers.join(','), ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))].join('\n');
    const csvUrl = URL.createObjectURL(new Blob([csvContent], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.setAttribute('href', csvUrl);
    link.setAttribute('download', `${filename}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(csvUrl), 60_000);
  };

  const isIssueOverdue = (i: LibraryIssue) => {
    return i.status === 'OVERDUE' || (i.status === 'ISSUED' && new Date(i.due_date) < new Date());
  };

  const term = search.trim().toLowerCase();
  const matches = (...values: Array<string | null | undefined>) =>
    !term || values.some(value => (value || '').toLowerCase().includes(term));
  const visibleBooks = books.filter(book => matches(book.title, book.isbn));
  const visibleCopies = copies.filter(copy => matches(copy.accession_number, copy.barcode, copy.book?.title));
  const visibleIssues = issues.filter(issue => matches(issue.member_user?.first_name,
    `${issue.member_user?.first_name || ''} ${issue.member_user?.last_name || ''}`, issue.book_copy?.book?.title));
  const visibleFines = fines.filter(fine => matches(fine.member_user?.first_name,
    `${fine.member_user?.first_name || ''} ${fine.member_user?.last_name || ''}`, fine.reason));
  const visibleLostDamaged = lostDamaged.filter(record => matches(record.book_copy?.book?.title, record.description));
  const overdueIssues = issues.filter(isIssueOverdue);

  const handleExport = () => {
    if (activeTab === 'BOOKS') {
      const headers = ['Title', 'ISBN', 'Category', 'Publisher', 'Edition', 'Total Copies', 'Available Copies', 'Price'];
      const rows = visibleBooks.map((b) => [
        b.title,
        b.isbn || '',
        b.category?.name || '',
        b.publisher?.name || '',
        b.edition || '',
        b.total_copies ?? b.total_copies_count ?? 0,
        b.available_copies ?? b.available_copies_count ?? 0,
        b.price ?? 0,
      ]);
      exportToCSV('Library_Book_Master_Report', headers, rows);
    } else if (activeTab === 'COPIES') {
      const headers = ['Accession No', 'Barcode', 'Title', 'ISBN', 'Location', 'Rack/Shelf', 'Status', 'Condition', 'Purchase Date'];
      const rows = visibleCopies.map((c) => [
        c.accession_number || '',
        c.barcode || '',
        c.book?.title || '',
        c.book?.isbn || '',
        formatLocationDisplay(c.location) || '',
        c.shelf_location || c.shelf || c.rack || '',
        c.status,
        c.condition,
        c.purchase_date || '',
      ]);
      exportToCSV('Library_Physical_Holdings_Report', headers, rows);
    } else if (activeTab === 'CIRCULATION' || activeTab === 'OVERDUE') {
      const data = activeTab === 'OVERDUE' ? visibleIssues.filter(isIssueOverdue) : visibleIssues;
      const headers = ['Issue ID', 'Accession No', 'Book Title', 'Borrower Name', 'Borrower Email', 'Issue Date', 'Due Date', 'Return Date', 'Status', 'Overdue Days'];
      const rows = data.map((i) => [
        i.id,
        i.book_copy?.accession_number || '',
        i.book_copy?.book?.title || '',
        i.member_user ? `${i.member_user.first_name} ${i.member_user.last_name}` : '',
        i.member_user?.email || '',
        i.issue_date,
        i.due_date,
        i.return_date || 'Not Returned',
        i.status,
        i.overdue_days || 0,
      ]);
      exportToCSV(activeTab === 'OVERDUE' ? 'Library_Overdue_Report' : 'Library_Circulation_Report', headers, rows);
    } else if (activeTab === 'FINES') {
      const headers = ['Member Name', 'Member Email', 'Fine Date', 'Reason', 'Total Fine', 'Paid', 'Balance', 'Status', 'Payment Ref'];
      const rows = visibleFines.map((f) => [
        f.member_user ? `${f.member_user.first_name} ${f.member_user.last_name}` : '',
        f.member_user?.email || '',
        f.fine_date,
        f.reason,
        f.amount,
        f.paid_amount,
        f.balance_amount,
        f.status,
        f.payment_reference || '',
      ]);
      exportToCSV('Library_Fines_Ledger_Report', headers, rows);
    } else if (activeTab === 'LOST_DAMAGED') {
      const headers = ['Accession No', 'Book Title', 'Record Type', 'Date', 'Description', 'Responsible Borrower', 'Cost Charged'];
      const rows = visibleLostDamaged.map((r) => [
        r.book_copy?.accession_number || '',
        r.book_copy?.book?.title || '',
        r.record_type,
        r.record_date,
        r.description,
        r.responsible_member ? `${r.responsible_member.first_name} ${r.responsible_member.last_name}` : 'N/A',
        r.cost_charged || 0,
      ]);
      exportToCSV('Library_Lost_Damaged_Report', headers, rows);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-7 h-7 text-indigo-600" />
            Laporan dan Daftar Audit Perpustakaan
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Daftar inventaris, riwayat peminjaman, keterlambatan, dan rekonsiliasi denda
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={fetchReportData} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="primary" onClick={handleExport} disabled={loading || Boolean(loadError)}>
            <Download className="w-4 h-4 mr-2" />
            Ekspor CSV
          </Button>
        </div>
      </div>

      {loadError && <p className="text-sm text-rose-700" role="alert">{loadError}</p>}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('BOOKS')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'BOOKS'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Daftar Induk Buku ({books.length})
        </button>
        <button
          onClick={() => setActiveTab('COPIES')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'COPIES'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Copy className="w-4 h-4" />
          Accession & Holdings ({copies.length})
        </button>
        <button
          onClick={() => setActiveTab('CIRCULATION')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'CIRCULATION'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          Circulation History ({issues.length})
        </button>
        <button
          onClick={() => setActiveTab('OVERDUE')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'OVERDUE'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          Overdue Aging ({overdueIssues.length})
        </button>
        <button
          onClick={() => setActiveTab('FINES')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'FINES'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Banknote className="w-4 h-4" />
          Fine Ledger ({fines.length})
        </button>
        <button
          onClick={() => setActiveTab('LOST_DAMAGED')}
          className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
            activeTab === 'LOST_DAMAGED'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          Lost & Damaged ({lostDamaged.length})
        </button>
      </div>

      {/* Filter / Search Bar */}
      <Card className="p-4 border border-slate-200">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <Input
            placeholder={`Filter ${activeTab.toLowerCase()} records...`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </Card>

      {/* Report Table View */}
      <Card className="border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          {activeTab === 'BOOKS' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-3 px-4">Title & ISBN</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Publisher & Year</th>
                  <th className="py-3 px-4 text-center">Eksemplar (Tersedia/Total)</th>
                  <th className="py-3 px-4 text-right">Harga</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleBooks
                  .map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{b.title}</div>
                        <div className="text-xs text-slate-500">ISBN: {b.isbn || 'N/A'}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{b.category?.name || 'General'}</td>
                      <td className="py-3 px-4 text-slate-700">
                        {b.publisher?.name || 'N/A'} {b.publication_year ? `(${b.publication_year})` : ''}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="font-semibold text-emerald-600">
                          {b.available_copies ?? b.available_copies_count ?? 0}
                        </span>
                        <span className="text-slate-400"> / {b.total_copies ?? b.total_copies_count ?? 0}</span>
                      </td>
                      <td className="py-3 px-4 text-right text-slate-900">
                        {b.price ? format(b.price) : '--'}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {activeTab === 'COPIES' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-3 px-4">Nomor Inventaris dan Kode Batang</th>
                  <th className="py-3 px-4">Judul Buku</th>
                  <th className="py-3 px-4">Rak / Lokasi</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Condition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleCopies
                  .map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900">{c.accession_number || c.copy_code}</span>
                        <div className="text-xs text-slate-500 font-mono">Barcode: {c.barcode || 'N/A'}</div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">{c.book?.title || 'Unknown Title'}</td>
                      <td className="py-3 px-4 text-slate-600">
                        {c.shelf_location || c.shelf || c.rack || 'General Stacks'} {c.location ? `(${formatLocationDisplay(c.location)})` : ''}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge variant={c.status === 'AVAILABLE' ? 'emerald' : c.status === 'ISSUED' ? 'indigo' : 'rose'}>
                          {c.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge variant="slate">{c.condition}</Badge>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {(activeTab === 'CIRCULATION' || activeTab === 'OVERDUE') && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-3 px-4">Borrower</th>
                  <th className="py-3 px-4">Eksemplar Buku</th>
                  <th className="py-3 px-4">Tanggal Pengeluaran</th>
                  <th className="py-3 px-4">Tanggal Jatuh Tempo</th>
                  <th className="py-3 px-4">Tanggal Pengembalian</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(activeTab === 'OVERDUE' ? visibleIssues.filter(isIssueOverdue) : visibleIssues)
                  .map((i) => (
                    <tr key={i.id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {i.member_user ? `${i.member_user.first_name} ${i.member_user.last_name}` : 'Unknown'}
                        </div>
                        <div className="text-xs text-slate-500">{i.member_user?.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">{i.book_copy?.book?.title}</div>
                        <div className="text-xs text-slate-500">Acc: {i.book_copy?.accession_number}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{formatIndonesianDate(i.issue_date)}</td>
                      <td className="py-3 px-4 text-slate-600">{formatIndonesianDate(i.due_date)}</td>
                      <td className="py-3 px-4 text-slate-600">
                        {i.return_date ? formatIndonesianDate(i.return_date) : <span className="text-amber-600">Belum Dikembalikan</span>}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge variant={i.status === 'RETURNED' ? 'emerald' : i.status === 'OVERDUE' ? 'rose' : 'indigo'}>
                          {i.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {activeTab === 'FINES' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-3 px-4">Borrower</th>
                  <th className="py-3 px-4">Tanggal dan Alasan</th>
                  <th className="py-3 px-4 text-right">Assessed</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleFines
                  .map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {f.member_user ? `${f.member_user.first_name} ${f.member_user.last_name}` : 'Unknown'}
                        </div>
                        <div className="text-xs text-slate-500">{f.member_user?.email}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800">{f.reason}</div>
                        <div className="text-xs text-slate-500">{formatIndonesianDate(f.fine_date)}</div>
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-slate-900">{format(f.amount)}</td>
                      <td className="py-3 px-4 text-right text-emerald-600">{format(f.paid_amount)}</td>
                      <td className="py-3 px-4 text-right font-bold text-rose-600">{format(f.balance_amount)}</td>
                      <td className="py-3 px-4 text-center">
                        <Badge variant={f.status === 'PAID' ? 'emerald' : f.status === 'WAIVED' ? 'slate' : 'rose'}>
                          {f.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}

          {activeTab === 'LOST_DAMAGED' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                  <th className="py-3 px-4">Rincian Eksemplar</th>
                  <th className="py-3 px-4">Jenis Peristiwa</th>
                  <th className="py-3 px-4">Tanggal Kejadian</th>
                  <th className="py-3 px-4">Responsible Borrower</th>
                  <th className="py-3 px-4">Deskripsi</th>
                  <th className="py-3 px-4 text-right">Cost Charged</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleLostDamaged
                  .map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{r.book_copy?.book?.title}</div>
                        <div className="text-xs text-slate-500">Acc: {r.book_copy?.accession_number}</div>
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant={r.record_type === 'LOST' ? 'rose' : r.record_type === 'DAMAGED' ? 'amber' : 'slate'}>
                          {r.record_type}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{formatIndonesianDate(r.record_date)}</td>
                      <td className="py-3 px-4 text-slate-700">
                        {r.responsible_member ? `${r.responsible_member.first_name} ${r.responsible_member.last_name}` : 'N/A'}
                      </td>
                      <td className="py-3 px-4 text-slate-700">{r.description}</td>
                      <td className="py-3 px-4 text-right font-medium text-slate-900">
                        {r.cost_charged ? format(r.cost_charged) : '--'}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
};
