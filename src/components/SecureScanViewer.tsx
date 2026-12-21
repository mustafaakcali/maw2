import { useEffect, useState } from 'react';
import { Contrast, Download, RotateCcw, SunMoon, X } from 'lucide-react';
import { TranslationPack } from '../i18n/translations';

interface SecureScanViewerProps {
  t: TranslationPack;
  sessionToken?: string | null;
  uploadToken?: string | null;
  scanId: string | null;
  scanLabel: string;
  onClose: () => void;
}

export function SecureScanViewer({
  t,
  sessionToken,
  uploadToken,
  scanId,
  scanLabel,
  onClose,
}: SecureScanViewerProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [invert, setInvert] = useState(false);
  const [highContrast, setHighContrast] = useState(false);

  useEffect(() => {
    if (!scanId) return;
    let active = true;
    let createdUrl: string | null = null;

    async function fetchScan() {
      setLoading(true);
      setError(false);
      setObjectUrl(null);
      try {
        const headers: Record<string, string> = {};
        if (sessionToken) {
          headers['X-Clinic-Session'] = sessionToken;
        }
        if (uploadToken) {
          headers['X-Upload-Token'] = uploadToken;
        }

        const res = await fetch(`/api/uploads/${encodeURIComponent(scanId!)}`, {
          headers,
        });
        if (!res.ok) {
          if (active) setError(true);
          return;
        }
        const blob = await res.blob();
        createdUrl = URL.createObjectURL(blob);
        if (active) {
          setMimeType(blob.type);
          setObjectUrl(createdUrl);
        } else {
          URL.revokeObjectURL(createdUrl);
        }
      } catch {
        if (active) setError(true);
      } finally {
        if (active) setLoading(false);
      }
    }

    void fetchScan();

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [scanId, sessionToken, uploadToken]);

  if (!scanId) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.viewer.title}
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-4xl w-full overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-white truncate">{t.viewer.title}</h3>
            <p className="text-xs text-slate-400 truncate mt-0.5">{scanLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.viewer.close}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
            <span>{t.viewer.close}</span>
          </button>
        </div>

        <div className="flex-1 min-h-[320px] bg-black flex items-center justify-center p-4 overflow-auto">
          {loading && <p className="text-sm text-slate-300">{t.viewer.loading}</p>}
          {error && <p className="text-sm text-red-400">{t.viewer.error}</p>}
          {!loading && !error && objectUrl && mimeType !== 'application/pdf' && (
            <img
              src={objectUrl}
              alt={scanLabel}
              referrerPolicy="no-referrer"
              style={{
                filter: `${invert ? 'invert(1) ' : ''}${highContrast ? 'contrast(1.35) brightness(1.05)' : ''}`.trim() || undefined,
              }}
              className="max-h-[65vh] w-auto object-contain rounded transition-all"
            />
          )}
          {!loading && !error && objectUrl && mimeType === 'application/pdf' && (
            <div className="text-center space-y-4">
              <p className="text-sm text-slate-300">{scanLabel}</p>
              <a
                href={objectUrl}
                download={`dental-report-${scanId}.pdf`}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0F5C54] text-white text-sm font-medium rounded-lg hover:bg-[#0B4640] transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{t.viewer.downloadPdf}</span>
              </a>
            </div>
          )}
        </div>

        {!loading && !error && objectUrl && mimeType !== 'application/pdf' && (
          <div className="px-5 py-3 border-t border-slate-800 bg-slate-900 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setInvert((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                invert ? 'bg-[#0F5C54] text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <SunMoon className="w-3.5 h-3.5" />
              <span>{t.viewer.invertXray}</span>
            </button>
            <button
              type="button"
              onClick={() => setHighContrast((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                highContrast ? 'bg-[#0F5C54] text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Contrast className="w-3.5 h-3.5" />
              <span>{t.viewer.contrastHigh}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setInvert(false);
                setHighContrast(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.viewer.resetView}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
