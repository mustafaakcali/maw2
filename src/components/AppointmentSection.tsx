import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  MessageCircle,
  Search,
} from 'lucide-react';
import { TranslationPack } from '../i18n/translations';
import {
  AppointmentRecord,
  Language,
  UploadedScanFile,
} from '../types/clinic';
import { DiagnosticUploader } from './DiagnosticUploader';
import { SecureScanViewer } from './SecureScanViewer';
import { buildWhatsAppUrl } from './WhatsAppWidget';

interface AppointmentSectionProps {
  t: TranslationPack;
  lang: Language;
  whatsappNumber?: string;
  resetKey?: number;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+0-9\s\-()]{7,25}$/;

export function AppointmentSection({
  t,
  lang,
  whatsappNumber,
  resetKey = 0,
}: AppointmentSectionProps) {
  const [patientName, setPatientName] = useState('');
  const [patientEmail, setPatientEmail] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState<Language>(lang);
  const [notes, setNotes] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<UploadedScanFile[]>([]);
  const uploadedFilesRef = useRef<UploadedScanFile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<AppointmentRecord | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [myAppointments, setMyAppointments] = useState<AppointmentRecord[]>([]);
  const [lookupCode, setLookupCode] = useState('');
  const [lookupContact, setLookupContact] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [viewerScan, setViewerScan] = useState<{
    id: string;
    label: string;
    viewToken: string;
  } | null>(null);

  useEffect(() => {
    uploadedFilesRef.current = uploadedFiles;
  }, [uploadedFiles]);

  useEffect(() => {
    setPreferredLanguage(lang);
  }, [lang]);

  const lastResetKeyRef = useRef(0);

  useEffect(() => {
    if (resetKey === 0 || resetKey === lastResetKeyRef.current) return;
    lastResetKeyRef.current = resetKey;

    const pendingFiles = uploadedFilesRef.current;
    if (pendingFiles.length > 0) {
      for (const fileItem of pendingFiles) {
        void fetch(`/api/uploads/${encodeURIComponent(fileItem.id)}`, {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: {
            'X-Upload-Token': fileItem.uploadToken,
          },
        }).catch(() => {
          // Ignore cleanup errors if already removed server-side
        });
      }
    }

    setPatientName('');
    setPatientEmail('');
    setPatientPhone('');
    setPreferredLanguage(lang);
    setNotes('');
    setUploadedFiles([]);
    setSubmittedRecord(null);
    setCopiedCode(false);
    setFormError(null);
  }, [resetKey, lang]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const cleanName = patientName.trim().slice(0, 80);
    const cleanEmail = patientEmail.trim().toLowerCase().slice(0, 120);
    const cleanPhone = patientPhone.trim().slice(0, 25);
    const cleanNotes = notes.trim().slice(0, 1000);

    if (
      cleanName.length < 2 ||
      !EMAIL_REGEX.test(cleanEmail) ||
      (cleanPhone.length > 0 && !PHONE_REGEX.test(cleanPhone))
    ) {
      setFormError(t.appointment.validationError);
      return;
    }

    const now = new Date();
    const submittedDate = now.toISOString().slice(0, 10);
    const submittedTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    setSubmitting(true);
    try {
      const response = await fetch('/api/appointments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          patientName: cleanName,
          patientEmail: cleanEmail,
          patientPhone: cleanPhone,
          preferredLanguage,
          treatmentType: 'checkup',
          preferredDate: submittedDate,
          preferredTime: submittedTime,
          notes: cleanNotes,
          attachments: uploadedFiles.slice(0, 3).map((f) => ({
            id: f.id,
            uploadToken: f.uploadToken,
          })),
        }),
      });

      const payload = (await response.json()) as {
        appointment?: AppointmentRecord;
        error?: string;
      };

      if (!response.ok || !payload.appointment) {
        setFormError(payload.error || t.appointment.submitError);
        return;
      }

      const created = payload.appointment;
      setSubmittedRecord(created);
      setMyAppointments((prev) => [created, ...prev.filter((a) => a.id !== created.id)]);
      setNotes('');
      setUploadedFiles([]);
    } catch {
      setFormError(t.appointment.submitError);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setLookupError(null);

    const code = lookupCode.trim().toUpperCase();
    const contact = lookupContact.trim();
    if (!code || !contact) {
      setLookupError(t.appointment.lookupNotFound);
      return;
    }

    setLookingUp(true);
    try {
      const response = await fetch('/api/appointments/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackingCode: code, contact }),
      });

      const payload = (await response.json()) as {
        appointment?: AppointmentRecord;
        error?: string;
      };

      if (!response.ok || !payload.appointment) {
        setLookupError(t.appointment.lookupNotFound);
        return;
      }

      const found = payload.appointment;
      setMyAppointments((prev) => [found, ...prev.filter((a) => a.id !== found.id)]);
    } catch {
      setLookupError(t.appointment.lookupNotFound);
    } finally {
      setLookingUp(false);
    }
  }

  async function handleCancelAppointment(appt: AppointmentRecord) {
    try {
      const response = await fetch(`/api/appointments/${encodeURIComponent(appt.id)}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trackingCode: appt.trackingCode,
          contact: appt.patientEmail || appt.patientPhone,
        }),
      });
      const payload = (await response.json()) as { appointment?: AppointmentRecord };
      if (response.ok && payload.appointment) {
        setMyAppointments((prev) =>
          prev.map((item) => (item.id === appt.id ? payload.appointment! : item)),
        );
      }
    } catch {
      // Keep UI unchanged on transient network failure
    }
  }

  function handleCopyCode(code: string) {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(code).then(() => {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    });
  }

  return (
    <section id="appointment" className="py-20 bg-white border-t border-slate-200">
      <div className="max-w-6xl mx-auto px-6">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-semibold tracking-tight text-slate-900 text-balance">
            {t.appointment.heading}
          </h2>
          <p className="mt-3 text-base text-slate-600 leading-relaxed">
            {t.appointment.subheading}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Booking & Upload Form */}
          <div className="lg:col-span-7 bg-[#F8FAF9] border border-slate-200 rounded-xl p-6 sm:p-8">
            {submittedRecord ? (
              <div className="py-6 space-y-5">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-[#0F5C54] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">
                      {t.appointment.successTitle}
                    </h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                      {t.appointment.successBody}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2">
                  <p className="text-xs font-semibold text-slate-600">
                    {t.appointment.trackingCodeLabel}
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xl font-bold font-mono tracking-wider text-[#0F5C54]">
                      {submittedRecord.trackingCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(submittedRecord.trackingCode)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                    >
                      {copiedCode ? (
                        <Check className="w-3.5 h-3.5 text-[#0F5C54]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{submittedRecord.trackingCode}</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">{t.appointment.trackingCodeHint}</p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => setSubmittedRecord(null)}
                    className="px-4 py-2.5 bg-[#0F5C54] text-white text-sm font-medium rounded-lg hover:bg-[#0B4640] transition-colors cursor-pointer"
                  >
                    {t.appointment.newBookingButton}
                  </button>
                  <a
                    href={buildWhatsAppUrl(
                      `${t.hero.whatsappMessage} (${submittedRecord.trackingCode})`,
                      whatsappNumber,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-300 text-slate-800 text-sm font-medium rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 text-[#128C7E]" />
                    <span>{t.appointment.whatsappFollowUp}</span>
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="patientName" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t.appointment.patientName}
                    </label>
                    <input
                      id="patientName"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder={t.appointment.patientNamePlaceholder}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                    />
                  </div>
                  <div>
                    <label htmlFor="patientPhone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t.appointment.patientPhone}
                    </label>
                    <input
                      id="patientPhone"
                      type="tel"
                      maxLength={25}
                      value={patientPhone}
                      onChange={(e) => setPatientPhone(e.target.value)}
                      placeholder={t.appointment.patientPhonePlaceholder}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="patientEmail" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t.appointment.patientEmail}
                    </label>
                    <input
                      id="patientEmail"
                      type="email"
                      required
                      maxLength={120}
                      value={patientEmail}
                      onChange={(e) => setPatientEmail(e.target.value)}
                      placeholder={t.appointment.patientEmailPlaceholder}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                    />
                  </div>
                  <div>
                    <label htmlFor="preferredLanguage" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t.appointment.languageLabel}
                    </label>
                    <select
                      id="preferredLanguage"
                      value={preferredLanguage}
                      onChange={(e) => setPreferredLanguage(e.target.value as Language)}
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                    >
                      <option value="tr">Türkçe</option>
                      <option value="en">English</option>
                      <option value="de">Deutsch</option>
                      <option value="ar">العربية</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.appointment.notesLabel}
                  </label>
                  <textarea
                    id="notes"
                    rows={3}
                    maxLength={1000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t.appointment.notesPlaceholder}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                  />
                </div>

                <div className="pt-2 border-t border-slate-200">
                  <DiagnosticUploader
                    key={resetKey}
                    t={t}
                    files={uploadedFiles}
                    onFilesChange={setUploadedFiles}
                  />
                </div>

                {formError && (
                  <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {formError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto px-6 py-3 bg-[#0F5C54] text-white text-sm font-medium rounded-lg hover:bg-[#0B4640] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {submitting ? t.appointment.submitting : t.appointment.submitButton}
                </button>
              </form>
            )}
          </div>

          {/* Patient Lookup & Verified Appointments */}
          <div className="lg:col-span-5 space-y-5">
            <form
              onSubmit={(e) => void handleLookup(e)}
              className="border border-slate-200 rounded-xl p-5 bg-[#F8FAF9] space-y-3"
            >
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{t.appointment.lookupTitle}</h3>
                <p className="text-xs text-slate-600 mt-0.5">{t.appointment.lookupSubtitle}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  maxLength={12}
                  value={lookupCode}
                  onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
                  placeholder={t.appointment.lookupCodePlaceholder}
                  className="px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={lookupContact}
                  onChange={(e) => setLookupContact(e.target.value)}
                  placeholder={t.appointment.lookupContactPlaceholder}
                  className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
                />
              </div>

              {lookupError && (
                <p role="alert" className="text-xs text-red-700">
                  {lookupError}
                </p>
              )}

              <button
                type="submit"
                disabled={lookingUp}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F5C54] rounded-lg hover:bg-[#0B4640] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{lookingUp ? t.appointment.lookingUp : t.appointment.lookupButton}</span>
              </button>
            </form>

            <h3 className="text-lg font-semibold text-slate-900">
              {t.appointment.myAppointmentsTitle}
            </h3>

            {myAppointments.length === 0 ? (
              <div className="border border-slate-200 rounded-xl p-6 bg-[#F8FAF9] text-sm text-slate-600">
                {t.appointment.noAppointments}
              </div>
            ) : (
              <div className="space-y-4">
                {myAppointments.map((appt) => (
                  <article
                    key={appt.id}
                    className="border border-slate-200 rounded-xl p-5 bg-white space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-mono font-semibold text-[#0F5C54]">
                          {appt.trackingCode}
                        </p>
                        <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                          {t.treatmentLabels[appt.treatmentType]}
                        </h4>
                        <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                          {appt.preferredDate} · {appt.preferredTime}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          appt.status === 'confirmed'
                            ? 'text-[#0F5C54]'
                            : appt.status === 'cancelled'
                              ? 'text-red-700'
                              : appt.status === 'completed'
                                ? 'text-slate-700'
                                : 'text-amber-700'
                        }`}
                      >
                        {t.statusLabels[appt.status]}
                      </span>
                    </div>

                    {appt.clinicNote && (
                      <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3">
                        <span className="font-semibold">{t.appointment.clinicNoteLabel}: </span>
                        {appt.clinicNote}
                      </div>
                    )}

                    {appt.attachments && appt.attachments.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-slate-600">
                          {t.appointment.attachmentsLabel}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {appt.attachments.map((att) => (
                            <button
                              key={att.id}
                              type="button"
                              onClick={() =>
                                setViewerScan({
                                  id: att.id,
                                  label: att.originalName || t.appointment.viewScanButton,
                                  viewToken: att.viewToken,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#0F5C54] bg-teal-50/70 border border-teal-200 rounded-md hover:bg-teal-100/70 transition-colors cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span className="max-w-[180px] truncate">{att.originalName}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                      <a
                        href={buildWhatsAppUrl(
                          `${t.hero.whatsappMessage} (${appt.trackingCode} · ${appt.preferredDate} ${appt.preferredTime})`,
                          whatsappNumber,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#128C7E] hover:underline"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{t.appointment.whatsappFollowUp}</span>
                      </a>

                      {appt.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => void handleCancelAppointment(appt)}
                          className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                        >
                          {t.appointment.cancelButton}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <SecureScanViewer
        t={t}
        uploadToken={viewerScan?.viewToken || null}
        scanId={viewerScan?.id || null}
        scanLabel={viewerScan?.label || ''}
        onClose={() => setViewerScan(null)}
      />
    </section>
  );
}
