import { useState } from 'react';
import { Menu, ShieldCheck, X } from 'lucide-react';
import { TranslationPack } from '../i18n/translations';

interface ClinicHeaderProps {
  t: TranslationPack;
  isAdmin: boolean;
  onBookClick: () => void;
  onDoctorLoginClick: () => void;
}

export function ClinicHeader({ t, isAdmin, onBookClick, onDoctorLoginClick }: ClinicHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 bg-[#F8FAF9]/95 backdrop-blur-sm border-b border-slate-200/80">
      <div className="max-w-6xl mx-auto px-6 min-h-16 py-2.5 flex items-center justify-between gap-6">
        {/* Zone 1: Doctor title & specialty wordmark */}
        <a
          href="#top"
          className="flex flex-col leading-tight min-w-0 shrink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] rounded"
        >
          <span className="text-xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Dr. Öğr. Üyesi Muzaffer ASLAN
          </span>
          <span className="text-[11px] sm:text-xs font-medium text-[#0F5C54] tracking-tight mt-0.5">
            {t.nav.specialtySubtitle}
          </span>
        </a>

        {/* Zone 2: Concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a
            href="#treatments"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {t.nav.treatments}
          </a>
          <a
            href="#doctors"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {t.nav.doctors}
          </a>
          <a
            href="#kvkk"
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {t.nav.kvkk}
          </a>
        </nav>

        {/* Zone 3: Randevu Al + Hekim Girişi */}
        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href="#appointment"
            onClick={onBookClick}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-[#0F5C54] rounded-lg hover:bg-[#0B4640] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F5C54]"
          >
            {t.nav.bookCta}
          </a>
          <button
            type="button"
            onClick={onDoctorLoginClick}
            className="hidden sm:inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F5C54]"
          >
            <ShieldCheck className="w-4 h-4 text-[#0F5C54] shrink-0" />
            <span>{isAdmin ? t.nav.portal : t.nav.doctorLogin}</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="md:hidden p-2 text-slate-700 hover:text-slate-900 rounded-lg border border-slate-200 bg-white cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-6 py-4 space-y-3">
          <nav className="flex flex-col gap-3 text-sm font-medium text-slate-700">
            <a href="#treatments" onClick={() => setMobileOpen(false)} className="py-1">
              {t.nav.treatments}
            </a>
            <a href="#doctors" onClick={() => setMobileOpen(false)} className="py-1">
              {t.nav.doctors}
            </a>
            <a href="#kvkk" onClick={() => setMobileOpen(false)} className="py-1">
              {t.nav.kvkk}
            </a>
            <a
              href="#appointment"
              onClick={() => {
                setMobileOpen(false);
                onBookClick();
              }}
              className="inline-flex items-center justify-center px-4 py-2.5 text-sm font-medium text-white bg-[#0F5C54] rounded-lg"
            >
              {t.nav.bookCta}
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onDoctorLoginClick();
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-[#0F5C54]" />
              <span>{isAdmin ? t.nav.portal : t.nav.doctorLogin}</span>
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}
