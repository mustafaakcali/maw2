import { MessageCircle } from 'lucide-react';
import { TranslationPack } from '../i18n/translations';

export function buildWhatsAppUrl(message: string, customPhone?: string): string {
  const rawPhone =
    customPhone ||
    (import.meta.env.VITE_CLINIC_WHATSAPP as string | undefined) ||
    '905550192837';
  const cleanPhone = rawPhone.replace(/[^0-9]/g, '') || '905550192837';
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

interface WhatsAppWidgetProps {
  t: TranslationPack;
  whatsappNumber?: string;
}

export function WhatsAppWidget({ t, whatsappNumber }: WhatsAppWidgetProps) {
  const href = buildWhatsAppUrl(t.whatsapp.defaultMessage, whatsappNumber);

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t.whatsapp.floatingLabel}
      className="fixed bottom-5 end-5 z-40 inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-[#128C7E] text-white text-sm font-medium shadow-md hover:bg-[#0E7065] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#128C7E]"
    >
      <MessageCircle className="w-5 h-5 shrink-0" />
      <span className="hidden sm:inline">{t.whatsapp.floatingLabel}</span>
    </a>
  );
}
