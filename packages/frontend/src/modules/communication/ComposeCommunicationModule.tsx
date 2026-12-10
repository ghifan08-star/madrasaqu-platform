import React, { useEffect, useState } from 'react';
import {
  Send,
  Save,
  Clock,
  Eye,
  CheckCircle2,
  AlertCircle,
  Users,
  Layers,
  FileText,
  Calendar,
  Sparkles,
  ArrowRight,
  ArrowLeft,
  BookmarkCheck,
  Building2,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';
import { usePermission } from '../../hooks/usePermission.js';
import { useWorkspace } from '../../context/WorkspaceContext.js';
import { api } from '../../api/client.js';
import {
  AcademicSession,
  ClassItem,
  SectionItem,
  CommunicationType,
  CommunicationPriority,
  AudienceType,
  CommunicationTemplate,
  User,
} from '../../types/index.js';
import { Card } from '../../components/common/Card.js';
import { Badge } from '../../components/common/Badge.js';
import { Button } from '../../components/common/Button.js';
import { Input } from '../../components/common/Input.js';
import { Select } from '../../components/common/Select.js';

interface ComposeCommunicationModuleProps {
  tabId?: string;
  onNavigate?: (moduleKey: string) => void;
  initialTemplateId?: string;
}

export const ComposeCommunicationModule: React.FC<ComposeCommunicationModuleProps> = ({
  onNavigate,
  initialTemplateId,
}) => {
  const { activeBranch, branches } = useAuth();
  const { hasPermission } = usePermission();
  const { openTab } = useWorkspace();
  const canCreateNotice = hasPermission('communication.create');
  const canPublishNotice = hasPermission('communication.publish');
  const canScheduleNotice = hasPermission('communication.schedule');

  // Wizard Step (1: Details, 2: Audience, 3: Message, 4: Delivery, 5: Preview)
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Form State
  const [draftId, setDraftId] = useState<string | null>(null);
  const [communicationType, setCommunicationType] = useState<CommunicationType>('NOTICE');
  const [title, setTitle] = useState<string>('');
  const [priority, setPriority] = useState<CommunicationPriority>('NORMAL');
  const [locationId, setLocationId] = useState<string>(activeBranch?.id || '');
  const [sessionId, setSessionId] = useState<string>('');
  
  // Audience State
  const [audienceType, setAudienceType] = useState<AudienceType>('ENTIRE_SCHOOL');
  const [classId, setClassId] = useState<string>('');
  const [sectionId, setSectionId] = useState<string>('');
  const [specificUserIds, setSpecificUserIds] = useState<string[]>([]);
  
  // Message & Delivery
  const [message, setMessage] = useState<string>('');
  const [requiresAck, setRequiresAck] = useState<boolean>(false);
  const [deliveryMode, setDeliveryMode] = useState<'NOW' | 'SCHEDULE'>('NOW');
  const [scheduledDateTime, setScheduledDateTime] = useState<string>('');

  // Dropdown Data
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [sections, setSections] = useState<SectionItem[]>([]);
  const [templates, setTemplates] = useState<CommunicationTemplate[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);

  // Audience Preview State
  const [previewTotal, setPreviewTotal] = useState<number>(0);
  const [previewSample, setPreviewSample] = useState<any[]>([]);
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);

  // Status & Actions
  const [saving, setSaving] = useState<boolean>(false);
  const [publishing, setPublishing] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const navigateTo = (moduleKey: string, tabTitle: string, icon: string) => {
    if (onNavigate) {
      onNavigate(moduleKey);
    } else {
      openTab(moduleKey, tabTitle, icon);
    }
  };

  // Load Initial References
  useEffect(() => {
    const loadReferences = async () => {
      try {
        const [sessRes, classRes, secRes, templRes, usersRes] = await Promise.all([
          api.get<AcademicSession[]>('/academics/sessions'),
          api.get<ClassItem[]>('/academics/classes'),
          api.get<SectionItem[]>('/academics/sections'),
          api.get<CommunicationTemplate[]>('/communication/templates/list'),
          api.get<User[]>('/users', { pageSize: 50 }),
        ]);

        setSessions(sessRes || []);
        const activeSess = sessRes?.find((s) => s.status === 'ACTIVE') || sessRes?.[0];
        if (activeSess) setSessionId(activeSess.id);

        setClasses(classRes || []);
        setSections(secRes || []);
        setTemplates(templRes || []);
        setAllUsers(usersRes || []);

        if (initialTemplateId && templRes) {
          const matched = templRes.find(t => t.id === initialTemplateId);
          if (matched) {
            setTitle(matched.subject);
            setMessage(matched.message_body);
            setCommunicationType(matched.communication_type);
            setPriority(matched.priority);
            setRequiresAck(matched.requires_acknowledgement);
          }
        }
      } catch (err: any) {
        console.error('Error loading compose references:', err);
      }
    };
    loadReferences();
  }, [initialTemplateId]);

  // Sync Audience Preview whenever audience criteria changes
  const refreshAudiencePreview = async () => {
    setPreviewLoading(true);
    try {
      const res = await api.post<{ total: number; sample: any[]; audienceSummary: string }>(
        '/communication/preview-audience',
        {
          audience_type: audienceType,
          audience_filters: {
            location_id: locationId || undefined,
            academic_session_id: sessionId || undefined,
            class_id: classId || undefined,
            section_id: sectionId || undefined,
            user_ids: specificUserIds.length > 0 ? specificUserIds : undefined,
          },
        }
      );

      setPreviewTotal(res?.total || 0);
      setPreviewSample(res?.sample || []);
    } catch (err) {
      // quiet fallback
    } finally {
      setPreviewLoading(false);
    }
  };

  useEffect(() => {
    refreshAudiencePreview();
  }, [audienceType, classId, sectionId, locationId, sessionId, specificUserIds]);

  const handleApplyTemplate = (tmplId: string) => {
    const tmpl = templates.find((t) => t.id === tmplId);
    if (tmpl) {
      setTitle(tmpl.subject);
      setMessage(tmpl.message_body);
      setCommunicationType(tmpl.communication_type);
      setPriority(tmpl.priority);
      setRequiresAck(tmpl.requires_acknowledgement);
    }
  };

  const handleSaveDraft = async () => {
    if (!title.trim()) {
      setErrorMessage('Please enter a title for the draft.');
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const payload = {
        id: draftId || undefined,
        location_id: locationId || null,
        academic_session_id: sessionId || null,
        communication_type: communicationType,
        title: title.trim(),
        message: message.trim(),
        priority,
        audience_type: audienceType,
        audience_filters: {
          location_id: locationId || undefined,
          academic_session_id: sessionId || undefined,
          class_id: classId || undefined,
          section_id: sectionId || undefined,
          user_ids: specificUserIds,
        },
        requires_acknowledgement: requiresAck,
        delivery_channel: 'IN_APP',
      };

      const res = draftId
        ? await api.put<any>(`/communication/${draftId}/draft`, payload)
        : await api.post<any>('/communication/draft', payload);

      if (res?.id) {
        setDraftId(res.id);
      }
      setSuccessMessage('Draft saved successfully! You can resume editing anytime.');
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save draft.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!title.trim() || !message.trim()) {
      setErrorMessage('Both title and message body are required to publish.');
      return;
    }
    if (previewTotal === 0) {
      setErrorMessage('Cannot publish: no recipients match the selected audience criteria.');
      return;
    }

    setPublishing(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const payload = {
        id: draftId || undefined,
        location_id: locationId || null,
        academic_session_id: sessionId || null,
        communication_type: communicationType,
        title: title.trim(),
        message: message.trim(),
        priority,
        delivery_channel: 'IN_APP',
        audience_type: audienceType,
        audience_filters: {
          location_id: locationId || undefined,
          academic_session_id: sessionId || undefined,
          class_id: classId || undefined,
          section_id: sectionId || undefined,
          user_ids: specificUserIds,
        },
        requires_acknowledgement: requiresAck,
        scheduled_at: deliveryMode === 'SCHEDULE' && scheduledDateTime ? new Date(scheduledDateTime).toISOString() : null,
      };

      if (deliveryMode === 'SCHEDULE') {
        if (!scheduledDateTime) {
          throw new Error('Please select a scheduled date and time.');
        }
        await api.post('/communication/schedule', payload);
        setSuccessMessage('Communication successfully scheduled for delivery!');
      } else {
        const res = await api.post<{ communication: any; recipientCount: number }>('/communication/publish', payload);
        setSuccessMessage(`Successfully published! Delivered to ${res?.recipientCount || previewTotal} recipients.`);
      }

      // Reset form after short delay and navigate to History
      setTimeout(() => {
        navigateTo('communication_history', 'Communication History', 'Clock');
      }, 1500);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to publish communication.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-brand-50 text-brand-700">
              <Send className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">Tulis Pengumuman Sekolah</h1>
              <p className="text-xs text-slate-500">
                Tulis, pratinjau, dan kirim komunikasi sekolah dengan status penerimaan yang dapat diperiksa
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleSaveDraft}
            disabled={saving || publishing || !canCreateNotice}
            title={!canCreateNotice ? 'Memerlukan izin communication.create' : undefined}
            icon={<Save className="w-4 h-4" />}
          >
            {saving ? 'Menyimpan...' : 'Simpan Draf'}
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigateTo('communication_templates', 'Communication Templates', 'BookmarkCheck')}
            icon={<BookmarkCheck className="w-4 h-4" />}
          >
            Templates
          </Button>
        </div>
      </div>

      {!canCreateNotice && (
        <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Izin terbatas: menyimpan draf pengumuman memerlukan <span className="font-mono font-semibold">communication.create</span>.
            {canPublishNotice || canScheduleNotice
              ? ' Akun Anda hanya memiliki izin publish/schedule tanpa create draft.'
              : ' Tetapkan role SCHOOL_ADMIN atau role komunikasi yang sesuai bila diperlukan.'}
          </span>
        </div>
      )}

      {/* Notifications */}
      {successMessage && (
        <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span className="font-semibold">{successMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          <span className="font-semibold">{errorMessage}</span>
        </div>
      )}

      {/* Step Navigation Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white rounded-t-lg px-4 py-2">
        <div className="flex items-center gap-2 text-xs font-semibold">
          {[
            { num: 1, label: 'Details' },
            { num: 2, label: 'Audience' },
            { num: 3, label: 'Message' },
            { num: 4, label: 'Delivery' },
            { num: 5, label: 'Preview & Send' },
          ].map((s) => (
            <button
              key={s.num}
              onClick={() => setCurrentStep(s.num)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all ${
                currentStep === s.num
                  ? 'bg-brand-600 text-brand-foreground shadow-2xs'
                  : currentStep > s.num
                  ? 'bg-brand-50 text-brand-700 hover:bg-brand-100'
                  : 'text-slate-500 hover:bg-slate-100'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center text-2xs font-bold ${
                  currentStep === s.num ? 'bg-white text-brand-800' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {s.num}
              </span>
              <span>{s.label}</span>
            </button>
          ))}
        </div>

        <div className="text-2xs text-slate-500 font-medium">
          Audience Estimate:{' '}
          <span className="text-brand-700 font-bold">{previewTotal} recipients</span>
        </div>
      </div>

      {/* STEP 1: Details */}
      {currentStep === 1 && (
        <Card className="p-6 bg-white border-slate-200 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">Langkah 1: Rincian Komunikasi</h2>
            <p className="text-xs text-slate-500">Atur jenis, prioritas, dan cakupan cabang</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Jenis Komunikasi *
              </label>
              <select
                value={communicationType}
                onChange={(e) => setCommunicationType(e.target.value as CommunicationType)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs bg-white text-slate-800 focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
              >
                <option value="NOTICE">Official Notice</option>
                <option value="ANNOUNCEMENT">Pengumuman Sekolah</option>
                <option value="GENERAL_MESSAGE">Pesan Umum</option>
                <option value="ACADEMIC">Pengumuman Akademik</option>
                <option value="FEE">Informasi Biaya</option>
                <option value="ATTENDANCE">Peringatan Kehadiran</option>
                <option value="EXAM">Examination Notice</option>
                <option value="EVENT">Event / Extracurricular</option>
                <option value="URGENT">Urgent Alert</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Priority Level *
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as CommunicationPriority)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs bg-white text-slate-800 focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
              >
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High Priority</option>
                <option value="URGENT">Urgent / Critical</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cakupan Cabang / Kampus
              </label>
              <select
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs bg-white text-slate-800 focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
              >
                <option value="">Semua Cabang (Seluruh Sekolah)</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.location_name} ({b.location_code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sesi Akademik
              </label>
              <select
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs bg-white text-slate-800 focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
              >
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.status === 'ACTIVE' ? '(Current)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Judul / Subjek Komunikasi *
            </label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="contoh: Undangan Pertemuan Orang Tua dan Guru"
              className="text-xs"
            />
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <Button
              variant="primary"
              size="sm"
              onClick={() => setCurrentStep(2)}
              icon={<ArrowRight className="w-4 h-4" />}
            >
              Lanjut ke Penerima
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 2: Audience */}
      {currentStep === 2 && (
        <Card className="p-6 bg-white border-slate-200 space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Step 2: Audience Targeting</h2>
              <p className="text-xs text-slate-500">
                Penerima ditentukan dari penempatan aktif dan hubungan pengguna
              </p>
            </div>
            <Badge variant="primary">
              {previewLoading ? 'Resolving...' : `${previewTotal} Recipients`}
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Audience Group *
              </label>
              <select
                value={audienceType}
                onChange={(e) => setAudienceType(e.target.value as AudienceType)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs bg-white text-slate-800 focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
              >
                <option value="ENTIRE_SCHOOL">Seluruh Sekolah (Semua Pengguna)</option>
                <option value="PARENTS">Parents / Guardians</option>
                <option value="STUDENTS">Students (Enrolled)</option>
                <option value="TEACHERS">Teaching Faculty</option>
                <option value="STAFF">Semua Guru dan Pegawai</option>
                <option value="CLASS">Kelas Tertentu</option>
                <option value="SECTION">Rombel Tertentu</option>
                <option value="SPECIFIC_USERS">Individual Specific Users</option>
              </select>
            </div>

            {/* Class / Section Filters */}
            {(audienceType === 'CLASS' || audienceType === 'SECTION' || audienceType === 'STUDENTS' || audienceType === 'PARENTS') && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pilih Kelas
                  </label>
                  <select
                    value={classId}
                    onChange={(e) => setClassId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs bg-white text-slate-800 focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
                  >
                    <option value="">Semua Kelas</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pilih Rombel
                  </label>
                  <select
                    value={sectionId}
                    onChange={(e) => setSectionId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs bg-white text-slate-800 focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
                  >
                    <option value="">Semua Rombel</option>
                    {sections.map((s) => (
                      <option key={s.id} value={s.id}>
                        Rombel {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {/* Specific Users Picker */}
            {audienceType === 'SPECIFIC_USERS' && (
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pilih Pengguna Tertentu
                </label>
                <select
                  multiple
                  value={specificUserIds}
                  onChange={(e) => {
                    const opts = Array.from(e.target.selectedOptions, (opt) => opt.value);
                    setSpecificUserIds(opts);
                  }}
                  className="w-full h-32 px-3 py-2 border border-slate-300 rounded-md text-xs bg-white text-slate-800 focus:ring-1 focus:ring-brand-500 focus:border-brand-500"
                >
                  {allUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.first_name} {u.last_name} ({u.email || u.username})
                    </option>
                  ))}
                </select>
                <p className="text-2xs text-slate-400 mt-1">Tahan Ctrl/Cmd untuk memilih beberapa pengguna</p>
              </div>
            )}
          </div>

          {/* Audience Sample Preview */}
          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700">
                Pratinjau Penerima (Contoh dari {previewTotal})
              </span>
              <button
                type="button"
                onClick={refreshAudiencePreview}
                className="text-2xs text-brand-700 hover:underline flex items-center gap-1 font-medium"
              >
                <RefreshCw className="w-3 h-3" /> Refresh Count
              </button>
            </div>

            {previewSample.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                Tidak ada penerima yang sesuai. Ubah kelas atau filter.
              </p>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {previewSample.map((s) => (
                  <div key={s.userId} className="p-2 rounded bg-white border border-slate-200 text-xs">
                    <div className="font-semibold text-slate-800">{s.name}</div>
                    <div className="text-2xs text-slate-500">{s.details || s.userType}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-between pt-4 border-t border-slate-100">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentStep(1)}
              icon={<ArrowLeft className="w-4 h-4" />}
            >
              Kembali ke Rincian
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={() => setCurrentStep(3)}
              icon={<ArrowRight className="w-4 h-4" />}
            >
              Lanjut ke Pesan
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 3: Message */}
      {currentStep === 3 && (
        <Card className="p-6 bg-white border-slate-200 space-y-4">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Step 3: Message Composition</h2>
              <p className="text-xs text-slate-500">Tulis draf pesan atau gunakan templat</p>
            </div>

            {templates.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500">Template:</span>
                <select
                  onChange={(e) => handleApplyTemplate(e.target.value)}
                  className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
                  defaultValue=""
                >
                  <option value="" disabled>
                    -- Load Reusable Template --
                  </option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.template_name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Subjek / Judul Pesan *
            </label>
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Subjek..."
              className="text-xs font-semibold"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Message Body *
            </label>
            <textarea
              rows={8}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tulis isi pesan lengkap di sini..."
              className="w-full px-3 py-2 border border-slate-300 rounded-md text-xs bg-white text-slate-800 focus:ring-1 focus:ring-brand-500 focus:border-brand-500 leading-relaxed"
            />
          </div>

          <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-800">
                Wajib Dikonfirmasi
              </div>
              <div className="text-2xs text-slate-500">
                Minta penerima memilih “Konfirmasi” setelah membaca pengumuman
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={requiresAck}
                onChange={(e) => setRequiresAck(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-600"></div>
            </label>
          </div>

          <div className="flex justify-between pt-4 border-t border-slate-100">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentStep(2)}
              icon={<ArrowLeft className="w-4 h-4" />}
            >
              Kembali ke Penerima
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={() => setCurrentStep(4)}
              icon={<ArrowRight className="w-4 h-4" />}
            >
              Lanjut ke Pengiriman
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 4: Delivery */}
      {currentStep === 4 && (
        <Card className="p-6 bg-white border-slate-200 space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900">Step 4: Delivery Options</h2>
            <p className="text-xs text-slate-500">Atur saluran dan jadwal pengiriman</p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Delivery Mode
              </label>
              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setDeliveryMode('NOW')}
                  className={`p-4 rounded-lg border text-left transition-all ${
                    deliveryMode === 'NOW'
                      ? 'border-brand-600 bg-brand-50/50 shadow-2xs'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Send className={`w-4 h-4 ${deliveryMode === 'NOW' ? 'text-brand-700' : 'text-slate-400'}`} />
                    <span className="text-xs font-bold text-slate-900">Send Immediately</span>
                  </div>
                  <p className="text-2xs text-slate-500 mt-1">
                    Terbitkan pengumuman dan kirim langsung ke kotak masuk penerima
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setDeliveryMode('SCHEDULE')}
                  className={`p-4 rounded-lg border text-left transition-all ${
                    deliveryMode === 'SCHEDULE'
                      ? 'border-brand-600 bg-brand-50/50 shadow-2xs'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Clock className={`w-4 h-4 ${deliveryMode === 'SCHEDULE' ? 'text-brand-700' : 'text-slate-400'}`} />
                    <span className="text-xs font-bold text-slate-900">Jadwalkan Nanti</span>
                  </div>
                  <p className="text-2xs text-slate-500 mt-1">
                    Tentukan tanggal dan waktu pengiriman mendatang
                  </p>
                </button>
              </div>
            </div>

            {deliveryMode === 'SCHEDULE' && (
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg space-y-2">
                <label htmlFor="communication-scheduled-at" className="block text-xs font-semibold text-blue-900">
                  Tanggal dan waktu pengiriman *
                </label>
                <input
                  id="communication-scheduled-at"
                  type="datetime-local"
                  value={scheduledDateTime}
                  onChange={(e) => setScheduledDateTime(e.target.value)}
                  aria-describedby="communication-scheduled-timezone"
                  className="px-3 py-2 border border-blue-300 rounded-md text-xs bg-white text-slate-800"
                />
                <p id="communication-scheduled-timezone" className="text-2xs text-blue-700">
                  Waktu mengikuti zona waktu perangkat Anda.
                </p>
              </div>
            )}

            {/* Channels Showcase */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Saluran Pengiriman yang Tersedia
              </label>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg border border-brand-500 bg-brand-50 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-brand-600" />
                  <div>
                    <div className="text-xs font-bold text-brand-900">IN_APP</div>
                    <div className="text-2xs text-brand-700 font-semibold">Simulasi Demo Aktif</div>
                  </div>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 opacity-65">
                  <div className="text-xs font-bold text-slate-700">EMAIL</div>
                  <div className="text-2xs text-slate-400">Belum Tersedia / Belum Dikonfigurasi</div>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 opacity-65">
                  <div className="text-xs font-bold text-slate-700">SMS GATEWAY</div>
                  <div className="text-2xs text-slate-400">Belum Tersedia / Belum Dikonfigurasi</div>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 opacity-65">
                  <div className="text-xs font-bold text-slate-700">WHATSAPP</div>
                  <div className="text-2xs text-slate-400">Belum Tersedia / Belum Dikonfigurasi</div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-between pt-4 border-t border-slate-100">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentStep(3)}
              icon={<ArrowLeft className="w-4 h-4" />}
            >
              Kembali ke Pesan
            </Button>

            <Button
              variant="primary"
              size="sm"
              onClick={() => setCurrentStep(5)}
              icon={<ArrowRight className="w-4 h-4" />}
            >
              Review Preview
            </Button>
          </div>
        </Card>
      )}

      {/* STEP 5: Preview & Final Send */}
      {currentStep === 5 && (
        <Card className="p-6 bg-white border-slate-200 space-y-6">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Step 5: Preview & Publish Confirmation</h2>
              <p className="text-xs text-slate-500">
                Verify communication exactly as recipients will receive it before publishing
              </p>
            </div>
            <Badge variant="primary">{previewTotal} Recipients</Badge>
          </div>

          {/* Recipient's Visual Card Preview */}
          <div className="max-w-2xl mx-auto border-2 border-slate-200 rounded-xl p-5 bg-slate-50/50 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Badge variant={priority === 'URGENT' ? 'rose' : priority === 'HIGH' ? 'amber' : 'indigo'}>
                  {communicationType}
                </Badge>
                {priority !== 'NORMAL' && (
                  <Badge variant="rose">{priority}</Badge>
                )}
              </div>
              <div className="text-2xs text-slate-400">
                {deliveryMode === 'NOW' ? 'Ready to Send' : `Scheduled: ${scheduledDateTime}`}
              </div>
            </div>

            <div>
              <h3 className="text-base font-bold text-slate-900">{title || 'Untitled Notice'}</h3>
              <p className="text-xs text-slate-700 whitespace-pre-line mt-2 leading-relaxed bg-white p-4 rounded-lg border border-slate-200">
                {message || 'No message content entered.'}
              </p>
            </div>

            {requiresAck && (
              <div className="p-3 bg-purple-50 border border-purple-200 rounded-lg flex items-center justify-between">
                <span className="text-xs text-purple-900 font-semibold">
                  Konfirmasi Penerima Wajib
                </span>
                <span className="text-2xs px-2 py-0.5 rounded bg-purple-200 text-purple-800 font-bold">
                  Tindakan Menunggu
                </span>
              </div>
            )}

            <div className="text-2xs text-slate-400 border-t border-slate-200 pt-2 flex justify-between">
              <span>Target: {audienceType.replace('_', ' ')}</span>
              <span>Channel: In-App Message Center</span>
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex justify-between pt-4 border-t border-slate-100">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCurrentStep(4)}
              icon={<ArrowLeft className="w-4 h-4" />}
            >
              Kembali ke Pengiriman
            </Button>

            <div className="flex items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleSaveDraft}
                disabled={saving || publishing || !canCreateNotice}
                title={!canCreateNotice ? 'Memerlukan izin communication.create' : undefined}
                icon={<Save className="w-4 h-4" />}
              >
                Simpan Draf
              </Button>

              <Button
                variant="primary"
                size="sm"
                onClick={handlePublish}
                disabled={
                  saving ||
                  publishing ||
                  (deliveryMode === 'SCHEDULE' ? !canScheduleNotice : !canPublishNotice)
                }
                title={
                  deliveryMode === 'SCHEDULE' && !canScheduleNotice
                    ? 'Memerlukan izin communication.schedule'
                    : deliveryMode !== 'SCHEDULE' && !canPublishNotice
                    ? 'Memerlukan izin communication.publish'
                    : undefined
                }
                icon={<Send className="w-4 h-4" />}
              >
                {publishing
                  ? 'Processing...'
                  : deliveryMode === 'SCHEDULE'
                  ? 'Schedule Communication'
                  : 'Publish & Send Now'}
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};
