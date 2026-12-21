import React, { useEffect, useState } from 'react';
import { KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { TranslationPack } from '../i18n/translations';
import { DoctorSession } from '../types/clinic';

interface DoctorAuthModalProps {
  t: TranslationPack;
  open: boolean;
  onClose: () => void;
  onLoginSuccess: (session: DoctorSession) => void;
}

export function DoctorAuthModal({
  t,
  open,
  onClose,
  onLoginSuccess,
}: DoctorAuthModalProps) {
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [primaryEmail, setPrimaryEmail] = useState('mustafa_akcali@yahoo.com');
  const [checkingStatus, setCheckingStatus] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setAuthError(null);
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setCheckingStatus(true);

    fetch('/api/auth/status')
      .then((res) => res.json())
      .then((data: { needsBootstrap?: boolean; primaryEmail?: string }) => {
        if (!active) return;
        const boot = Boolean(data.needsBootstrap);
        setNeedsBootstrap(boot);
        if (data.primaryEmail) {
          setPrimaryEmail(data.primaryEmail);
        }
      })
      .catch(() => {
        if (active) setNeedsBootstrap(false);
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  async function handleBootstrapSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);

    if (password.length < 8) {
      setAuthError(t.doctorAuth.bootstrapLengthError);
      return;
    }
    if (password !== confirmPassword) {
      setAuthError(t.doctorAuth.bootstrapMismatch);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: DoctorSession['user'];
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        setAuthError(data.error || t.doctorAuth.invalidCredentials);
        return;
      }
      setPassword('');
      setConfirmPassword('');
      onLoginSuccess({ token: data.token, user: data.user });
    } catch {
      setAuthError(t.doctorAuth.invalidCredentials);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: DoctorSession['user'];
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        setAuthError(data.error || t.doctorAuth.invalidCredentials);
        return;
      }
      setEmail('');
      setPassword('');
      onLoginSuccess({ token: data.token, user: data.user });
    } catch {
      setAuthError(t.doctorAuth.invalidCredentials);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.doctorAuth.title}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 sm:p-7 space-y-5 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#0F5C54] shrink-0" />
            <h3 className="text-lg font-semibold text-slate-900">
              {needsBootstrap ? t.doctorAuth.bootstrapTitle : t.doctorAuth.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.doctorAuth.close}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          {needsBootstrap ? t.doctorAuth.bootstrapSubtitle : t.doctorAuth.subtitle}
        </p>

        {authError && (
          <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {authError}
          </p>
        )}

        {checkingStatus ? (
          <div className="py-6 text-center text-sm text-slate-500">{t.doctorAuth.signingIn}</div>
        ) : needsBootstrap ? (
          <form onSubmit={(e) => void handleBootstrapSubmit(e)} className="space-y-4">
            <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
              <span className="font-semibold">{t.doctorAuth.emailLabel}: </span>
              <span className="font-mono">{primaryEmail}</span>
            </div>

            <div>
              <label htmlFor="bootstrapPass" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.doctorAuth.bootstrapPasswordLabel}
              </label>
              <input
                id="bootstrapPass"
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.doctorAuth.passwordPlaceholder}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
              />
            </div>

            <div>
              <label htmlFor="bootstrapConfirm" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.doctorAuth.bootstrapConfirmLabel}
              </label>
              <input
                id="bootstrapConfirm"
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t.doctorAuth.passwordPlaceholder}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#0F5C54] text-white text-sm font-medium rounded-lg hover:bg-[#0B4640] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>{submitting ? t.doctorAuth.signingIn : t.doctorAuth.bootstrapButton}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleLoginSubmit(e)} className="space-y-4">
            <div>
              <label htmlFor="doctorLoginEmail" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.doctorAuth.emailLabel}
              </label>
              <input
                id="doctorLoginEmail"
                type="email"
                required
                autoComplete="off"
                maxLength={120}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t.doctorAuth.emailPlaceholder}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
              />
            </div>

            <div>
              <label htmlFor="doctorLoginPassword" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.doctorAuth.passwordLabel}
              </label>
              <input
                id="doctorLoginPassword"
                type="password"
                required
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.doctorAuth.passwordPlaceholder}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#0F5C54] text-white text-sm font-medium rounded-lg hover:bg-[#0B4640] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>{submitting ? t.doctorAuth.signingIn : t.doctorAuth.signInButton}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
