import React, { useRef, useState } from 'react';
import { Image as ImageIcon, RotateCcw, Upload } from 'lucide-react';
import { HeroSlideInfo } from '../types/clinic';
import { DEFAULT_HERO_SLIDES } from './HeroSlideshow';

interface HeroSlidesManagerProps {
  sessionToken: string;
  slides: HeroSlideInfo[];
  onSlidesUpdated: (slides: HeroSlideInfo[]) => void;
  onUnauthorized: () => void;
}

const MAX_BYTES = 6 * 1024 * 1024;
const DIRECT_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const SUPPORTED_EXT = /\.(jpe?g|png|webp|bmp|gif|avif|jfif)$/i;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : result);
    };
    reader.onerror = () => reject(new Error('File read error'));
    reader.readAsDataURL(file);
  });
}

async function normalizeSlideImage(file: File): Promise<File> {
  if (DIRECT_TYPES.has(file.type.toLowerCase()) && file.size <= 3 * 1024 * 1024) {
    return file;
  }
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1920;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (!blob) {
              resolve(file);
              return;
            }
            const cleanBase = file.name.replace(/\.[^.]+$/, '') || 'hero-slide';
            resolve(new File([blob], `${cleanBase}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.88,
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

function tryParseSlidesJson(
  rawText: string,
): { slides?: HeroSlideInfo[]; error?: string } | null {
  try {
    return JSON.parse(rawText) as { slides?: HeroSlideInfo[]; error?: string };
  } catch {
    return null;
  }
}

export function HeroSlidesManager({
  sessionToken,
  slides,
  onSlidesUpdated,
  onUnauthorized,
}: HeroSlidesManagerProps) {
  const inputRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const [busySlot, setBusySlot] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const bySlot = new Map(slides.map((s) => [s.slot, s]));

  async function handleSelectFile(slot: number, fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);

    if (
      !(file.type && DIRECT_TYPES.has(file.type.toLowerCase())) &&
      !SUPPORTED_EXT.test(file.name)
    ) {
      setErrorMsg('Lütfen JPG, PNG veya WebP formatında bir görsel seçin.');
      return;
    }

    setBusySlot(slot);
    try {
      const prepared = await normalizeSlideImage(file);
      if (prepared.size > MAX_BYTES) {
        setErrorMsg('Görsel boyutu en fazla 6 MB olabilir.');
        return;
      }

      const formData = new FormData();
      formData.append('file', prepared);

      const response = await fetch(`/api/doctor/hero-slides/${slot}`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'X-Clinic-Session': sessionToken,
        },
        body: formData,
      });

      if (response.status === 401) {
        onUnauthorized();
        return;
      }

      const rawText = await response.text();
      let payload = tryParseSlidesJson(rawText);

      // Fallback to JSON Base64 if proxy intercepted multipart/form-data
      if (!payload) {
        const dataBase64 = await fileToBase64(prepared);
        const jsonRes = await fetch(`/api/doctor/hero-slides-json/${slot}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Clinic-Session': sessionToken,
          },
          body: JSON.stringify({ dataBase64 }),
        });

        if (jsonRes.status === 401) {
          onUnauthorized();
          return;
        }

        const jsonRaw = await jsonRes.text();
        payload = tryParseSlidesJson(jsonRaw);
        if (!jsonRes.ok || !payload?.slides) {
          setErrorMsg(payload?.error || 'Görsel yüklenemedi. Lütfen tekrar deneyin.');
          return;
        }
        onSlidesUpdated(payload.slides);
        setStatusMsg(`${slot}. görsel başarıyla kaydedildi.`);
        return;
      }

      if (!response.ok || !payload.slides) {
        setErrorMsg(payload.error || 'Görsel yüklenemedi. Lütfen tekrar deneyin.');
        return;
      }

      onSlidesUpdated(payload.slides);
      setStatusMsg(`${slot}. görsel başarıyla kaydedildi.`);
    } catch {
      setErrorMsg('Görsel yüklenirken bağlantı hatası oluştu.');
    } finally {
      setBusySlot(null);
      const ref = inputRefs.current[slot];
      if (ref) ref.value = '';
    }
  }

  async function handleResetSlot(slot: number) {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusySlot(slot);
    try {
      const response = await fetch(`/api/doctor/hero-slides/${slot}`, {
        method: 'DELETE',
        headers: {
          'X-Clinic-Session': sessionToken,
        },
      });
      if (response.status === 401) {
        onUnauthorized();
        return;
      }
      const payload = (await response.json()) as { slides?: HeroSlideInfo[]; error?: string };
      if (!response.ok || !payload.slides) {
        setErrorMsg(payload.error || 'Görsel sıfırlanamadı.');
        return;
      }
      onSlidesUpdated(payload.slides);
      setStatusMsg(`${slot}. görsel varsayılan görsele döndürüldü.`);
    } catch {
      setErrorMsg('İşlem sırasında hata oluştu.');
    } finally {
      setBusySlot(null);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-slate-900">
          Ana Sayfa Görselleri (4 Slayt)
        </h3>
        <p className="mt-1 text-xs text-slate-600">
          Yüklediğiniz 4 görsel <code>/data/hero</code> klasöründe ve <code>doctors.db</code>{' '}
          veritabanında saklanır; ana sayfadaki alanda sırayla otomatik olarak değişir.
        </p>
      </div>

      {errorMsg && (
        <p
          role="alert"
          className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
        >
          {errorMsg}
        </p>
      )}
      {statusMsg && (
        <p className="text-xs font-medium text-[#0F5C54] bg-teal-50 border border-teal-200 rounded-lg px-3.5 py-2.5">
          {statusMsg}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[1, 2, 3, 4].map((slot, index) => {
          const info = bySlot.get(slot);
          const isCustom = Boolean(info?.isCustom && info.url);
          const previewSrc = isCustom ? info!.url! : DEFAULT_HERO_SLIDES[index];
          const isBusy = busySlot === slot;

          return (
            <div
              key={slot}
              className="border border-slate-200 rounded-xl overflow-hidden bg-[#F8FAF9] flex flex-col"
            >
              <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
                <img
                  src={previewSrc}
                  alt={`Ana sayfa görseli ${slot}`}
                  className="w-full h-full object-cover"
                />
                <span className="absolute top-2 left-2 px-2 py-0.5 text-[11px] font-semibold bg-slate-900/70 text-white rounded">
                  Görsel {slot}
                </span>
              </div>

              <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                <p className="text-xs text-slate-600 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#0F5C54] shrink-0" />
                  <span>{isCustom ? 'Yüklenen özel görsel' : 'Varsayılan görsel'}</span>
                </p>

                <div className="flex flex-col gap-2">
                  <input
                    ref={(el) => {
                      inputRefs.current[slot] = el;
                    }}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                    onChange={(e) => void handleSelectFile(slot, e.target.files)}
                    className="hidden"
                    disabled={isBusy}
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => inputRefs.current[slot]?.click()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#0F5C54] rounded-lg hover:bg-[#0B4640] disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isBusy ? 'Yükleniyor...' : isCustom ? 'Değiştir' : 'Görsel Yükle'}</span>
                  </button>

                  {isCustom && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleResetSlot(slot)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Varsayılana Dön</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
