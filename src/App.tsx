import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Globe,
  MessageCircle,
  Stethoscope,
} from 'lucide-react';
import { AppointmentSection } from './components/AppointmentSection';
import { ClinicHeader } from './components/ClinicHeader';
import { DoctorAuthModal } from './components/DoctorAuthModal';
import { DoctorPortal } from './components/DoctorPortal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HeroSlideshow } from './components/HeroSlideshow';
import { buildWhatsAppUrl, WhatsAppWidget } from './components/WhatsAppWidget';
import { TRANSLATIONS } from './i18n/translations';
import {
  DoctorProfile,
  DoctorSession,
  HeroSlideInfo,
  Language,
  SeoSettings,
  TreatmentItemRecord,
} from './types/clinic';

const DOCTOR_PORTRAIT_IMG = '/src/assets/images/surgeon_portrait_clean_1797538899602.jpg';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel: string;
}

function ResilientImage({ src, alt, className = '', fallbackLabel }: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-teal-50/60 border border-slate-200 p-8 text-center ${className}`}
      >
        <Stethoscope className="w-8 h-8 text-[#0F5C54] mb-2" />
        <span className="text-sm font-medium text-slate-700">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

const LANGUAGES: Array<{ code: Language; label: string }> = [
  { code: 'tr', label: 'Türkçe' },
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
  { code: 'ar', label: 'العربية' },
];

export default function App() {
  const [lang, setLang] = useState<Language>('tr');
  const [doctorSession, setDoctorSession] = useState<DoctorSession | null>(null);
  const [doctorPortalView, setDoctorPortalView] = useState(false);
  const [doctorModalOpen, setDoctorModalOpen] = useState(false);
  const [doctorProfile, setDoctorProfile] = useState<DoctorProfile | null>(null);
  const [heroSlides, setHeroSlides] = useState<HeroSlideInfo[]>([]);
  const [treatments, setTreatments] = useState<TreatmentItemRecord[]>([]);
  const [seoSettings, setSeoSettings] = useState<SeoSettings | null>(null);
  const [bookingResetKey, setBookingResetKey] = useState(0);

  useEffect(() => {
    let active = true;
    fetch('/api/clinic/public')
      .then((res) => res.json())
      .then(
        (data: {
          profile?: DoctorProfile;
          treatments?: TreatmentItemRecord[];
          seo?: SeoSettings;
        }) => {
          if (!active) return;
          if (data.profile) {
            setDoctorProfile(data.profile);
          }
          if (Array.isArray(data.treatments)) {
            setTreatments(data.treatments);
          }
          if (data.seo) {
            setSeoSettings(data.seo);
          }
        },
      )
      .catch(() => {
        // Fallback to static localized copy when offline
      });
    fetch('/api/hero-slides')
      .then((res) => res.json())
      .then((data: { slides?: HeroSlideInfo[] }) => {
        if (active && Array.isArray(data.slides)) {
          setHeroSlides(data.slides);
        }
      })
      .catch(() => {
        // Fallback to default clinic slides when offline
      });
    return () => {
      active = false;
    };
  }, []);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = t.dir;
  }, [lang, t.dir]);

  useEffect(() => {
    if (!seoSettings) return;

    const setMeta = (selector: string, attrName: 'name' | 'property', key: string, content: string) => {
      let el = document.head.querySelector(selector) as HTMLMetaElement | null;
      if (!content) {
        if (el) el.remove();
        return;
      }
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const title = seoSettings.metaTitle?.trim();
    if (title) {
      document.title = title;
      setMeta('meta[property="og:title"]', 'property', 'og:title', title);
      setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title);
    }

    const description = seoSettings.metaDescription?.trim();
    if (description) {
      setMeta('meta[name="description"]', 'name', 'description', description);
      setMeta('meta[property="og:description"]', 'property', 'og:description', description);
      setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description);
    }

    setMeta('meta[name="keywords"]', 'name', 'keywords', seoSettings.keywords?.trim() || '');
    setMeta(
      'meta[name="robots"]',
      'name',
      'robots',
      seoSettings.allowIndexing === false ? 'noindex, nofollow' : 'index, follow',
    );
    setMeta(
      'meta[name="google-site-verification"]',
      'name',
      'google-site-verification',
      seoSettings.googleVerificationCode?.trim() || '',
    );

    const canonicalBase = (seoSettings.siteUrl || window.location.origin).replace(/\/+$/, '');
    const ogUrl = canonicalBase || `${window.location.origin}${window.location.pathname}`;
    let canonicalLink = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', ogUrl);
    setMeta('meta[property="og:url"]', 'property', 'og:url', ogUrl);
    setMeta(
      'meta[property="og:site_name"]',
      'property',
      'og:site_name',
      doctorProfile?.fullName || 'Dr. Öğr. Üyesi Muzaffer ASLAN',
    );

    const ogLocaleMap: Record<Language, string> = {
      tr: 'tr_TR',
      en: 'en_US',
      de: 'de_DE',
      ar: 'ar_SA',
    };
    setMeta('meta[property="og:locale"]', 'property', 'og:locale', ogLocaleMap[lang]);

    const rawOgImage = seoSettings.ogImageUrl?.trim();
    const ogImage = rawOgImage || `${canonicalBase}/src/assets/images/hero_dental_clinic_1797536331780.jpg`;
    setMeta('meta[property="og:image"]', 'property', 'og:image', ogImage);
    setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', ogImage);

    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Dentist',
      name: doctorProfile?.fullName || 'Dr. Öğr. Üyesi Muzaffer ASLAN',
      description: description || undefined,
      url: ogUrl,
      image: ogImage,
      telephone: doctorProfile?.clinicPhone || t.footer.phone,
      email: 'info@drmuzafferaslan.com',
      medicalSpecialty: ['Dentistry', 'OralAndMaxillofacialSurgery'],
      address: {
        '@type': 'PostalAddress',
        streetAddress: doctorProfile?.clinicAddress || t.footer.address,
        addressLocality: seoSettings.schemaDistrict || 'Beşiktaş',
        addressRegion: seoSettings.schemaCity || 'İstanbul',
        postalCode: seoSettings.schemaPostalCode || '34335',
        addressCountry: 'TR',
      },
      availableService: treatments.map((item) => ({
        '@type': 'MedicalProcedure',
        name: item.title,
        description: item.description,
      })),
    };

    let ldScript = document.head.querySelector('#clinic-jsonld') as HTMLScriptElement | null;
    if (!ldScript) {
      ldScript = document.createElement('script');
      ldScript.id = 'clinic-jsonld';
      ldScript.type = 'application/ld+json';
      document.head.appendChild(ldScript);
    }
    ldScript.textContent = JSON.stringify(jsonLd);
  }, [seoSettings, doctorProfile, treatments, lang, t.footer.address, t.footer.phone]);

  const isDoctorSignedIn = Boolean(doctorSession?.token);

  function handleDoctorLoginClick() {
    if (isDoctorSignedIn) {
      setDoctorPortalView(true);
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    setDoctorModalOpen(true);
  }

  function handleBookClick() {
    setBookingResetKey((prev) => prev + 1);
  }

  function handleLoginSuccess(session: DoctorSession) {
    setDoctorSession(session);
    setDoctorModalOpen(false);
    setDoctorPortalView(true);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  const handleDoctorSignOut = useCallback(() => {
    setDoctorSession(null);
    setDoctorPortalView(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleProfileUpdated = useCallback((updated: DoctorProfile) => {
    setDoctorProfile(updated);
  }, []);

  const handleHeroSlidesUpdated = useCallback((updated: HeroSlideInfo[]) => {
    setHeroSlides(updated);
  }, []);

  const handleTreatmentsUpdated = useCallback((updated: TreatmentItemRecord[]) => {
    setTreatments(updated);
  }, []);

  const handleSeoUpdated = useCallback((updated: SeoSettings) => {
    setSeoSettings(updated);
  }, []);

  const displayDoctorName =
    lang === 'tr' && doctorProfile?.fullName ? doctorProfile.fullName : t.doctors.leadName;
  const displayDoctorRole =
    lang === 'tr' && doctorProfile?.roleTitle ? doctorProfile.roleTitle : t.doctors.leadRole;
  const displayDoctorBio =
    lang === 'tr' && doctorProfile?.bio ? doctorProfile.bio : t.doctors.leadBio;
  const displayDoctorCredentials =
    lang === 'tr' && doctorProfile?.credentials
      ? doctorProfile.credentials
      : t.doctors.leadCredentials;

  const displayAddress =
    lang === 'tr' && doctorProfile?.clinicAddress
      ? doctorProfile.clinicAddress
      : t.footer.address;
  const displayHours =
    lang === 'tr' && doctorProfile?.clinicHours ? doctorProfile.clinicHours : t.footer.hours;
  const displayPhone =
    doctorProfile?.clinicPhone ? doctorProfile.clinicPhone : t.footer.phone;

  if (doctorSession && doctorPortalView) {
    return (
      <ErrorBoundary>
        <div id="top" dir={t.dir} className="min-h-screen bg-[#F8FAF9] text-slate-900">
          <div className="bg-white border-b border-slate-200">
            <div className="max-w-6xl mx-auto px-6 h-14 flex items-center justify-between gap-4">
              <span className="text-sm font-semibold text-slate-900">
                Dr. Öğr. Üyesi Muzaffer ASLAN · {t.portal.heading}
              </span>
              <button
                type="button"
                onClick={() => {
                  setDoctorPortalView(false);
                  window.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Siteye Dön</span>
              </button>
            </div>
          </div>

          <main>
            <DoctorPortal
              t={t}
              session={doctorSession}
              heroSlides={heroSlides}
              treatments={treatments}
              seo={seoSettings}
              onSignOut={handleDoctorSignOut}
              onProfileUpdated={handleProfileUpdated}
              onHeroSlidesUpdated={handleHeroSlidesUpdated}
              onTreatmentsUpdated={handleTreatmentsUpdated}
              onSeoUpdated={handleSeoUpdated}
            />
          </main>
        </div>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div id="top" dir={t.dir} className="min-h-screen bg-[#F8FAF9] text-slate-900">
        <ClinicHeader
          t={t}
          isAdmin={isDoctorSignedIn}
          onBookClick={handleBookClick}
          onDoctorLoginClick={handleDoctorLoginClick}
        />

        <main>
          {/* Hero Full-Width Slideshow & Intro */}
          <section className="pb-14 lg:pb-16">
            <div className="max-w-6xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs font-medium text-slate-600">{t.hero.eyebrow}</p>

              <div
                role="group"
                aria-label="Language selector"
                className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
              >
                <Globe className="w-3.5 h-3.5 text-slate-600 mx-2 shrink-0" aria-hidden="true" />
                {LANGUAGES.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLang(item.code)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      lang === item.code
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full px-4 sm:px-6">
              <HeroSlideshow
                slides={heroSlides}
                altBase="Dr. Muzaffer Aslan Clinic"
                fallbackLabel="Dr. Muzaffer Aslan Clinic"
              />
            </div>

            <div className="w-full px-4 sm:px-6 pt-10 lg:pt-12">
              <div className="mx-auto text-center">
                <h1 className="w-full text-5xl leading-[1.15] font-semibold tracking-tight text-slate-900">
                  {t.hero.title}
                </h1>
                <p className="mt-4 w-full text-base text-slate-600 leading-relaxed mx-auto">
                  {t.hero.subtitle}
                </p>

                <div className="mt-7 flex flex-wrap items-center justify-center gap-4">
                  <a
                    href="#appointment"
                    onClick={handleBookClick}
                    className="inline-flex items-center justify-center px-6 py-3.5 text-sm font-medium text-white bg-[#0F5C54] rounded-lg hover:bg-[#0B4640] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0F5C54]"
                  >
                    {t.hero.primaryCta}
                  </a>

                  <a
                    href={buildWhatsAppUrl(t.hero.whatsappMessage, doctorProfile?.whatsappNumber)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="w-4 h-4 text-[#128C7E]" />
                    <span>{t.hero.whatsappCta}</span>
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* Treatments Asymmetric Grid */}
          <section id="treatments" className="py-20 bg-white border-t border-slate-200">
            <div className="max-w-6xl mx-auto px-6">
              <div className="max-w-2xl">
                <h2 className="text-3xl font-semibold tracking-tight text-slate-900 text-balance">
                  {t.treatments.heading}
                </h2>
                <p className="mt-3 text-base text-slate-600 leading-relaxed">
                  {t.treatments.subheading}
                </p>
              </div>

              <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6">
                {lang === 'tr' && treatments.length > 0
                  ? treatments.map((item) => (
                      <article
                        key={item.id}
                        className="p-7 rounded-xl border border-slate-200 bg-[#F8FAF9] flex flex-col justify-between gap-4"
                      >
                        <div>
                          <span className="text-sm font-mono tabular-nums font-semibold text-[#0F5C54]">
                            {item.codeLabel}
                          </span>
                          <h3 className="mt-3 text-xl font-semibold text-slate-900">{item.title}</h3>
                          <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      </article>
                    ))
                  : t.treatments.items.map((item) => (
                      <article
                        key={item.key}
                        className="p-7 rounded-xl border border-slate-200 bg-[#F8FAF9] flex flex-col justify-between gap-4"
                      >
                        <div>
                          <span className="text-sm font-mono tabular-nums font-semibold text-[#0F5C54]">
                            {item.index}
                          </span>
                          <h3 className="mt-3 text-xl font-semibold text-slate-900">{item.title}</h3>
                          <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                      </article>
                    ))}
              </div>
            </div>
          </section>

          {/* Clinical Physician */}
          <section id="doctors" className="py-20 bg-white border-t border-slate-200">
            <div className="max-w-6xl mx-auto px-6">
              <div className="max-w-2xl">
                <h2 className="text-3xl font-semibold tracking-tight text-slate-900 text-balance">
                  {t.doctors.heading}
                </h2>
                <p className="mt-3 text-base text-slate-600 leading-relaxed">
                  {t.doctors.subheading}
                </p>
              </div>

              <div className="mt-12">
                <div className="max-w-4xl border border-slate-200 rounded-xl overflow-hidden bg-[#F8FAF9] grid grid-cols-1 sm:grid-cols-12">
                  <div className="sm:col-span-5 aspect-[3/4] sm:aspect-auto">
                    <ResilientImage
                      src={DOCTOR_PORTRAIT_IMG}
                      alt={displayDoctorName}
                      fallbackLabel={displayDoctorName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="sm:col-span-7 p-7 flex flex-col justify-center">
                    <p className="text-xs font-medium text-[#0F5C54]">{displayDoctorRole}</p>
                    <h3 className="mt-1.5 text-2xl font-semibold text-slate-900">
                      {displayDoctorName}
                    </h3>
                    <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                      {displayDoctorBio}
                    </p>
                    <p className="mt-5 pt-4 border-t border-slate-200 text-xs text-slate-500">
                      {displayDoctorCredentials}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Online Appointment & Panoramic X-Ray Upload */}
          <AppointmentSection
            t={t}
            lang={lang}
            whatsappNumber={doctorProfile?.whatsappNumber}
            resetKey={bookingResetKey}
          />

          {/* KVKK Disclosure */}
          <section id="kvkk" className="py-16 sm:py-20 bg-[#F4F7FA] border-t border-slate-200 scroll-mt-20">
            <div className="max-w-6xl mx-auto px-6">
              <div className="max-w-3xl">
                <p className="text-xs sm:text-sm font-semibold text-[#0F5C54]">
                  {t.kvkk.eyebrow}
                </p>
                <h2 className="mt-1.5 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance">
                  {t.kvkk.heading}
                </h2>
                <p className="mt-3 text-base text-slate-600 leading-relaxed">
                  {t.kvkk.subheading}
                </p>
              </div>

              <div className="mt-10 pt-10 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    {t.kvkk.purposesTitle}
                  </h3>
                  <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                    {t.kvkk.purposesBody}
                  </p>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">
                    {t.kvkk.securityTitle}
                  </h3>
                  <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                    {t.kvkk.securityBody}
                  </p>
                </div>
              </div>

              <div className="mt-10 pt-10 border-t border-slate-200">
                <h3 className="text-lg font-semibold text-slate-900">
                  {t.kvkk.rightsHeading}
                </h3>
                <ul className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-3">
                  {t.kvkk.rights.map((right) => (
                    <li
                      key={right.index}
                      className="flex items-start gap-2 text-sm text-slate-600 leading-relaxed"
                    >
                      <span className="font-mono tabular-nums text-slate-500 shrink-0">
                        {right.index}
                      </span>
                      <span>{right.text}</span>
                    </li>
                  ))}
                </ul>

                <p className="mt-8 text-xs sm:text-sm text-slate-600">
                  {t.kvkk.contactPrefix}{' '}
                  <a
                    href="mailto:info@drmuzafferaslan.com"
                    className="font-semibold text-slate-900 hover:text-[#0F5C54] transition-colors"
                  >
                    info@drmuzafferaslan.com
                  </a>
                  {' · '}
                  <span>{displayAddress}</span>
                </p>
              </div>
            </div>
          </section>
        </main>

        {/* Quiet Footer */}
        <footer className="bg-slate-900 text-slate-300 py-14 border-t border-slate-800">
          <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row justify-between gap-8">
            <div className="space-y-2 max-w-md">
              <p className="text-lg font-bold tracking-tight text-white">
                {doctorProfile?.fullName || 'Dr. Muzaffer Aslan'}
              </p>
              <p className="text-sm text-slate-400">{displayAddress}</p>
              <p className="text-sm text-slate-400 font-mono tabular-nums whitespace-pre-line">
                {displayHours}
              </p>
              <p className="text-sm text-slate-400 font-mono tabular-nums">
                {displayPhone}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
              <div className="flex items-center gap-2">
                {LANGUAGES.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => setLang(item.code)}
                    className={`px-2.5 py-1 text-xs rounded transition-colors cursor-pointer ${
                      lang === item.code
                        ? 'bg-slate-700 text-white font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {item.code.toUpperCase()}
                  </button>
                ))}
              </div>
              <a
                href={buildWhatsAppUrl(t.whatsapp.defaultMessage, doctorProfile?.whatsappNumber)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-xs font-medium text-teal-300 hover:text-teal-200"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{t.whatsapp.floatingLabel}</span>
              </a>
            </div>
          </div>

          <div className="max-w-6xl mx-auto px-6 mt-10 pt-6 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
            <span>{t.footer.copyright}</span>
            <a href="#kvkk" className="text-slate-400 hover:text-white transition-colors">
              {t.nav.kvkk}
            </a>
          </div>
        </footer>

        <DoctorAuthModal
          t={t}
          open={doctorModalOpen}
          onClose={() => setDoctorModalOpen(false)}
          onLoginSuccess={handleLoginSuccess}
        />

        <WhatsAppWidget t={t} whatsappNumber={doctorProfile?.whatsappNumber} />
      </div>
    </ErrorBoundary>
  );
}
