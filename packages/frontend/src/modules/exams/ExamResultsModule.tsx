// ========================================================================
// ExamResultsModule
// Examination Results Ledger, Grade Aggregation & Official Publication
// Weighted Percentage Calculation & Immutable Publication Snapshots
// ========================================================================

import { printDocument } from '../../utils/printDocument.js';
import { usePermission } from '../../hooks/usePermission.js';
import { resultLabel, subjectLabel, summarizeResults } from './resultPresentation.js';
import React, { useEffect, useState } from 'react';
import {
  Award,
  Search,
  Filter,
  Calendar,
  CheckCircle2,
  AlertCircle,
  FileText,
  Send,
  Eye,
  RefreshCw,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { api } from '../../api/client.js';
import {
  ExamMaster,
  ExamResult,
  AcademicSession,
  AcademicClassSection,
  ClassItem,
  SectionItem,
} from '../../types/index.js';
import { Card } from '../../components/common/Card.js';
import { Badge } from '../../components/common/Badge.js';
import { Button } from '../../components/common/Button.js';
import { Modal } from '../../components/common/Modal.js';

interface ExamResultsModuleProps {
  tabId?: string;
  onNavigate?: (moduleKey: string) => void;
}

export const ExamResultsModule: React.FC<ExamResultsModuleProps> = ({ onNavigate }) => {
  const { activeBranch, userContext } = useAuth();
  const { hasPermission, getPermissionScope, isSuperAdmin } = usePermission();
  const canPublish = isSuperAdmin || (hasPermission('exams.results.publish') &&
    ['ALL_LOCATIONS', 'ALL_SCHOOLS', 'ONE_LOCATION', 'SELECTED_LOCATIONS', 'ALL_CLASSES', 'SELECTED_CLASSES']
      .includes(getPermissionScope('exams.results.publish') || ''));
  const requestId = React.useRef(0);
  const { openTab } = useWorkspace();

  // Filters
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [exams, setExams] = useState<ExamMaster[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [classSections, setClassSections] = useState<AcademicClassSection[]>([]);

  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Results State
  const [results, setResults] = useState<ExamResult[]>([]);
  const [isPublished, setIsPublished] = useState<boolean>(false);
  const [pendingMarks, setPendingMarks] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [publishing, setPublishing] = useState<boolean>(false);
  const [isPublishModalOpen, setIsPublishModalOpen] = useState<boolean>(false);
  const [publishMessage, setPublishMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Detail Modal
  const [detailResult, setDetailResult] = useState<ExamResult | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState<boolean>(false);

  // 1. Load Sessions & Exams
  useEffect(() => {
    const loadMasters = async () => {
      try {
        const [sessRes, examsRes] = await Promise.all([
          api.get<AcademicSession[]>('/academics/sessions'),
          api.get<ExamMaster[]>('/exams'),
        ]);

        setSessions(sessRes || []);
        setExams(examsRes || []);

        const activeSess = sessRes?.find((s) => s.status === 'ACTIVE') || sessRes?.[0];
        if (activeSess) setSelectedSessionId(activeSess.id);

        if (examsRes && examsRes.length > 0) {
          setSelectedExamId(examsRes[0].id);
        }
      } catch (err) {
        console.error('[ExamResultsModule] Error loading initial masters:', err);
      }
    };
    loadMasters();
  }, []);

  useEffect(() => {
    const eligible = exams.filter(ex => ex.academic_session_id === selectedSessionId);
    if (!eligible.some(ex => ex.id === selectedExamId)) setSelectedExamId(eligible[0]?.id || '');
  }, [selectedSessionId, exams, selectedExamId]);

  // 2. Load Class-Sections for Academic Session
  useEffect(() => {
    if (!selectedSessionId) return;

    const loadClassSections = async () => {
      try {
        const csList = await api.get<AcademicClassSection[]>('/academics/class-sections', {
          sessionId: selectedSessionId,
        });
        setClassSections(csList || []);

        const uniqueClasses: ClassItem[] = [];
        const seenClassIds = new Set<string>();
        for (const cs of csList || []) {
          if (cs.class && !seenClassIds.has(cs.class_id)) {
            seenClassIds.add(cs.class_id);
            uniqueClasses.push(cs.class);
          }
        }
        setClasses(uniqueClasses);
        if (uniqueClasses.length > 0 && !selectedClassId) {
          setSelectedClassId(uniqueClasses[0].id);
        }
      } catch (err) {
        console.error('[ExamResultsModule] Error loading class sections:', err);
      }
    };

    loadClassSections();
  }, [selectedSessionId, activeBranch?.id]);

  // 3. Update Available Sections on Class Change
  useEffect(() => {
    if (!selectedClassId) {
      setSections([]);
      return;
    }
    const matchingSections = classSections
      .filter((cs) => cs.class_id === selectedClassId && cs.section)
      .map((cs) => cs.section!);
    setSections(matchingSections);
  }, [selectedClassId, classSections]);

  // 4. Load Results
  const loadResults = async () => {
    const id = ++requestId.current;
    setIsPublishModalOpen(false);
    setIsDetailModalOpen(false);
    setDetailResult(null);
    setPendingMarks(0);
    setResults([]);
    setLoading(false);
    if (!selectedExamId || !selectedSessionId || !selectedClassId) {
      setResults([]);
      setIsPublished(false);
      return;
    }

    try {
      setLoading(true);
      setPublishMessage(null);
      setErrorMessage(null);

      const res: any = await api.get('/exams/results', {
        examId: selectedExamId,
        academicSessionId: selectedSessionId,
        locationId: activeBranch?.id || undefined,
        classId: selectedClassId,
        sectionId: selectedSectionId || undefined,
      });

      if (id !== requestId.current) return;
      // Safe response shape resolution
      const list = Array.isArray(res)
        ? res
        : (res?.results || res?.data?.results || (Array.isArray(res?.data) ? res.data : []));
      const pub = res?.isPublished !== undefined
        ? Boolean(res.isPublished)
        : (res?.data?.isPublished !== undefined ? Boolean(res.data.isPublished) : false);
      const pending = res?.pendingMarksCount ?? res?.data?.pendingMarksCount ?? 0;

      setResults(list);
      setIsPublished(pub);
      setPendingMarks(pending);
    } catch (err: any) {
      if (id !== requestId.current) return;
      console.error('[ExamResultsModule] Error loading results:', err);
      setErrorMessage(err.message || 'Gagal memuat hasil ujian.');
      setResults([]);
      setIsPublished(false);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    loadResults();
  }, [selectedExamId, selectedSessionId, selectedClassId, selectedSectionId, activeBranch?.id]);

  const { passed: passedStudents, failed: failedStudents, pending, rate: passRate } = summarizeResults(results);
  const publishReady = canPublish && !loading && !publishing && results.length > 0 && !pending && !pendingMarks;

  // Publish Results Execution
  const handleExecutePublish = async () => {
    if (!publishReady) return;
    try {
      setPublishing(true);
      setPublishMessage(null);
      setErrorMessage(null);

      await api.post('/exams/results/publish', {
        examId: selectedExamId,
        academicSessionId: selectedSessionId,
        locationId: activeBranch?.id,
        classId: selectedClassId,
        sectionId: selectedSectionId || undefined,
      });

      setIsPublishModalOpen(false);
      await loadResults();
      setPublishMessage('Hasil ujian berhasil diterbitkan.');
    } catch (err: any) {
      setIsPublishModalOpen(false);
      setErrorMessage(err.status === 401 ? 'Sesi berakhir. Silakan masuk kembali.'
        : err.status === 403 ? 'Anda tidak memiliki izin menerbitkan hasil untuk kelas atau cabang ini.'
        : err.status === 400 ? err.message : 'Hasil ujian gagal diterbitkan.');
    } finally {
      setPublishing(false);
    }
  };

  const handleNavigateToReportCards = () => {
    if (onNavigate) {
      onNavigate('report-cards');
    } else {
      openTab('report-cards', 'Rapor Siswa', 'FileText', {
        sessionId: selectedSessionId,
        examId: selectedExamId,
        classId: selectedClassId,
        sectionId: selectedSectionId,
      });
    }
  };

  const handleNavigateToMarksEntry = () => {
    if (onNavigate) {
      onNavigate('marks-entry');
    } else {
      openTab('marks-entry', 'Pengisian Nilai', 'Edit3');
    }
  };

  // Filtered List
  const filteredResults = results.filter((r) => {
    if (!searchQuery.trim()) return true;
    const s = searchQuery.toLowerCase();
    const name = r.student ? `${r.student.first_name} ${r.student.last_name || ''}`.toLowerCase() : '';
    const adm = r.admission_number ? r.admission_number.toLowerCase() : '';
    const roll = r.roll_number ? r.roll_number.toLowerCase() : '';
    return name.includes(s) || adm.includes(s) || roll.includes(s);
  });

  // Aggregates
  const totalStudents = results.length;
  return (
    <div className="ledger-document p-3 sm:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2.5">
            <Award className="w-6 h-6 text-brand-600" />
            Leger Hasil Ujian
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Rekap nilai, persentase berbobot, predikat, dan penerbitan hasil resmi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isPublished && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleNavigateToReportCards}
              className="flex items-center gap-1.5 text-brand-700 border-brand-200 bg-brand-50 hover:bg-brand-100"
            >
              <FileText className="w-3.5 h-3.5" />
              Lihat Rapor
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={loadResults}
            loading={loading}
            className="flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Hitung Ulang
          </Button>

          <Button variant="outline" size="sm" disabled={!filteredResults.length || loading}
            onClick={() => printDocument('Leger', userContext?.school_code, exams.find(e => e.id === selectedExamId)?.exam_code,
              sessions.find(s => s.id === selectedSessionId)?.name, isPublished ? 'Resmi' : 'Draf')}>
            Cetak Leger / PDF
          </Button>
          {canPublish && <Button
            variant="primary"
            onClick={() => setIsPublishModalOpen(true)}
            loading={publishing}
            disabled={!publishReady}
            className="flex items-center gap-1.5 shadow-2xs"
          >
            <Send className="w-4 h-4" />
            {isPublished ? 'Terbitkan Ulang Hasil' : 'Terbitkan Hasil'}
          </Button>}
        </div>
      </div>

      <p className="hidden print:block text-sm font-bold">
        {userContext?.school_name} • {activeBranch?.location_name} • {sessions.find(s => s.id === selectedSessionId)?.name}
        {' • '}{exams.find(e => e.id === selectedExamId)?.exam_name}
        {searchQuery && ' • Tampilan tersaring, statistik untuk seluruh peserta'}
      </p>
      {/* Filter Row */}
      <div className="print:hidden bg-white p-4 rounded-xl border border-slate-200 shadow-2xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Session */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Sesi Akademik</label>
          <select
            value={selectedSessionId}
            onChange={(e) => { setSelectedClassId(''); setSelectedSectionId(''); setSelectedSessionId(e.target.value); }}
            className="w-full text-xs bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-slate-800 font-medium focus:outline-hidden"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.status === 'ACTIVE' ? '(Aktif)' : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Exam */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Ujian</label>
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="w-full text-xs bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-slate-800 font-medium focus:outline-hidden"
          >
            {exams.filter(ex => ex.academic_session_id === selectedSessionId).map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.exam_name} ({ex.exam_code})
              </option>
            ))}
          </select>
        </div>

        {/* Class */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Kelas</label>
          <select
            value={selectedClassId}
            onChange={(e) => { setSelectedSectionId(''); setSelectedClassId(e.target.value); }}
            className="w-full text-xs bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-slate-800 font-medium focus:outline-hidden"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.display_name || c.name}
              </option>
            ))}
          </select>
        </div>

        {/* Section */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Rombel</label>
          <select
            value={selectedSectionId}
            onChange={(e) => setSelectedSectionId(e.target.value)}
            className="w-full text-xs bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-slate-800 font-medium focus:outline-hidden"
          >
            <option value="">Semua Rombel</option>
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                Rombel {s.name}
              </option>
            ))}
          </select>
        </div>

        {/* Search */}
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Cari Siswa</label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Nama atau No. Absen..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-hidden focus:border-brand-500 bg-slate-50"
            />
          </div>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
        <div className="text-center sm:text-left sm:pl-3">
          <span className="text-[11px] text-slate-500 font-medium">Jumlah Peserta</span>
          <p className="text-lg font-bold text-slate-900">{totalStudents}</p>
        </div>
        <div className="text-center sm:text-left sm:border-l sm:border-slate-100 sm:pl-4">
          <span className="text-[11px] text-emerald-600 font-medium">Lulus</span>
          <p className="text-lg font-bold text-emerald-700">{passedStudents}</p>
        </div>
        <div className="text-center sm:text-left sm:border-l sm:border-slate-100 sm:pl-4">
          <span className="text-[11px] text-rose-600 font-medium">Gagal</span>
          <p className="text-lg font-bold text-rose-700">{failedStudents}</p>
        </div>
        <div className="text-center sm:text-left sm:border-l sm:border-slate-100 sm:pl-4">
          <span className="text-[11px] text-brand-600 font-medium">Tingkat Kelulusan</span>
          <p className="text-lg font-bold text-brand-800">{passRate}</p>
        </div>
        <div className="text-center sm:text-left sm:border-l sm:border-slate-100 sm:pl-4">
          <span className="text-[11px] text-amber-600 font-medium">Nilai Belum Diisi</span>
          <p className={`text-lg font-bold ${pendingMarks > 0 ? 'text-amber-600' : 'text-slate-700'}`}>
            {pendingMarks}
          </p>
        </div>
      </div>

      {/* Workflow Status Banners */}
      {isPublished ? (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            <div>
              <span className="font-bold text-emerald-950 text-sm">Hasil Resmi Telah Diterbitkan</span>
              <p className="text-emerald-700 text-[11px] mt-0.5">
                Hasil ujian telah disahkan dan tersimpan. Rapor siswa kini dapat dibuat dan dicetak.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={handleNavigateToReportCards}
            className="whitespace-nowrap flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5" />
            Buka Rapor Siswa
          </Button>
        </div>
      ) : results.length > 0 ? (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-blue-600 flex-shrink-0" />
            <div>
              <span className="font-bold text-blue-950 text-sm">Leger Hasil Ujian (Draf)</span>
              <p className="text-blue-700 text-[11px] mt-0.5">
                {canPublish ? 'Periksa kelengkapan nilai sebelum menerbitkan hasil.' : 'Anda dapat meninjau dan mencetak draf. Penerbitan memerlukan izin khusus.'}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Pending Marks Warning */}
      {(pendingMarks > 0 || pending > 0) && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span><strong>Nilai belum lengkap.</strong> {pendingMarks} nilai belum diisi. {isPublished
              ? 'Hasil resmi tetap menggunakan data saat penerbitan. Lengkapi nilai terkini sebelum menerbitkan ulang.'
              : `${pending} peserta belum lengkap tidak masuk statistik kelulusan. Lengkapi nilai dan periksa mata pelajaran sebelum penerbitan.`}</span>
          </div>
          {hasPermission('exams.marks.read') && <Button
            variant="outline"
            size="sm"
            onClick={handleNavigateToMarksEntry}
            className="h-7 text-xs text-amber-800 border-amber-300 hover:bg-amber-100 whitespace-nowrap"
          >
            Buka Pengisian Nilai
          </Button>}
        </div>
      )}

      {/* Messages */}
      {publishMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-600" />
          <span>{publishMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Publication State Badge */}
      <div className="flex items-center justify-between text-xs px-1">
        <span className="text-slate-500 font-medium">
          Menampilkan {filteredResults.length} dari {results.length} peserta
        </span>
        <div className="flex items-center gap-2">
          <span className="text-slate-400">Status leger:</span>
          <Badge variant={isPublished ? 'emerald' : 'amber'}>
            {isPublished ? 'DITERBITKAN RESMI' : 'DRAF / PRATINJAU'}
          </Badge>
        </div>
      </div>

      {/* Results Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">Menghitung hasil…</div>
        ) : filteredResults.length === 0 ? (
          <div className="py-16 text-center">
            <Award className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-700">Belum Ada Hasil Ujian</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1 mb-4">
              Pilih ujian dan kelas yang nilainya telah diisi untuk menghitung hasil.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 w-12">No. Absen</th>
                  <th className="py-3 px-4 w-28">NIS</th>
                  <th className="py-3 px-4">Nama Siswa</th>
                  <th className="py-3 px-4">Kelas dan Rombel</th>
                  <th className="py-3 px-4 text-center">Total Nilai</th>
                  <th className="py-3 px-4 text-center">Persentase</th>
                  <th className="py-3 px-4 text-center">Predikat</th>
                  <th className="py-3 px-4 text-center">Hasil</th>
                  <th className="py-3 px-4 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredResults.map((r) => {
                  const studentName = r.student
                    ? `${r.student.first_name} ${r.student.last_name || ''}`.trim()
                    : 'Student';

                  return (
                    <tr key={r.student_user_id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        {r.roll_number || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {r.admission_number || '—'}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {studentName}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">
                        <span className="block text-xs font-normal">
                          {r.class ? `${r.class.display_name || r.class.name} — ` : ''}
                          {r.section ? `Rombel ${r.section.name}` : '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-slate-900">
                        {r.result_status === 'WITHHELD' ? '—' : `${r.total_obtained_marks} / ${r.total_maximum_marks}`}
                      </td>
                      <td className="py-3 px-4 text-center font-black text-slate-900">
                        {r.result_status === 'WITHHELD' ? '—' : `${r.percentage}%`}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`px-2 py-0.5 rounded font-black text-[11px] ${
                            r.grade === 'A+' || r.grade === 'A'
                              ? 'bg-emerald-100 text-emerald-800'
                              : r.grade === 'B+' || r.grade === 'B'
                              ? 'bg-blue-100 text-blue-800'
                              : r.grade === 'F' || r.grade === 'ABS'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          {r.grade || '—'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge
                          variant={
                            r.result_status === 'PASS'
                              ? 'emerald'
                              : r.result_status === 'ABSENT'
                              ? 'amber'
                              : 'rose'
                          }
                        >
                          {resultLabel(r.result_status)}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setDetailResult(r);
                            setIsDetailModalOpen(true);
                          }}
                          className="h-7 text-xs flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5 text-slate-500" />
                          Lihat
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Student Result Breakdown Modal */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title="Rincian Hasil Siswa"
        maxWidth="lg"
      >
        {detailResult && (
          <div className="space-y-4">
            {/* Header info */}
            <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {detailResult.student
                    ? `${detailResult.student.first_name} ${detailResult.student.last_name || ''}`
                    : 'Student'}
                </p>
                <p className="text-xs text-slate-500">
                  NIS: {detailResult.admission_number || '—'} | No. Absen: {detailResult.roll_number || '—'}
                </p>
              </div>

              <div className="text-right">
                <p className="text-sm font-black text-brand-800">
                  {detailResult.result_status === 'WITHHELD' ? '—' : `${detailResult.percentage}% (${detailResult.grade})`}
                </p>
                <Badge
                  variant={
                    detailResult.result_status === 'PASS'
                      ? 'emerald'
                      : detailResult.result_status === 'ABSENT'
                      ? 'amber'
                      : 'rose'
                  }
                >
                  {resultLabel(detailResult.result_status)}
                </Badge>
              </div>
            </div>

            {/* Subject details table */}
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Nama Mata Pelajaran</th>
                    <th className="py-2.5 px-3 text-center">Nilai Maksimal</th>
                    <th className="py-2.5 px-3 text-center">Batas Lulus</th>
                    <th className="py-2.5 px-3 text-center">Nilai</th>
                    <th className="py-2.5 px-3 text-center">Predikat</th>
                    <th className="py-2.5 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(detailResult.details || []).map((d) => (
                    <tr key={d.subject_id} className="hover:bg-slate-50/50">
                      <td className="py-2.5 px-3 font-semibold text-slate-900">
                        {d.subject_name}
                      </td>
                      <td className="py-2.5 px-3 text-center">{d.maximum_marks}</td>
                      <td className="py-2.5 px-3 text-center">{d.passing_marks}</td>
                      <td className="py-2.5 px-3 text-center font-bold text-slate-900">
                        {d.attendance_status === 'ABSENT'
                          ? 'ABS'
                          : d.obtained_marks !== null
                          ? d.obtained_marks
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">{d.grade || '—'}</td>
                      <td className="py-2.5 px-3 text-right">
                        <Badge variant={d.is_pass ? 'emerald' : 'rose'}>
                          {subjectLabel(d)}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="outline" onClick={() => setIsDetailModalOpen(false)}>
                Tutup
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Publish Confirmation Modal */}
      <Modal
        isOpen={isPublishModalOpen && canPublish && !pending && !pendingMarks}
        onClose={() => setIsPublishModalOpen(false)}
        title="Terbitkan Hasil Ujian"
        maxWidth="md"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            Seluruh nilai dan predikat akan disahkan. Rapor resmi kemudian dapat dilihat dan dicetak.
          </p>

          <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-500 font-medium">Ujian:</span>
              <span className="font-bold text-slate-900">{exams.find((e) => e.id === selectedExamId)?.exam_name || 'Ujian terpilih'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 font-medium">Kelas:</span>
              <span className="font-bold text-slate-900">{classes.find((c) => c.id === selectedClassId)?.display_name || 'Class'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 font-medium">Jumlah Peserta:</span>
              <span className="font-bold text-slate-900">{totalStudents} siswa</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 font-medium">Kelulusan:</span>
              <span className="font-bold text-emerald-700">{passRate} ({passedStudents} Lulus / {failedStudents} Gagal)</span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <Button variant="outline" size="sm" onClick={() => setIsPublishModalOpen(false)}>
              Batal
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!publishReady}
              onClick={handleExecutePublish}
              loading={publishing}
              className="flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              Sahkan dan Terbitkan Hasil
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
