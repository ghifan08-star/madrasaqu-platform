import { formatIndonesianDate } from '../../utils/date.js';
import React, { useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  TrendingUp,
  Users,
  AlertCircle,
  Layers,
  ChevronRight,
  RefreshCw,
  Edit3,
  Send,
  Printer,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { api } from '../../api/client.js';
import {
  AcademicSession,
  ExamMaster,
  ExamDashboardStats,
} from '../../types/index.js';
import { Card } from '../../components/common/Card.js';
import { Badge } from '../../components/common/Badge.js';
import { Button } from '../../components/common/Button.js';

interface ExamDashboardModuleProps {
  tabId?: string;
  onNavigate?: (moduleKey: string) => void;
}

export const ExamDashboardModule: React.FC<ExamDashboardModuleProps> = ({ onNavigate }) => {
  const { activeBranch } = useAuth();
  const { openTab } = useWorkspace();
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [stats, setStats] = useState<ExamDashboardStats | null>(null);
  const [recentExams, setRecentExams] = useState<ExamMaster[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const navigateTo = (moduleKey: string, title: string, icon: string, params?: Record<string, string>) => {
    if (onNavigate) {
      onNavigate(moduleKey);
    } else {
      openTab(moduleKey, title, icon, params);
    }
  };

  // Load Sessions
  useEffect(() => {
    const loadSessions = async () => {
      try {
        const sessRes = await api.get<AcademicSession[]>('/academics/sessions');
        setSessions(sessRes || []);
        const active = sessRes?.find((s) => s.status === 'ACTIVE') || sessRes?.[0];
        if (active) setSelectedSessionId(active.id);
      } catch (err) {
        console.error('[ExamDashboard] Error loading sessions:', err);
      }
    };
    loadSessions();
  }, []);

  // Load Dashboard Stats & Recent Exams
  const loadDashboardData = async () => {
    if (!selectedSessionId) return;
    try {
      setLoading(true);
      const [statsRes, examsRes] = await Promise.all([
        api.get<ExamDashboardStats>('/exams/analytics/dashboard', {
          academicSessionId: selectedSessionId,
          locationId: activeBranch?.id || undefined,
        }),
        api.get<ExamMaster[]>('/exams', {
          academicSessionId: selectedSessionId,
        }),
      ]);

      setStats(statsRes);
      setRecentExams(examsRes || []);
    } catch (err) {
      console.error('[ExamDashboard] Error loading dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [selectedSessionId, activeBranch?.id]);

  const workflowSteps = [
    {
      step: 1,
      title: 'Master Ujian',
      desc: 'Penetapan kode ujian, tanggal & tahun ajaran',
      moduleKey: 'exam-master',
      icon: 'Calendar',
      iconComponent: Calendar,
      color: 'indigo',
    },
    {
      step: 2,
      title: 'Struktur Penilaian',
      desc: 'Konfigurasi kelas, mapel, bobot & KKM kelulusan',
      moduleKey: 'exam-structure',
      icon: 'Layers',
      iconComponent: Layers,
      color: 'purple',
    },
    {
      step: 3,
      title: 'Jadwal & Ruang',
      desc: 'Publikasi jadwal hari/jam ujian dan denah ruang',
      moduleKey: 'exam-schedule',
      icon: 'Clock',
      iconComponent: Clock,
      color: 'blue',
    },
    {
      step: 4,
      title: 'Input Nilai',
      desc: 'Entri nilai ujian, presensi & predikat siswa',
      moduleKey: 'marks-entry',
      icon: 'Edit3',
      iconComponent: Edit3,
      color: 'amber',
    },
    {
      step: 5,
      title: 'Rekapitulasi Nilai',
      desc: 'Review persentase kumulatif, nilai rata-rata & ranking',
      moduleKey: 'exam-results',
      icon: 'Award',
      iconComponent: Award,
      color: 'brand',
    },
    {
      step: 6,
      title: 'Publikasi Resmi',
      desc: 'Sahkan & kunci nilai resmi dalam database',
      moduleKey: 'exam-results',
      icon: 'Send',
      iconComponent: Send,
      color: 'emerald',
    },
    {
      step: 7,
      title: 'Buku Rapor',
      desc: 'Cetak & bagikan buku rapor siswa tersertifikasi',
      moduleKey: 'report-cards',
      icon: 'Printer',
      iconComponent: Printer,
      color: 'slate',
    },
  ];

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-slate-200 shadow-2xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2.5">
            <Award className="w-6 h-6 text-brand-600" />
            Pusat Ujian, Asesmen & Rapor Siswa
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Siklus komprehensif ujian: pendataan, jadwal ujian, input nilai, kalkulasi nilai akhir, publikasi dan buku rapor siswa.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span className="font-semibold">Tahun Ajaran:</span>
            <select
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="bg-transparent font-medium text-slate-900 focus:outline-hidden"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} {s.status === 'ACTIVE' ? '(Aktif Berjalan)' : ''}
                </option>
              ))}
            </select>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={loadDashboardData}
            loading={loading}
            className="flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Segarkan
          </Button>
        </div>
      </div>

      {/* 7-Step Workflow Guide Banner */}
      <Card className="p-5 border-brand-200 bg-gradient-to-r from-brand-50/50 via-white to-slate-50/50">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-brand-600" />
              Alur & Tahapan Pelaksanaan Ujian
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Ikuti 7 langkah alur terpadu untuk menyusun, melaksanakan, dan menerbitkan buku rapor madrasah.
            </p>
          </div>
          <Badge variant="primary">7 Langkah Penerbitan</Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {workflowSteps.map((ws) => {
            const IconComp = ws.iconComponent;
            return (
              <button
                key={ws.step}
                onClick={() => navigateTo(ws.moduleKey, ws.title, ws.icon)}
                className="flex flex-col p-3 rounded-lg border border-slate-200/80 bg-white hover:border-brand-400 hover:shadow-xs transition-all text-left group cursor-pointer"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="w-5 h-5 rounded-full bg-brand-100 text-brand-800 font-bold text-[10px] flex items-center justify-center">
                    {ws.step}
                  </span>
                  <IconComp className="w-4 h-4 text-slate-400 group-hover:text-brand-600 transition-colors" />
                </div>
                <p className="text-xs font-bold text-slate-900 group-hover:text-brand-700 transition-colors">
                  {ws.title}
                </p>
                <p className="text-[10px] text-slate-400 mt-1 leading-tight line-clamp-2">
                  {ws.desc}
                </p>
              </button>
            );
          })}
        </div>
      </Card>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Exams */}
        <Card className="p-4 border-l-4 border-l-indigo-500">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Ujian</span>
            <FileText className="w-4 h-4 text-indigo-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">
            {stats ? stats.total_exams : '—'}
          </p>
          <div className="flex items-center gap-2 mt-2 text-[11px] text-slate-500">
            <span className="text-indigo-600 font-semibold">{stats?.scheduled_exams || 0} Terjadwal</span>
            <span>•</span>
            <span className="text-amber-600 font-semibold">{stats?.ongoing_exams || 0} Berlangsung</span>
          </div>
        </Card>

        {/* Completed Exams */}
        <Card className="p-4 border-l-4 border-l-emerald-500">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Ujian Selesai</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">
            {stats ? stats.completed_exams : '—'}
          </p>
          <p className="text-[11px] text-emerald-600 font-medium mt-2">
            Siap untuk finalisasi nilai
          </p>
        </Card>

        {/* Results Published */}
        <Card className="p-4 border-l-4 border-l-brand-500">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Published Results</span>
            <Award className="w-4 h-4 text-brand-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">
            {stats ? stats.results_published : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-2">
            Rapor resmi tersedia
          </p>
        </Card>

        {/* Performance Average */}
        <Card className="p-4 border-l-4 border-l-amber-500">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Average Score</span>
            <TrendingUp className="w-4 h-4 text-amber-500" />
          </div>
          <p className="text-2xl font-black text-slate-900 mt-2">
            {stats && stats.average_percentage ? `${stats.average_percentage}%` : 'N/A'}
          </p>
          <p className="text-[11px] text-slate-500 mt-2">
            Rekap asesmen seluruh sekolah
          </p>
        </Card>
      </div>

      {/* Active & Upcoming Examinations */}
      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Calendar className="w-4 h-4 text-brand-600" />
            Ujian Aktif dan Mendatang
          </h2>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigateTo('exam-master', 'Exam Master', 'Calendar')}
            className="flex items-center gap-1.5 text-xs"
          >
            Kelola Ujian
            <ChevronRight className="w-3.5 h-3.5" />
          </Button>
        </div>

        {recentExams.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs text-slate-500">Belum ada ujian pada tahun ajaran ini.</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Buka <span className="font-semibold text-indigo-600">Data Induk Ujian</span> untuk membuat ujian baru.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Nama Ujian</th>
                  <th className="py-2.5 px-3">Kode</th>
                  <th className="py-2.5 px-3">Jenis</th>
                  <th className="py-2.5 px-3">Rentang Tanggal</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentExams.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50/50">
                    <td className="py-3 px-3 font-semibold text-slate-900">{ex.exam_name}</td>
                    <td className="py-3 px-3 font-mono text-slate-600">{ex.exam_code}</td>
                    <td className="py-3 px-3 text-slate-600">{ex.exam_type}</td>
                    <td className="py-3 px-3 text-slate-500">
                      {formatIndonesianDate(ex.start_date)} — {formatIndonesianDate(ex.end_date)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <Badge
                        variant={
                          ex.status === 'PUBLISHED'
                            ? 'emerald'
                            : ex.status === 'COMPLETED'
                            ? 'purple'
                            : ex.status === 'ONGOING'
                            ? 'amber'
                            : ex.status === 'SCHEDULED'
                            ? 'indigo'
                            : ex.status === 'CANCELLED'
                            ? 'rose'
                            : 'slate'
                        }
                      >
                        {ex.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigateTo('marks-entry', 'Marks Entry', 'Edit3')}
                          className="h-7 text-[11px] text-slate-600 hover:text-slate-900"
                        >
                          Marks
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => navigateTo('exam-results', 'Results Ledger', 'Award')}
                          className="h-7 text-[11px] text-brand-700 hover:text-brand-900"
                        >
                          Ledger
                        </Button>
                        {ex.status === 'PUBLISHED' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => navigateTo('report-cards', 'Report Cards', 'FileText', {
                              sessionId: selectedSessionId,
                              examId: ex.id,
                            })}
                            className="h-7 text-[11px] text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100"
                          >
                            Rapor
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};
