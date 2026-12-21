import nodemailer from 'nodemailer';

export interface PatientReplyEmailInput {
  to: string;
  patientName: string;
  trackingCode: string;
  replyMessage: string;
  originalMessage?: string;
  doctorName: string;
  clinicPhone?: string;
  clinicAddress?: string;
  language: 'tr' | 'en' | 'de' | 'ar';
}

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  fromName: string;
}

function stripHeaderNewlines(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSmtpConfig(): SmtpConfig | null {
  const host = (process.env.SMTP_HOST || '').trim();
  const user = (process.env.SMTP_USER || '').trim();
  const pass = process.env.SMTP_PASS || '';
  if (!host || !user || !pass) {
    return null;
  }

  const rawPort = Number(process.env.SMTP_PORT || 465);
  const port = Number.isFinite(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 465;
  const secureEnv = (process.env.SMTP_SECURE || '').trim().toLowerCase();
  const secure =
    secureEnv === 'true' || secureEnv === '1'
      ? true
      : secureEnv === 'false' || secureEnv === '0'
        ? false
        : port === 465;

  const from = stripHeaderNewlines((process.env.SMTP_FROM || user).trim());
  const fromName = stripHeaderNewlines((process.env.SMTP_FROM_NAME || 'Dr. Muzaffer Aslan').trim());

  return { host, port, secure, user, pass, from, fromName };
}

export function isSmtpConfigured(): boolean {
  return getSmtpConfig() !== null;
}

function getLocalizedCopy(language: 'tr' | 'en' | 'de' | 'ar') {
  switch (language) {
    case 'en':
      return {
        dir: 'ltr',
        subjectPrefix: 'Doctor Reply',
        greeting: (name: string) => `Hello ${name},`,
        intro: 'Our doctor has reviewed your inquiry and sent the following response:',
        originalLabel: 'Your message:',
        trackingLabel: 'Tracking code',
        regards: 'Best regards,',
      };
    case 'de':
      return {
        dir: 'ltr',
        subjectPrefix: 'Antwort des Arztes',
        greeting: (name: string) => `Guten Tag ${name},`,
        intro: 'Unser Arzt hat Ihre Anfrage geprüft und folgende Antwort gesendet:',
        originalLabel: 'Ihre Nachricht:',
        trackingLabel: 'Referenzcode',
        regards: 'Mit freundlichen Grüßen,',
      };
    case 'ar':
      return {
        dir: 'rtl',
        subjectPrefix: 'رد الطبيب',
        greeting: (name: string) => `مرحباً ${name}،`,
        intro: 'قام طبيبنا بمراجعة رسالتك وأرسل لك الرد التالي:',
        originalLabel: 'رسالتك:',
        trackingLabel: 'رمز المتابعة',
        regards: 'مع خالص التحيات،',
      };
    case 'tr':
    default:
      return {
        dir: 'ltr',
        subjectPrefix: 'Hekim Yanıtı',
        greeting: (name: string) => `Sayın ${name},`,
        intro: 'İletiniz hekimimiz tarafından değerlendirilmiş olup yanıtınız aşağıdadır:',
        originalLabel: 'İletiniz:',
        trackingLabel: 'Takip kodu',
        regards: 'Sağlıklı günler dileriz,',
      };
  }
}

export async function sendPatientReplyEmail(input: PatientReplyEmailInput): Promise<void> {
  const cfg = getSmtpConfig();
  if (!cfg) {
    const err = new Error('SMTP_NOT_CONFIGURED');
    (err as Error & { code?: string }).code = 'SMTP_NOT_CONFIGURED';
    throw err;
  }

  const copy = getLocalizedCopy(input.language);
  const safeDoctorName = stripHeaderNewlines(input.doctorName || 'Dr. Muzaffer Aslan');
  const safeTracking = stripHeaderNewlines(input.trackingCode);
  const safeTo = stripHeaderNewlines(input.to);
  const safePatientName = input.patientName.trim();
  const safeReply = input.replyMessage.trim();
  const safeOriginal = (input.originalMessage || '').trim();
  const safePhone = (input.clinicPhone || '').trim();
  const safeAddress = (input.clinicAddress || '').trim();

  const subject = stripHeaderNewlines(
    `${copy.subjectPrefix} (${safeTracking}) - ${safeDoctorName}`,
  );

  const textParts = [
    copy.greeting(safePatientName),
    '',
    copy.intro,
    '',
    safeReply,
  ];
  if (safeOriginal) {
    textParts.push('', '---', copy.originalLabel, safeOriginal);
  }
  textParts.push(
    '',
    `${copy.trackingLabel}: ${safeTracking}`,
    '',
    copy.regards,
    safeDoctorName,
  );
  if (safePhone) textParts.push(safePhone);
  if (safeAddress) textParts.push(safeAddress);

  const replyHtml = escapeHtml(safeReply).replace(/\r?\n/g, '<br>');
  const originalHtml = safeOriginal
    ? `<div style="margin-top:20px;padding:12px 14px;background:#f8faf9;border-left:3px solid #cbd5e1;color:#475569;font-size:13px;line-height:1.5;">
         <div style="font-weight:600;margin-bottom:4px;color:#334155;">${escapeHtml(copy.originalLabel)}</div>
         <div>${escapeHtml(safeOriginal).replace(/\r?\n/g, '<br>')}</div>
       </div>`
    : '';

  const footerMeta = [safePhone, safeAddress]
    .filter(Boolean)
    .map((line) => `<div style="color:#64748b;font-size:12px;">${escapeHtml(line)}</div>`)
    .join('');

  const html = `<!doctype html>
<html lang="${escapeHtml(input.language)}" dir="${copy.dir}">
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#0f5c54;color:#ffffff;padding:18px 24px;">
        <div style="font-size:17px;font-weight:700;">${escapeHtml(safeDoctorName)}</div>
        <div style="font-size:12px;opacity:0.9;margin-top:2px;">${escapeHtml(copy.trackingLabel)}: ${escapeHtml(safeTracking)}</div>
      </div>
      <div style="padding:24px;font-size:14px;line-height:1.6;">
        <p style="margin:0 0 12px 0;font-weight:600;">${escapeHtml(copy.greeting(safePatientName))}</p>
        <p style="margin:0 0 16px 0;color:#334155;">${escapeHtml(copy.intro)}</p>
        <div style="padding:14px 16px;background:#f0fdfa;border:1px solid #99f6e4;border-radius:8px;color:#0f172a;font-size:14px;line-height:1.6;">
          ${replyHtml}
        </div>
        ${originalHtml}
        <div style="margin-top:24px;padding-top:16px;border-top:1px solid #e2e8f0;">
          <div style="font-size:13px;color:#334155;">${escapeHtml(copy.regards)}</div>
          <div style="font-size:14px;font-weight:600;color:#0f172a;margin-top:2px;">${escapeHtml(safeDoctorName)}</div>
          ${footerMeta}
        </div>
      </div>
    </div>
  </body>
</html>`;

  const transporter = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });

  const fromHeader = cfg.fromName ? `"${cfg.fromName.replace(/"/g, '')}" <${cfg.from}>` : cfg.from;

  await transporter.sendMail({
    from: fromHeader,
    to: safeTo,
    replyTo: cfg.from,
    subject,
    text: textParts.join('\n'),
    html,
  });
}
