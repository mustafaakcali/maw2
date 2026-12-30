import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ClipboardList,
  Eye,
  Image as ImageIcon,
  LogOut,
  Save,
  Search,
  Send,
  Stethoscope,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { TranslationPack } from '../i18n/translations';
import {
  AccessRole,
  AppointmentRecord,
  AppointmentStatus,
  AuthorizedUserSummary,
  DoctorProfile,
  DoctorSession,
  HeroSlideInfo,
  SeoSettings,
  TreatmentItemRecord,
} from '../types/clinic';
import { HeroSlidesManager } from './HeroSlidesManager';
import { SecureScanViewer } from './SecureScanViewer';
import { SeoManager } from './SeoManager';
import { TreatmentsManager } from './TreatmentsManager';

interface DoctorPortalProps {
  t: TranslationPack;
  session: DoctorSession;
  heroSlides: HeroSlideInfo[];
  treatments: TreatmentItemRecord[];
  seo: SeoSettings | null;
  onSignOut: () => void;
  onProfileUpdated: (profile: DoctorProfile) => void;
  onHeroSlidesUpdated: (slides: HeroSlideInfo[]) => void;
  onTreatmentsUpdated: (treatments: TreatmentItemRecord[]) => void;
  onSeoUpdated: (seo: SeoSettings) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function DoctorPortal({
  t,
  session,
  heroSlides,
  treatments,
  seo,
  onSignOut,
  onProfileUpdated,
  onHeroSlidesUpdated,
  onTreatmentsUpdated,
  onSeoUpdated,
}: DoctorPortalProps) {
  const isAdmin = session.user.isPrimaryAdmin || session.user.accessRole === 'admin';
  const [activeTab, setActiveTab] = useState<'appointments' | 'treatments' | 'slides' | 'profile' | 'seo' | 'users'>('appointments');

  // Appointments state (/data/appointments.db)
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [filter, setFilter] = useState<'all' | AppointmentStatus>('all');
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [draftStatuses, setDraftStatuses] = useState<Record<string, AppointmentStatus>>({});
  const [savedId, setSavedId] = useState<string | null>(null);
  const [sendingReplyId, setSendingReplyId] = useState<string | null>(null);
  const [replyFeedback, setReplyFeedback] = useState<
    Record<string, { type: 'success' | 'error'; message: string } | undefined>
  >({});
  const [viewerScan, setViewerScan] = useState<{ id: string; label: string } | null>(null);

  // Doctor profile state (/data/doctors.db)
  const [profileForm, setProfileForm] = useState<DoctorProfile>({
    fullName: '',
    roleTitle: '',
    bio: '',
    credentials: '',
    experienceYears: '',
    whatsappNumber: '',
    clinicAddress: '',
    clinicHours: '',
    clinicPhone: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Authorized users state (/data/doctors.db)
  const [users, setUsers] = useState<AuthorizedUserSummary[]>([]);
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newAccessRole, setNewAccessRole] = useState<AccessRole>('user');
  const [newPassword, setNewPassword] = useState('');
  const [userFormError, setUserFormError] = useState<string | null>(null);
  const [addingUser, setAddingUser] = useState(false);

  const onSignOutRef = useRef(onSignOut);
  const onTreatmentsUpdatedRef = useRef(onTreatmentsUpdated);
  const onSeoUpdatedRef = useRef(onSeoUpdated);
  useEffect(() => {
    onSignOutRef.current = onSignOut;
    onTreatmentsUpdatedRef.current = onTreatmentsUpdated;
    onSeoUpdatedRef.current = onSeoUpdated;
  }, [onSignOut, onTreatmentsUpdated, onSeoUpdated]);

  useEffect(() => {
    if (!isAdmin && activeTab !== 'appointments') {
      setActiveTab('appointments');
    }
  }, [isAdmin, activeTab]);

  const loadPortalData = useCallback(async () => {
    const headers = { 'X-Clinic-Session': session.token };
    try {
      const requests: Array<Promise<Response>> = [
        fetch('/api/doctor/appointments', { headers }),
      ];
      if (isAdmin) {
        requests.push(
          fetch('/api/doctor/profile', { headers }),
          fetch('/api/doctor/users', { headers }),
          fetch('/api/doctor/treatments', { headers }),
          fetch('/api/doctor/seo', { headers }),
        );
      }

      const responses = await Promise.all(requests);
      if (responses.some((r) => r.status === 401)) {
        onSignOutRef.current();
        return;
      }

      const apptsRes = responses[0];
      if (apptsRes.ok) {
        const data = (await apptsRes.json()) as { appointments?: AppointmentRecord[] };
        setAppointments(data.appointments || []);
      }

      if (isAdmin) {
        const [, profileRes, usersRes, treatmentsRes, seoRes] = responses;
        if (profileRes?.ok) {
          const data = (await profileRes.json()) as { profile?: DoctorProfile };
          if (data.profile) setProfileForm(data.profile);
        }
        if (usersRes?.ok) {
          const data = (await usersRes.json()) as { users?: AuthorizedUserSummary[] };
          setUsers(data.users || []);
        }
        if (treatmentsRes?.ok) {
          const data = (await treatmentsRes.json()) as { treatments?: TreatmentItemRecord[] };
          if (data.treatments) onTreatmentsUpdatedRef.current(data.treatments);
        }
        if (seoRes?.ok) {
          const data = (await seoRes.json()) as { seo?: SeoSettings };
          if (data.seo) onSeoUpdatedRef.current(data.seo);
        }
      }
    } catch {
      // Retain existing state if network temporarily unavailable
    }
  }, [session.token, isAdmin]);

  useEffect(() => {
    void loadPortalData();
  }, [loadPortalData]);

  const filtered =
    filter === 'all' ? appointments : appointments.filter((a) => a.status === filter);

  async function handleSaveAppointment(appt: AppointmentRecord) {
    const nextStatus = draftStatuses[appt.id] ?? appt.status;
    const typedNote = (draftNotes[appt.id] ?? '').trim().slice(0, 1000);
    const nextNote = typedNote || appt.clinicNote || '';

    try {
      const res = await fetch(`/api/doctor/appointments/${encodeURIComponent(appt.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Clinic-Session': session.token,
        },
        body: JSON.stringify({ status: nextStatus, clinicNote: nextNote }),
      });

      if (res.status === 401) {
        onSignOut();
        return;
      }
      const payload = (await res.json()) as { appointment?: AppointmentRecord };
      if (res.ok && payload.appointment) {
        setAppointments((prev) =>
          prev.map((row) => (row.id === appt.id ? payload.appointment! : row)),
        );
        if (typedNote) {
          setDraftNotes((prev) => ({ ...prev, [appt.id]: '' }));
        }
        setSavedId(appt.id);
        setTimeout(() => setSavedId((curr) => (curr === appt.id ? null : curr)), 2500);
      }
    } catch {
      // Ignore transient error
    }
  }

  async function handleSendReply(appt: AppointmentRecord) {
    const nextStatus = draftStatuses[appt.id] ?? appt.status;
    const message = (draftNotes[appt.id] ?? '').trim().slice(0, 1000);

    if (!message) {
      setReplyFeedback((prev) => ({
        ...prev,
        [appt.id]: { type: 'error', message: t.portal.replyEmptyError },
      }));
      return;
    }

    setSendingReplyId(appt.id);
    setReplyFeedback((prev) => ({ ...prev, [appt.id]: undefined }));

    try {
      const res = await fetch(`/api/doctor/appointments/${encodeURIComponent(appt.id)}/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Clinic-Session': session.token,
        },
        body: JSON.stringify({ status: nextStatus, message }),
      });

      if (res.status === 401) {
        onSignOut();
        return;
      }

      const payload = (await res.json()) as {
        appointment?: AppointmentRecord;
        emailSent?: boolean;
        error?: string;
      };

      if (payload.appointment) {
        setAppointments((prev) =>
          prev.map((row) => (row.id === appt.id ? payload.appointment! : row)),
        );
      }

      if (res.ok && payload.emailSent) {
        setDraftNotes((prev) => ({ ...prev, [appt.id]: '' }));
        setReplyFeedback((prev) => ({
          ...prev,
          [appt.id]: {
            type: 'success',
            message: `${appt.patientEmail} — ${t.portal.replySentLabel}`,
          },
        }));
      } else {
        setReplyFeedback((prev) => ({
          ...prev,
          [appt.id]: {
            type: 'error',
            message: payload.error || t.portal.replySendError,
          },
        }));
      }
    } catch {
      setReplyFeedback((prev) => ({
        ...prev,
        [appt.id]: { type: 'error', message: t.portal.replySendError },
      }));
    } finally {
      setSendingReplyId((curr) => (curr === appt.id ? null : curr));
    }
  }

  async function handleDeleteAppointment(apptId: string) {
    try {
      const res = await fetch(`/api/doctor/appointments/${encodeURIComponent(apptId)}`, {
        method: 'DELETE',
        headers: { 'X-Clinic-Session': session.token },
      });
      if (res.ok) {
        setAppointments((prev) => prev.filter((row) => row.id !== apptId));
      }
    } catch {
      // Ignore transient error
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setProfileSaved(false);
    setSavingProfile(true);

    try {
      const res = await fetch('/api/doctor/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Clinic-Session': session.token,
        },
        body: JSON.stringify(profileForm),
      });
      const payload = (await res.json()) as { profile?: DoctorProfile; error?: string };
      if (!res.ok || !payload.profile) {
        setProfileError(payload.error || 'Unable to save doctor profile.');
        return;
      }
      setProfileForm(payload.profile);
      onProfileUpdated(payload.profile);
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 3000);
    } catch {
      setProfileError('Unable to save doctor profile.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleAddUser(e: React.FormEvent) {
    e.preventDefault();
    setUserFormError(null);

    const emailLower = newEmail.trim().toLowerCase().slice(0, 120);
    const displayName = newName.trim().slice(0, 80);
    const roleTitle = newRole.trim().slice(0, 80);

    if (
      !EMAIL_REGEX.test(emailLower) ||
      displayName.length < 2 ||
      roleTitle.length < 2 ||
      newPassword.length < 8
    ) {
      setUserFormError(t.portal.userValidationError);
      return;
    }

    setAddingUser(true);
    try {
      const res = await fetch('/api/doctor/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Clinic-Session': session.token,
        },
        body: JSON.stringify({
          email: emailLower,
          displayName,
          roleTitle,
          accessRole: newAccessRole,
          password: newPassword,
        }),
      });
      const payload = (await res.json()) as { user?: AuthorizedUserSummary; error?: string };
      if (!res.ok || !payload.user) {
        setUserFormError(payload.error || t.portal.userValidationError);
        return;
      }
      setUsers((prev) => [...prev, payload.user!]);
      setNewEmail('');
      setNewName('');
      setNewRole('');
      setNewAccessRole('user');
      setNewPassword('');
    } catch {
      setUserFormError(t.portal.userValidationError);
    } finally {
      setAddingUser(false);
    }
  }

  async function handleChangeUserRole(userId: string, nextRole: AccessRole) {
    try {
      const res = await fetch(`/api/doctor/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Clinic-Session': session.token,
        },
        body: JSON.stringify({ accessRole: nextRole }),
      });
      if (res.status === 401) {
        onSignOut();
        return;
      }
      const payload = (await res.json()) as { user?: AuthorizedUserSummary };
      if (res.ok && payload.user) {
        setUsers((prev) => prev.map((item) => (item.id === userId ? payload.user! : item)));
      }
    } catch {
      // Ignore error
    }
  }

  async function handleRemoveUser(userId: string) {
    try {
      const res = await fetch(`/api/doctor/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: { 'X-Clinic-Session': session.token },
      });
      if (res.ok) {
        setUsers((prev) => prev.filter((item) => item.id !== userId));
      }
    } catch {
      // Ignore error
    }
  }

  return (
    <section id="portal" className="py-10 sm:py-12 bg-[#F8FAF9]">
      <div className="max-w-6xl mx-auto px-6 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#0F5C54]">
              {isAdmin ? t.portal.roleAdminLabel : t.portal.roleUserLabel} · {session.user.email}
            </p>
            <h2 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">
              {t.portal.heading}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab('appointments')}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'appointments'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.portal.appointmentsTab}
              </button>
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab('treatments')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === 'treatments'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    <span>{t.portal.treatmentsTab}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('slides')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === 'slides'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Görseller (4 Slayt)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('profile')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === 'profile'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Stethoscope className="w-3.5 h-3.5" />
                    <span>{t.portal.profileTab}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('seo')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === 'seo'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{t.portal.seoTab}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('users')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === 'users'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>{t.portal.usersTab}</span>
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t.portal.signOutButton}</span>
            </button>
          </div>
        </div>

        {activeTab === 'appointments' && (
          <>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
              {(['all', 'pending', 'confirmed', 'completed', 'cancelled'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filter === tab
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'all' ? t.portal.filterAll : t.statusLabels[tab]}
                </button>
              ))}
            </div>

            {filtered.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-600">
                {t.portal.noRecords}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {filtered.map((appt) => {
                  const currentStatus = draftStatuses[appt.id] ?? appt.status;
                  const currentNote = draftNotes[appt.id] ?? '';
                  return (
                    <article
                      key={appt.id}
                      className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-[#0F5C54]">
                              {appt.trackingCode}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {appt.preferredDate} · {appt.preferredTime}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{t.treatmentLabels[appt.treatmentType]}</span>
                            <span aria-hidden="true">·</span>
                            <span className="uppercase">{appt.preferredLanguage}</span>
                          </div>
                          <h3 className="mt-1 text-lg font-semibold text-slate-900">
                            {appt.patientName}
                          </h3>
                          <p className="text-xs text-slate-600 mt-0.5 font-mono">
                            {t.portal.patientContact}: {[appt.patientPhone, appt.patientEmail].filter(Boolean).join(' · ')}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <select
                            aria-label={t.portal.updateStatusLabel}
                            value={currentStatus}
                            onChange={(e) =>
                              setDraftStatuses((prev) => ({
                                ...prev,
                                [appt.id]: e.target.value as AppointmentStatus,
                              }))
                            }
                            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-900"
                          >
                            {(['pending', 'confirmed', 'completed', 'cancelled'] as AppointmentStatus[]).map(
                              (st) => (
                                <option key={st} value={st}>
                                  {t.statusLabels[st]}
                                </option>
                              ),
                            )}
                          </select>

                          <button
                            type="button"
                            onClick={() => void handleSaveAppointment(appt)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F5C54] text-white text-xs font-medium rounded-lg hover:bg-[#0B4640] transition-colors cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{savedId === appt.id ? t.portal.saved : t.portal.saveChanges}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDeleteAppointment(appt.id)}
                            aria-label={t.portal.deleteAppointment}
                            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{t.portal.deleteAppointment}</span>
                          </button>
                        </div>
                      </div>

                      {(appt.notes || appt.clinicNote) && (
                        <div className="space-y-2">
                          {appt.notes && (
                            <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 whitespace-pre-line">
                              {appt.notes}
                            </p>
                          )}
                          {appt.clinicNote && (
                            <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-3">
                              <p className="text-[11px] font-semibold text-[#0F5C54] mb-1">
                                {t.portal.doctorReplyLabel}
                              </p>
                              <p className="text-sm text-slate-800 whitespace-pre-line">
                                {appt.clinicNote}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {appt.attachments && appt.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {appt.attachments.map((att) => (
                            <button
                              key={att.id}
                              type="button"
                              onClick={() =>
                                setViewerScan({
                                  id: att.id,
                                  label: `${appt.patientName} — ${att.originalName}`,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F5C54] bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{att.originalName}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="space-y-2">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            maxLength={1000}
                            value={currentNote}
                            onChange={(e) =>
                              setDraftNotes((prev) => ({ ...prev, [appt.id]: e.target.value }))
                            }
                            placeholder={t.portal.clinicNotePlaceholder}
                            className="flex-1 px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                          />
                          <button
                            type="button"
                            disabled={sendingReplyId === appt.id}
                            onClick={() => void handleSendReply(appt)}
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0F5C54] text-white text-xs font-medium rounded-lg hover:bg-[#0B4640] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>
                              {sendingReplyId === appt.id
                                ? t.portal.sendingReply
                                : t.portal.sendReply}
                            </span>
                          </button>
                        </div>
                        {replyFeedback[appt.id] && (
                          <p
                            role={replyFeedback[appt.id]!.type === 'error' ? 'alert' : 'status'}
                            className={`text-xs font-medium rounded-lg px-3 py-2 border ${
                              replyFeedback[appt.id]!.type === 'success'
                                ? 'text-[#0F5C54] bg-teal-50 border-teal-200'
                                : 'text-red-700 bg-red-50 border-red-200'
                            }`}
                          >
                            {replyFeedback[appt.id]!.message}
                          </p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {isAdmin && activeTab === 'treatments' && (
          <TreatmentsManager
            t={t}
            sessionToken={session.token}
            treatments={treatments}
            onTreatmentsUpdated={onTreatmentsUpdated}
            onUnauthorized={onSignOut}
          />
        )}

        {isAdmin && activeTab === 'seo' && (
          <SeoManager
            sessionToken={session.token}
            initialSeo={seo}
            onSeoUpdated={onSeoUpdated}
            onUnauthorized={onSignOut}
          />
        )}

        {isAdmin && activeTab === 'profile' && (
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5 max-w-3xl"
          >
            <div>
              <h3 className="text-lg font-semibold text-slate-900">{t.portal.profileHeading}</h3>
              <p className="mt-1 text-xs text-slate-600">{t.portal.profileSubheading}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="profName" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.fullNameLabel}
                </label>
                <input
                  id="profName"
                  type="text"
                  required
                  maxLength={100}
                  value={profileForm.fullName}
                  onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>
              <div>
                <label htmlFor="profRole" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.specialtyLabel}
                </label>
                <input
                  id="profRole"
                  type="text"
                  required
                  maxLength={120}
                  value={profileForm.roleTitle}
                  onChange={(e) => setProfileForm((p) => ({ ...p, roleTitle: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="profBio" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.portal.bioLabel}
              </label>
              <textarea
                id="profBio"
                rows={3}
                required
                maxLength={800}
                value={profileForm.bio}
                onChange={(e) => setProfileForm((p) => ({ ...p, bio: e.target.value }))}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="profCred" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.credentialsLabel}
                </label>
                <input
                  id="profCred"
                  type="text"
                  maxLength={160}
                  value={profileForm.credentials}
                  onChange={(e) => setProfileForm((p) => ({ ...p, credentials: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>
              <div>
                <label htmlFor="profExp" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.experienceLabel}
                </label>
                <input
                  id="profExp"
                  type="text"
                  maxLength={40}
                  value={profileForm.experienceYears}
                  onChange={(e) => setProfileForm((p) => ({ ...p, experienceYears: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="profWa" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.whatsappLabel}
                </label>
                <input
                  id="profWa"
                  type="text"
                  required
                  maxLength={20}
                  value={profileForm.whatsappNumber}
                  onChange={(e) => setProfileForm((p) => ({ ...p, whatsappNumber: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>
              <div>
                <label htmlFor="profPhone" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.phoneLabel}
                </label>
                <input
                  id="profPhone"
                  type="text"
                  maxLength={40}
                  value={profileForm.clinicPhone}
                  onChange={(e) => setProfileForm((p) => ({ ...p, clinicPhone: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="profAddr" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.addressLabel}
                </label>
                <input
                  id="profAddr"
                  type="text"
                  maxLength={200}
                  value={profileForm.clinicAddress}
                  onChange={(e) => setProfileForm((p) => ({ ...p, clinicAddress: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>
              <div>
                <label htmlFor="profHours" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.hoursLabel}
                </label>
                <textarea
                  id="profHours"
                  rows={2}
                  maxLength={120}
                  value={profileForm.clinicHours}
                  onChange={(e) => setProfileForm((p) => ({ ...p, clinicHours: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>
            </div>

            {profileError && (
              <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {profileError}
              </p>
            )}
            {profileSaved && (
              <p className="text-xs font-medium text-[#0F5C54] bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
                {t.portal.profileSaved}
              </p>
            )}

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F5C54] text-white text-sm font-medium rounded-lg hover:bg-[#0B4640] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingProfile ? t.portal.savingProfile : t.portal.saveProfileButton}</span>
            </button>
          </form>
        )}

        {isAdmin && activeTab === 'slides' && (
          <HeroSlidesManager
            sessionToken={session.token}
            slides={heroSlides}
            onSlidesUpdated={onHeroSlidesUpdated}
            onUnauthorized={onSignOut}
          />
        )}

        {isAdmin && activeTab === 'users' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={(e) => void handleAddUser(e)}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div>
                <h3 className="text-lg font-semibold text-slate-900">{t.portal.usersHeading}</h3>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  {t.portal.usersSubheading}
                </p>
              </div>

              <div>
                <label htmlFor="docEmail" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.emailLabel}
                </label>
                <input
                  id="docEmail"
                  type="email"
                  required
                  maxLength={120}
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder={t.portal.emailPlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>

              <div>
                <label htmlFor="docName" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.nameLabel}
                </label>
                <input
                  id="docName"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={t.portal.namePlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>

              <div>
                <label htmlFor="docRole" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.roleLabel}
                </label>
                <input
                  id="docRole"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  placeholder={t.portal.rolePlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>

              <div>
                <label htmlFor="docAccessRole" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.accessRoleLabel}
                </label>
                <select
                  id="docAccessRole"
                  value={newAccessRole}
                  onChange={(e) => setNewAccessRole(e.target.value as AccessRole)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                >
                  <option value="admin">{t.portal.roleAdminLabel}</option>
                  <option value="user">{t.portal.roleUserLabel}</option>
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {t.portal.accessRoleHint}
                </p>
              </div>

              <div>
                <label htmlFor="docPass" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.portal.passwordLabel}
                </label>
                <input
                  id="docPass"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={t.portal.passwordPlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>

              {userFormError && (
                <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {userFormError}
                </p>
              )}

              <button
                type="submit"
                disabled={addingUser}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0F5C54] text-white text-sm font-medium rounded-lg hover:bg-[#0B4640] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>{addingUser ? t.portal.addingUser : t.portal.addUserButton}</span>
              </button>
            </form>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
              {users.map((userItem) => (
                <div key={userItem.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {userItem.displayName}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 truncate">
                      {userItem.isPrimaryAdmin ? (
                        <span className="text-[#0F5C54] font-semibold">
                          {t.portal.primaryAdminLabel}
                        </span>
                      ) : (
                        <>
                          <span className="font-semibold text-[#0F5C54]">
                            {userItem.accessRole === 'admin'
                              ? t.portal.roleAdminLabel
                              : t.portal.roleUserLabel}
                          </span>
                          {' · '}
                          {userItem.roleTitle}
                        </>
                      )}{' '}
                      · <span className="font-mono">{userItem.email}</span>
                    </p>
                  </div>
                  {!userItem.isPrimaryAdmin && userItem.id !== session.user.id && (
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={t.portal.accessRoleLabel}
                        value={userItem.accessRole}
                        onChange={(e) =>
                          void handleChangeUserRole(userItem.id, e.target.value as AccessRole)
                        }
                        className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                      >
                        <option value="admin">{t.portal.roleAdminLabel}</option>
                        <option value="user">{t.portal.roleUserLabel}</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleRemoveUser(userItem.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 border border-red-200 rounded-md transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t.portal.removeUserButton}</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <SecureScanViewer
        t={t}
        sessionToken={session.token}
        scanId={viewerScan?.id || null}
        scanLabel={viewerScan?.label || ''}
        onClose={() => setViewerScan(null)}
      />
    </section>
  );
}
