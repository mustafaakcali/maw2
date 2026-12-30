import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import initSqlJs from 'sql.js';
import type { Database, SqlJsStatic } from 'sql.js';

export const DATA_ROOT = path.resolve(process.cwd(), 'data');
export const UPLOADS_ROOT = path.resolve(DATA_ROOT, 'uploads');
export const HERO_UPLOADS_ROOT = path.resolve(DATA_ROOT, 'hero');
export const APPOINTMENTS_DB_PATH = path.resolve(DATA_ROOT, 'appointments.db');
export const DOCTORS_DB_PATH = path.resolve(DATA_ROOT, 'doctors.db');

export const PRIMARY_ADMIN_EMAIL = (
  process.env.CLINIC_ADMIN_EMAIL || 'mustafa_akcali@yahoo.com'
)
  .trim()
  .toLowerCase();

export interface DoctorProfileRow {
  id: string;
  full_name: string;
  role_title: string;
  bio: string;
  credentials: string;
  experience_years: string;
  whatsapp_number: string;
  clinic_address: string;
  clinic_hours: string;
  clinic_phone: string;
  updated_at: string;
}

export type AccessRole = 'admin' | 'user';

export interface AuthorizedUserRow {
  id: string;
  email: string;
  display_name: string;
  role_title: string;
  access_role: AccessRole;
  password_hash: string;
  is_primary_admin: number;
  created_at: string;
  updated_at: string;
}

export interface TreatmentRow {
  id: string;
  sort_order: number;
  code_label: string;
  title: string;
  duration: string;
  description: string;
  created_at: string;
  updated_at: string;
}

export interface SeoSettingsRow {
  id: string;
  meta_title: string;
  meta_description: string;
  keywords: string;
  site_url: string;
  og_image_url: string;
  google_verification_code: string;
  allow_indexing: number;
  schema_city: string;
  schema_district: string;
  schema_postal_code: string;
  updated_at: string;
}

export interface AppointmentRow {
  id: string;
  tracking_code: string;
  patient_name: string;
  patient_email: string;
  patient_phone: string;
  preferred_language: 'tr' | 'en' | 'de' | 'ar';
  treatment_type: 'implant' | 'aesthetic' | 'orthodontics' | 'endodontics' | 'checkup' | 'emergency';
  preferred_date: string;
  preferred_time: string;
  notes: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  clinic_note: string;
  created_at: string;
  updated_at: string;
}

export interface AttachmentRow {
  id: string;
  appointment_id: string | null;
  original_name: string;
  stored_filename: string;
  detected_mime: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  ext: '.jpg' | '.png' | '.webp' | '.pdf';
  size_bytes: number;
  category: 'panoramic_xray' | 'dental_photo' | 'medical_report';
  upload_token_hash: string;
  created_at: string;
}

export interface HeroSlideRow {
  slot: number;
  stored_filename: string;
  detected_mime: 'image/jpeg' | 'image/png' | 'image/webp';
  ext: '.jpg' | '.png' | '.webp';
  size_bytes: number;
  updated_at: string;
}

let sqlPromise: Promise<SqlJsStatic> | null = null;
let appointmentsDb: Database | null = null;
let doctorsDb: Database | null = null;

async function getSql(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    const wasmPath = path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');
    const wasmBinary = fs.existsSync(wasmPath) ? fs.readFileSync(wasmPath) : undefined;
    sqlPromise = initSqlJs({
      wasmBinary: wasmBinary ? wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) : undefined,
      locateFile: (file) => path.resolve(process.cwd(), 'node_modules/sql.js/dist', file),
    });
  }
  return sqlPromise;
}

function ensureDataDirectories(): void {
  if (!fs.existsSync(DATA_ROOT)) {
    fs.mkdirSync(DATA_ROOT, { recursive: true, mode: 0o750 });
  }
  if (!fs.existsSync(UPLOADS_ROOT)) {
    fs.mkdirSync(UPLOADS_ROOT, { recursive: true, mode: 0o700 });
  }
  if (!fs.existsSync(HERO_UPLOADS_ROOT)) {
    fs.mkdirSync(HERO_UPLOADS_ROOT, { recursive: true, mode: 0o700 });
  }
}

function persistDatabase(db: Database, filePath: string): void {
  const bytes = db.export();
  const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, Buffer.from(bytes), { mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export async function initializeDatabases(): Promise<void> {
  ensureDataDirectories();
  const SQL = await getSql();

  // 1. Initialize /data/appointments.db
  if (fs.existsSync(APPOINTMENTS_DB_PATH)) {
    appointmentsDb = new SQL.Database(fs.readFileSync(APPOINTMENTS_DB_PATH));
  } else {
    appointmentsDb = new SQL.Database();
  }

  appointmentsDb.run(`
    CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY,
      tracking_code TEXT UNIQUE NOT NULL,
      patient_name TEXT NOT NULL,
      patient_email TEXT NOT NULL,
      patient_phone TEXT NOT NULL,
      preferred_language TEXT NOT NULL,
      treatment_type TEXT NOT NULL,
      preferred_date TEXT NOT NULL,
      preferred_time TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      clinic_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_appointments_tracking ON appointments(tracking_code);
    CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status);

    CREATE TABLE IF NOT EXISTS appointment_attachments (
      id TEXT PRIMARY KEY,
      appointment_id TEXT,
      original_name TEXT NOT NULL,
      stored_filename TEXT NOT NULL,
      detected_mime TEXT NOT NULL,
      ext TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      category TEXT NOT NULL,
      upload_token_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_attachments_appointment ON appointment_attachments(appointment_id);
  `);
  persistDatabase(appointmentsDb, APPOINTMENTS_DB_PATH);

  // 2. Initialize /data/doctors.db
  if (fs.existsSync(DOCTORS_DB_PATH)) {
    doctorsDb = new SQL.Database(fs.readFileSync(DOCTORS_DB_PATH));
  } else {
    doctorsDb = new SQL.Database();
  }

  doctorsDb.run(`
    CREATE TABLE IF NOT EXISTS doctor_profiles (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      bio TEXT NOT NULL,
      credentials TEXT NOT NULL,
      experience_years TEXT NOT NULL,
      whatsapp_number TEXT NOT NULL,
      clinic_address TEXT NOT NULL,
      clinic_hours TEXT NOT NULL,
      clinic_phone TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS authorized_users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      role_title TEXT NOT NULL,
      access_role TEXT NOT NULL DEFAULT 'admin',
      password_hash TEXT NOT NULL,
      is_primary_admin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON authorized_users(email);

    CREATE TABLE IF NOT EXISTS hero_slides (
      slot INTEGER PRIMARY KEY,
      stored_filename TEXT NOT NULL,
      detected_mime TEXT NOT NULL,
      ext TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS treatments (
      id TEXT PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0,
      code_label TEXT NOT NULL,
      title TEXT NOT NULL,
      duration TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_treatments_order ON treatments(sort_order);

    CREATE TABLE IF NOT EXISTS seo_settings (
      id TEXT PRIMARY KEY,
      meta_title TEXT NOT NULL,
      meta_description TEXT NOT NULL,
      keywords TEXT NOT NULL,
      site_url TEXT NOT NULL,
      og_image_url TEXT NOT NULL,
      google_verification_code TEXT NOT NULL,
      allow_indexing INTEGER NOT NULL DEFAULT 1,
      schema_city TEXT NOT NULL,
      schema_district TEXT NOT NULL,
      schema_postal_code TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Safe migration for existing doctors.db files missing access_role column
  const userCols = queryAll<{ name: string }>(doctorsDb, 'PRAGMA table_info(authorized_users)');
  const hasAccessRoleCol = userCols.some((c) => c.name === 'access_role');
  if (!hasAccessRoleCol) {
    doctorsDb.run("ALTER TABLE authorized_users ADD COLUMN access_role TEXT NOT NULL DEFAULT 'admin'");
  }
  doctorsDb.run("UPDATE authorized_users SET access_role = 'admin' WHERE is_primary_admin = 1");

  const now = new Date().toISOString();
  const profileCountStmt = doctorsDb.prepare('SELECT COUNT(*) AS cnt FROM doctor_profiles');
  profileCountStmt.step();
  const profileCount = Number((profileCountStmt.getAsObject() as { cnt: number }).cnt || 0);
  profileCountStmt.free();

  if (profileCount === 0) {
    const defaultWhatsapp = (process.env.VITE_CLINIC_WHATSAPP || '905550192837').replace(/[^0-9]/g, '') || '905550192837';
    const insertProfile = doctorsDb.prepare(`
      INSERT INTO doctor_profiles (
        id, full_name, role_title, bio, credentials, experience_years,
        whatsapp_number, clinic_address, clinic_hours, clinic_phone, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertProfile.run([
      'primary',
      'Dr. Öğr. Üyesi Muzaffer ASLAN',
      'Ağız ve Maksillofasiyal Cerrahi & Implantoloji Uzmanı',
      '30 yılı aşkın cerrahi tecrübesiyle ileri kemik greftleme, tam çene implant rehabilitasyonu, zigoma implant ve 3D dijital cerrahi planlama alanlarında çalışmaktadır.',
      'DDS, PhD · İngilizce ve Almanca konsültasyon',
      '30+ Yıl',
      defaultWhatsapp,
      'Akat Mah. Meydan Cad. Mermerler Sitesi 16B Kat 3 Daire 7 Beşiktaş İstanbul',
      'Pazartesi – Cuma · 10:00 – 18:00\nCumartesi · 10:00 – 14:00',
      '+90 532 448 41 50',
      now,
    ]);
    insertProfile.free();
  }

  const adminCheckStmt = doctorsDb.prepare('SELECT id FROM authorized_users WHERE email = ?');
  adminCheckStmt.bind([PRIMARY_ADMIN_EMAIL]);
  const hasPrimary = adminCheckStmt.step();
  adminCheckStmt.free();

  if (!hasPrimary) {
    const insertAdmin = doctorsDb.prepare(`
      INSERT INTO authorized_users (
        id, email, display_name, role_title, access_role, password_hash, is_primary_admin, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'admin', ?, 1, ?, ?)
    `);
    insertAdmin.run([
      crypto.randomUUID(),
      PRIMARY_ADMIN_EMAIL,
      'Dr. Muzaffer Aslan',
      'Ana Klinik Yöneticisi',
      '',
      now,
      now,
    ]);
    insertAdmin.free();
  }

  const treatmentCountStmt = doctorsDb.prepare('SELECT COUNT(*) AS cnt FROM treatments');
  treatmentCountStmt.step();
  const treatmentCount = Number((treatmentCountStmt.getAsObject() as { cnt: number }).cnt || 0);
  treatmentCountStmt.free();

  if (treatmentCount === 0) {
    const seedTreatments = [
      {
        id: 'implant',
        sortOrder: 1,
        codeLabel: '01.',
        title: 'Dijital Kılavuzlu İmplantoloji',
        duration: '45–60 dk planlama',
        description:
          '3 boyutlu kemik yoğunluğu analizi ve kişiye özel cerrahi plaklar ile dikişsiz, yüksek hassasiyetli implant uygulamaları.',
      },
      {
        id: 'aesthetic',
        sortOrder: 2,
        codeLabel: '02.',
        title: 'Zigoma (zigomatik) implant',
        duration: 'Cerrahi planlama',
        description:
          'Üst çene kemiğinde ileri derecede erime olduğu için standart diş implantlarının yapılamadığı durumlarda, desteği doğrudan elmacık (zigoma) kemiğinden alan uzun implant sistemidir.',
      },
      {
        id: 'orthodontics',
        sortOrder: 3,
        codeLabel: '03.',
        title: 'Şeffaf Plak & Ortodonti',
        duration: 'Dijital simülasyon',
        description:
          'Ağız içi tarayıcı ile alınan ölçüler sayesinde tedavi sonu diş dizilimini ilk seansta görerek şeffaf plak tedavisi.',
      },
      {
        id: 'endodontics',
        sortOrder: 4,
        codeLabel: '04.',
        title: 'Mikroskobik Kanal & Koruyucu Tedavi',
        duration: 'Tek seans protokol',
        description:
          'Kök ucu görüntüleme ve yüksek büyütmeli endodontik mikroskop ile ağrısız, diş dokusunu koruyan müdahaleler.',
      },
    ];
    const insertTreatment = doctorsDb.prepare(`
      INSERT INTO treatments (
        id, sort_order, code_label, title, duration, description, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of seedTreatments) {
      insertTreatment.run([
        item.id,
        item.sortOrder,
        item.codeLabel,
        item.title,
        item.duration,
        item.description,
        now,
        now,
      ]);
    }
    insertTreatment.free();
  }

  const seoCountStmt = doctorsDb.prepare('SELECT COUNT(*) AS cnt FROM seo_settings');
  seoCountStmt.step();
  const seoCount = Number((seoCountStmt.getAsObject() as { cnt: number }).cnt || 0);
  seoCountStmt.free();

  if (seoCount === 0) {
    const insertSeo = doctorsDb.prepare(`
      INSERT INTO seo_settings (
        id, meta_title, meta_description, keywords, site_url, og_image_url,
        google_verification_code, allow_indexing, schema_city, schema_district,
        schema_postal_code, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertSeo.run([
      'primary',
      'Dr. Öğr. Üyesi Muzaffer ASLAN | Beşiktaş Diş & İmplant',
      "Beşiktaş İstanbul'da zigoma implant, dijital implantoloji ve çene cerrahisi. Online randevu alın, panoramik röntgen gönderip aynı gün ön değerlendirme alın.",
      'beşiktaş diş hekimi, zigoma implant istanbul, dijital implantoloji, çene cerrahisi, muzaffer aslan, gömülü diş tedavisi, çene botoksu',
      'https://drmuzafferaslan.com',
      '',
      '',
      1,
      'İstanbul',
      'Beşiktaş',
      '34335',
      now,
    ]);
    insertSeo.free();
  }

  persistDatabase(doctorsDb, DOCTORS_DB_PATH);
}

function getAppointmentsDb(): Database {
  if (!appointmentsDb) throw new Error('Appointments database not initialized');
  return appointmentsDb;
}

function getDoctorsDb(): Database {
  if (!doctorsDb) throw new Error('Doctors database not initialized');
  return doctorsDb;
}

function queryAll<T>(db: Database, sql: string, params: (string | number | null)[] = []): T[] {
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const rows: T[] = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject() as T);
  }
  stmt.free();
  return rows;
}

function queryOne<T>(db: Database, sql: string, params: (string | number | null)[] = []): T | null {
  const rows = queryAll<T>(db, sql, params);
  return rows[0] || null;
}

// ---------------- Doctors Database Operations ----------------

export function getDoctorProfile(): DoctorProfileRow {
  const row = queryOne<DoctorProfileRow>(
    getDoctorsDb(),
    'SELECT * FROM doctor_profiles WHERE id = ?',
    ['primary'],
  );
  if (!row) {
    throw new Error('Primary doctor profile not found in doctors.db');
  }
  return row;
}

export function updateDoctorProfile(
  input: Omit<DoctorProfileRow, 'id' | 'updated_at'>,
): DoctorProfileRow {
  const db = getDoctorsDb();
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    UPDATE doctor_profiles
    SET full_name = ?, role_title = ?, bio = ?, credentials = ?,
        experience_years = ?, whatsapp_number = ?, clinic_address = ?,
        clinic_hours = ?, clinic_phone = ?, updated_at = ?
    WHERE id = 'primary'
  `);
  stmt.run([
    input.full_name,
    input.role_title,
    input.bio,
    input.credentials,
    input.experience_years,
    input.whatsapp_number,
    input.clinic_address,
    input.clinic_hours,
    input.clinic_phone,
    now,
  ]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return getDoctorProfile();
}

export function getAuthorizedUserByEmail(email: string): AuthorizedUserRow | null {
  return queryOne<AuthorizedUserRow>(
    getDoctorsDb(),
    'SELECT * FROM authorized_users WHERE email = ?',
    [email.trim().toLowerCase()],
  );
}

export function getAuthorizedUserById(id: string): AuthorizedUserRow | null {
  return queryOne<AuthorizedUserRow>(
    getDoctorsDb(),
    'SELECT * FROM authorized_users WHERE id = ?',
    [id],
  );
}

export function listAuthorizedUsers(): Array<Omit<AuthorizedUserRow, 'password_hash'>> {
  return queryAll<Omit<AuthorizedUserRow, 'password_hash'>>(
    getDoctorsDb(),
    'SELECT id, email, display_name, role_title, access_role, is_primary_admin, created_at, updated_at FROM authorized_users ORDER BY is_primary_admin DESC, created_at ASC',
  );
}

export function needsPrimaryBootstrap(): boolean {
  if (process.env.CLINIC_ADMIN_PASSWORD && process.env.CLINIC_ADMIN_PASSWORD.trim().length > 0) {
    return false;
  }
  const primary = getAuthorizedUserByEmail(PRIMARY_ADMIN_EMAIL);
  return Boolean(primary && !primary.password_hash);
}

export function bootstrapPrimaryPassword(password: string): AuthorizedUserRow {
  const db = getDoctorsDb();
  const primary = getAuthorizedUserByEmail(PRIMARY_ADMIN_EMAIL);
  if (!primary) throw new Error('Primary admin record missing');
  if (primary.password_hash) throw new Error('Primary admin password already configured');

  const now = new Date().toISOString();
  const hashed = hashPassword(password);
  const stmt = db.prepare(
    'UPDATE authorized_users SET password_hash = ?, updated_at = ? WHERE id = ?',
  );
  stmt.run([hashed, now, primary.id]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return getAuthorizedUserById(primary.id)!;
}

export function createAuthorizedUser(params: {
  email: string;
  displayName: string;
  roleTitle: string;
  accessRole: AccessRole;
  password: string;
}): Omit<AuthorizedUserRow, 'password_hash'> {
  const db = getDoctorsDb();
  const cleanEmail = params.email.trim().toLowerCase();
  const existing = getAuthorizedUserByEmail(cleanEmail);
  if (existing) {
    throw new Error('User with this email already exists');
  }

  const normalizedRole: AccessRole = params.accessRole === 'admin' ? 'admin' : 'user';
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const hashed = hashPassword(params.password);
  const stmt = db.prepare(`
    INSERT INTO authorized_users (
      id, email, display_name, role_title, access_role, password_hash, is_primary_admin, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
  `);
  stmt.run([id, cleanEmail, params.displayName, params.roleTitle, normalizedRole, hashed, now, now]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);

  return {
    id,
    email: cleanEmail,
    display_name: params.displayName,
    role_title: params.roleTitle,
    access_role: normalizedRole,
    is_primary_admin: 0,
    created_at: now,
    updated_at: now,
  };
}

export function updateAuthorizedUserRole(
  id: string,
  accessRole: AccessRole,
): Omit<AuthorizedUserRow, 'password_hash'> | null {
  const db = getDoctorsDb();
  const existing = getAuthorizedUserById(id);
  if (!existing || existing.is_primary_admin === 1) {
    return null;
  }
  const normalizedRole: AccessRole = accessRole === 'admin' ? 'admin' : 'user';
  const now = new Date().toISOString();
  const stmt = db.prepare(
    'UPDATE authorized_users SET access_role = ?, updated_at = ? WHERE id = ? AND is_primary_admin = 0',
  );
  stmt.run([normalizedRole, now, id]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);

  return {
    id: existing.id,
    email: existing.email,
    display_name: existing.display_name,
    role_title: existing.role_title,
    access_role: normalizedRole,
    is_primary_admin: existing.is_primary_admin,
    created_at: existing.created_at,
    updated_at: now,
  };
}

export function deleteAuthorizedUser(id: string): boolean {
  const db = getDoctorsDb();
  const user = getAuthorizedUserById(id);
  if (!user || user.is_primary_admin === 1) {
    return false;
  }
  const stmt = db.prepare('DELETE FROM authorized_users WHERE id = ? AND is_primary_admin = 0');
  stmt.run([id]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return true;
}

// ---------------- Appointments Database Operations ----------------

export function saveAttachmentRecord(row: AttachmentRow): void {
  const db = getAppointmentsDb();
  const stmt = db.prepare(`
    INSERT INTO appointment_attachments (
      id, appointment_id, original_name, stored_filename, detected_mime,
      ext, size_bytes, category, upload_token_hash, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run([
    row.id,
    row.appointment_id,
    row.original_name,
    row.stored_filename,
    row.detected_mime,
    row.ext,
    row.size_bytes,
    row.category,
    row.upload_token_hash,
    row.created_at,
  ]);
  stmt.free();
  persistDatabase(db, APPOINTMENTS_DB_PATH);
}

export function getAttachmentById(id: string): AttachmentRow | null {
  return queryOne<AttachmentRow>(
    getAppointmentsDb(),
    'SELECT * FROM appointment_attachments WHERE id = ?',
    [id],
  );
}

export function listAttachmentsForAppointment(appointmentId: string): AttachmentRow[] {
  return queryAll<AttachmentRow>(
    getAppointmentsDb(),
    'SELECT * FROM appointment_attachments WHERE appointment_id = ? ORDER BY created_at ASC',
    [appointmentId],
  );
}

export function deleteAttachmentRecord(id: string): AttachmentRow | null {
  const db = getAppointmentsDb();
  const existing = getAttachmentById(id);
  if (!existing) return null;
  const stmt = db.prepare('DELETE FROM appointment_attachments WHERE id = ?');
  stmt.run([id]);
  stmt.free();
  persistDatabase(db, APPOINTMENTS_DB_PATH);
  return existing;
}

export function createAppointmentRecord(params: {
  id: string;
  trackingCode: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  preferredLanguage: AppointmentRow['preferred_language'];
  treatmentType: AppointmentRow['treatment_type'];
  preferredDate: string;
  preferredTime: string;
  notes: string;
  attachmentIds: string[];
}): AppointmentRow {
  const db = getAppointmentsDb();
  const now = new Date().toISOString();

  const insertStmt = db.prepare(`
    INSERT INTO appointments (
      id, tracking_code, patient_name, patient_email, patient_phone,
      preferred_language, treatment_type, preferred_date, preferred_time,
      notes, status, clinic_note, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', '', ?, ?)
  `);
  insertStmt.run([
    params.id,
    params.trackingCode,
    params.patientName,
    params.patientEmail,
    params.patientPhone,
    params.preferredLanguage,
    params.treatmentType,
    params.preferredDate,
    params.preferredTime,
    params.notes,
    now,
    now,
  ]);
  insertStmt.free();

  for (const attId of params.attachmentIds) {
    const linkStmt = db.prepare(
      'UPDATE appointment_attachments SET appointment_id = ? WHERE id = ? AND appointment_id IS NULL',
    );
    linkStmt.run([params.id, attId]);
    linkStmt.free();
  }

  persistDatabase(db, APPOINTMENTS_DB_PATH);
  return getAppointmentById(params.id)!;
}

export function getAppointmentById(id: string): AppointmentRow | null {
  return queryOne<AppointmentRow>(
    getAppointmentsDb(),
    'SELECT * FROM appointments WHERE id = ?',
    [id],
  );
}

export function getAppointmentByTracking(trackingCode: string): AppointmentRow | null {
  return queryOne<AppointmentRow>(
    getAppointmentsDb(),
    'SELECT * FROM appointments WHERE tracking_code = ?',
    [trackingCode.trim().toUpperCase()],
  );
}

export function listAllAppointments(limitCount = 100): AppointmentRow[] {
  return queryAll<AppointmentRow>(
    getAppointmentsDb(),
    'SELECT * FROM appointments ORDER BY preferred_date DESC, preferred_time DESC LIMIT ?',
    [limitCount],
  );
}

export function updateAppointmentByDoctor(
  id: string,
  updates: {
    status: AppointmentRow['status'];
    clinicNote: string;
    preferredDate?: string;
    preferredTime?: string;
  },
): AppointmentRow | null {
  const db = getAppointmentsDb();
  const existing = getAppointmentById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const stmt = db.prepare(`
    UPDATE appointments
    SET status = ?, clinic_note = ?, preferred_date = ?, preferred_time = ?, updated_at = ?
    WHERE id = ?
  `);
  stmt.run([
    updates.status,
    updates.clinicNote,
    updates.preferredDate || existing.preferred_date,
    updates.preferredTime || existing.preferred_time,
    now,
    id,
  ]);
  stmt.free();
  persistDatabase(db, APPOINTMENTS_DB_PATH);
  return getAppointmentById(id);
}

export function cancelAppointmentByPatient(id: string): AppointmentRow | null {
  const db = getAppointmentsDb();
  const existing = getAppointmentById(id);
  if (!existing || existing.status !== 'pending') return null;

  const now = new Date().toISOString();
  const stmt = db.prepare(
    "UPDATE appointments SET status = 'cancelled', updated_at = ? WHERE id = ? AND status = 'pending'",
  );
  stmt.run([now, id]);
  stmt.free();
  persistDatabase(db, APPOINTMENTS_DB_PATH);
  return getAppointmentById(id);
}

export function deleteAppointmentAndAttachments(id: string): AttachmentRow[] {
  const db = getAppointmentsDb();
  const attachments = listAttachmentsForAppointment(id);
  const delAtt = db.prepare('DELETE FROM appointment_attachments WHERE appointment_id = ?');
  delAtt.run([id]);
  delAtt.free();

  const delAppt = db.prepare('DELETE FROM appointments WHERE id = ?');
  delAppt.run([id]);
  delAppt.free();

  persistDatabase(db, APPOINTMENTS_DB_PATH);
  return attachments;
}

// ---------------- Hero Slides Operations (/data/doctors.db) ----------------

export function listHeroSlides(): HeroSlideRow[] {
  return queryAll<HeroSlideRow>(
    getDoctorsDb(),
    'SELECT * FROM hero_slides ORDER BY slot ASC',
  );
}

export function getHeroSlideBySlot(slot: number): HeroSlideRow | null {
  return queryOne<HeroSlideRow>(
    getDoctorsDb(),
    'SELECT * FROM hero_slides WHERE slot = ?',
    [slot],
  );
}

export function upsertHeroSlide(row: HeroSlideRow): HeroSlideRow {
  const db = getDoctorsDb();
  const stmt = db.prepare(`
    INSERT INTO hero_slides (slot, stored_filename, detected_mime, ext, size_bytes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(slot) DO UPDATE SET
      stored_filename = excluded.stored_filename,
      detected_mime = excluded.detected_mime,
      ext = excluded.ext,
      size_bytes = excluded.size_bytes,
      updated_at = excluded.updated_at
  `);
  stmt.run([
    row.slot,
    row.stored_filename,
    row.detected_mime,
    row.ext,
    row.size_bytes,
    row.updated_at,
  ]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return row;
}

export function deleteHeroSlide(slot: number): HeroSlideRow | null {
  const db = getDoctorsDb();
  const existing = getHeroSlideBySlot(slot);
  if (!existing) return null;
  const stmt = db.prepare('DELETE FROM hero_slides WHERE slot = ?');
  stmt.run([slot]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return existing;
}

// ---------------- Treatments Operations (/data/doctors.db) ----------------

export function listTreatments(): TreatmentRow[] {
  return queryAll<TreatmentRow>(
    getDoctorsDb(),
    'SELECT * FROM treatments ORDER BY sort_order ASC, created_at ASC',
  );
}

export function getTreatmentById(id: string): TreatmentRow | null {
  return queryOne<TreatmentRow>(
    getDoctorsDb(),
    'SELECT * FROM treatments WHERE id = ?',
    [id],
  );
}

export function createTreatment(input: {
  sortOrder: number;
  codeLabel: string;
  title: string;
  duration: string;
  description: string;
}): TreatmentRow {
  const db = getDoctorsDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO treatments (
      id, sort_order, code_label, title, duration, description, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run([
    id,
    input.sortOrder,
    input.codeLabel,
    input.title,
    input.duration,
    input.description,
    now,
    now,
  ]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return getTreatmentById(id)!;
}

export function updateTreatment(
  id: string,
  input: {
    sortOrder: number;
    codeLabel: string;
    title: string;
    duration: string;
    description: string;
  },
): TreatmentRow | null {
  const db = getDoctorsDb();
  const existing = getTreatmentById(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    UPDATE treatments
    SET sort_order = ?, code_label = ?, title = ?, duration = ?, description = ?, updated_at = ?
    WHERE id = ?
  `);
  stmt.run([
    input.sortOrder,
    input.codeLabel,
    input.title,
    input.duration,
    input.description,
    now,
    id,
  ]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return getTreatmentById(id);
}

export function deleteTreatment(id: string): boolean {
  const db = getDoctorsDb();
  const existing = getTreatmentById(id);
  if (!existing) return false;
  const stmt = db.prepare('DELETE FROM treatments WHERE id = ?');
  stmt.run([id]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return true;
}

// ---------------- SEO Settings Operations (/data/doctors.db) ----------------

export function getSeoSettings(): SeoSettingsRow {
  const row = queryOne<SeoSettingsRow>(
    getDoctorsDb(),
    'SELECT * FROM seo_settings WHERE id = ?',
    ['primary'],
  );
  if (row) return row;
  return {
    id: 'primary',
    meta_title: 'Dr. Öğr. Üyesi Muzaffer ASLAN | Beşiktaş Diş & İmplant',
    meta_description:
      "Beşiktaş İstanbul'da zigoma implant, dijital implantoloji ve çene cerrahisi. Online randevu alın, panoramik röntgen gönderip aynı gün ön değerlendirme alın.",
    keywords:
      'beşiktaş diş hekimi, zigoma implant istanbul, dijital implantoloji, çene cerrahisi, muzaffer aslan, gömülü diş tedavisi, çene botoksu',
    site_url: 'https://drmuzafferaslan.com',
    og_image_url: '',
    google_verification_code: '',
    allow_indexing: 1,
    schema_city: 'İstanbul',
    schema_district: 'Beşiktaş',
    schema_postal_code: '34335',
    updated_at: new Date().toISOString(),
  };
}

export function updateSeoSettings(input: {
  metaTitle: string;
  metaDescription: string;
  keywords: string;
  siteUrl: string;
  ogImageUrl: string;
  googleVerificationCode: string;
  allowIndexing: boolean;
  schemaCity: string;
  schemaDistrict: string;
  schemaPostalCode: string;
}): SeoSettingsRow {
  const db = getDoctorsDb();
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO seo_settings (
      id, meta_title, meta_description, keywords, site_url, og_image_url,
      google_verification_code, allow_indexing, schema_city, schema_district,
      schema_postal_code, updated_at
    ) VALUES ('primary', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      meta_title = excluded.meta_title,
      meta_description = excluded.meta_description,
      keywords = excluded.keywords,
      site_url = excluded.site_url,
      og_image_url = excluded.og_image_url,
      google_verification_code = excluded.google_verification_code,
      allow_indexing = excluded.allow_indexing,
      schema_city = excluded.schema_city,
      schema_district = excluded.schema_district,
      schema_postal_code = excluded.schema_postal_code,
      updated_at = excluded.updated_at
  `);
  stmt.run([
    input.metaTitle,
    input.metaDescription,
    input.keywords,
    input.siteUrl,
    input.ogImageUrl,
    input.googleVerificationCode,
    input.allowIndexing ? 1 : 0,
    input.schemaCity,
    input.schemaDistrict,
    input.schemaPostalCode,
    now,
  ]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return getSeoSettings();
}
