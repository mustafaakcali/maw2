import React, { useRef, useState } from 'react';
import { FileImage, FileText, Trash2, Upload } from 'lucide-react';
import { TranslationPack } from '../i18n/translations';
import { ScanCategory, UploadedScanFile } from '../types/clinic';

interface DiagnosticUploaderProps {
  t: TranslationPack;
  files: UploadedScanFile[];
  onFilesChange: (files: UploadedScanFile[]) => void;
}

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/png',
  'image/x-png',
  'image/webp',
  'image/bmp',
  'image/gif',
  'image/avif',
  'application/pdf',
]);
const ALLOWED_EXT_REGEX = /\.(jpe?g|png|webp|bmp|gif|avif|jfif|pdf)$/i;
const DIRECT_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 3;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isSupportedFile(file: File): boolean {
  if (file.type && ALLOWED_TYPES.has(file.type.toLowerCase())) return true;
  if (ALLOWED_EXT_REGEX.test(file.name)) return true;
  return false;
}

async function normalizeImageIfNeeded(file: File): Promise<File> {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (isPdf) return file;

  const isDirectCleanFormat =
    DIRECT_IMAGE_TYPES.has(file.type.toLowerCase()) && file.size <= 4 * 1024 * 1024;
  if (isDirectCleanFormat) return file;

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 2400;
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
            const cleanBase = file.name.replace(/\.[^.]+$/, '') || 'dental-scan';
            resolve(new File([blob], `${cleanBase}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.9,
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

function tryParseJson(rawText: string): { files?: UploadedScanFile[]; error?: string } | null {
  try {
    return JSON.parse(rawText) as { files?: UploadedScanFile[]; error?: string };
  } catch {
    return null;
  }
}

export function DiagnosticUploader({
  t,
  files,
  onFilesChange,
}: DiagnosticUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [category, setCategory] = useState<ScanCategory>('panoramic_xray');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function processSelectedFiles(selectedList: FileList | null) {
    if (!selectedList || selectedList.length === 0) return;
    setErrorMsg(null);

    const incoming = Array.from(selectedList);
    if (files.length + incoming.length > MAX_FILES) {
      setErrorMsg(t.uploader.maxFilesError);
      return;
    }

    for (const file of incoming) {
      if (!isSupportedFile(file)) {
        setErrorMsg(t.uploader.typeError);
        return;
      }
      if (file.size > MAX_FILE_BYTES * 2) {
        setErrorMsg(t.uploader.sizeError);
        return;
      }
    }

    setIsUploading(true);
    try {
      const preparedFiles = await Promise.all(incoming.map((f) => normalizeImageIfNeeded(f)));

      for (const file of preparedFiles) {
        if (file.size > MAX_FILE_BYTES) {
          setErrorMsg(t.uploader.sizeError);
          return;
        }
      }

      const formData = new FormData();
      formData.append('category', category);
      for (const file of preparedFiles) {
        formData.append('files', file);
      }

      const response = await fetch('/api/uploads', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: formData,
      });

      const rawText = await response.text();
      let payload = tryParseJson(rawText);

      // Detect AI Studio auth-cookie check HTML redirect or proxy multipart interception
      if (!payload) {
        const isCookieAuthHtml =
          response.url.includes('__cookie_check') ||
          rawText.includes('__SECURE-aistudio_auth') ||
          rawText.includes('applet-auth-bridge');

        if (isCookieAuthHtml) {
          setErrorMsg(
            'Önizleme oturum çerezi yenileniyor. Lütfen sayfayı yenileyip tekrar dosya seçin.',
          );
          return;
        }

        // Fallback to pure JSON Base64 upload if a proxy/WAF rewrote multipart/form-data
        const encodedFiles = await Promise.all(
          preparedFiles.map(async (f) => ({
            name: f.name,
            type: f.type,
            dataBase64: await fileToBase64(f),
          })),
        );

        const jsonRes = await fetch('/api/uploads-json', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({ category, files: encodedFiles }),
        });

        const jsonRaw = await jsonRes.text();
        const jsonPayload = tryParseJson(jsonRaw);

        if (!jsonPayload) {
          setErrorMsg(
            `${t.uploader.uploadFailed} (HTTP ${jsonRes.status}${jsonRes.redirected ? ' · yönlendirme' : ''})`,
          );
          return;
        }

        if (!jsonRes.ok || !jsonPayload.files) {
          setErrorMsg(jsonPayload.error || `${t.uploader.uploadFailed} (HTTP ${jsonRes.status})`);
          return;
        }

        onFilesChange([...files, ...jsonPayload.files]);
        return;
      }

      if (!response.ok || !payload.files) {
        setErrorMsg(payload.error || `${t.uploader.uploadFailed} (HTTP ${response.status})`);
        return;
      }

      onFilesChange([...files, ...payload.files]);
    } catch (err) {
      const detail = err instanceof Error ? err.message : '';
      setErrorMsg(detail ? `${t.uploader.uploadFailed} (${detail})` : t.uploader.uploadFailed);
    } finally {
      setIsUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  async function handleRemove(fileItem: UploadedScanFile) {
    setErrorMsg(null);
    try {
      await fetch(`/api/uploads/${encodeURIComponent(fileItem.id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: {
          'X-Upload-Token': fileItem.uploadToken,
        },
      });
    } catch {
      // Remove locally even if already cleaned up on server
    }
    onFilesChange(files.filter((f) => f.id !== fileItem.id));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">{t.uploader.title}</h4>
          <p className="text-xs text-slate-500 mt-0.5">{t.uploader.subtitle}</p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
          {(['panoramic_xray', 'dental_photo', 'medical_report'] as ScanCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                category === cat
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.uploader.categories[cat]}
            </button>
          ))}
        </div>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          void processSelectedFiles(e.dataTransfer.files);
        }}
        className={`border border-dashed rounded-xl p-6 text-center transition-colors ${
          isDragging
            ? 'border-[#0F5C54] bg-teal-50/40'
            : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,.bmp,.gif,.avif,.jfif,.pdf,image/jpeg,image/png,image/webp,application/pdf"
          onChange={(e) => void processSelectedFiles(e.target.files)}
          className="hidden"
          disabled={isUploading || files.length >= MAX_FILES}
        />

        <div className="flex flex-col items-center gap-2">
          <Upload className="w-6 h-6 text-[#0F5C54]" />
          <p className="text-sm text-slate-700">{t.uploader.dropText}</p>
          <p className="text-xs text-slate-500">{t.uploader.formatsText}</p>
          <button
            type="button"
            disabled={isUploading || files.length >= MAX_FILES}
            onClick={() => inputRef.current?.click()}
            className="mt-2 px-4 py-2 text-xs font-medium text-[#0F5C54] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isUploading ? t.uploader.uploading : t.uploader.browseText}
          </button>
        </div>
      </div>

      {errorMsg && (
        <p role="alert" className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
          {errorMsg}
        </p>
      )}

      {files.length > 0 && (
        <ul className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
          {files.map((file) => (
            <li key={file.id} className="flex items-center justify-between gap-4 px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                {file.mimeType === 'application/pdf' ? (
                  <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                ) : (
                  <FileImage className="w-4 h-4 text-[#0F5C54] shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{file.originalName}</p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    {t.uploader.categories[file.category]} · {formatBytes(file.size)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleRemove(file)}
                aria-label={t.uploader.removeFile}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 rounded-md hover:bg-red-50 transition-colors shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.uploader.removeFile}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
