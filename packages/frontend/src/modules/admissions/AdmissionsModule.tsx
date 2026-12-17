import { formatIndonesianDate } from '../../utils/date.js';
// ========================================================================
// Admissions & Enquiry CRM Module
// Full pipeline: Lead capture, follow-up tracking, applications,
// document verification via Supabase Storage, and conversion to Universal Student
// ========================================================================

import React, { useState, useEffect, useMemo } from 'react';
import {
  UserPlus,
  Users,
  Search,
  Filter,
  Plus,
  Calendar,
  Phone,
  Mail,
  MapPin,
  Clock,
  CheckCircle2,
  AlertCircle,
  FileText,
  Upload,
  ArrowRight,
  TrendingUp,
  GraduationCap,
  Sparkles,
  ExternalLink,
  RefreshCw,
  Eye,
  Check,
  X,
  MessageSquare,
} from 'lucide-react';
import { api } from '../../api/client.js';
import { useAuth } from '../../context/AuthContext.js';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { Card } from '../../components/common/Card.js';
import { Button } from '../../components/common/Button.js';
import { Badge } from '../../components/common/Badge.js';
import { Modal } from '../../components/common/Modal.js';
import { Input } from '../../components/common/Input.js';
import {
  AdmissionSource,
  AdmissionEnquiry,
  AdmissionFollowup,
  AdmissionApplication,
  ClassItem,
  SectionItem,
  AcademicSession,
} from '../../types/index.js';

interface AdmissionsModuleProps {
  tabId?: string;
}

export const AdmissionsModule: React.FC<AdmissionsModuleProps> = () => {
  const { userContext, isDemoMode } = useAuth();
  const { openTab } = useWorkspace();

  // Active Tab
  const [activeTab, setActiveTab] = useState<
    'pipeline' | 'followups' | 'applications' | 'sources' | 'public_tester'
  >('pipeline');

  // Loading & Error States
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Master Data
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [sources, setSources] = useState<AdmissionSource[]>([]);

  // Pipeline Data
  const [metrics, setMetrics] = useState<any>({
    total_enquiries: 0,
    new_enquiries: 0,
    scheduled_followups: 0,
    total_applications: 0,
    admitted_count: 0,
    conversion_rate_percentage: 0,
  });
  const [enquiries, setEnquiries] = useState<AdmissionEnquiry[]>([]);
  const [applications, setApplications] = useState<AdmissionApplication[]>([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');

  // Modals
  const [showEnquiryModal, setShowEnquiryModal] = useState(false);
  const [showFollowupModal, setShowFollowupModal] = useState(false);
  const [selectedEnquiry, setSelectedEnquiry] = useState<AdmissionEnquiry | null>(null);
  const [enquiryFollowups, setEnquiryFollowups] = useState<AdmissionFollowup[]>([]);

  const [showApplicationModal, setShowApplicationModal] = useState(false);
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [selectedApplication, setSelectedApplication] = useState<AdmissionApplication | null>(null);

  // Form states
  const [enquiryForm, setEnquiryForm] = useState({
    student_first_name: '',
    student_last_name: '',
    parent_name: '',
    primary_phone: '',
    email: '',
    source_type: 'WALK_IN',
    source_id: '',
    seeking_class_id: '',
    notes: '',
  });

  const [followupForm, setFollowupForm] = useState({
    contacted_via: 'PHONE' as 'PHONE' | 'EMAIL' | 'IN_PERSON' | 'SMS' | 'WHATSAPP',
    followup_date: new Date().toISOString().split('T')[0],
    next_followup_date: '',
    response_notes: '',
    updateEnquiryStatus: '',
  });

  const [applicationForm, setApplicationForm] = useState({
    enquiry_id: '',
    student_first_name: '',
    student_middle_name: '',
    student_last_name: '',
    date_of_birth: '2015-05-15',
    gender: 'MALE',
    blood_group: 'O+',
    nationality: 'Indonesia',
    religion: '',
    category: 'GENERAL',
    class_id: '',
    section_id: '',
    academic_session_id: '',
    primary_contact_name: '',
    primary_contact_phone: '',
    primary_contact_email: '',
    primary_contact_relation: 'FATHER' as 'FATHER' | 'MOTHER' | 'GUARDIAN',
    address: '',
    documents: [] as Array<{
      file_url: string;
      storage_path: string;
      file_name: string;
      file_size?: number;
      mime_type?: string;
    }>,
  });

  const [convertForm, setConvertForm] = useState({
    admission_number: '',
    roll_number: '',
    section_id: '',
    create_login_access: true,
    login_password: '',
  });

  // Public lead generator tester state
  const [publicTesterForm, setPublicTesterForm] = useState({
    student_first_name: 'Siti',
    student_last_name: 'Nur Aisyah',
    parent_name: 'Abdul Rahman',
    primary_phone: '081234567890',
    email: 'abdul.rahman@example.com',
    notes: 'Berminat mendaftar kelas VII pada tahun ajaran mendatang.',
  });
  const [publicSubmitResult, setPublicSubmitResult] = useState<any>(null);

  // Load Initial Data
  const loadMasterData = async () => {
    try {
      const [classRes, sessRes, srcRes]: any[] = await Promise.all([
        api.get('/academics/classes').catch(() => []),
        api.get('/academics/sessions').catch(() => []),
        api.get('/admissions/sources').catch(() => []),
      ]);
      setClasses(Array.isArray(classRes) ? classRes : (classRes?.data || []));
      setSessions(Array.isArray(sessRes) ? sessRes : (sessRes?.data || []));
      setSources(Array.isArray(srcRes) ? srcRes : (srcRes?.data || []));
    } catch (err: any) {
      console.error('Failed to load master data:', err);
    }
  };

  const loadPipelineData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [metricsRes, enquiriesRes, appsRes]: any[] = await Promise.all([
        api.get('/admissions/dashboard-metrics').catch(() => null),
        api.get('/admissions/enquiries').catch(() => []),
        api.get('/admissions/applications').catch(() => []),
      ]);

      const resolvedMetrics = metricsRes?.data !== undefined ? metricsRes.data : metricsRes;
      if (resolvedMetrics) setMetrics(resolvedMetrics);
      setEnquiries(Array.isArray(enquiriesRes) ? enquiriesRes : (enquiriesRes?.data || []));
      setApplications(Array.isArray(appsRes) ? appsRes : (appsRes?.data || []));
    } catch (err: any) {
      setError(err?.message || 'Failed to load admissions pipeline data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMasterData();
    loadPipelineData();
  }, []);

  // Fetch sections when class changes in application form
  useEffect(() => {
    if (applicationForm.class_id) {
      const sid = applicationForm.academic_session_id || sessions.find(s => s.is_current)?.id || sessions[0]?.id;
      const endpoint = sid
        ? `/academics/class-sections?sessionId=${sid}&classId=${applicationForm.class_id}`
        : `/academics/sections`;
      api
        .get(endpoint)
        .then((res: any) => {
          const list = Array.isArray(res) ? res : (res?.data || []);
          const mapped = sid
            ? list.map((o: any) => o.section || { id: o.section_id || o.id, name: o.section_name || 'Section' })
            : list;
          setSections(mapped);
        })
        .catch(() => setSections([]));
    } else {
      setSections([]);
    }
  }, [applicationForm.class_id, applicationForm.academic_session_id]);

  // Handle Enquiry Submission
  const handleCreateEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      await api.post('/admissions/enquiries', enquiryForm);
      setShowEnquiryModal(false);
      setActionSuccess('Enquiry recorded successfully!');
      setTimeout(() => setActionSuccess(null), 4000);
      setEnquiryForm({
        student_first_name: '',
        student_last_name: '',
        parent_name: '',
        primary_phone: '',
        email: '',
        source_type: 'WALK_IN',
        source_id: '',
        seeking_class_id: '',
        notes: '',
      });
      loadPipelineData();
    } catch (err: any) {
      setError(err.message || 'Failed to record enquiry');
    } finally {
      setLoading(false);
    }
  };

  // Open Follow-up Modal for specific enquiry
  const handleOpenFollowup = async (enquiry: AdmissionEnquiry) => {
    setSelectedEnquiry(enquiry);
    setFollowupForm({
      contacted_via: 'PHONE',
      followup_date: new Date().toISOString().split('T')[0],
      next_followup_date: '',
      response_notes: '',
      updateEnquiryStatus: enquiry.status === 'NEW' ? 'CONTACTED' : enquiry.status,
    });
    try {
      const res: any = await api.get(`/admissions/enquiries/${enquiry.id}/followups`);
      setEnquiryFollowups(Array.isArray(res) ? res : (res?.data || []));
    } catch {
      setEnquiryFollowups([]);
    }
    setShowFollowupModal(true);
  };

  const handleSaveFollowup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiry) return;
    try {
      setLoading(true);
      await api.post(`/admissions/enquiries/${selectedEnquiry.id}/followups`, followupForm);
      setShowFollowupModal(false);
      setActionSuccess('Follow-up logged successfully!');
      setTimeout(() => setActionSuccess(null), 4000);
      loadPipelineData();
    } catch (err: any) {
      setError(err.message || 'Failed to record follow-up');
    } finally {
      setLoading(false);
    }
  };

  // Handle Document Upload via Storage API
  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Ukuran berkas melebihi batas maksimal 10 MB.');
      e.target.value = '';
      return;
    }

    try {
      setLoading(true);
      const reader = new FileReader();
      const base64Data = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error('Berkas tidak dapat dibaca'));
        reader.readAsDataURL(file);
      });
      const uploadRes: any = await api.post('/people/upload', {
          fileName: file.name,
          fileType: file.type || 'application/pdf',
          fileSize: file.size,
          base64Data,
          category: 'admissions',
      });

      const uploaded = uploadRes?.data || uploadRes;
      if (uploaded?.file_url) {
          setApplicationForm(prev => ({
            ...prev,
            documents: [
              ...prev.documents,
              {
                file_url: uploaded.file_url,
                storage_path: uploaded.storage_path,
                file_name: uploaded.file_name,
                file_size: uploaded.file_size,
                mime_type: uploaded.mime_type,
              },
            ],
          }));
      } else throw new Error('Berkas belum tersimpan');
    } catch (err: any) {
      setError(err.status === 413 ? 'Ukuran unggahan melebihi batas server.' : err.message || 'Gagal mengunggah dokumen');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDocument = async (appId: string, doc: { storage_path?: string; file_url?: string; file_name: string }) => {
    try {
      setError(null);
      if (doc.storage_path) {
        const res: any = await api.post(`/admissions/applications/${appId}/documents/signed-url`, {
          storage_path: doc.storage_path,
        });
        const signedUrl = res?.signed_url || res?.data?.signed_url;
        if (signedUrl) {
          window.open(signedUrl, '_blank', 'noopener,noreferrer');
          return;
        }
      }
      if (doc.file_url) {
        window.open(doc.file_url, '_blank', 'noopener,noreferrer');
        return;
      }
      setError(`Tautan dokumen "${doc.file_name}" tidak tersedia.`);
    } catch (err: any) {
      setError(err?.status === 403 ? 'Anda tidak memiliki izin membuka dokumen ini.' : err?.message || `Gagal membuka dokumen "${doc.file_name}".`);
    }
  };

  // Pre-fill Application from Enquiry
  const handleConvertEnquiryToApplication = (enquiry: AdmissionEnquiry) => {
    setApplicationForm({
      enquiry_id: enquiry.id,
      student_first_name: enquiry.student_first_name,
      student_middle_name: '',
      student_last_name: enquiry.student_last_name || '',
      date_of_birth: '2015-05-15',
      gender: 'MALE',
      blood_group: 'O+',
      nationality: 'Indonesia',
      religion: '',
      category: 'GENERAL',
      class_id: enquiry.seeking_class_id || (classes[0]?.id || ''),
      section_id: '',
      academic_session_id: enquiry.academic_session_id || (sessions[0]?.id || ''),
      primary_contact_name: enquiry.parent_name,
      primary_contact_phone: enquiry.primary_phone,
      primary_contact_email: enquiry.email || '',
      primary_contact_relation: 'FATHER',
      address: '',
      documents: [],
    });
    setShowApplicationModal(true);
  };

  const handleCreateApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      await api.post('/admissions/applications', applicationForm);
      setShowApplicationModal(false);
      setActionSuccess('Formal admission application submitted successfully!');
      setTimeout(() => setActionSuccess(null), 4000);
      loadPipelineData();
    } catch (err: any) {
      setError(err.message || 'Failed to create application');
    } finally {
      setLoading(false);
    }
  };

  // Convert Application to Student
  const handleOpenConvertModal = (app: AdmissionApplication) => {
    setSelectedApplication(app);
    const year = new Date().getFullYear();
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    setConvertForm({
      admission_number: `ADM-${year}-${randomSuffix}`,
      roll_number: '',
      section_id: app.section_id || '',
      create_login_access: true,
      login_password: '',
    });
    // Load sections for this class
    const sid = app.academic_session_id || sessions.find(s => s.is_current)?.id || sessions[0]?.id;
    api
      .get(sid ? `/academics/class-sections?sessionId=${sid}&classId=${app.class_id}` : '/academics/sections')
      .then((res: any) => {
        const list = Array.isArray(res) ? res : (res?.data || []);
        setSections(sid ? list.map((o: any) => o.section || { id: o.section_id || o.id, name: o.section_name || 'Section' }) : list);
      })
      .catch(() => setSections([]));
    setShowConvertModal(true);
  };

  const handleExecuteConversion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApplication) return;
    if (convertForm.create_login_access && !isDemoMode && convertForm.login_password.length < 12) {
      setError('Masukkan kata sandi siswa minimal 12 karakter untuk membuat akses login.');
      return;
    }
    try {
      setLoading(true);
      const res: any = await api.post(
        `/admissions/applications/${selectedApplication.id}/convert`,
        convertForm
      );
      setShowConvertModal(false);
      setConvertForm(p => ({ ...p, login_password: '' }));
      setActionSuccess(
        `Student enrolled successfully! Admission No: ${(res?.data || res)?.admission_number}`
      );
      setTimeout(() => setActionSuccess(null), 6000);
      loadPipelineData();
    } catch (err: any) {
      setError(err.message || 'Failed to convert application to student');
    } finally {
      setLoading(false);
    }
  };

  // Test Public Website Enquiry API
  const handleTestPublicSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      setPublicSubmitResult(null);
      const schoolId = userContext?.school_id;
      const res: any = await api.post('/admissions/public/enquiry', {
        ...publicTesterForm,
        school_id: schoolId,
      });
      setPublicSubmitResult(res?.data || res);
      setActionSuccess('Public website enquiry received and logged into CRM!');
      setTimeout(() => setActionSuccess(null), 4000);
      loadPipelineData();
    } catch (err: any) {
      setError(err.message || 'Public submission failed');
    } finally {
      setLoading(false);
    }
  };

  // Filtered Enquiries
  const filteredEnquiries = useMemo(() => {
    return enquiries.filter(item => {
      const matchSearch =
        !searchQuery ||
        item.student_first_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.student_last_name &&
          item.student_last_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
        item.parent_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.primary_phone.includes(searchQuery);

      const matchStatus = !statusFilter || item.status === statusFilter;
      const matchClass = !classFilter || item.seeking_class_id === classFilter;
      return matchSearch && matchStatus && matchClass;
    });
  }, [enquiries, searchQuery, statusFilter, classFilter]);

  // Status Badge Helper
  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'NEW':
        return <Badge variant="indigo">Calon Siswa Baru</Badge>;
      case 'CONTACTED':
        return <Badge variant="primary">Contacted</Badge>;
      case 'CAMPUS_VISIT_SCHEDULED':
        return <Badge variant="amber">Visit Scheduled</Badge>;
      case 'APPLICATION_SUBMITTED':
        return <Badge variant="purple">App Submitted</Badge>;
      case 'ADMITTED':
        return <Badge variant="success">Admitted</Badge>;
      case 'CLOSED_LOST':
        return <Badge variant="slate">Closed / Lost</Badge>;
      case 'SUBMITTED':
        return <Badge variant="indigo">Submitted</Badge>;
      case 'UNDER_REVIEW':
        return <Badge variant="warning">Under Review</Badge>;
      case 'APPROVED':
        return <Badge variant="emerald">Disetujui untuk Diterima</Badge>;
      case 'REJECTED':
        return <Badge variant="danger">Rejected</Badge>;
      default:
        return <Badge variant="default">{status}</Badge>;
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Module Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-50 rounded-lg text-blue-600">
              <UserPlus className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                PPDB & Calon Siswa Baru
              </h1>
              <p className="text-sm text-slate-500">
                Penerimaan Peserta Didik Baru, penanganan calon siswa, formulir, dan verifikasi kelulusan.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={loadPipelineData}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setApplicationForm(prev => ({
                ...prev,
                class_id: classes[0]?.id || '',
                academic_session_id: sessions[0]?.id || '',
              }));
              setShowApplicationModal(true);
            }}
          >
            <FileText className="w-4 h-4 mr-2" />
            Pendaftaran Langsung
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setShowEnquiryModal(true)}
          >
            <Plus className="w-4 h-4 mr-2" />
            Tambah Calon Siswa
          </Button>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-3 text-red-700">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {actionSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-3 text-emerald-700">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
          <p className="text-sm font-medium">{actionSuccess}</p>
        </div>
      )}

      {/* KPI Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="p-4 border-l-4 border-l-blue-600">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Calon Siswa
              </p>
              <h3 className="text-2xl font-bold mt-1 text-slate-900">
                {metrics.total_enquiries}
              </h3>
            </div>
            <Users className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-xs text-blue-600 mt-2 font-medium">
            {metrics.new_enquiries} calon siswa baru belum diproses
          </p>
        </Card>

        <Card className="p-4 border-l-4 border-l-amber-500">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Tindak Lanjut Aktif
              </p>
              <h3 className="text-2xl font-bold mt-1 text-slate-900">
                {metrics.scheduled_followups}
              </h3>
            </div>
            <Clock className="w-5 h-5 text-amber-500" />
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Komunikasi terjadwal
          </p>
        </Card>

        <Card className="p-4 border-l-4 border-l-purple-500">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Formulir Masuk
              </p>
              <h3 className="text-2xl font-bold mt-1 text-slate-900">
                {metrics.total_applications}
              </h3>
            </div>
            <FileText className="w-5 h-5 text-purple-500" />
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Berkas pendaftaran diajukan
          </p>
        </Card>

        <Card className="p-4 border-l-4 border-l-emerald-500">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Siswa Diterima
              </p>
              <h3 className="text-2xl font-bold mt-1 text-slate-900">
                {metrics.admitted_count}
              </h3>
            </div>
            <GraduationCap className="w-5 h-5 text-emerald-500" />
          </div>
          <p className="text-xs text-emerald-600 mt-2 font-medium">
            Terdaftar resmi di madrasah
          </p>
        </Card>

        <Card className="p-4 border-l-4 border-l-indigo-500">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Rasio Konversi
              </p>
              <h3 className="text-2xl font-bold mt-1 text-indigo-600">
                {metrics.conversion_rate_percentage}%
              </h3>
            </div>
            <TrendingUp className="w-5 h-5 text-indigo-500" />
          </div>
          <p className="text-xs text-slate-500 mt-2">
            Persentase calon jadi siswa
          </p>
        </Card>
      </div>

      {/* Tabs Navigation */}
      <div className="border-b border-slate-200/80">
        <nav className="flex space-x-6 sm:space-x-8" aria-label="Tabs">
          <button
            onClick={() => setActiveTab('pipeline')}
            className={`py-3 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-2 transition-colors ${
              activeTab === 'pipeline'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <Users className="w-4 h-4" />
            Alur Calon Siswa
            <span className="ml-1.5 px-2 py-0.5 text-xs rounded-full bg-blue-50 text-blue-700 font-semibold border border-blue-200">
              {enquiries.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('applications')}
            className={`py-3 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-2 transition-colors ${
              activeTab === 'applications'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <FileText className="w-4 h-4" />
            Berkas Formulir PPDB
            <span className="ml-1.5 px-2 py-0.5 text-xs rounded-full bg-blue-50 text-blue-700 font-semibold border border-blue-200">
              {applications.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('sources')}
            className={`py-3 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-2 transition-colors ${
              activeTab === 'sources'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <TrendingUp className="w-4 h-4" />
            Sumber Informasi
          </button>

          <button
            onClick={() => setActiveTab('public_tester')}
            className={`py-3 px-1 border-b-2 font-medium text-xs sm:text-sm flex items-center gap-2 transition-colors ${
              activeTab === 'public_tester'
                ? 'border-blue-600 text-blue-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            Simulator Formulir Web Publik
          </button>
        </nav>
      </div>

      {/* TAB 1: ENQUIRY PIPELINE */}
      {activeTab === 'pipeline' && (
        <div className="space-y-4">
          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Cari berdasarkan nama calon siswa, orang tua, atau nomor telepon..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border rounded-xl bg-white border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 shadow-2xs transition-all"
              />
            </div>

            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="appearance-none px-3.5 py-2 pr-9 border rounded-xl bg-white border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 shadow-2xs transition-all cursor-pointer"
            >
              <option value="">Semua Status</option>
              <option value="NEW">Pendaftar Baru</option>
              <option value="CONTACTED">Sudah Dihubungi</option>
              <option value="CAMPUS_VISIT_SCHEDULED">Jadwal Kunjungan</option>
              <option value="APPLICATION_SUBMITTED">Formulir Masuk</option>
              <option value="ADMITTED">Diterima</option>
              <option value="CLOSED_LOST">Batal / Tidak Lanjut</option>
            </select>

            <select
              value={classFilter}
              onChange={e => setClassFilter(e.target.value)}
              className="appearance-none px-3.5 py-2 pr-9 border rounded-xl bg-white border-slate-200 text-xs font-medium text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 shadow-2xs transition-all cursor-pointer"
            >
              <option value="">Semua Kelas</option>
              {classes.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Enquiries Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-theme-xs">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4 font-semibold text-slate-700">Calon Siswa & Orang Tua</th>
                  <th className="py-3 px-4 font-semibold text-slate-700">Pilihan Kelas</th>
                  <th className="py-3 px-4 font-semibold text-slate-700">Kontak</th>
                  <th className="py-3 px-4 font-semibold text-slate-700">Sumber Info</th>
                  <th className="py-3 px-4 font-semibold text-slate-700">Status</th>
                  <th className="py-3 px-4 font-semibold text-slate-700">Tanggal</th>
                  <th className="py-3 px-4 font-semibold text-slate-700 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredEnquiries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      Tidak ada calon siswa yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredEnquiries.map(enquiry => (
                    <tr key={enquiry.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">
                          {enquiry.student_first_name} {enquiry.student_last_name || ''}
                        </div>
                        <div className="text-xs text-slate-500">
                          Orang Tua: {enquiry.parent_name}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {enquiry.seeking_class?.name || (
                          <span className="text-slate-400 italic">Belum ditentukan</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 text-xs text-slate-600">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {enquiry.primary_phone}
                        </div>
                        {enquiry.email && (
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                            {enquiry.email}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="slate">{enquiry.source_type}</Badge>
                      </td>
                      <td className="py-3 px-4">{getStatusBadge(enquiry.status)}</td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        {formatIndonesianDate(enquiry.created_at)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenFollowup(enquiry)}
                            title="Log Follow-up / View History"
                          >
                            <MessageSquare className="w-3.5 h-3.5 mr-1" />
                            Follow-up
                          </Button>
                          {enquiry.status !== 'APPLICATION_SUBMITTED' && enquiry.status !== 'ADMITTED' && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => handleConvertEnquiryToApplication(enquiry)}
                              title="Start Formal Application"
                            >
                              <ArrowRight className="w-3.5 h-3.5 mr-1" />
                              Apply
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: FORMAL APPLICATIONS */}
      {activeTab === 'applications' && (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-theme-xs">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4 font-semibold text-slate-700">No. Pendaftaran</th>
                  <th className="py-3 px-4 font-semibold text-slate-700">Calon Siswa & Kontak</th>
                  <th className="py-3 px-4 font-semibold text-slate-700">Kelas Tujuan</th>
                  <th className="py-3 px-4 font-semibold text-slate-700">Status</th>
                  <th className="py-3 px-4 font-semibold text-slate-700">Dokumen / Berkas</th>
                  <th className="py-3 px-4 font-semibold text-slate-700 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {applications.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500">
                      Belum ada berkas formulir pendaftaran tercatat.
                    </td>
                  </tr>
                ) : (
                  applications.map(app => (
                    <tr key={app.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-blue-600">
                        {app.application_number}
                        <div className="text-xs font-normal text-slate-500">
                          {app.application_date}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">
                          {app.student_first_name} {app.student_last_name || ''}
                        </div>
                        <div className="text-xs text-slate-500">
                          {app.primary_contact_name} ({app.primary_contact_phone})
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium">{app.class_name || 'Kelas Tujuan'}</div>
                        {app.section_name && (
                          <div className="text-xs text-slate-500">Rombel {app.section_name}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">{getStatusBadge(app.status)}</td>
                      <td className="py-3 px-4">
                        {app.documents && app.documents.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {app.documents.map((doc, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => handleOpenDocument(app.id, doc)}
                                title={`Buka / unduh ${doc.file_name}`}
                                className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors cursor-pointer"
                              >
                                <FileText className="w-3 h-3 text-blue-600 shrink-0" />
                                <span className="truncate max-w-[160px]">{doc.file_name}</span>
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Belum ada berkas</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {app.status === 'ADMITTED' ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openTab('students', 'Data Induk Siswa', 'GraduationCap')}
                            className="text-emerald-600 border-emerald-300"
                          >
                            <GraduationCap className="w-3.5 h-3.5 mr-1" />
                            Lihat Siswa Terdaftar
                          </Button>
                        ) : (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleOpenConvertModal(app)}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                            Terima Jadi Siswa
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SOURCES */}
      {activeTab === 'sources' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {sources.map(src => (
              <Card key={src.id} className="p-4 flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-slate-900">{src.name}</h4>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">Kode: {src.code}</p>
                </div>
                <Badge variant="slate">Saluran Aktif</Badge>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: PUBLIC WEBSITE FORM SIMULATOR */}
      {activeTab === 'public_tester' && (
        <Card className="p-6 max-w-2xl mx-auto space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-500" />
              Public Website Lead Endpoint Simulator
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              Simulates a submission to the unauthenticated rate-limited endpoint (
              <code>POST /api/v1/admissions/public/enquiry</code>).
            </p>
          </div>

          <form onSubmit={handleTestPublicSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Depan Siswa *
                </label>
                <input
                  type="text"
                  required
                  value={publicTesterForm.student_first_name}
                  onChange={e =>
                    setPublicTesterForm(p => ({ ...p, student_first_name: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Belakang Siswa
                </label>
                <input
                  type="text"
                  value={publicTesterForm.student_last_name}
                  onChange={e =>
                    setPublicTesterForm(p => ({ ...p, student_last_name: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Orang Tua / Wali *
                </label>
                <input
                  type="text"
                  required
                  value={publicTesterForm.parent_name}
                  onChange={e =>
                    setPublicTesterForm(p => ({ ...p, parent_name: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Primary Contact Phone *
                </label>
                <input
                  type="tel"
                  required
                  value={publicTesterForm.primary_phone}
                  onChange={e =>
                    setPublicTesterForm(p => ({ ...p, primary_phone: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Email Orang Tua
              </label>
              <input
                type="email"
                value={publicTesterForm.email}
                onChange={e => setPublicTesterForm(p => ({ ...p, email: e.target.value }))}
                className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Catatan Pertanyaan
              </label>
              <textarea
                rows={3}
                value={publicTesterForm.notes}
                onChange={e => setPublicTesterForm(p => ({ ...p, notes: e.target.value }))}
                className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
              />
            </div>

            <Button type="submit" variant="primary" disabled={loading} className="w-full">
              {loading ? 'Submitting to Public Lead Endpoint...' : 'Submit Website Enquiry'}
            </Button>
          </form>

          {publicSubmitResult && (
            <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200">
              <h4 className="text-sm font-semibold text-emerald-800 mb-2 flex items-center gap-1.5">
                <Check className="w-4 h-4" /> Diterima dan tercatat pada alur penerimaan sekolah
              </h4>
              <pre className="text-xs font-mono overflow-x-auto text-emerald-900">
                {JSON.stringify(publicSubmitResult, null, 2)}
              </pre>
            </div>
          )}
        </Card>
      )}

      {/* MODAL 1: NEW ENQUIRY */}
      {showEnquiryModal && (
        <Modal
          isOpen={showEnquiryModal}
          onClose={() => setShowEnquiryModal(false)}
          title="Record New Walk-in / Phone Enquiry"
        >
          <form onSubmit={handleCreateEnquiry} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Depan Siswa *
                </label>
                <input
                  type="text"
                  required
                  value={enquiryForm.student_first_name}
                  onChange={e =>
                    setEnquiryForm(p => ({ ...p, student_first_name: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Belakang Siswa
                </label>
                <input
                  type="text"
                  value={enquiryForm.student_last_name}
                  onChange={e =>
                    setEnquiryForm(p => ({ ...p, student_last_name: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Orang Tua / Wali *
                </label>
                <input
                  type="text"
                  required
                  value={enquiryForm.parent_name}
                  onChange={e => setEnquiryForm(p => ({ ...p, parent_name: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nomor Telepon Kontak *
                </label>
                <input
                  type="tel"
                  required
                  value={enquiryForm.primary_phone}
                  onChange={e => setEnquiryForm(p => ({ ...p, primary_phone: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Kelas yang Dituju
                </label>
                <select
                  value={enquiryForm.seeking_class_id}
                  onChange={e =>
                    setEnquiryForm(p => ({ ...p, seeking_class_id: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                >
                  <option value="">Pilih Kelas Tujuan...</option>
                  {classes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Lead Channel
                </label>
                <select
                  value={enquiryForm.source_type}
                  onChange={e => setEnquiryForm(p => ({ ...p, source_type: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                >
                  <option value="WALK_IN">Walk-in Visit</option>
                  <option value="PHONE">Panggilan Telepon</option>
                  <option value="WEBSITE">Website Lead</option>
                  <option value="REFERRAL">Rekomendasi / Informasi dari Kenalan</option>
                  <option value="SOCIAL_MEDIA">Social Media Campaign</option>
                  <option value="NEWSPAPER">Koran / Media Cetak</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Email Orang Tua
              </label>
              <input
                type="email"
                value={enquiryForm.email}
                onChange={e => setEnquiryForm(p => ({ ...p, email: e.target.value }))}
                className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Catatan Percakapan
              </label>
              <textarea
                rows={3}
                value={enquiryForm.notes}
                onChange={e => setEnquiryForm(p => ({ ...p, notes: e.target.value }))}
                className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                placeholder="Pertanyaan orang tua, riwayat sekolah, atau minat khusus..."
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t">
              <Button type="button" variant="outline" onClick={() => setShowEnquiryModal(false)}>
                Batal
              </Button>
              <Button type="submit" variant="primary" disabled={loading}>
                Simpan Pertanyaan
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL 2: LOG FOLLOW-UP */}
      {showFollowupModal && selectedEnquiry && (
        <Modal
          isOpen={showFollowupModal}
          onClose={() => setShowFollowupModal(false)}
          title={`Follow-up with ${selectedEnquiry.parent_name} (${selectedEnquiry.student_first_name})`}
        >
          <div className="space-y-5">
            {/* History */}
            {enquiryFollowups.length > 0 && (
              <div className="p-3 bg-slate-50 rounded-lg space-y-2 max-h-48 overflow-y-auto">
                <p className="text-xs font-bold text-slate-700 uppercase">
                  Past Interactions
                </p>
                {enquiryFollowups.map(f => (
                  <div key={f.id} className="text-xs border-b pb-2 border-slate-200">
                    <div className="flex justify-between font-medium">
                      <span>{f.contacted_via} - {f.status}</span>
                      <span className="text-slate-400">{f.followup_date}</span>
                    </div>
                    <p className="text-slate-600 mt-1">{f.response_notes}</p>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleSaveFollowup} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Contact Channel
                  </label>
                  <select
                    value={followupForm.contacted_via}
                    onChange={e =>
                      setFollowupForm(p => ({ ...p, contacted_via: e.target.value as any }))
                    }
                    className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                  >
                    <option value="PHONE">Panggilan Telepon</option>
                    <option value="WHATSAPP">WhatsApp</option>
                    <option value="EMAIL">Email</option>
                    <option value="IN_PERSON">In-Person Meeting</option>
                    <option value="SMS">SMS</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tanggal Tindak Lanjut
                  </label>
                  <input
                    type="date"
                    required
                    value={followupForm.followup_date}
                    onChange={e =>
                      setFollowupForm(p => ({ ...p, followup_date: e.target.value }))
                    }
                    className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Hasil Interaksi dan Catatan Respons *
                </label>
                <textarea
                  rows={3}
                  required
                  value={followupForm.response_notes}
                  onChange={e =>
                    setFollowupForm(p => ({ ...p, response_notes: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                  placeholder="Ringkasan pembicaraan, informasi biaya, atau jadwal kunjungan sekolah..."
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tanggal Tindak Lanjut Berikutnya (Opsional)
                  </label>
                  <input
                    type="date"
                    value={followupForm.next_followup_date}
                    onChange={e =>
                      setFollowupForm(p => ({ ...p, next_followup_date: e.target.value }))
                    }
                    className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Perbarui Status Calon Siswa
                  </label>
                  <select
                    value={followupForm.updateEnquiryStatus}
                    onChange={e =>
                      setFollowupForm(p => ({ ...p, updateEnquiryStatus: e.target.value }))
                    }
                    className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                  >
                    <option value="">Keep Existing</option>
                    <option value="CONTACTED">Contacted</option>
                    <option value="CAMPUS_VISIT_SCHEDULED">Visit Scheduled</option>
                    <option value="APPLICATION_SUBMITTED">Application Submitted</option>
                    <option value="CLOSED_LOST">Closed / Lost</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t">
                <Button type="button" variant="outline" onClick={() => setShowFollowupModal(false)}>
                  Batal
                </Button>
                <Button type="submit" variant="primary" disabled={loading}>
                  Simpan Tindak Lanjut
                </Button>
              </div>
            </form>
          </div>
        </Modal>
      )}

      {/* MODAL 3: APPLICATION SUBMISSION */}
      {showApplicationModal && (
        <Modal
          isOpen={showApplicationModal}
          onClose={() => setShowApplicationModal(false)}
          title="Submit Formal Admission Application"
        >
          <form onSubmit={handleCreateApplication} className="space-y-4 max-h-[75vh] overflow-y-auto px-1">
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Rincian Siswa
            </h4>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Nama Depan *</label>
                <input
                  type="text"
                  required
                  value={applicationForm.student_first_name}
                  onChange={e =>
                    setApplicationForm(p => ({ ...p, student_first_name: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Nama Tengah</label>
                <input
                  type="text"
                  value={applicationForm.student_middle_name}
                  onChange={e =>
                    setApplicationForm(p => ({ ...p, student_middle_name: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Nama Belakang</label>
                <input
                  type="text"
                  value={applicationForm.student_last_name}
                  onChange={e =>
                    setApplicationForm(p => ({ ...p, student_last_name: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Tanggal Lahir *</label>
                <input
                  type="date"
                  required
                  value={applicationForm.date_of_birth}
                  onChange={e =>
                    setApplicationForm(p => ({ ...p, date_of_birth: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Gender *</label>
                <select
                  value={applicationForm.gender}
                  onChange={e => setApplicationForm(p => ({ ...p, gender: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                >
                  <option value="MALE">Laki-laki</option>
                  <option value="FEMALE">Perempuan</option>
                  <option value="OTHER">Lainnya</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Blood Group</label>
                <select
                  value={applicationForm.blood_group}
                  onChange={e =>
                    setApplicationForm(p => ({ ...p, blood_group: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                >
                  <option value="A+">A+</option>
                  <option value="A-">A-</option>
                  <option value="B+">B+</option>
                  <option value="B-">B-</option>
                  <option value="O+">O+</option>
                  <option value="O-">O-</option>
                  <option value="AB+">AB+</option>
                  <option value="AB-">AB-</option>
                </select>
              </div>
            </div>

            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider pt-2 border-t">
              Program Akademik dan Angkatan
            </h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Sesi Akademik *</label>
                <select
                  required
                  value={applicationForm.academic_session_id}
                  onChange={e =>
                    setApplicationForm(p => ({ ...p, academic_session_id: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                >
                  <option value="">Pilih Tahun Ajaran...</option>
                  {sessions.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Kelas yang Dituju *</label>
                <select
                  required
                  value={applicationForm.class_id}
                  onChange={e => setApplicationForm(p => ({ ...p, class_id: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                >
                  <option value="">Pilih Kelas...</option>
                  {classes.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider pt-2 border-t">
              Kontak Utama Orang Tua / Wali
            </h4>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Nama Orang Tua *</label>
                <input
                  type="text"
                  required
                  value={applicationForm.primary_contact_name}
                  onChange={e =>
                    setApplicationForm(p => ({ ...p, primary_contact_name: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Relationship *</label>
                <select
                  value={applicationForm.primary_contact_relation}
                  onChange={e =>
                    setApplicationForm(p => ({
                      ...p,
                      primary_contact_relation: e.target.value as any,
                    }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                >
                  <option value="FATHER">Ayah</option>
                  <option value="MOTHER">Ibu</option>
                  <option value="GUARDIAN">Guardian</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Phone *</label>
                <input
                  type="tel"
                  required
                  value={applicationForm.primary_contact_phone}
                  onChange={e =>
                    setApplicationForm(p => ({ ...p, primary_contact_phone: e.target.value }))
                  }
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
            </div>

            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider pt-2 border-t">
              Documents & Uploads (Real Supabase Storage)
            </h4>
            <div className="border border-dashed border-slate-300 p-4 rounded-lg text-center">
              <Upload className="w-6 h-6 mx-auto text-slate-400 mb-1" />
              <p className="text-xs text-slate-500 mb-2">
                Unggah akta kelahiran, rapor sebelumnya, atau surat pindah
              </p>
              <input
                type="file"
                id="docUpload"
                onChange={handleDocumentUpload}
                className="hidden"
                accept=".pdf,.png,.jpg,.jpeg"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => document.getElementById('docUpload')?.click()}
                disabled={loading}
              >
                Pilih Dokumen
              </Button>
            </div>

            {applicationForm.documents.length > 0 && (
              <div className="space-y-1">
                {applicationForm.documents.map((d, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between text-xs p-2 bg-slate-50 rounded border"
                  >
                    <span className="flex items-center gap-1.5 font-medium">
                      <FileText className="w-3.5 h-3.5 text-blue-500" />
                      {d.file_name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setApplicationForm(p => ({
                          ...p,
                          documents: p.documents.filter((_, idx) => idx !== i),
                        }))
                      }
                      className="text-red-500 hover:text-red-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowApplicationModal(false)}
              >
                Batal
              </Button>
              <Button type="submit" variant="primary" disabled={loading}>
                Kirim Pendaftaran
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* MODAL 4: CONVERT APPLICATION TO STUDENT */}
      {showConvertModal && selectedApplication && (
        <Modal
          isOpen={showConvertModal}
          onClose={() => setShowConvertModal(false)}
          title={`Admit & Enrol: ${selectedApplication.student_first_name} ${selectedApplication.student_last_name || ''}`}
        >
          <form onSubmit={handleExecuteConversion} className="space-y-4">
            <div className="p-3 bg-blue-50 rounded-lg text-xs text-blue-800">
              This action will create an authoritative Universal User, Student Profile, and
              Academic Enrollment linked to the class.
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nomor Induk Siswa (NIS) *
              </label>
              <input
                type="text"
                required
                value={convertForm.admission_number}
                onChange={e =>
                  setConvertForm(p => ({ ...p, admission_number: e.target.value }))
                }
                className="w-full px-3 py-2 border rounded-md text-sm font-mono bg-white border-slate-200"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Penempatan Rombel
                </label>
                <select
                  value={convertForm.section_id}
                  onChange={e => setConvertForm(p => ({ ...p, section_id: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                >
                  <option value="">Belum Ada Rombel</option>
                  {sections.map(s => (
                    <option key={s.id} value={s.id}>
                      Rombel {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Roll Number (Optional)
                </label>
                <input
                  type="text"
                  value={convertForm.roll_number}
                  onChange={e => setConvertForm(p => ({ ...p, roll_number: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="createLogin"
                checked={convertForm.create_login_access}
                onChange={e =>
                  setConvertForm(p => ({ ...p, create_login_access: e.target.checked }))
                }
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <label htmlFor="createLogin" className="text-xs text-slate-700 font-medium">
                Buat akses login siswa
              </label>
            </div>
            {convertForm.create_login_access && !isDemoMode && (
              <div>
                <label htmlFor="studentLoginPassword" className="block text-xs font-medium text-slate-700 mb-1">
                  Kata sandi awal siswa (minimal 12 karakter)
                </label>
                <input
                  id="studentLoginPassword"
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  required
                  value={convertForm.login_password}
                  onChange={e => setConvertForm(p => ({ ...p, login_password: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-md text-sm bg-white border-slate-200"
                />
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t">
              <Button type="button" variant="outline" onClick={() => { setShowConvertModal(false); setConvertForm(p => ({ ...p, login_password: '' })); }}>
                Batal
              </Button>
              <Button type="submit" variant="primary" disabled={loading}>
                Selesaikan Penerimaan dan Buat Profil Siswa
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
export default AdmissionsModule;
