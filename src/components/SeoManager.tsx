import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Save,
  Search,
} from 'lucide-react';
import { SeoSettings } from '../types/clinic';

interface SeoManagerProps {
  sessionToken: string;
  initialSeo: SeoSettings | null;
  onSeoUpdated: (seo: SeoSettings) => void;
  onUnauthorized: () => void;
}

const DEFAULT_SEO_FORM: SeoSettings = {
  metaTitle: 'Dr. Öğr. Üyesi Muzaffer ASLAN | Beşiktaş Diş & İmplant',
  metaDescription:
    "Beşiktaş İstanbul'da zigoma implant, dijital implantoloji ve çene cerrahisi. Online randevu alın, panoramik röntgen gönderip aynı gün ön değerlendirme alın.",
  keywords:
    'beşiktaş diş hekimi, zigoma implant istanbul, dijital implantoloji, çene cerrahisi, muzaffer aslan, gömülü diş tedavisi, çene botoksu',
  siteUrl: 'https://drmuzafferaslan.com',
  ogImageUrl: '',
  googleVerificationCode: '',
  allowIndexing: true,
  schemaCity: 'İstanbul',
  schemaDistrict: 'Beşiktaş',
  schemaPostalCode: '34335',
};

function extractVerificationToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/content=["']([^"']+)["']/i);
  return (match ? match[1] : trimmed).trim().slice(0, 160);
}

function normalizeDisplayHost(rawUrl: string): string {
  const cleaned = rawUrl.trim().replace(/\/+$/, '');
  if (!cleaned) return 'https://drmuzafferaslan.com';
  return /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
}

export function SeoManager({
  sessionToken,
  initialSeo,
  onSeoUpdated,
  onUnauthorized,
}: SeoManagerProps) {
  const [form, setForm] = useState<SeoSettings>(initialSeo ?? DEFAULT_SEO_FORM);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'sitemap' | 'robots' | null>(null);

  useEffect(() => {
    if (initialSeo) {
      setForm(initialSeo);
    }
  }, [initialSeo]);

  const titleLen = form.metaTitle.trim().length;
  const descLen = form.metaDescription.trim().length;
  const keywordList = form.keywords
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  const normalizedSiteUrl = normalizeDisplayHost(form.siteUrl);
  const isHttps = normalizedSiteUrl.toLowerCase().startsWith('https://');
  const sitemapUrl = `${normalizedSiteUrl}/sitemap.xml`;
  const robotsUrl = `${normalizedSiteUrl}/robots.txt`;

  const checks = [
    {
      label: 'SEO Başlığı (30–60 karakter ideal)',
      ok: titleLen >= 30 && titleLen <= 60,
      hint: `${titleLen} karakter`,
    },
    {
      label: 'Meta Açıklama (120–160 karakter ideal)',
      ok: descLen >= 120 && descLen <= 160,
      hint: `${descLen} karakter`,
    },
    {
      label: 'En az 3 hedef anahtar kelime tanımlı',
      ok: keywordList.length >= 3,
      hint: `${keywordList.length} kelime`,
    },
    {
      label: 'HTTPS alan adı (canonical URL) ayarlı',
      ok: isHttps && normalizedSiteUrl.includes('.'),
      hint: isHttps ? 'HTTPS' : 'HTTP',
    },
    {
      label: 'Google dizine ekleme (index, follow) açık',
      ok: form.allowIndexing,
      hint: form.allowIndexing ? 'Açık' : 'Kapalı',
    },
    {
      label: 'Google Search Console doğrulama kodu eklendi',
      ok: form.googleVerificationCode.trim().length >= 8,
      hint: form.googleVerificationCode.trim() ? 'Tanımlı' : 'Önerilir',
    },
  ];
  const score = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);

  async function handleCopy(kind: 'sitemap' | 'robots', value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      setTimeout(() => setCopiedKey((curr) => (curr === kind ? null : curr)), 2000);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);

    if (form.metaTitle.trim().length < 10 || form.metaDescription.trim().length < 30) {
      setError('Lütfen en az 10 karakterlik SEO başlığı ve en az 30 karakterlik meta açıklama girin.');
      return;
    }

    const payload: SeoSettings = {
      ...form,
      metaTitle: form.metaTitle.trim(),
      metaDescription: form.metaDescription.trim(),
      keywords: form.keywords.trim(),
      siteUrl: normalizedSiteUrl,
      ogImageUrl: form.ogImageUrl.trim(),
      googleVerificationCode: extractVerificationToken(form.googleVerificationCode),
      schemaCity: form.schemaCity.trim() || 'İstanbul',
      schemaDistrict: form.schemaDistrict.trim() || 'Beşiktaş',
      schemaPostalCode: form.schemaPostalCode.trim(),
    };

    setSaving(true);
    try {
      const res = await fetch('/api/doctor/seo/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Clinic-Session': sessionToken,
        },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const rawText = await res.text();
      let data: { seo?: SeoSettings; error?: string } = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as { seo?: SeoSettings; error?: string };
        } catch {
          setError(`SEO ayarları kaydedilemedi. (HTTP ${res.status})`);
          return;
        }
      }
      if (!res.ok || !data.seo) {
        setError(data.error || `SEO ayarları kaydedilemedi. (HTTP ${res.status})`);
        return;
      }
      setForm(data.seo);
      onSeoUpdated(data.seo);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      setError('SEO ayarları kaydedilirken bağlantı hatası oluştu.');
    } finally {
      setSaving(false);
    }
  }

  const titleCounterColor =
    titleLen >= 30 && titleLen <= 60
      ? 'text-[#0F5C54]'
      : titleLen > 60
        ? 'text-red-600'
        : 'text-amber-700';
  const descCounterColor =
    descLen >= 120 && descLen <= 160
      ? 'text-[#0F5C54]'
      : descLen > 160
        ? 'text-red-600'
        : 'text-amber-700';

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Live Google Search Snippet Preview */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">
              Google Arama Görünümü Önizlemesi
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              Ayarlarınız kaydedildiğinde sitedeki meta etiketleri, Schema.org Dentist verisi,
              sitemap.xml ve robots.txt otomatik güncellenir.
            </p>
          </div>
          <div className="shrink-0 text-left sm:text-right">
            <span className="text-xs font-medium text-slate-500 block">SEO Hazırlık Puanı</span>
            <span className="text-2xl font-bold font-mono tabular-nums text-[#0F5C54]">
              {score}%
            </span>
          </div>
        </div>

        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#0F5C54] transition-all duration-300"
            style={{ width: `${score}%` }}
          />
        </div>

        <div className="p-4 sm:p-5 rounded-lg border border-slate-200 bg-[#F8FAF9] space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Globe className="w-3.5 h-3.5 text-[#0F5C54] shrink-0" />
            <span className="truncate">{normalizedSiteUrl}</span>
          </div>
          <p className="text-lg font-medium text-[#1a0dab] leading-snug line-clamp-1">
            {form.metaTitle.trim() || 'Sayfa başlığı girin'}
          </p>
          <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
            {form.metaDescription.trim() ||
              'Google arama sonuçlarında görünecek kısa ve açıklayıcı klinik tanımını yazın.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          {checks.map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white"
            >
              <span className="flex items-center gap-2 text-slate-700 min-w-0">
                {item.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0F5C54] shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                )}
                <span className="truncate">{item.label}</span>
              </span>
              <span className="font-mono tabular-nums text-slate-500 shrink-0">{item.hint}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Editable SEO Settings Form */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5"
      >
        <div className="flex items-center gap-2">
          <Search className="w-4 h-4 text-[#0F5C54]" />
          <h3 className="text-lg font-semibold text-slate-900">Google &amp; SEO Ayarları</h3>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label htmlFor="seoTitle" className="text-xs font-semibold text-slate-700">
              SEO Başlığı (Title)
            </label>
            <span className={`text-xs font-mono tabular-nums font-medium ${titleCounterColor}`}>
              {titleLen} / 60
            </span>
          </div>
          <input
            id="seoTitle"
            type="text"
            required
            maxLength={120}
            value={form.metaTitle}
            onChange={(e) => setForm((p) => ({ ...p, metaTitle: e.target.value }))}
            placeholder="Dr. Öğr. Üyesi Muzaffer ASLAN | Beşiktaş Diş & İmplant"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Önerilen: Şehir/semt + uzmanlık + hekim adı (30–60 karakter).
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label htmlFor="seoDesc" className="text-xs font-semibold text-slate-700">
              Meta Açıklama (Description)
            </label>
            <span className={`text-xs font-mono tabular-nums font-medium ${descCounterColor}`}>
              {descLen} / 160
            </span>
          </div>
          <textarea
            id="seoDesc"
            rows={3}
            required
            maxLength={320}
            value={form.metaDescription}
            onChange={(e) => setForm((p) => ({ ...p, metaDescription: e.target.value }))}
            placeholder="Sunulan tedavileri, konumu ve online randevu avantajını 1-2 cümleyle özetleyin..."
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
          />
        </div>

        <div>
          <label htmlFor="seoKeywords" className="block text-xs font-semibold text-slate-700 mb-1">
            Hedef Anahtar Kelimeler (virgülle ayırın)
          </label>
          <input
            id="seoKeywords"
            type="text"
            maxLength={500}
            value={form.keywords}
            onChange={(e) => setForm((p) => ({ ...p, keywords: e.target.value }))}
            placeholder="beşiktaş diş hekimi, zigoma implant istanbul, çene cerrahisi"
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="seoSiteUrl" className="block text-xs font-semibold text-slate-700 mb-1">
              Ana Site Adresi (Canonical URL)
            </label>
            <input
              id="seoSiteUrl"
              type="text"
              maxLength={200}
              value={form.siteUrl}
              onChange={(e) => setForm((p) => ({ ...p, siteUrl: e.target.value }))}
              placeholder="https://drmuzafferaslan.com"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
            />
          </div>
          <div>
            <label htmlFor="seoOgImage" className="block text-xs font-semibold text-slate-700 mb-1">
              Paylaşım Görseli URL (İsteğe bağlı)
            </label>
            <input
              id="seoOgImage"
              type="text"
              maxLength={300}
              value={form.ogImageUrl}
              onChange={(e) => setForm((p) => ({ ...p, ogImageUrl: e.target.value }))}
              placeholder="Boş bırakılırsa ana slayt görseli kullanılır"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="seoCity" className="block text-xs font-semibold text-slate-700 mb-1">
              Şehir (Yerel SEO)
            </label>
            <input
              id="seoCity"
              type="text"
              maxLength={60}
              value={form.schemaCity}
              onChange={(e) => setForm((p) => ({ ...p, schemaCity: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
            />
          </div>
          <div>
            <label htmlFor="seoDistrict" className="block text-xs font-semibold text-slate-700 mb-1">
              İlçe / Semt (Yerel SEO)
            </label>
            <input
              id="seoDistrict"
              type="text"
              maxLength={60}
              value={form.schemaDistrict}
              onChange={(e) => setForm((p) => ({ ...p, schemaDistrict: e.target.value }))}
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
            />
          </div>
          <div>
            <label htmlFor="seoPostal" className="block text-xs font-semibold text-slate-700 mb-1">
              Posta Kodu
            </label>
            <input
              id="seoPostal"
              type="text"
              maxLength={16}
              value={form.schemaPostalCode}
              onChange={(e) => setForm((p) => ({ ...p, schemaPostalCode: e.target.value }))}
              placeholder="34335"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="seoGsc" className="block text-xs font-semibold text-slate-700 mb-1">
            Google Search Console Doğrulama Kodu
          </label>
          <input
            id="seoGsc"
            type="text"
            maxLength={300}
            value={form.googleVerificationCode}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                googleVerificationCode: e.target.value,
              }))
            }
            placeholder="Google Search Console meta etiketinin content değerini (veya tüm etiketi) yapıştırın"
            className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F5C54]"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            search.google.com/search-console adresinden &ldquo;HTML etiketi&rdquo; yöntemini seçip
            kodu buraya yapıştırabilirsiniz.
          </p>
        </div>

        <label className="flex items-start gap-3 p-3.5 rounded-lg border border-slate-200 bg-[#F8FAF9] cursor-pointer">
          <input
            type="checkbox"
            checked={form.allowIndexing}
            onChange={(e) => setForm((p) => ({ ...p, allowIndexing: e.target.checked }))}
            className="mt-0.5 w-4 h-4 accent-[#0F5C54] rounded cursor-pointer"
          />
          <span className="text-xs text-slate-700 leading-relaxed">
            <span className="font-semibold text-slate-900 block">
              Arama motorlarının siteyi dizine eklemesine izin ver (index, follow)
            </span>
            Google aramalarında görünmek için bu seçeneğin işaretli olması gerekir.
          </span>
        </label>

        {error && (
          <p
            role="alert"
            className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
          >
            {error}
          </p>
        )}
        {saved && (
          <p className="text-xs font-medium text-[#0F5C54] bg-teal-50 border border-teal-200 rounded-lg px-3.5 py-2.5">
            SEO ayarları kaydedildi ve siteye uygulandı.
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F5C54] text-white text-sm font-medium rounded-lg hover:bg-[#0B4640] disabled:opacity-60 transition-colors cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Kaydediliyor...' : 'SEO Ayarlarını Kaydet'}</span>
        </button>
      </form>

      {/* Sitemap & Robots Links for Google Search Console */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Site Haritası &amp; Google Search Console Bağlantıları
          </h3>
          <p className="mt-0.5 text-xs text-slate-600">
            Google Search Console&rsquo;da <strong>Site Haritaları</strong> bölümüne aşağıdaki{' '}
            <code className="font-mono">sitemap.xml</code> adresini ekleyin.
          </p>
        </div>

        <div className="space-y-2.5">
          {[
            { key: 'sitemap' as const, label: 'Site Haritası (Sitemap)', url: sitemapUrl, href: '/sitemap.xml' },
            { key: 'robots' as const, label: 'Tarama İzni (Robots.txt)', url: robotsUrl, href: '/robots.txt' },
          ].map((item) => (
            <div
              key={item.key}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 bg-[#F8FAF9]"
            >
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-slate-500 block">{item.label}</span>
                <span className="text-xs font-mono text-slate-900 break-all">{item.url}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopy(item.key, item.url)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                >
                  {copiedKey === item.key ? (
                    <Check className="w-3.5 h-3.5 text-[#0F5C54]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === item.key ? 'Kopyalandı' : 'Kopyala'}</span>
                </button>
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F5C54] bg-white border border-teal-200 rounded-md hover:bg-teal-50"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Aç</span>
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
