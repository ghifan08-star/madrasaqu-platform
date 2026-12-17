// ========================================================================
// ExamReportsModule
// Analytical Reporting, Tabular Result Ledgers & Evaluation Progress
// Real data aggregation from exam results, marks & student academic placements
// ========================================================================

import { printDocument } from '../../utils/printDocument.js';
import { summarizeResults, resultLabel } from './resultPresentation.js';
import React, { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  TrendingUp,
  Award,
  CheckCircle2,
  Clock,
  Search,
  Printer,
  BarChart3,
  BookOpen,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { rankExamResults } from './exam-ranking.js';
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

interface ExamReportsModuleProps {
  tabId?: string;
}

interface SubjectPerformanceItem {
  subject_id: string;
  subject_name: string;
  total_students: number;
  appeared: number;
  absent: number;
  average_score: number;
  highest_score: number;
  lowest_score: number;
  passed_count: number;
  failed_count: number;
  pass_percentage: number;
}

interface MarksEntryStatusItem {
  subject_id: string;
  subject_name: string;
  maximum_marks: number;
  passing_marks: number;
  total_students: number;
  entered_count: number;
  pending_count: number;
  completion_percentage: number;
}

export const ExamReportsModule: React.FC<ExamReportsModuleProps> = () => {
  const { activeBranch } = useAuth();

  // Active Report View
  const [activeTab, setActiveTab] = useState<'ledger' | 'analytics' | 'progress'>('ledger');

  // Filter dropdown data
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [exams, setExams] = useState<ExamMaster[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [classSections, setClassSections] = useState<AcademicClassSection[]>([]);

  // Selected filters
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Report Data States
  const [resultsLedger, setResultsLedger] = useState<ExamResult[]>([]);
  const [subjectPerformance, setSubjectPerformance] = useState<SubjectPerformanceItem[]>([]);
  const [marksProgress, setMarksProgress] = useState<MarksEntryStatusItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  // Load initial dropdowns
  useEffect(() => {
    loadSessions();
  }, [activeBranch]);

  const loadSessions = async () => {
    try {
      const sessList = await api.get<AcademicSession[]>('/academics/sessions');
      setSessions(sessList || []);
      const active = sessList?.find((s) => s.status === 'ACTIVE') || sessList?.[0];
      if (active) {
        setSelectedSessionId(active.id);
      }
    } catch (err) {
      console.error('Failed to load sessions:', err);
    }
  };

  // Load class sections and exams when session changes
  useEffect(() => {
    if (selectedSessionId) {
      loadExams(selectedSessionId);
      loadClassSections(selectedSessionId);
    }
  }, [selectedSessionId]);

  const loadExams = async (sessionId: string) => {
    try {
      const res = await api.get<ExamMaster[]>('/exams', { academicSessionId: sessionId });
      setExams(res || []);
      if (res && res.length > 0) {
        setSelectedExamId(res[0].id);
      } else {
        setSelectedExamId('');
      }
    } catch (err) {
      console.error('Failed to load exams:', err);
    }
  };

  const loadClassSections = async (sessionId: string) => {
    try {
      const csList = await api.get<AcademicClassSection[]>('/academics/class-sections', {
        sessionId,
      });
      setClassSections(csList || []);

      const classMap = new Map<string, ClassItem>();
      (csList || []).forEach((cs) => {
        if (cs.class) {
          classMap.set(cs.class.id, {
            ...cs.class,
            display_name: (cs as any).display_name || (cs.class as any).display_label || cs.class.name,
          });
        }
      });

      const derivedClasses = Array.from(classMap.values());
      setClasses(derivedClasses);
      if (derivedClasses.length > 0) {
        setSelectedClassId(derivedClasses[0].id);
      }
    } catch (err) {
      console.error('Failed to load class sections:', err);
    }
  };

  // Extract unique sections for selected class
  useEffect(() => {
    if (!selectedClassId) {
      setSections([]);
      return;
    }
    const matching = classSections.filter((cs) => cs.class_id === selectedClassId && cs.section);
    const secMap = new Map<string, SectionItem>();
    matching.forEach((cs) => {
      if (cs.section) secMap.set(cs.section.id, cs.section);
    });
    setSections(Array.from(secMap.values()));
  }, [selectedClassId, classSections]);

  const reportRequest = React.useRef(0);
  // Fetch report data whenever filters or active tab changes
  useEffect(() => {
    ++reportRequest.current;
    setResultsLedger([]);
    setSubjectPerformance([]);
    setMarksProgress([]);
    if (selectedExamId && selectedClassId) {
      fetchReportData();
    } else {
      setLoading(false);
    }
  }, [selectedSessionId, selectedExamId, selectedClassId, selectedSectionId, activeTab, activeBranch?.id]);

  const fetchReportData = async () => {
    const id = reportRequest.current;
    setLoading(true);
    try {
      if (activeTab === 'ledger') {
        const queryParams = new URLSearchParams({
          examId: selectedExamId,
          academicSessionId: selectedSessionId,
          classId: selectedClassId,
        });
        if (activeBranch?.id) queryParams.append('locationId', activeBranch.id);
        if (selectedSectionId) queryParams.append('sectionId', selectedSectionId);

        const res = await api.get<{ results: ExamResult[] }>(`/exams/results?${queryParams.toString()}`);
        if (!Array.isArray(res?.results)) throw new Error('Invalid exam results response');
        if (id === reportRequest.current) setResultsLedger(res.results);
      } else if (activeTab === 'analytics') {
        const queryParams = new URLSearchParams({
          examId: selectedExamId,
          classId: selectedClassId,
        });
        if (activeBranch?.id) queryParams.append('locationId', activeBranch.id);
        if (selectedSectionId) queryParams.append('sectionId', selectedSectionId);

        const res = await api.get<SubjectPerformanceItem[]>(
          `/exams/reports/subject-performance?${queryParams.toString()}`
        );
        if (id === reportRequest.current) setSubjectPerformance(res || []);
      } else if (activeTab === 'progress') {
        const queryParams = new URLSearchParams({
          examId: selectedExamId,
          academicSessionId: selectedSessionId,
          classId: selectedClassId,
        });
        if (activeBranch?.id) queryParams.append('locationId', activeBranch.id);
        if (selectedSectionId) queryParams.append('sectionId', selectedSectionId);

        const res = await api.get<MarksEntryStatusItem[]>(
          `/exams/reports/marks-entry-status?${queryParams.toString()}`
        );
        if (id === reportRequest.current) setMarksProgress(res || []);
      }
    } catch (err) {
      console.error('Failed to fetch report data:', err);
    } finally {
      if (id === reportRequest.current) setLoading(false);
    }
  };

  // Filtered Ledger
  const { complete, passed: passedStudents, rate: overallPassRate } = summarizeResults(resultsLedger);
  const filteredLedger = [...rankExamResults(complete), ...resultsLedger
    .filter(result => result.result_status === 'WITHHELD').map(result => ({ result, rank: null }))].filter(({ result: res }) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const sName = ((res.student as any)?.full_name || `${(res.student as any)?.first_name || ''} ${(res.student as any)?.last_name || ''}`).toLowerCase();
    const adm = ((res.student as any)?.admission_number || res.admission_number || '').toLowerCase();
    const roll = String(res.roll_number || '');
    return sName.includes(q) || adm.includes(q) || roll.includes(q);
  });

  // Analytics Metrics
  const totalLedgerStudents = resultsLedger.length;
  const averagePercentage = complete.length
    ? (complete.reduce((sum, r) => sum + Number(r.percentage), 0) / complete.length).toFixed(1) + '%' : '—';

  const handlePrint = () => {
    printDocument('Laporan-Ujian', activeBranch?.location_code, exams.find(e => e.id === selectedExamId)?.exam_code, sessions.find(s => s.id === selectedSessionId)?.name);
  };

  return (
    <div className="exam-analysis p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Laporan dan Analisis Ujian</h1>
              <p className="text-xs text-slate-500">
                Daftar hasil, sebaran capaian mata pelajaran, dan progres pengisian nilai
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={loading} onClick={handlePrint} className="gap-1.5">
            <Printer className="w-4 h-4" />
            Cetak Laporan
          </Button>
        </div>
      </div>

      <p className="hidden print:block">{activeTab === 'ledger' && (resultsLedger[0]?.status === 'PUBLISHED' ? 'Resmi • ' : 'Draf • ')}{exams.find(e => e.id === selectedExamId)?.exam_name} • {sessions.find(s => s.id === selectedSessionId)?.name} • {classes.find(c => c.id === selectedClassId)?.name} • {sections.find(s => s.id === selectedSectionId)?.name}</p>
      {/* Filter Ribbon */}
      <Card className="print:hidden p-4 bg-slate-50/70 border-slate-200 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Sesi Akademik
            </label>
            <select
              value={selectedSessionId}
              onChange={(e) => { setSelectedClassId(''); setSelectedSectionId(''); setSelectedSessionId(e.target.value); }}
              className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 font-medium focus:ring-1 focus:ring-indigo-500"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.status === 'ACTIVE' ? '(Active)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Examination
            </label>
            <select
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 font-medium focus:ring-1 focus:ring-indigo-500"
            >
              {exams.length === 0 ? (
                <option value="">Belum ada ujian</option>
              ) : (
                exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.exam_name} ({ex.exam_code})
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas</label>
            <select
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setSelectedSectionId('');
              }}
              className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 font-medium focus:ring-1 focus:ring-indigo-500"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Rombel (Opsional)
            </label>
            <select
              value={selectedSectionId}
              onChange={(e) => setSelectedSectionId(e.target.value)}
              className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 font-medium focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">Semua Rombel</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  Rombel {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {/* High-Level Overview Metrics */}
      {activeTab === 'ledger' && selectedExamId && selectedClassId && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="p-4 bg-white border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Jumlah Peserta</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{totalLedgerStudents}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
                <Award className="w-5 h-5" />
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-2">Penempatan aktif dihitung</p>
          </Card>

          <Card className="p-4 bg-white border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Rata-rata Kelas</p>
                <p className="text-2xl font-bold text-indigo-600 mt-1">{averagePercentage}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600">
                <TrendingUp className="w-5 h-5" />
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-2">Gabungan seluruh mata pelajaran</p>
          </Card>

          <Card className="p-4 bg-white border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Tingkat Kelulusan</p>
                <p className="text-2xl font-bold text-emerald-600 mt-1">{overallPassRate}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-2">
              {passedStudents} lulus dari {complete.length} peserta dengan hasil lengkap
            </p>
          </Card>

          <Card className="p-4 bg-white border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500">Mata Pelajaran</p>
                <p className="text-2xl font-bold text-amber-600 mt-1">
                  {resultsLedger[0]?.details?.length || '—'}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
                <BookOpen className="w-5 h-5" />
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mt-2">Dalam struktur ujian saat ini</p>
          </Card>
        </div>
      )}

      {/* Tab Switcher */}
      <div className="border-b border-slate-200 flex items-center justify-between">
        <div className="flex gap-4">
          <button
            onClick={() => setActiveTab('ledger')}
            className={`pb-3 text-xs font-bold transition-all relative flex items-center gap-1.5 ${
              activeTab === 'ledger'
                ? 'text-indigo-600 border-b-2 border-indigo-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Daftar Hasil Kelas
          </button>
          <button
            onClick={() => setActiveTab('analytics')}
            className={`pb-3 text-xs font-bold transition-all relative flex items-center gap-1.5 ${
              activeTab === 'analytics'
                ? 'text-indigo-600 border-b-2 border-indigo-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Analisis Capaian Mata Pelajaran
          </button>
          <button
            onClick={() => setActiveTab('progress')}
            className={`pb-3 text-xs font-bold transition-all relative flex items-center gap-1.5 ${
              activeTab === 'progress'
                ? 'text-indigo-600 border-b-2 border-indigo-600'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Clock className="w-4 h-4" />
            Progres Pengisian Nilai
          </button>
        </div>

        {activeTab === 'ledger' && (
          <div className="relative pb-2">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari siswa atau nomor absen..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="text-xs pl-8 pr-3 py-1 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>
        )}
      </div>

      {/* Tab 1: Class Result Ledger */}
      {activeTab === 'ledger' && (
        <Card className="overflow-hidden border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">No. Absen</th>
                  <th className="py-3 px-4">Nama Siswa</th>
                  <th className="py-3 px-4">NIS</th>
                  <th className="py-3 px-4">Nilai Maksimum</th>
                  <th className="py-3 px-4">Total Nilai Diperoleh</th>
                  <th className="py-3 px-4">Persentase</th>
                  <th className="py-3 px-4">Predikat</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-center">Peringkat Kelas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      Memuat daftar hasil kelas...
                    </td>
                  </tr>
                ) : filteredLedger.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      Belum ada hasil yang sesuai. Periksa pilihan ujian, kelas, dan pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredLedger.map(({ result: res, rank }) => {
                    const studentName = (res.student as any)?.full_name || `${(res.student as any)?.first_name || ''} ${(res.student as any)?.last_name || ''}`;
                    const admNo = (res.student as any)?.admission_number || res.admission_number || '—';
                    const rollNo = res.roll_number || '—';

                    return (
                      <tr key={res.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-3 px-4 font-mono font-medium text-slate-700">
                          {rollNo}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {studentName}
                        </td>
                        <td className="py-3 px-4 text-slate-500 font-mono">
                          {admNo}
                        </td>
                        <td className="py-3 px-4 font-semibold text-slate-700">
                          {res.total_maximum_marks}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">
                          {rank ? res.total_obtained_marks : '—'}
                        </td>
                        <td className="py-3 px-4 font-bold text-indigo-600">
                          {rank ? `${res.percentage}%` : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant="indigo" size="sm">
                            {res.grade || '—'}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant={res.result_status === 'PASS' ? 'success' : 'danger'}
                            size="sm"
                          >
                            {resultLabel(res.result_status)}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-slate-800">
                          {rank ? `#${rank}` : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Tab 2: Subject Performance Analytics */}
      {activeTab === 'analytics' && (
        <Card className="overflow-hidden border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Mata Pelajaran</th>
                  <th className="py-3 px-4">Tercatat</th>
                  <th className="py-3 px-4">Dinilai</th>
                  <th className="py-3 px-4">Tidak Hadir</th>
                  <th className="py-3 px-4">Nilai Rata-rata</th>
                  <th className="py-3 px-4">Nilai Tertinggi</th>
                  <th className="py-3 px-4">Nilai Terendah</th>
                  <th className="py-3 px-4">Lulus / Tidak Lulus</th>
                  <th className="py-3 px-4">Tingkat Kelulusan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      Memuat analisis capaian mata pelajaran...
                    </td>
                  </tr>
                ) : subjectPerformance.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      Belum ada nilai mata pelajaran yang dicatat untuk ujian ini.
                    </td>
                  </tr>
                ) : (
                  subjectPerformance.map((sp) => (
                    <tr key={sp.subject_id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">{sp.subject_name}</td>
                      <td className="py-3 px-4 font-semibold text-slate-700">
                        {sp.total_students}
                      </td>
                      <td className="py-3 px-4 text-emerald-600 font-semibold">{sp.appeared}</td>
                      <td className="py-3 px-4 text-rose-500 font-semibold">{sp.absent}</td>
                      <td className="py-3 px-4 font-bold text-indigo-600">{sp.average_score}</td>
                      <td className="py-3 px-4 font-bold text-emerald-700">{sp.highest_score}</td>
                      <td className="py-3 px-4 font-bold text-rose-600">{sp.lowest_score}</td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-emerald-600">{sp.passed_count}</span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="font-semibold text-rose-500">{sp.failed_count}</span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${
                                sp.pass_percentage >= 75
                                  ? 'bg-emerald-500'
                                  : sp.pass_percentage >= 50
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                              }`}
                              style={{ width: `${sp.pass_percentage}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-700">{sp.pass_percentage}%</span>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Tab 3: Progres Pengisian Nilai */}
      {activeTab === 'progress' && (
        <Card className="overflow-hidden border-slate-200">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-600 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Mata Pelajaran</th>
                  <th className="py-3 px-4">Nilai Maksimal</th>
                  <th className="py-3 px-4">Batas Lulus</th>
                  <th className="py-3 px-4">Jumlah Siswa</th>
                  <th className="py-3 px-4">Nilai Terisi</th>
                  <th className="py-3 px-4">Menunggu</th>
                  <th className="py-3 px-4">Progres</th>
                  <th className="py-3 px-4">Status Penilaian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      Memuat progres pengisian nilai...
                    </td>
                  </tr>
                ) : marksProgress.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      Belum ada mata pelajaran pada struktur ujian kelas ini.
                    </td>
                  </tr>
                ) : (
                  marksProgress.map((mp) => (
                    <tr key={mp.subject_id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900">{mp.subject_name}</td>
                      <td className="py-3 px-4 text-slate-700 font-semibold">{mp.maximum_marks}</td>
                      <td className="py-3 px-4 text-slate-700">{mp.passing_marks}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {mp.total_students}
                      </td>
                      <td className="py-3 px-4 font-bold text-emerald-600">{mp.entered_count}</td>
                      <td className="py-3 px-4 font-bold text-rose-500">{mp.pending_count}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${
                                mp.completion_percentage === 100
                                  ? 'bg-emerald-500'
                                  : mp.completion_percentage > 0
                                  ? 'bg-amber-500'
                                  : 'bg-slate-300'
                              }`}
                              style={{ width: `${mp.completion_percentage}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-700">
                            {mp.completion_percentage}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          variant={
                            mp.completion_percentage === 100
                              ? 'success'
                              : mp.entered_count > 0
                              ? 'warning'
                              : 'slate'
                          }
                          size="sm"
                        >
                          {mp.completion_percentage === 100 ? 'Lengkap' : mp.entered_count ? 'Sebagian' : 'Belum diisi'}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};
