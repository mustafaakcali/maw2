import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import helmet from 'helmet';
import multer from 'multer';
import path from 'path';
import {
  type AccessRole,
  type AppointmentRow,
  type AttachmentRow,
  type AuthorizedUserRow,
  bootstrapPrimaryPassword,
  cancelAppointmentByPatient,
  createAppointmentRecord,
  createAuthorizedUser,
  createTreatment,
  DATA_ROOT,
  deleteAppointmentAndAttachments,
  deleteAttachmentRecord,
  deleteAuthorizedUser,
  deleteHeroSlide,
  deleteTreatment,
  type DoctorProfileRow,
  getAppointmentById,
  getAppointmentByTracking,
  getAttachmentById,
  getAuthorizedUserByEmail,
  getAuthorizedUserById,
  getDoctorProfile,
  getHeroSlideBySlot,
  getSeoSettings,
  HERO_UPLOADS_ROOT,
  initializeDatabases,
  listAllAppointments,
  listAttachmentsForAppointment,
  listAuthorizedUsers,
  listHeroSlides,
  listTreatments,
  needsPrimaryBootstrap,
  PRIMARY_ADMIN_EMAIL,
  saveAttachmentRecord,
  type SeoSettingsRow,
  type TreatmentRow,
  updateAppointmentByDoctor,
  updateAuthorizedUserRole,
  updateDoctorProfile,
  updateSeoSettings,
  updateTreatment,
  UPLOADS_ROOT,
  upsertHeroSlide,
  verifyPassword,
} from './server/databases.ts';
import { isSmtpConfigured, sendPatientReplyEmail } from './server/mailer.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[+0-9\s\-()]{7,25}$/;
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

interface DoctorSessionPayload {
  uid: string;
  email: string;
  displayName: string;
  roleTitle: string;
  accessRole: AccessRole;
  isPrimaryAdmin: boolean;
  exp: number;
}

interface ClinicRequest extends Request {
  doctorUser?: AuthorizedUserRow;
}

function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  const secretFile = path.resolve(DATA_ROOT, '.session.secret');
  if (fs.existsSync(secretFile)) {
    const stored = fs.readFileSync(secretFile, 'utf-8').trim();
    if (stored.length >= 32) return stored;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(DATA_ROOT, { recursive: true, mode: 0o750 });
  fs.writeFileSync(secretFile, generated, { mode: 0o600 });
  return generated;
}

let cachedSessionSecret: string | null = null;
function secretKey(): string {
  if (!cachedSessionSecret) {
    cachedSessionSecret = getSessionSecret();
  }
  return cachedSessionSecret;
}

function signHmacToken(payload: object): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', secretKey()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyHmacToken<T>(token: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', secretKey()).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as T;
  } catch {
    return null;
  }
}

function resolveAccessRole(user: Omit<AuthorizedUserRow, 'password_hash'>): AccessRole {
  if (user.is_primary_admin === 1) return 'admin';
  return user.access_role === 'user' ? 'user' : 'admin';
}

function issueDoctorSession(user: AuthorizedUserRow): string {
  const payload: DoctorSessionPayload = {
    uid: user.id,
    email: user.email,
    displayName: user.display_name,
    roleTitle: user.role_title,
    accessRole: resolveAccessRole(user),
    isPrimaryAdmin: user.is_primary_admin === 1,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  return signHmacToken(payload);
}

function issueScanViewToken(attachmentId: string): string {
  return signHmacToken({
    type: 'scan_view',
    attId: attachmentId,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
  });
}

function verifyScanViewToken(token: string, attachmentId: string): boolean {
  const payload = verifyHmacToken<{ type?: string; attId?: string; exp?: number }>(token);
  if (!payload || payload.type !== 'scan_view' || payload.attId !== attachmentId) {
    return false;
  }
  return typeof payload.exp === 'number' && payload.exp > Date.now();
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function safeTimingEqualString(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf-8');
  const bBuf = Buffer.from(b, 'utf-8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function detectFileSignature(
  buf: Buffer,
): { mime: AttachmentRow['detected_mime']; ext: AttachmentRow['ext'] } | null {
  if (buf.length < 12) return null;

  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }

  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: '.png' };
  }

  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }

  if (buf.subarray(0, 64).includes(Buffer.from('%PDF-'))) {
    return { mime: 'application/pdf', ext: '.pdf' };
  }

  return null;
}

function sanitizeDisplayName(rawName: string): string {
  const base = path.basename(rawName || 'dental-scan');
  return base.replace(/[^a-zA-Z0-9._\-\s]/g, '_').slice(0, 80) || 'dental-scan';
}

function safeResolveUploadPath(fileName: string): string {
  const resolved = path.resolve(UPLOADS_ROOT, fileName);
  if (!resolved.startsWith(UPLOADS_ROOT + path.sep)) {
    throw new Error('Invalid storage path');
  }
  return resolved;
}

function safeResolveHeroPath(fileName: string): string {
  const safeBase = path.basename(fileName);
  const resolved = path.resolve(HERO_UPLOADS_ROOT, safeBase);
  if (!resolved.startsWith(HERO_UPLOADS_ROOT + path.sep)) {
    throw new Error('Path traversal attempt blocked.');
  }
  return resolved;
}

function serializeHeroSlides() {
  const rows = listHeroSlides();
  const bySlot = new Map(rows.map((r) => [r.slot, r]));
  return [1, 2, 3, 4].map((slot) => {
    const row = bySlot.get(slot);
    if (!row) {
      return { slot, isCustom: false, url: null, updatedAt: null };
    }
    return {
      slot,
      isCustom: true,
      url: `/api/hero-slides/${slot}?v=${encodeURIComponent(row.updated_at)}`,
      updatedAt: row.updated_at,
    };
  });
}

function extractSessionToken(req: Request): string {
  const custom = req.headers['x-clinic-session'];
  if (typeof custom === 'string' && custom.trim()) {
    return custom.trim();
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  return '';
}

function authenticateDoctorToken(token: string): AuthorizedUserRow | null {
  if (!token || token.length > 4096) return null;
  const payload = verifyHmacToken<DoctorSessionPayload>(token);
  if (!payload || !payload.uid || !payload.exp || payload.exp < Date.now()) {
    return null;
  }
  const user = getAuthorizedUserById(payload.uid);
  if (!user || user.email !== payload.email) {
    return null;
  }
  return user;
}

function requireDoctorSession(req: ClinicRequest, res: Response, next: NextFunction): void {
  const token = extractSessionToken(req);
  if (!token) {
    res.status(401).json({ error: 'Doctor session token required.' });
    return;
  }
  const user = authenticateDoctorToken(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired doctor session.' });
    return;
  }
  req.doctorUser = user;
  next();
}

function requireAdminSession(req: ClinicRequest, res: Response, next: NextFunction): void {
  const token = extractSessionToken(req);
  if (!token) {
    res.status(401).json({ error: 'Doctor session token required.' });
    return;
  }
  const user = authenticateDoctorToken(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or expired doctor session.' });
    return;
  }
  if (resolveAccessRole(user) !== 'admin') {
    res.status(403).json({ error: 'Bu işlem için yönetici yetkisi gereklidir.' });
    return;
  }
  req.doctorUser = user;
  next();
}

function serializeDoctorUser(user: Omit<AuthorizedUserRow, 'password_hash'>) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name,
    roleTitle: user.role_title,
    accessRole: resolveAccessRole(user),
    isPrimaryAdmin: user.is_primary_admin === 1,
    createdAt: user.created_at,
  };
}

function serializeTreatment(row: TreatmentRow) {
  return {
    id: row.id,
    sortOrder: row.sort_order,
    codeLabel: row.code_label,
    title: row.title,
    duration: row.duration,
    description: row.description,
    updatedAt: row.updated_at,
  };
}

function serializeSeo(row: SeoSettingsRow) {
  return {
    metaTitle: row.meta_title,
    metaDescription: row.meta_description,
    keywords: row.keywords,
    siteUrl: row.site_url,
    ogImageUrl: row.og_image_url,
    googleVerificationCode: row.google_verification_code,
    allowIndexing: row.allow_indexing !== 0,
    schemaCity: row.schema_city,
    schemaDistrict: row.schema_district,
    schemaPostalCode: row.schema_postal_code,
    updatedAt: row.updated_at,
  };
}

function normalizeSeoSiteUrl(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim().replace(/\/+$/, '').slice(0, 200) : '';
  if (!value) return 'https://drmuzafferaslan.com';
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}

function sanitizeSafeUrl(raw: unknown, maxLen: number): string {
  const value = typeof raw === 'string' ? raw.trim().slice(0, maxLen) : '';
  if (!value) return '';
  if (/^https?:\/\//i.test(value) || value.startsWith('/')) return value;
  return '';
}

function sanitizeVerificationCode(raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return '';
  const match = value.match(/content=["']([^"']+)["']/i);
  return (match ? match[1] : value).replace(/[<>"'`]/g, '').trim().slice(0, 160);
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function injectSeoIntoHtml(html: string): string {
  try {
    const seo = getSeoSettings();
    const profile = getDoctorProfile();
    const treatments = listTreatments();
    const siteUrl = normalizeSeoSiteUrl(seo.site_url);
    const title = escapeHtmlAttr(seo.meta_title);
    const desc = escapeHtmlAttr(seo.meta_description);
    const keywords = escapeHtmlAttr(seo.keywords);
    const robots = seo.allow_indexing !== 0 ? 'index, follow' : 'noindex, nofollow';
    const ogImage = seo.og_image_url
      ? sanitizeSafeUrl(seo.og_image_url, 300)
      : `${siteUrl}/src/assets/images/hero_dental_clinic_1797536331780.jpg`;
    const jsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Dentist',
      name: profile.full_name,
      description: seo.meta_description,
      url: siteUrl,
      image: ogImage,
      telephone: profile.clinic_phone,
      email: 'info@drmuzafferaslan.com',
      medicalSpecialty: ['Dentistry', 'OralAndMaxillofacialSurgery'],
      address: {
        '@type': 'PostalAddress',
        streetAddress: profile.clinic_address,
        addressLocality: seo.schema_district || 'Beşiktaş',
        addressRegion: seo.schema_city || 'İstanbul',
        postalCode: seo.schema_postal_code || '34335',
        addressCountry: 'TR',
      },
      availableService: treatments.map((item) => ({
        '@type': 'MedicalProcedure',
        name: item.title,
        description: item.description,
      })),
    }).replace(/</g, '\\u003c');

    let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
    const extraTags = [
      `<link rel="canonical" href="${escapeHtmlAttr(siteUrl)}" />`,
      `<meta name="description" content="${desc}" />`,
      keywords ? `<meta name="keywords" content="${keywords}" />` : '',
      `<meta name="robots" content="${robots}" />`,
      seo.google_verification_code
        ? `<meta name="google-site-verification" content="${escapeHtmlAttr(seo.google_verification_code)}" />`
        : '',
      `<meta property="og:title" content="${title}" />`,
      `<meta property="og:description" content="${desc}" />`,
      `<meta property="og:url" content="${escapeHtmlAttr(siteUrl)}" />`,
      `<meta property="og:image" content="${escapeHtmlAttr(ogImage)}" />`,
      `<meta name="twitter:title" content="${title}" />`,
      `<meta name="twitter:description" content="${desc}" />`,
      `<meta name="twitter:image" content="${escapeHtmlAttr(ogImage)}" />`,
      `<script id="clinic-jsonld" type="application/ld+json">${jsonLd}</script>`,
    ]
      .filter(Boolean)
      .join('\n    ');

    out = out
      .replace(/<meta\s+name="description"[^>]*>/i, '')
      .replace(/<meta\s+name="keywords"[^>]*>/i, '')
      .replace(/<meta\s+name="robots"[^>]*>/i, '')
      .replace(/<meta\s+property="og:title"[^>]*>/i, '')
      .replace(/<meta\s+property="og:description"[^>]*>/i, '')
      .replace(/<meta\s+name="twitter:title"[^>]*>/i, '')
      .replace(/<meta\s+name="twitter:description"[^>]*>/i, '')
      .replace('</head>', `    ${extraTags}\n  </head>`);
    return out;
  } catch {
    return html;
  }
}

function serializeProfile(row: DoctorProfileRow) {
  return {
    fullName: row.full_name,
    roleTitle: row.role_title,
    bio: row.bio,
    credentials: row.credentials,
    experienceYears: row.experience_years,
    whatsappNumber: row.whatsapp_number,
    clinicAddress: row.clinic_address,
    clinicHours: row.clinic_hours,
    clinicPhone: row.clinic_phone,
    updatedAt: row.updated_at,
  };
}

function serializeAppointment(row: AppointmentRow, attachments: AttachmentRow[]) {
  return {
    id: row.id,
    trackingCode: row.tracking_code,
    patientName: row.patient_name,
    patientEmail: row.patient_email,
    patientPhone: row.patient_phone,
    preferredLanguage: row.preferred_language,
    treatmentType: row.treatment_type,
    preferredDate: row.preferred_date,
    preferredTime: row.preferred_time,
    notes: row.notes,
    attachments: attachments.map((att) => ({
      id: att.id,
      originalName: att.original_name,
      mimeType: att.detected_mime,
      size: att.size_bytes,
      category: att.category,
      viewToken: issueScanViewToken(att.id),
    })),
    status: row.status,
    clinicNote: row.clinic_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function contactMatchesAppointment(appt: AppointmentRow, contactRaw: string): boolean {
  const contact = contactRaw.trim();
  if (!contact) return false;
  if (contact.toLowerCase() === appt.patient_email.toLowerCase()) {
    return true;
  }
  const inputDigits = contact.replace(/[^0-9]/g, '');
  const storedDigits = appt.patient_phone.replace(/[^0-9]/g, '');
  if (inputDigits.length >= 7 && storedDigits.length >= 7) {
    return storedDigits.endsWith(inputDigits) || inputDigits.endsWith(storedDigits);
  }
  return false;
}

function generateTrackingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = 'DV-';
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 3,
  },
});

async function startServer() {
  await initializeDatabases();

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );

  // Never allow static or HTTP access to /data, databases, server code, or env files
  app.use((req: Request, res: Response, next: NextFunction) => {
    const reqPath = req.path.toLowerCase();
    if (
      reqPath.startsWith('/data') ||
      reqPath.startsWith('/server') ||
      reqPath.startsWith('/secure_uploads') ||
      /\.(db|sqlite|sqlite3|tmp|env|log|secret)$/.test(reqPath)
    ) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    next();
  });

  app.use('/api/uploads-json', express.json({ limit: '16mb' }));
  app.use('/api/doctor/hero-slides-json', express.json({ limit: '12mb' }));
  app.use(express.json({ limit: '64kb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 240,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again shortly.' },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many login attempts. Please try again shortly.' },
  });

  const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Upload rate limit exceeded. Please wait before uploading more files.' },
  });

  const replyEmailLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many reply emails sent. Please wait a few minutes.' },
  });

  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', storage: 'data-sqlite' });
  });

  // Public hero carousel slides metadata & safe streaming (/data/doctors.db + /data/hero)
  app.get('/api/hero-slides', (_req, res) => {
    try {
      res.json({ slides: serializeHeroSlides() });
    } catch {
      res.status(500).json({ error: 'Unable to load hero slides.' });
    }
  });

  app.get('/api/hero-slides/:slot', (req: Request, res: Response) => {
    const rawSlot = Array.isArray(req.params.slot) ? req.params.slot[0] : req.params.slot;
    const slot = Number(rawSlot);
    if (!Number.isInteger(slot) || slot < 1 || slot > 4) {
      res.status(400).json({ error: 'Slide slot must be between 1 and 4.' });
      return;
    }

    const row = getHeroSlideBySlot(slot);
    if (!row) {
      res.status(404).json({ error: 'Custom slide not found.' });
      return;
    }

    try {
      const binPath = safeResolveHeroPath(row.stored_filename);
      if (!fs.existsSync(binPath)) {
        res.status(404).json({ error: 'Stored slide file missing.' });
        return;
      }
      res.setHeader('Content-Type', row.detected_mime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=300');
      fs.createReadStream(binPath).pipe(res);
    } catch {
      res.status(500).json({ error: 'Unable to read hero slide.' });
    }
  });

  // Public doctor & clinic information read from /data/doctors.db
  app.get('/api/clinic/public', (_req, res) => {
    try {
      const profile = getDoctorProfile();
      const treatments = listTreatments().map(serializeTreatment);
      const seo = serializeSeo(getSeoSettings());
      res.json({ profile: serializeProfile(profile), treatments, seo });
    } catch {
      res.status(500).json({ error: 'Unable to load clinic profile.' });
    }
  });

  app.get('/api/seo', (_req, res) => {
    try {
      res.json({ seo: serializeSeo(getSeoSettings()) });
    } catch {
      res.status(500).json({ error: 'Unable to load SEO settings.' });
    }
  });

  app.get('/robots.txt', (_req, res) => {
    try {
      const seo = getSeoSettings();
      const siteUrl = normalizeSeoSiteUrl(seo.site_url);
      const lines = seo.allow_indexing !== 0
        ? [
            'User-agent: *',
            'Allow: /',
            'Disallow: /api/',
            `Sitemap: ${siteUrl}/sitemap.xml`,
          ]
        : ['User-agent: *', 'Disallow: /'];
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(`${lines.join('\n')}\n`);
    } catch {
      res.status(500).send('User-agent: *\nAllow: /\n');
    }
  });

  app.get('/sitemap.xml', (_req, res) => {
    try {
      const seo = getSeoSettings();
      const siteUrl = normalizeSeoSiteUrl(seo.site_url);
      const lastmod = (seo.updated_at || new Date().toISOString()).slice(0, 10);
      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        '  <url>',
        `    <loc>${escapeXml(siteUrl)}/</loc>`,
        `    <lastmod>${escapeXml(lastmod)}</lastmod>`,
        '    <changefreq>weekly</changefreq>',
        '    <priority>1.0</priority>',
        '  </url>',
        '</urlset>',
      ].join('\n');
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(xml);
    } catch {
      res.status(500).send('');
    }
  });

  app.get('/api/treatments', (_req, res) => {
    try {
      res.json({ treatments: listTreatments().map(serializeTreatment) });
    } catch {
      res.status(500).json({ error: 'Unable to load treatments.' });
    }
  });

  // ---------------- Doctor Authentication (/data/doctors.db) ----------------

  app.get('/api/auth/status', (_req, res) => {
    res.json({
      needsBootstrap: needsPrimaryBootstrap(),
      primaryEmail: PRIMARY_ADMIN_EMAIL,
    });
  });

  app.post('/api/auth/bootstrap', authLimiter, (req: Request, res: Response) => {
    if (!needsPrimaryBootstrap()) {
      res.status(409).json({ error: 'Primary clinic password has already been configured.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }
    try {
      const user = bootstrapPrimaryPassword(password);
      const token = issueDoctorSession(user);
      res.status(201).json({ token, user: serializeDoctorUser(user) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to configure admin password.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/auth/login', authLimiter, (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!EMAIL_PATTERN.test(email) || !password || password.length > 128) {
      res.status(400).json({ error: 'Valid email and password are required.' });
      return;
    }

    const user = getAuthorizedUserByEmail(email);
    if (!user) {
      res.status(401).json({ error: 'Invalid credentials or unauthorized account.' });
      return;
    }

    const envPassword = process.env.CLINIC_ADMIN_PASSWORD?.trim();
    let valid = false;

    if (user.is_primary_admin === 1 && envPassword && envPassword.length > 0) {
      valid = safeTimingEqualString(password, envPassword);
    } else if (user.password_hash) {
      valid = verifyPassword(password, user.password_hash);
    }

    if (!valid) {
      res.status(401).json({ error: 'Invalid credentials or unauthorized account.' });
      return;
    }

    const token = issueDoctorSession(user);
    res.json({ token, user: serializeDoctorUser(user) });
  });

  app.get('/api/auth/me', requireDoctorSession, (req: ClinicRequest, res: Response) => {
    res.json({ user: serializeDoctorUser(req.doctorUser!) });
  });

  // ---------------- Diagnostic File Uploads (/data/uploads + /data/appointments.db) ----------------

  function persistValidatedUploads(
    files: Array<{ originalname: string; buffer: Buffer }>,
    rawCategory: unknown,
    res: Response,
  ) {
    if (files.length === 0 || files.length > 3) {
      res.status(400).json({ error: 'Between 1 and 3 diagnostic files must be provided.' });
      return;
    }

    const catStr = typeof rawCategory === 'string' ? rawCategory : 'panoramic_xray';
    const category: AttachmentRow['category'] =
      catStr === 'dental_photo' || catStr === 'medical_report' ? catStr : 'panoramic_xray';

    for (const file of files) {
      if (file.buffer.length > 10 * 1024 * 1024) {
        res.status(400).json({ error: 'File size exceeds 10 MB limit.' });
        return;
      }
      const signature = detectFileSignature(file.buffer);
      if (!signature) {
        res.status(400).json({
          error: `Unsupported or unsafe file signature for "${sanitizeDisplayName(file.originalname)}". Only JPEG, PNG, WebP, and PDF are permitted.`,
        });
        return;
      }
    }

    const savedItems: Array<{
      id: string;
      originalName: string;
      mimeType: string;
      size: number;
      category: AttachmentRow['category'];
      uploadToken: string;
    }> = [];

    const now = new Date().toISOString();

    for (const file of files) {
      const signature = detectFileSignature(file.buffer)!;
      const uploadId = crypto.randomUUID().replace(/-/g, '');
      const cleanName = sanitizeDisplayName(file.originalname);
      const storedFilename = `${uploadId}${signature.ext}`;
      const rawUploadToken = crypto.randomBytes(24).toString('hex');

      const binPath = safeResolveUploadPath(storedFilename);
      fs.writeFileSync(binPath, file.buffer, { mode: 0o600 });

      saveAttachmentRecord({
        id: uploadId,
        appointment_id: null,
        original_name: cleanName,
        stored_filename: storedFilename,
        detected_mime: signature.mime,
        ext: signature.ext,
        size_bytes: file.buffer.length,
        category,
        upload_token_hash: sha256Hex(rawUploadToken),
        created_at: now,
      });

      savedItems.push({
        id: uploadId,
        originalName: cleanName,
        mimeType: signature.mime,
        size: file.buffer.length,
        category,
        uploadToken: rawUploadToken,
      });
    }

    res.status(201).json({ files: savedItems });
  }

  app.post(
    '/api/uploads',
    uploadLimiter,
    (req: Request, res: Response, next: NextFunction) => {
      uploadMiddleware.array('files', 3)(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          res.status(400).json({ error: `Upload rejected: ${err.message}` });
          return;
        }
        if (err) {
          res.status(400).json({ error: 'Invalid multipart upload payload.' });
          return;
        }
        next();
      });
    },
    (req: Request, res: Response) => {
      const files = ((req.files as Express.Multer.File[]) || []).map((f) => ({
        originalname: f.originalname,
        buffer: f.buffer,
      }));
      persistValidatedUploads(files, req.body?.category, res);
    },
  );

  app.post('/api/uploads-json', uploadLimiter, (req: Request, res: Response) => {
    const rawFiles = Array.isArray(req.body?.files) ? req.body.files.slice(0, 3) : [];
    const parsedFiles: Array<{ originalname: string; buffer: Buffer }> = [];

    for (const item of rawFiles) {
      if (!item || typeof item !== 'object') continue;
      const name = typeof (item as { name?: unknown }).name === 'string' ? (item as { name: string }).name : 'dental-scan';
      const dataBase64 = typeof (item as { dataBase64?: unknown }).dataBase64 === 'string' ? (item as { dataBase64: string }).dataBase64 : '';
      if (!dataBase64) continue;
      const buffer = Buffer.from(dataBase64, 'base64');
      parsedFiles.push({ originalname: name, buffer });
    }

    persistValidatedUploads(parsedFiles, req.body?.category, res);
  });

  app.get('/api/uploads/:id', (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;

    if (!id || !/^[a-zA-Z0-9]{16,64}$/.test(id)) {
      res.status(400).json({ error: 'Invalid diagnostic file identifier.' });
      return;
    }

    const attachment = getAttachmentById(id);
    if (!attachment) {
      res.status(404).json({ error: 'Diagnostic file not found.' });
      return;
    }

    const doctorSession = authenticateDoctorToken(extractSessionToken(req));
    const uploadTokenHeader = req.headers['x-upload-token'];
    const clientToken = typeof uploadTokenHeader === 'string' ? uploadTokenHeader.trim() : '';

    const isAuthorizedPatient =
      Boolean(clientToken) &&
      (safeTimingEqualString(sha256Hex(clientToken), attachment.upload_token_hash) ||
        verifyScanViewToken(clientToken, id));

    if (!doctorSession && !isAuthorizedPatient) {
      res.status(403).json({ error: 'Access denied to this patient record.' });
      return;
    }

    try {
      const binPath = safeResolveUploadPath(attachment.stored_filename);
      if (!fs.existsSync(binPath)) {
        res.status(404).json({ error: 'Stored file payload missing.' });
        return;
      }

      res.setHeader('Content-Type', attachment.detected_mime);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
      res.setHeader(
        'Content-Disposition',
        attachment.detected_mime === 'application/pdf'
          ? `attachment; filename="scan-${id}.pdf"`
          : `inline; filename="scan-${id}${attachment.ext}"`,
      );
      fs.createReadStream(binPath).pipe(res);
    } catch {
      res.status(500).json({ error: 'Unable to read diagnostic file.' });
    }
  });

  app.delete('/api/uploads/:id', (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;

    if (!id || !/^[a-zA-Z0-9]{16,64}$/.test(id)) {
      res.status(400).json({ error: 'Invalid diagnostic file identifier.' });
      return;
    }

    const attachment = getAttachmentById(id);
    if (!attachment) {
      res.status(404).json({ error: 'Diagnostic file not found.' });
      return;
    }

    const doctorSession = authenticateDoctorToken(extractSessionToken(req));
    const uploadTokenHeader = req.headers['x-upload-token'];
    const clientToken = typeof uploadTokenHeader === 'string' ? uploadTokenHeader.trim() : '';

    const isUploader =
      Boolean(clientToken) &&
      attachment.appointment_id === null &&
      safeTimingEqualString(sha256Hex(clientToken), attachment.upload_token_hash);

    if (!doctorSession && !isUploader) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }

    try {
      const binPath = safeResolveUploadPath(attachment.stored_filename);
      if (fs.existsSync(binPath)) fs.unlinkSync(binPath);
      deleteAttachmentRecord(id);
      res.json({ deleted: true });
    } catch {
      res.status(500).json({ error: 'Unable to delete diagnostic file.' });
    }
  });

  // ---------------- Patient Appointments (/data/appointments.db) ----------------

  app.post('/api/appointments', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const patientName = typeof body.patientName === 'string' ? body.patientName.trim().slice(0, 80) : '';
    const patientEmail =
      typeof body.patientEmail === 'string' ? body.patientEmail.trim().toLowerCase().slice(0, 120) : '';
    const patientPhone = typeof body.patientPhone === 'string' ? body.patientPhone.trim().slice(0, 25) : '';
    const preferredDate = typeof body.preferredDate === 'string' ? body.preferredDate.trim() : '';
    const preferredTime = typeof body.preferredTime === 'string' ? body.preferredTime.trim() : '';
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : '';

    const allowedLangs = new Set(['tr', 'en', 'de', 'ar']);
    const allowedTreatments = new Set([
      'implant',
      'aesthetic',
      'orthodontics',
      'endodontics',
      'checkup',
      'emergency',
    ]);

    const preferredLanguage =
      typeof body.preferredLanguage === 'string' && allowedLangs.has(body.preferredLanguage)
        ? (body.preferredLanguage as AppointmentRow['preferred_language'])
        : 'tr';
    const treatmentType =
      typeof body.treatmentType === 'string' && allowedTreatments.has(body.treatmentType)
        ? (body.treatmentType as AppointmentRow['treatment_type'])
        : 'checkup';

    if (
      patientName.length < 2 ||
      !EMAIL_PATTERN.test(patientEmail) ||
      (patientPhone.length > 0 && !PHONE_PATTERN.test(patientPhone)) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(preferredDate) ||
      !/^\d{2}:\d{2}$/.test(preferredTime)
    ) {
      res.status(400).json({ error: 'Valid patient details, date, and time are required.' });
      return;
    }

    const rawAttachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 3) : [];
    const verifiedAttachmentIds: string[] = [];

    for (const item of rawAttachments) {
      if (!item || typeof item !== 'object') continue;
      const attId = typeof (item as { id?: unknown }).id === 'string' ? (item as { id: string }).id : '';
      const uploadToken =
        typeof (item as { uploadToken?: unknown }).uploadToken === 'string'
          ? (item as { uploadToken: string }).uploadToken
          : '';
      if (!/^[a-zA-Z0-9]{16,64}$/.test(attId) || !uploadToken) {
        res.status(400).json({ error: 'Invalid diagnostic attachment verification token.' });
        return;
      }
      const existingAtt = getAttachmentById(attId);
      if (
        !existingAtt ||
        existingAtt.appointment_id !== null ||
        !safeTimingEqualString(sha256Hex(uploadToken), existingAtt.upload_token_hash)
      ) {
        res.status(403).json({ error: 'Diagnostic attachment ownership could not be verified.' });
        return;
      }
      verifiedAttachmentIds.push(attId);
    }

    const id = crypto.randomUUID();
    let trackingCode = generateTrackingCode();
    while (getAppointmentByTracking(trackingCode)) {
      trackingCode = generateTrackingCode();
    }

    const created = createAppointmentRecord({
      id,
      trackingCode,
      patientName,
      patientEmail,
      patientPhone,
      preferredLanguage,
      treatmentType,
      preferredDate,
      preferredTime,
      notes,
      attachmentIds: verifiedAttachmentIds,
    });

    const attachments = listAttachmentsForAppointment(created.id);
    res.status(201).json({
      appointment: serializeAppointment(created, attachments),
    });
  });

  app.post('/api/appointments/lookup', authLimiter, (req: Request, res: Response) => {
    const trackingCode =
      typeof req.body?.trackingCode === 'string' ? req.body.trackingCode.trim().toUpperCase() : '';
    const contact = typeof req.body?.contact === 'string' ? req.body.contact.trim() : '';

    if (!/^DV-[A-Z0-9]{6}$/.test(trackingCode) || contact.length < 4) {
      res.status(400).json({ error: 'Valid tracking code and email/phone contact are required.' });
      return;
    }

    const appt = getAppointmentByTracking(trackingCode);
    if (!appt || !contactMatchesAppointment(appt, contact)) {
      res.status(404).json({ error: 'No matching appointment found.' });
      return;
    }

    const attachments = listAttachmentsForAppointment(appt.id);
    res.json({ appointment: serializeAppointment(appt, attachments) });
  });

  app.post('/api/appointments/:id/cancel', authLimiter, (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const trackingCode =
      typeof req.body?.trackingCode === 'string' ? req.body.trackingCode.trim().toUpperCase() : '';
    const contact = typeof req.body?.contact === 'string' ? req.body.contact.trim() : '';

    if (!id || !trackingCode || !contact) {
      res.status(400).json({ error: 'Appointment identifier, tracking code, and contact are required.' });
      return;
    }

    const existing = getAppointmentById(id);
    if (!existing) {
      res.status(404).json({ error: 'Appointment not found.' });
      return;
    }

    if (existing.tracking_code !== trackingCode || !contactMatchesAppointment(existing, contact)) {
      res.status(403).json({ error: 'Unable to verify appointment ownership.' });
      return;
    }

    if (existing.status !== 'pending') {
      res.status(400).json({ error: 'Only pending appointments can be cancelled.' });
      return;
    }

    const updated = cancelAppointmentByPatient(id);
    if (!updated) {
      res.status(400).json({ error: 'Appointment could not be cancelled.' });
      return;
    }
    const attachments = listAttachmentsForAppointment(updated.id);
    res.json({ appointment: serializeAppointment(updated, attachments) });
  });

  // ---------------- Doctor Portal APIs (/data/appointments.db & /data/doctors.db) ----------------

  app.get('/api/doctor/appointments', requireDoctorSession, (_req: ClinicRequest, res: Response) => {
    const rows = listAllAppointments(150);
    const items = rows.map((row) => serializeAppointment(row, listAttachmentsForAppointment(row.id)));
    res.json({ appointments: items });
  });

  app.patch('/api/doctor/appointments/:id', requireDoctorSession, (req: ClinicRequest, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const allowedStatuses = new Set(['pending', 'confirmed', 'completed', 'cancelled']);
    const status =
      typeof req.body?.status === 'string' && allowedStatuses.has(req.body.status)
        ? (req.body.status as AppointmentRow['status'])
        : null;
    const clinicNote =
      typeof req.body?.clinicNote === 'string' ? req.body.clinicNote.trim().slice(0, 1000) : '';
    const preferredDate =
      typeof req.body?.preferredDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.preferredDate)
        ? req.body.preferredDate
        : undefined;
    const preferredTime =
      typeof req.body?.preferredTime === 'string' && /^\d{2}:\d{2}$/.test(req.body.preferredTime)
        ? req.body.preferredTime
        : undefined;

    if (!id || !status) {
      res.status(400).json({ error: 'Valid appointment status is required.' });
      return;
    }

    const updated = updateAppointmentByDoctor(id, {
      status,
      clinicNote,
      preferredDate,
      preferredTime,
    });
    if (!updated) {
      res.status(404).json({ error: 'Appointment not found.' });
      return;
    }

    const attachments = listAttachmentsForAppointment(updated.id);
    res.json({ appointment: serializeAppointment(updated, attachments) });
  });

  app.post(
    '/api/doctor/appointments/:id/reply',
    replyEmailLimiter,
    requireDoctorSession,
    async (req: ClinicRequest, res: Response) => {
      const rawId = req.params.id;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      const rawMessage =
        typeof req.body?.message === 'string'
          ? req.body.message
          : typeof req.body?.clinicNote === 'string'
            ? req.body.clinicNote
            : '';
      const message = rawMessage.trim().slice(0, 1000);
      const allowedStatuses = new Set(['pending', 'confirmed', 'completed', 'cancelled']);

      if (!id) {
        res.status(400).json({ error: 'Invalid appointment identifier.' });
        return;
      }
      if (!message) {
        res.status(400).json({ error: 'Lütfen göndermek istediğiniz yanıt metnini yazın.' });
        return;
      }

      const existing = getAppointmentById(id);
      if (!existing) {
        res.status(404).json({ error: 'Appointment not found.' });
        return;
      }
      if (!EMAIL_PATTERN.test(existing.patient_email)) {
        res.status(400).json({ error: 'Kayıtta geçerli bir hasta e-posta adresi bulunamadı.' });
        return;
      }

      const nextStatus =
        typeof req.body?.status === 'string' && allowedStatuses.has(req.body.status)
          ? (req.body.status as AppointmentRow['status'])
          : existing.status;

      // Always persist the written note so nothing is lost even if email sending fails.
      const updated = updateAppointmentByDoctor(id, {
        status: nextStatus,
        clinicNote: message,
      });
      const currentRecord = updated || existing;
      const serialized = serializeAppointment(
        currentRecord,
        listAttachmentsForAppointment(currentRecord.id),
      );

      if (!isSmtpConfigured()) {
        res.status(503).json({
          appointment: serialized,
          emailSent: false,
          code: 'SMTP_NOT_CONFIGURED',
          error:
            'E-posta sunucusu (SMTP) ayarları tanımlanmadığı için e-posta gönderilemedi. Yanıtınız nota kaydedildi.',
        });
        return;
      }

      const profile = getDoctorProfile();
      try {
        await sendPatientReplyEmail({
          to: currentRecord.patient_email,
          patientName: currentRecord.patient_name,
          trackingCode: currentRecord.tracking_code,
          replyMessage: message,
          originalMessage: currentRecord.notes,
          doctorName: profile?.full_name || 'Dr. Muzaffer Aslan',
          clinicPhone: profile?.clinic_phone || '',
          clinicAddress: profile?.clinic_address || '',
          language: currentRecord.preferred_language,
        });
        res.json({ appointment: serialized, emailSent: true });
      } catch (err) {
        const errCode = (err as { code?: string })?.code;
        console.error('Failed to send doctor reply email:', errCode || 'SMTP_ERROR');
        res.status(502).json({
          appointment: serialized,
          emailSent: false,
          error:
            'E-posta gönderilirken sunucu hatası oluştu. Yanıtınız nota kaydedildi; SMTP ayarlarını kontrol edin.',
        });
      }
    },
  );

  app.delete('/api/doctor/appointments/:id', requireDoctorSession, (req: ClinicRequest, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) {
      res.status(400).json({ error: 'Invalid appointment identifier.' });
      return;
    }
    const existing = getAppointmentById(id);
    if (!existing) {
      res.status(404).json({ error: 'Appointment not found.' });
      return;
    }
    const removedAttachments = deleteAppointmentAndAttachments(id);
    for (const att of removedAttachments) {
      try {
        const binPath = safeResolveUploadPath(att.stored_filename);
        if (fs.existsSync(binPath)) fs.unlinkSync(binPath);
      } catch {
        // Ignore cleanup failure for missing file
      }
    }
    res.json({ deleted: true });
  });

  app.get('/api/doctor/profile', requireAdminSession, (_req: ClinicRequest, res: Response) => {
    const profile = getDoctorProfile();
    res.json({ profile: serializeProfile(profile) });
  });

  app.put('/api/doctor/profile', requireAdminSession, (req: ClinicRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim().slice(0, 100) : '';
    const roleTitle = typeof body.roleTitle === 'string' ? body.roleTitle.trim().slice(0, 120) : '';
    const bio = typeof body.bio === 'string' ? body.bio.trim().slice(0, 800) : '';
    const credentials = typeof body.credentials === 'string' ? body.credentials.trim().slice(0, 160) : '';
    const experienceYears =
      typeof body.experienceYears === 'string' ? body.experienceYears.trim().slice(0, 40) : '';
    const whatsappNumber =
      typeof body.whatsappNumber === 'string'
        ? body.whatsappNumber.replace(/[^0-9]/g, '').slice(0, 20)
        : '';
    const clinicAddress =
      typeof body.clinicAddress === 'string' ? body.clinicAddress.trim().slice(0, 200) : '';
    const clinicHours =
      typeof body.clinicHours === 'string' ? body.clinicHours.trim().slice(0, 120) : '';
    const clinicPhone =
      typeof body.clinicPhone === 'string' ? body.clinicPhone.trim().slice(0, 40) : '';

    if (
      fullName.length < 2 ||
      roleTitle.length < 2 ||
      bio.length < 10 ||
      whatsappNumber.length < 8
    ) {
      res.status(400).json({ error: 'Valid doctor profile details and WhatsApp number are required.' });
      return;
    }

    const updated = updateDoctorProfile({
      full_name: fullName,
      role_title: roleTitle,
      bio,
      credentials: credentials || 'DDS, PhD',
      experience_years: experienceYears || '30+ Yıl',
      whatsapp_number: whatsappNumber,
      clinic_address: clinicAddress || 'Akat Mah. Meydan Cad. Mermerler Sitesi 16B Kat 3 Daire 7 Beşiktaş İstanbul',
      clinic_hours: clinicHours || 'Pazartesi – Cuma · 10:00 – 18:00\nCumartesi · 10:00 – 14:00',
      clinic_phone: clinicPhone || '+90 532 448 41 50',
    });

    res.json({ profile: serializeProfile(updated) });
  });

  function persistHeroSlideBuffer(slot: number, buffer: Buffer, res: Response): void {
    const maxBytes = 6 * 1024 * 1024;
    if (!buffer || buffer.length === 0 || buffer.length > maxBytes) {
      res.status(400).json({ error: 'Image must be non-empty and at most 6 MB.' });
      return;
    }

    const signature = detectFileSignature(buffer);
    if (
      !signature ||
      signature.ext === '.pdf' ||
      (signature.mime !== 'image/jpeg' &&
        signature.mime !== 'image/png' &&
        signature.mime !== 'image/webp')
    ) {
      res.status(415).json({ error: 'Only JPG, PNG, or WebP images are allowed for hero slides.' });
      return;
    }

    const previous = getHeroSlideBySlot(slot);
    const storedFilename = `slide-${slot}-${crypto.randomBytes(12).toString('hex')}${signature.ext}`;
    const binPath = safeResolveHeroPath(storedFilename);
    fs.writeFileSync(binPath, buffer, { mode: 0o600 });

    const saved = upsertHeroSlide({
      slot,
      stored_filename: storedFilename,
      detected_mime: signature.mime,
      ext: signature.ext,
      size_bytes: buffer.length,
      updated_at: new Date().toISOString(),
    });

    if (previous && previous.stored_filename !== storedFilename) {
      try {
        const oldPath = safeResolveHeroPath(previous.stored_filename);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      } catch {
        // Ignore cleanup failure for old slide image
      }
    }

    res.status(201).json({
      slide: {
        slot: saved.slot,
        isCustom: true,
        url: `/api/hero-slides/${saved.slot}?v=${encodeURIComponent(saved.updated_at)}`,
        updatedAt: saved.updated_at,
      },
      slides: serializeHeroSlides(),
    });
  }

  app.post(
    '/api/doctor/hero-slides/:slot',
    uploadLimiter,
    requireAdminSession,
    (req: Request, res: Response, next: NextFunction) => {
      uploadMiddleware.single('file')(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError) {
          res.status(400).json({ error: `Upload rejected: ${err.message}` });
          return;
        }
        if (err) {
          res.status(400).json({ error: 'Invalid multipart upload payload.' });
          return;
        }
        next();
      });
    },
    (req: Request, res: Response) => {
      const rawSlot = Array.isArray(req.params.slot) ? req.params.slot[0] : req.params.slot;
      const slot = Number(rawSlot);
      if (!Number.isInteger(slot) || slot < 1 || slot > 4) {
        res.status(400).json({ error: 'Slide slot must be between 1 and 4.' });
        return;
      }
      if (!req.file?.buffer) {
        res.status(400).json({ error: 'Image file is required.' });
        return;
      }
      persistHeroSlideBuffer(slot, req.file.buffer, res);
    },
  );

  app.post(
    '/api/doctor/hero-slides-json/:slot',
    uploadLimiter,
    requireAdminSession,
    (req: Request, res: Response) => {
      const rawSlot = Array.isArray(req.params.slot) ? req.params.slot[0] : req.params.slot;
      const slot = Number(rawSlot);
      if (!Number.isInteger(slot) || slot < 1 || slot > 4) {
        res.status(400).json({ error: 'Slide slot must be between 1 and 4.' });
        return;
      }
      const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64 : '';
      if (!dataBase64) {
        res.status(400).json({ error: 'Image data is required.' });
        return;
      }
      persistHeroSlideBuffer(slot, Buffer.from(dataBase64, 'base64'), res);
    },
  );

  app.delete(
    '/api/doctor/hero-slides/:slot',
    requireAdminSession,
    (req: Request, res: Response) => {
      const rawSlot = Array.isArray(req.params.slot) ? req.params.slot[0] : req.params.slot;
      const slot = Number(rawSlot);
      if (!Number.isInteger(slot) || slot < 1 || slot > 4) {
        res.status(400).json({ error: 'Slide slot must be between 1 and 4.' });
        return;
      }
      const deleted = deleteHeroSlide(slot);
      if (deleted) {
        try {
          const oldPath = safeResolveHeroPath(deleted.stored_filename);
          if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        } catch {
          // Ignore file removal error
        }
      }
      res.json({ slides: serializeHeroSlides() });
    },
  );

  app.get('/api/doctor/treatments', requireAdminSession, (_req: ClinicRequest, res: Response) => {
    res.json({ treatments: listTreatments().map(serializeTreatment) });
  });

  app.post('/api/doctor/treatments', requireAdminSession, (req: ClinicRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const rawSort = Number(body.sortOrder);
    const sortOrder = Number.isFinite(rawSort) && rawSort >= 0 && rawSort <= 999 ? Math.round(rawSort) : listTreatments().length + 1;
    const codeLabel = typeof body.codeLabel === 'string' ? body.codeLabel.trim().slice(0, 12) : `${String(sortOrder).padStart(2, '0')}.`;
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const duration = typeof body.duration === 'string' ? body.duration.trim().slice(0, 60) : '';
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 600) : '';

    if (title.length < 2 || description.length < 5) {
      res.status(400).json({ error: 'Tedavi başlığı (en az 2 karakter) ve açıklaması (en az 5 karakter) zorunludur.' });
      return;
    }

    const created = createTreatment({
      sortOrder,
      codeLabel: codeLabel || `${String(sortOrder).padStart(2, '0')}.`,
      title,
      duration,
      description,
    });
    res.status(201).json({
      treatment: serializeTreatment(created),
      treatments: listTreatments().map(serializeTreatment),
    });
  });

  const handleUpdateTreatment = (req: ClinicRequest, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const body = req.body as Record<string, unknown>;
    const rawSort = Number(body.sortOrder);
    const sortOrder = Number.isFinite(rawSort) && rawSort >= 0 && rawSort <= 999 ? Math.round(rawSort) : 1;
    const codeLabel = typeof body.codeLabel === 'string' ? body.codeLabel.trim().slice(0, 12) : '';
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const duration = typeof body.duration === 'string' ? body.duration.trim().slice(0, 60) : '';
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 600) : '';

    if (!id || title.length < 2 || description.length < 5) {
      res.status(400).json({ error: 'Tedavi başlığı (en az 2 karakter) ve açıklaması (en az 5 karakter) zorunludur.' });
      return;
    }

    const updated = updateTreatment(id, {
      sortOrder,
      codeLabel: codeLabel || `${String(sortOrder).padStart(2, '0')}.`,
      title,
      duration,
      description,
    });
    if (!updated) {
      res.status(404).json({ error: 'Tedavi kaydı bulunamadı.' });
      return;
    }
    res.json({
      treatment: serializeTreatment(updated),
      treatments: listTreatments().map(serializeTreatment),
    });
  };

  app.put('/api/doctor/treatments/:id', requireAdminSession, handleUpdateTreatment);
  app.post('/api/doctor/treatments/:id/update', requireAdminSession, handleUpdateTreatment);

  const handleDeleteTreatment = (req: ClinicRequest, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) {
      res.status(400).json({ error: 'Geçersiz tedavi kimliği.' });
      return;
    }
    const deleted = deleteTreatment(id);
    if (!deleted) {
      res.status(404).json({ error: 'Tedavi kaydı bulunamadı.' });
      return;
    }
    res.json({
      deleted: true,
      treatments: listTreatments().map(serializeTreatment),
    });
  };

  app.delete('/api/doctor/treatments/:id', requireAdminSession, handleDeleteTreatment);
  app.post('/api/doctor/treatments/:id/delete', requireAdminSession, handleDeleteTreatment);

  app.get('/api/doctor/seo', requireAdminSession, (_req: ClinicRequest, res: Response) => {
    res.json({ seo: serializeSeo(getSeoSettings()) });
  });

  const handleUpdateSeo = (req: ClinicRequest, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const metaTitle = typeof body.metaTitle === 'string' ? body.metaTitle.trim().slice(0, 120) : '';
    const metaDescription =
      typeof body.metaDescription === 'string' ? body.metaDescription.trim().slice(0, 320) : '';
    const keywords = typeof body.keywords === 'string' ? body.keywords.trim().slice(0, 500) : '';
    const siteUrl = normalizeSeoSiteUrl(body.siteUrl);
    const ogImageUrl = sanitizeSafeUrl(body.ogImageUrl, 300);
    const googleVerificationCode = sanitizeVerificationCode(body.googleVerificationCode);
    const allowIndexing = body.allowIndexing !== false;
    const schemaCity =
      typeof body.schemaCity === 'string' && body.schemaCity.trim()
        ? body.schemaCity.trim().slice(0, 60)
        : 'İstanbul';
    const schemaDistrict =
      typeof body.schemaDistrict === 'string' && body.schemaDistrict.trim()
        ? body.schemaDistrict.trim().slice(0, 60)
        : 'Beşiktaş';
    const schemaPostalCode =
      typeof body.schemaPostalCode === 'string' ? body.schemaPostalCode.trim().slice(0, 16) : '';

    if (metaTitle.length < 10 || metaDescription.length < 30) {
      res.status(400).json({
        error: 'SEO başlığı (en az 10 karakter) ve meta açıklama (en az 30 karakter) zorunludur.',
      });
      return;
    }

    const updated = updateSeoSettings({
      metaTitle,
      metaDescription,
      keywords,
      siteUrl,
      ogImageUrl,
      googleVerificationCode,
      allowIndexing,
      schemaCity,
      schemaDistrict,
      schemaPostalCode,
    });
    res.json({ seo: serializeSeo(updated) });
  };

  app.put('/api/doctor/seo', requireAdminSession, handleUpdateSeo);
  app.post('/api/doctor/seo/update', requireAdminSession, handleUpdateSeo);

  app.get('/api/doctor/users', requireAdminSession, (_req: ClinicRequest, res: Response) => {
    const users = listAuthorizedUsers().map(serializeDoctorUser);
    res.json({ users });
  });

  app.post('/api/doctor/users', requireAdminSession, (req: ClinicRequest, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const displayName =
      typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 80) : '';
    const roleTitle =
      typeof req.body?.roleTitle === 'string' ? req.body.roleTitle.trim().slice(0, 80) : '';
    const accessRole: AccessRole = req.body?.accessRole === 'admin' ? 'admin' : 'user';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (
      !EMAIL_PATTERN.test(email) ||
      email.length > 120 ||
      displayName.length < 2 ||
      roleTitle.length < 2 ||
      password.length < 8 ||
      password.length > 128
    ) {
      res.status(400).json({
        error: 'Valid email, full name, clinical title, and password (min 8 chars) are required.',
      });
      return;
    }

    try {
      const created = createAuthorizedUser({
        email,
        displayName,
        roleTitle,
        accessRole,
        password,
      });
      res.status(201).json({ user: serializeDoctorUser(created) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create authorized user.';
      res.status(409).json({ error: msg });
    }
  });

  app.patch('/api/doctor/users/:id', requireAdminSession, (req: ClinicRequest, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const accessRole: AccessRole | null =
      req.body?.accessRole === 'admin'
        ? 'admin'
        : req.body?.accessRole === 'user'
          ? 'user'
          : null;

    if (!id || !accessRole) {
      res.status(400).json({ error: 'Geçerli bir kullanıcı kimliği ve yetki türü gereklidir.' });
      return;
    }
    if (req.doctorUser?.id === id) {
      res.status(400).json({ error: 'Kendi aktif oturumunuzun yetkisini değiştiremezsiniz.' });
      return;
    }
    const updated = updateAuthorizedUserRole(id, accessRole);
    if (!updated) {
      res.status(400).json({ error: 'Ana yöneticinin yetkisi değiştirilemez veya kullanıcı bulunamadı.' });
      return;
    }
    res.json({ user: serializeDoctorUser(updated) });
  });

  app.delete('/api/doctor/users/:id', requireAdminSession, (req: ClinicRequest, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) {
      res.status(400).json({ error: 'Invalid user identifier.' });
      return;
    }
    if (req.doctorUser?.id === id) {
      res.status(400).json({ error: 'Cannot remove your own active session.' });
      return;
    }
    const deleted = deleteAuthorizedUser(id);
    if (!deleted) {
      res.status(400).json({ error: 'Cannot remove primary administrator or user not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    res.status(500).json({ error: message });
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexPath = path.resolve(distDir, 'index.html');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get('*', (req, res) => {
      if (
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/src/assets/') ||
        /\.(js|mjs|css|png|jpg|jpeg|webp|gif|svg|ico|woff|woff2|ttf|map|json)$/i.test(req.path)
      ) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      try {
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(injectSeoIntoHtml(rawHtml));
      } catch {
        res.sendFile(indexPath);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Dr. Muzaffer Aslan Clinic server running on http://0.0.0.0:${PORT}`);
    console.log(`Data storage initialized at ${DATA_ROOT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
