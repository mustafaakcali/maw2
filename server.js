// server.ts
import crypto2 from "crypto";
import dotenv from "dotenv";
import express from "express";
import rateLimit from "express-rate-limit";
import fs2 from "fs";
import helmet from "helmet";
import multer from "multer";
import path2 from "path";

// server/databases.ts
import crypto from "crypto";
import fs from "fs";
import path from "path";
import initSqlJs from "sql.js";
var DATA_ROOT = path.resolve(process.cwd(), "data");
var UPLOADS_ROOT = path.resolve(DATA_ROOT, "uploads");
var HERO_UPLOADS_ROOT = path.resolve(DATA_ROOT, "hero");
var APPOINTMENTS_DB_PATH = path.resolve(DATA_ROOT, "appointments.db");
var DOCTORS_DB_PATH = path.resolve(DATA_ROOT, "doctors.db");
var PRIMARY_ADMIN_EMAIL = (process.env.CLINIC_ADMIN_EMAIL || "mustafa_akcali@yahoo.com").trim().toLowerCase();
var sqlPromise = null;
var appointmentsDb = null;
var doctorsDb = null;
async function getSql() {
  if (!sqlPromise) {
    const wasmPath = path.resolve(process.cwd(), "node_modules/sql.js/dist/sql-wasm.wasm");
    const wasmBinary = fs.existsSync(wasmPath) ? fs.readFileSync(wasmPath) : void 0;
    sqlPromise = initSqlJs({
      wasmBinary: wasmBinary ? wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) : void 0,
      locateFile: (file) => path.resolve(process.cwd(), "node_modules/sql.js/dist", file)
    });
  }
  return sqlPromise;
}
function ensureDataDirectories() {
  if (!fs.existsSync(DATA_ROOT)) {
    fs.mkdirSync(DATA_ROOT, { recursive: true, mode: 488 });
  }
  if (!fs.existsSync(UPLOADS_ROOT)) {
    fs.mkdirSync(UPLOADS_ROOT, { recursive: true, mode: 448 });
  }
  if (!fs.existsSync(HERO_UPLOADS_ROOT)) {
    fs.mkdirSync(HERO_UPLOADS_ROOT, { recursive: true, mode: 448 });
  }
}
function persistDatabase(db, filePath) {
  const bytes = db.export();
  const tmpPath = `${filePath}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tmpPath, Buffer.from(bytes), { mode: 384 });
  fs.renameSync(tmpPath, filePath);
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}
async function initializeDatabases() {
  ensureDataDirectories();
  const SQL = await getSql();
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
  const userCols = queryAll(doctorsDb, "PRAGMA table_info(authorized_users)");
  const hasAccessRoleCol = userCols.some((c) => c.name === "access_role");
  if (!hasAccessRoleCol) {
    doctorsDb.run("ALTER TABLE authorized_users ADD COLUMN access_role TEXT NOT NULL DEFAULT 'admin'");
  }
  doctorsDb.run("UPDATE authorized_users SET access_role = 'admin' WHERE is_primary_admin = 1");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const profileCountStmt = doctorsDb.prepare("SELECT COUNT(*) AS cnt FROM doctor_profiles");
  profileCountStmt.step();
  const profileCount = Number(profileCountStmt.getAsObject().cnt || 0);
  profileCountStmt.free();
  if (profileCount === 0) {
    const defaultWhatsapp = (process.env.VITE_CLINIC_WHATSAPP || "905550192837").replace(/[^0-9]/g, "") || "905550192837";
    const insertProfile = doctorsDb.prepare(`
      INSERT INTO doctor_profiles (
        id, full_name, role_title, bio, credentials, experience_years,
        whatsapp_number, clinic_address, clinic_hours, clinic_phone, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertProfile.run([
      "primary",
      "Dr. \xD6\u011Fr. \xDCyesi Muzaffer ASLAN",
      "A\u011F\u0131z ve Maksillofasiyal Cerrahi & Implantoloji Uzman\u0131",
      "30 y\u0131l\u0131 a\u015Fk\u0131n cerrahi tecr\xFCbesiyle ileri kemik greftleme, tam \xE7ene implant rehabilitasyonu, zigoma implant ve 3D dijital cerrahi planlama alanlar\u0131nda \xE7al\u0131\u015Fmaktad\u0131r.",
      "DDS, PhD \xB7 \u0130ngilizce ve Almanca kons\xFCltasyon",
      "30+ Y\u0131l",
      defaultWhatsapp,
      "Akat Mah. Meydan Cad. Mermerler Sitesi 16B Kat 3 Daire 7 Be\u015Fikta\u015F \u0130stanbul",
      "Pazartesi \u2013 Cuma \xB7 10:00 \u2013 18:00\nCumartesi \xB7 10:00 \u2013 14:00",
      "+90 532 448 41 50",
      now
    ]);
    insertProfile.free();
  }
  const adminCheckStmt = doctorsDb.prepare("SELECT id FROM authorized_users WHERE email = ?");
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
      "Dr. Muzaffer Aslan",
      "Ana Klinik Y\xF6neticisi",
      "",
      now,
      now
    ]);
    insertAdmin.free();
  }
  const treatmentCountStmt = doctorsDb.prepare("SELECT COUNT(*) AS cnt FROM treatments");
  treatmentCountStmt.step();
  const treatmentCount = Number(treatmentCountStmt.getAsObject().cnt || 0);
  treatmentCountStmt.free();
  if (treatmentCount === 0) {
    const seedTreatments = [
      {
        id: "implant",
        sortOrder: 1,
        codeLabel: "01.",
        title: "Dijital K\u0131lavuzlu \u0130mplantoloji",
        duration: "45\u201360 dk planlama",
        description: "3 boyutlu kemik yo\u011Funlu\u011Fu analizi ve ki\u015Fiye \xF6zel cerrahi plaklar ile diki\u015Fsiz, y\xFCksek hassasiyetli implant uygulamalar\u0131."
      },
      {
        id: "aesthetic",
        sortOrder: 2,
        codeLabel: "02.",
        title: "Zigoma (zigomatik) implant",
        duration: "Cerrahi planlama",
        description: "\xDCst \xE7ene kemi\u011Finde ileri derecede erime oldu\u011Fu i\xE7in standart di\u015F implantlar\u0131n\u0131n yap\u0131lamad\u0131\u011F\u0131 durumlarda, deste\u011Fi do\u011Frudan elmac\u0131k (zigoma) kemi\u011Finden alan uzun implant sistemidir."
      },
      {
        id: "orthodontics",
        sortOrder: 3,
        codeLabel: "03.",
        title: "\u015Eeffaf Plak & Ortodonti",
        duration: "Dijital sim\xFClasyon",
        description: "A\u011F\u0131z i\xE7i taray\u0131c\u0131 ile al\u0131nan \xF6l\xE7\xFCler sayesinde tedavi sonu di\u015F dizilimini ilk seansta g\xF6rerek \u015Feffaf plak tedavisi."
      },
      {
        id: "endodontics",
        sortOrder: 4,
        codeLabel: "04.",
        title: "Mikroskobik Kanal & Koruyucu Tedavi",
        duration: "Tek seans protokol",
        description: "K\xF6k ucu g\xF6r\xFCnt\xFCleme ve y\xFCksek b\xFCy\xFCtmeli endodontik mikroskop ile a\u011Fr\u0131s\u0131z, di\u015F dokusunu koruyan m\xFCdahaleler."
      }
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
        now
      ]);
    }
    insertTreatment.free();
  }
  const seoCountStmt = doctorsDb.prepare("SELECT COUNT(*) AS cnt FROM seo_settings");
  seoCountStmt.step();
  const seoCount = Number(seoCountStmt.getAsObject().cnt || 0);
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
      "primary",
      "Dr. \xD6\u011Fr. \xDCyesi Muzaffer ASLAN | Be\u015Fikta\u015F Di\u015F & \u0130mplant",
      "Be\u015Fikta\u015F \u0130stanbul'da zigoma implant, dijital implantoloji ve \xE7ene cerrahisi. Online randevu al\u0131n, panoramik r\xF6ntgen g\xF6nderip ayn\u0131 g\xFCn \xF6n de\u011Ferlendirme al\u0131n.",
      "be\u015Fikta\u015F di\u015F hekimi, zigoma implant istanbul, dijital implantoloji, \xE7ene cerrahisi, muzaffer aslan, g\xF6m\xFCl\xFC di\u015F tedavisi, \xE7ene botoksu",
      "https://drmuzafferaslan.com",
      "",
      "",
      1,
      "\u0130stanbul",
      "Be\u015Fikta\u015F",
      "34335",
      now
    ]);
    insertSeo.free();
  }
  persistDatabase(doctorsDb, DOCTORS_DB_PATH);
}
function getAppointmentsDb() {
  if (!appointmentsDb) throw new Error("Appointments database not initialized");
  return appointmentsDb;
}
function getDoctorsDb() {
  if (!doctorsDb) throw new Error("Doctors database not initialized");
  return doctorsDb;
}
function queryAll(db, sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}
function queryOne(db, sql, params = []) {
  const rows = queryAll(db, sql, params);
  return rows[0] || null;
}
function getDoctorProfile() {
  const row = queryOne(
    getDoctorsDb(),
    "SELECT * FROM doctor_profiles WHERE id = ?",
    ["primary"]
  );
  if (!row) {
    throw new Error("Primary doctor profile not found in doctors.db");
  }
  return row;
}
function updateDoctorProfile(input) {
  const db = getDoctorsDb();
  const now = (/* @__PURE__ */ new Date()).toISOString();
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
    now
  ]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return getDoctorProfile();
}
function getAuthorizedUserByEmail(email) {
  return queryOne(
    getDoctorsDb(),
    "SELECT * FROM authorized_users WHERE email = ?",
    [email.trim().toLowerCase()]
  );
}
function getAuthorizedUserById(id) {
  return queryOne(
    getDoctorsDb(),
    "SELECT * FROM authorized_users WHERE id = ?",
    [id]
  );
}
function listAuthorizedUsers() {
  return queryAll(
    getDoctorsDb(),
    "SELECT id, email, display_name, role_title, access_role, is_primary_admin, created_at, updated_at FROM authorized_users ORDER BY is_primary_admin DESC, created_at ASC"
  );
}
function needsPrimaryBootstrap() {
  if (process.env.CLINIC_ADMIN_PASSWORD && process.env.CLINIC_ADMIN_PASSWORD.trim().length > 0) {
    return false;
  }
  const primary = getAuthorizedUserByEmail(PRIMARY_ADMIN_EMAIL);
  return Boolean(primary && !primary.password_hash);
}
function bootstrapPrimaryPassword(password) {
  const db = getDoctorsDb();
  const primary = getAuthorizedUserByEmail(PRIMARY_ADMIN_EMAIL);
  if (!primary) throw new Error("Primary admin record missing");
  if (primary.password_hash) throw new Error("Primary admin password already configured");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const hashed = hashPassword(password);
  const stmt = db.prepare(
    "UPDATE authorized_users SET password_hash = ?, updated_at = ? WHERE id = ?"
  );
  stmt.run([hashed, now, primary.id]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return getAuthorizedUserById(primary.id);
}
function createAuthorizedUser(params) {
  const db = getDoctorsDb();
  const cleanEmail = params.email.trim().toLowerCase();
  const existing = getAuthorizedUserByEmail(cleanEmail);
  if (existing) {
    throw new Error("User with this email already exists");
  }
  const normalizedRole = params.accessRole === "admin" ? "admin" : "user";
  const id = crypto.randomUUID();
  const now = (/* @__PURE__ */ new Date()).toISOString();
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
    updated_at: now
  };
}
function updateAuthorizedUserRole(id, accessRole) {
  const db = getDoctorsDb();
  const existing = getAuthorizedUserById(id);
  if (!existing || existing.is_primary_admin === 1) {
    return null;
  }
  const normalizedRole = accessRole === "admin" ? "admin" : "user";
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const stmt = db.prepare(
    "UPDATE authorized_users SET access_role = ?, updated_at = ? WHERE id = ? AND is_primary_admin = 0"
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
    updated_at: now
  };
}
function deleteAuthorizedUser(id) {
  const db = getDoctorsDb();
  const user = getAuthorizedUserById(id);
  if (!user || user.is_primary_admin === 1) {
    return false;
  }
  const stmt = db.prepare("DELETE FROM authorized_users WHERE id = ? AND is_primary_admin = 0");
  stmt.run([id]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return true;
}
function saveAttachmentRecord(row) {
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
    row.created_at
  ]);
  stmt.free();
  persistDatabase(db, APPOINTMENTS_DB_PATH);
}
function getAttachmentById(id) {
  return queryOne(
    getAppointmentsDb(),
    "SELECT * FROM appointment_attachments WHERE id = ?",
    [id]
  );
}
function listAttachmentsForAppointment(appointmentId) {
  return queryAll(
    getAppointmentsDb(),
    "SELECT * FROM appointment_attachments WHERE appointment_id = ? ORDER BY created_at ASC",
    [appointmentId]
  );
}
function deleteAttachmentRecord(id) {
  const db = getAppointmentsDb();
  const existing = getAttachmentById(id);
  if (!existing) return null;
  const stmt = db.prepare("DELETE FROM appointment_attachments WHERE id = ?");
  stmt.run([id]);
  stmt.free();
  persistDatabase(db, APPOINTMENTS_DB_PATH);
  return existing;
}
function createAppointmentRecord(params) {
  const db = getAppointmentsDb();
  const now = (/* @__PURE__ */ new Date()).toISOString();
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
    now
  ]);
  insertStmt.free();
  for (const attId of params.attachmentIds) {
    const linkStmt = db.prepare(
      "UPDATE appointment_attachments SET appointment_id = ? WHERE id = ? AND appointment_id IS NULL"
    );
    linkStmt.run([params.id, attId]);
    linkStmt.free();
  }
  persistDatabase(db, APPOINTMENTS_DB_PATH);
  return getAppointmentById(params.id);
}
function getAppointmentById(id) {
  return queryOne(
    getAppointmentsDb(),
    "SELECT * FROM appointments WHERE id = ?",
    [id]
  );
}
function getAppointmentByTracking(trackingCode) {
  return queryOne(
    getAppointmentsDb(),
    "SELECT * FROM appointments WHERE tracking_code = ?",
    [trackingCode.trim().toUpperCase()]
  );
}
function listAllAppointments(limitCount = 100) {
  return queryAll(
    getAppointmentsDb(),
    "SELECT * FROM appointments ORDER BY preferred_date DESC, preferred_time DESC LIMIT ?",
    [limitCount]
  );
}
function updateAppointmentByDoctor(id, updates) {
  const db = getAppointmentsDb();
  const existing = getAppointmentById(id);
  if (!existing) return null;
  const now = (/* @__PURE__ */ new Date()).toISOString();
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
    id
  ]);
  stmt.free();
  persistDatabase(db, APPOINTMENTS_DB_PATH);
  return getAppointmentById(id);
}
function cancelAppointmentByPatient(id) {
  const db = getAppointmentsDb();
  const existing = getAppointmentById(id);
  if (!existing || existing.status !== "pending") return null;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const stmt = db.prepare(
    "UPDATE appointments SET status = 'cancelled', updated_at = ? WHERE id = ? AND status = 'pending'"
  );
  stmt.run([now, id]);
  stmt.free();
  persistDatabase(db, APPOINTMENTS_DB_PATH);
  return getAppointmentById(id);
}
function deleteAppointmentAndAttachments(id) {
  const db = getAppointmentsDb();
  const attachments = listAttachmentsForAppointment(id);
  const delAtt = db.prepare("DELETE FROM appointment_attachments WHERE appointment_id = ?");
  delAtt.run([id]);
  delAtt.free();
  const delAppt = db.prepare("DELETE FROM appointments WHERE id = ?");
  delAppt.run([id]);
  delAppt.free();
  persistDatabase(db, APPOINTMENTS_DB_PATH);
  return attachments;
}
function listHeroSlides() {
  return queryAll(
    getDoctorsDb(),
    "SELECT * FROM hero_slides ORDER BY slot ASC"
  );
}
function getHeroSlideBySlot(slot) {
  return queryOne(
    getDoctorsDb(),
    "SELECT * FROM hero_slides WHERE slot = ?",
    [slot]
  );
}
function upsertHeroSlide(row) {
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
    row.updated_at
  ]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return row;
}
function deleteHeroSlide(slot) {
  const db = getDoctorsDb();
  const existing = getHeroSlideBySlot(slot);
  if (!existing) return null;
  const stmt = db.prepare("DELETE FROM hero_slides WHERE slot = ?");
  stmt.run([slot]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return existing;
}
function listTreatments() {
  return queryAll(
    getDoctorsDb(),
    "SELECT * FROM treatments ORDER BY sort_order ASC, created_at ASC"
  );
}
function getTreatmentById(id) {
  return queryOne(
    getDoctorsDb(),
    "SELECT * FROM treatments WHERE id = ?",
    [id]
  );
}
function createTreatment(input) {
  const db = getDoctorsDb();
  const id = crypto.randomUUID();
  const now = (/* @__PURE__ */ new Date()).toISOString();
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
    now
  ]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return getTreatmentById(id);
}
function updateTreatment(id, input) {
  const db = getDoctorsDb();
  const existing = getTreatmentById(id);
  if (!existing) return null;
  const now = (/* @__PURE__ */ new Date()).toISOString();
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
    id
  ]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return getTreatmentById(id);
}
function deleteTreatment(id) {
  const db = getDoctorsDb();
  const existing = getTreatmentById(id);
  if (!existing) return false;
  const stmt = db.prepare("DELETE FROM treatments WHERE id = ?");
  stmt.run([id]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return true;
}
function getSeoSettings() {
  const row = queryOne(
    getDoctorsDb(),
    "SELECT * FROM seo_settings WHERE id = ?",
    ["primary"]
  );
  if (row) return row;
  return {
    id: "primary",
    meta_title: "Dr. \xD6\u011Fr. \xDCyesi Muzaffer ASLAN | Be\u015Fikta\u015F Di\u015F & \u0130mplant",
    meta_description: "Be\u015Fikta\u015F \u0130stanbul'da zigoma implant, dijital implantoloji ve \xE7ene cerrahisi. Online randevu al\u0131n, panoramik r\xF6ntgen g\xF6nderip ayn\u0131 g\xFCn \xF6n de\u011Ferlendirme al\u0131n.",
    keywords: "be\u015Fikta\u015F di\u015F hekimi, zigoma implant istanbul, dijital implantoloji, \xE7ene cerrahisi, muzaffer aslan, g\xF6m\xFCl\xFC di\u015F tedavisi, \xE7ene botoksu",
    site_url: "https://drmuzafferaslan.com",
    og_image_url: "",
    google_verification_code: "",
    allow_indexing: 1,
    schema_city: "\u0130stanbul",
    schema_district: "Be\u015Fikta\u015F",
    schema_postal_code: "34335",
    updated_at: (/* @__PURE__ */ new Date()).toISOString()
  };
}
function updateSeoSettings(input) {
  const db = getDoctorsDb();
  const now = (/* @__PURE__ */ new Date()).toISOString();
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
    now
  ]);
  stmt.free();
  persistDatabase(db, DOCTORS_DB_PATH);
  return getSeoSettings();
}

// server/mailer.ts
import nodemailer from "nodemailer";
function stripHeaderNewlines(value) {
  return value.replace(/[\r\n]+/g, " ").trim();
}
function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function getSmtpConfig() {
  const host = (process.env.SMTP_HOST || "").trim();
  const user = (process.env.SMTP_USER || "").trim();
  const pass = process.env.SMTP_PASS || "";
  if (!host || !user || !pass) {
    return null;
  }
  const rawPort = Number(process.env.SMTP_PORT || 465);
  const port = Number.isFinite(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 465;
  const secureEnv = (process.env.SMTP_SECURE || "").trim().toLowerCase();
  const secure = secureEnv === "true" || secureEnv === "1" ? true : secureEnv === "false" || secureEnv === "0" ? false : port === 465;
  const from = stripHeaderNewlines((process.env.SMTP_FROM || user).trim());
  const fromName = stripHeaderNewlines((process.env.SMTP_FROM_NAME || "Dr. Muzaffer Aslan").trim());
  return { host, port, secure, user, pass, from, fromName };
}
function isSmtpConfigured() {
  return getSmtpConfig() !== null;
}
function getLocalizedCopy(language) {
  switch (language) {
    case "en":
      return {
        dir: "ltr",
        subjectPrefix: "Doctor Reply",
        greeting: (name) => `Hello ${name},`,
        intro: "Our doctor has reviewed your inquiry and sent the following response:",
        originalLabel: "Your message:",
        trackingLabel: "Tracking code",
        regards: "Best regards,"
      };
    case "de":
      return {
        dir: "ltr",
        subjectPrefix: "Antwort des Arztes",
        greeting: (name) => `Guten Tag ${name},`,
        intro: "Unser Arzt hat Ihre Anfrage gepr\xFCft und folgende Antwort gesendet:",
        originalLabel: "Ihre Nachricht:",
        trackingLabel: "Referenzcode",
        regards: "Mit freundlichen Gr\xFC\xDFen,"
      };
    case "ar":
      return {
        dir: "rtl",
        subjectPrefix: "\u0631\u062F \u0627\u0644\u0637\u0628\u064A\u0628",
        greeting: (name) => `\u0645\u0631\u062D\u0628\u0627\u064B ${name}\u060C`,
        intro: "\u0642\u0627\u0645 \u0637\u0628\u064A\u0628\u0646\u0627 \u0628\u0645\u0631\u0627\u062C\u0639\u0629 \u0631\u0633\u0627\u0644\u062A\u0643 \u0648\u0623\u0631\u0633\u0644 \u0644\u0643 \u0627\u0644\u0631\u062F \u0627\u0644\u062A\u0627\u0644\u064A:",
        originalLabel: "\u0631\u0633\u0627\u0644\u062A\u0643:",
        trackingLabel: "\u0631\u0645\u0632 \u0627\u0644\u0645\u062A\u0627\u0628\u0639\u0629",
        regards: "\u0645\u0639 \u062E\u0627\u0644\u0635 \u0627\u0644\u062A\u062D\u064A\u0627\u062A\u060C"
      };
    case "tr":
    default:
      return {
        dir: "ltr",
        subjectPrefix: "Hekim Yan\u0131t\u0131",
        greeting: (name) => `Say\u0131n ${name},`,
        intro: "\u0130letiniz hekimimiz taraf\u0131ndan de\u011Ferlendirilmi\u015F olup yan\u0131t\u0131n\u0131z a\u015Fa\u011F\u0131dad\u0131r:",
        originalLabel: "\u0130letiniz:",
        trackingLabel: "Takip kodu",
        regards: "Sa\u011Fl\u0131kl\u0131 g\xFCnler dileriz,"
      };
  }
}
async function sendPatientReplyEmail(input) {
  const cfg = getSmtpConfig();
  if (!cfg) {
    const err = new Error("SMTP_NOT_CONFIGURED");
    err.code = "SMTP_NOT_CONFIGURED";
    throw err;
  }
  const copy = getLocalizedCopy(input.language);
  const safeDoctorName = stripHeaderNewlines(input.doctorName || "Dr. Muzaffer Aslan");
  const safeTracking = stripHeaderNewlines(input.trackingCode);
  const safeTo = stripHeaderNewlines(input.to);
  const safePatientName = input.patientName.trim();
  const safeReply = input.replyMessage.trim();
  const safeOriginal = (input.originalMessage || "").trim();
  const safePhone = (input.clinicPhone || "").trim();
  const safeAddress = (input.clinicAddress || "").trim();
  const subject = stripHeaderNewlines(
    `${copy.subjectPrefix} (${safeTracking}) - ${safeDoctorName}`
  );
  const textParts = [
    copy.greeting(safePatientName),
    "",
    copy.intro,
    "",
    safeReply
  ];
  if (safeOriginal) {
    textParts.push("", "---", copy.originalLabel, safeOriginal);
  }
  textParts.push(
    "",
    `${copy.trackingLabel}: ${safeTracking}`,
    "",
    copy.regards,
    safeDoctorName
  );
  if (safePhone) textParts.push(safePhone);
  if (safeAddress) textParts.push(safeAddress);
  const replyHtml = escapeHtml(safeReply).replace(/\r?\n/g, "<br>");
  const originalHtml = safeOriginal ? `<div style="margin-top:20px;padding:12px 14px;background:#f8faf9;border-left:3px solid #cbd5e1;color:#475569;font-size:13px;line-height:1.5;">
         <div style="font-weight:600;margin-bottom:4px;color:#334155;">${escapeHtml(copy.originalLabel)}</div>
         <div>${escapeHtml(safeOriginal).replace(/\r?\n/g, "<br>")}</div>
       </div>` : "";
  const footerMeta = [safePhone, safeAddress].filter(Boolean).map((line) => `<div style="color:#64748b;font-size:12px;">${escapeHtml(line)}</div>`).join("");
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
      pass: cfg.pass
    },
    connectionTimeout: 1e4,
    greetingTimeout: 1e4,
    socketTimeout: 15e3
  });
  const fromHeader = cfg.fromName ? `"${cfg.fromName.replace(/"/g, "")}" <${cfg.from}>` : cfg.from;
  await transporter.sendMail({
    from: fromHeader,
    to: safeTo,
    replyTo: cfg.from,
    subject,
    text: textParts.join("\n"),
    html
  });
}

// server.ts
dotenv.config();
var PORT = Number(process.env.PORT) || 3e3;
var EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
var PHONE_PATTERN = /^[+0-9\s\-()]{7,25}$/;
var TOKEN_TTL_MS = 8 * 60 * 60 * 1e3;
function getSessionSecret() {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  const secretFile = path2.resolve(DATA_ROOT, ".session.secret");
  if (fs2.existsSync(secretFile)) {
    const stored = fs2.readFileSync(secretFile, "utf-8").trim();
    if (stored.length >= 32) return stored;
  }
  const generated = crypto2.randomBytes(32).toString("hex");
  fs2.mkdirSync(DATA_ROOT, { recursive: true, mode: 488 });
  fs2.writeFileSync(secretFile, generated, { mode: 384 });
  return generated;
}
var cachedSessionSecret = null;
function secretKey() {
  if (!cachedSessionSecret) {
    cachedSessionSecret = getSessionSecret();
  }
  return cachedSessionSecret;
}
function signHmacToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto2.createHmac("sha256", secretKey()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifyHmacToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto2.createHmac("sha256", secretKey()).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto2.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf-8"));
  } catch {
    return null;
  }
}
function resolveAccessRole(user) {
  if (user.is_primary_admin === 1) return "admin";
  return user.access_role === "user" ? "user" : "admin";
}
function issueDoctorSession(user) {
  const payload = {
    uid: user.id,
    email: user.email,
    displayName: user.display_name,
    roleTitle: user.role_title,
    accessRole: resolveAccessRole(user),
    isPrimaryAdmin: user.is_primary_admin === 1,
    exp: Date.now() + TOKEN_TTL_MS
  };
  return signHmacToken(payload);
}
function issueScanViewToken(attachmentId) {
  return signHmacToken({
    type: "scan_view",
    attId: attachmentId,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1e3
    // 7 days
  });
}
function verifyScanViewToken(token, attachmentId) {
  const payload = verifyHmacToken(token);
  if (!payload || payload.type !== "scan_view" || payload.attId !== attachmentId) {
    return false;
  }
  return typeof payload.exp === "number" && payload.exp > Date.now();
}
function sha256Hex(value) {
  return crypto2.createHash("sha256").update(value).digest("hex");
}
function safeTimingEqualString(a, b) {
  const aBuf = Buffer.from(a, "utf-8");
  const bBuf = Buffer.from(b, "utf-8");
  if (aBuf.length !== bBuf.length) return false;
  return crypto2.timingSafeEqual(aBuf, bBuf);
}
function detectFileSignature(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 255 && buf[1] === 216 && buf[2] === 255) {
    return { mime: "image/jpeg", ext: ".jpg" };
  }
  if (buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71 && buf[4] === 13 && buf[5] === 10 && buf[6] === 26 && buf[7] === 10) {
    return { mime: "image/png", ext: ".png" };
  }
  if (buf[0] === 82 && buf[1] === 73 && buf[2] === 70 && buf[3] === 70 && buf[8] === 87 && buf[9] === 69 && buf[10] === 66 && buf[11] === 80) {
    return { mime: "image/webp", ext: ".webp" };
  }
  if (buf.subarray(0, 64).includes(Buffer.from("%PDF-"))) {
    return { mime: "application/pdf", ext: ".pdf" };
  }
  return null;
}
function sanitizeDisplayName(rawName) {
  const base = path2.basename(rawName || "dental-scan");
  return base.replace(/[^a-zA-Z0-9._\-\s]/g, "_").slice(0, 80) || "dental-scan";
}
function safeResolveUploadPath(fileName) {
  const resolved = path2.resolve(UPLOADS_ROOT, fileName);
  if (!resolved.startsWith(UPLOADS_ROOT + path2.sep)) {
    throw new Error("Invalid storage path");
  }
  return resolved;
}
function safeResolveHeroPath(fileName) {
  const safeBase = path2.basename(fileName);
  const resolved = path2.resolve(HERO_UPLOADS_ROOT, safeBase);
  if (!resolved.startsWith(HERO_UPLOADS_ROOT + path2.sep)) {
    throw new Error("Path traversal attempt blocked.");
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
      updatedAt: row.updated_at
    };
  });
}
function extractSessionToken(req) {
  const custom = req.headers["x-clinic-session"];
  if (typeof custom === "string" && custom.trim()) {
    return custom.trim();
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice("Bearer ".length).trim();
  }
  return "";
}
function authenticateDoctorToken(token) {
  if (!token || token.length > 4096) return null;
  const payload = verifyHmacToken(token);
  if (!payload || !payload.uid || !payload.exp || payload.exp < Date.now()) {
    return null;
  }
  const user = getAuthorizedUserById(payload.uid);
  if (!user || user.email !== payload.email) {
    return null;
  }
  return user;
}
function requireDoctorSession(req, res, next) {
  const token = extractSessionToken(req);
  if (!token) {
    res.status(401).json({ error: "Doctor session token required." });
    return;
  }
  const user = authenticateDoctorToken(token);
  if (!user) {
    res.status(401).json({ error: "Invalid or expired doctor session." });
    return;
  }
  req.doctorUser = user;
  next();
}
function requireAdminSession(req, res, next) {
  const token = extractSessionToken(req);
  if (!token) {
    res.status(401).json({ error: "Doctor session token required." });
    return;
  }
  const user = authenticateDoctorToken(token);
  if (!user) {
    res.status(401).json({ error: "Invalid or expired doctor session." });
    return;
  }
  if (resolveAccessRole(user) !== "admin") {
    res.status(403).json({ error: "Bu i\u015Flem i\xE7in y\xF6netici yetkisi gereklidir." });
    return;
  }
  req.doctorUser = user;
  next();
}
function serializeDoctorUser(user) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.display_name,
    roleTitle: user.role_title,
    accessRole: resolveAccessRole(user),
    isPrimaryAdmin: user.is_primary_admin === 1,
    createdAt: user.created_at
  };
}
function serializeTreatment(row) {
  return {
    id: row.id,
    sortOrder: row.sort_order,
    codeLabel: row.code_label,
    title: row.title,
    duration: row.duration,
    description: row.description,
    updatedAt: row.updated_at
  };
}
function serializeSeo(row) {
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
    updatedAt: row.updated_at
  };
}
function normalizeSeoSiteUrl(raw) {
  const value = typeof raw === "string" ? raw.trim().replace(/\/+$/, "").slice(0, 200) : "";
  if (!value) return "https://drmuzafferaslan.com";
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}
function sanitizeSafeUrl(raw, maxLen) {
  const value = typeof raw === "string" ? raw.trim().slice(0, maxLen) : "";
  if (!value) return "";
  if (/^https?:\/\//i.test(value) || value.startsWith("/")) return value;
  return "";
}
function sanitizeVerificationCode(raw) {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return "";
  const match = value.match(/content=["']([^"']+)["']/i);
  return (match ? match[1] : value).replace(/[<>"'`]/g, "").trim().slice(0, 160);
}
function escapeHtmlAttr(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function escapeXml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function injectSeoIntoHtml(html) {
  try {
    const seo = getSeoSettings();
    const profile = getDoctorProfile();
    const treatments = listTreatments();
    const siteUrl = normalizeSeoSiteUrl(seo.site_url);
    const title = escapeHtmlAttr(seo.meta_title);
    const desc = escapeHtmlAttr(seo.meta_description);
    const keywords = escapeHtmlAttr(seo.keywords);
    const robots = seo.allow_indexing !== 0 ? "index, follow" : "noindex, nofollow";
    const ogImage = seo.og_image_url ? sanitizeSafeUrl(seo.og_image_url, 300) : `${siteUrl}/src/assets/images/hero_dental_clinic_1797536331780.jpg`;
    const jsonLd = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Dentist",
      name: profile.full_name,
      description: seo.meta_description,
      url: siteUrl,
      image: ogImage,
      telephone: profile.clinic_phone,
      email: "info@drmuzafferaslan.com",
      medicalSpecialty: ["Dentistry", "OralAndMaxillofacialSurgery"],
      address: {
        "@type": "PostalAddress",
        streetAddress: profile.clinic_address,
        addressLocality: seo.schema_district || "Be\u015Fikta\u015F",
        addressRegion: seo.schema_city || "\u0130stanbul",
        postalCode: seo.schema_postal_code || "34335",
        addressCountry: "TR"
      },
      availableService: treatments.map((item) => ({
        "@type": "MedicalProcedure",
        name: item.title,
        description: item.description
      }))
    }).replace(/</g, "\\u003c");
    let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
    const extraTags = [
      `<link rel="canonical" href="${escapeHtmlAttr(siteUrl)}" />`,
      `<meta name="description" content="${desc}" />`,
      keywords ? `<meta name="keywords" content="${keywords}" />` : "",
      `<meta name="robots" content="${robots}" />`,
      seo.google_verification_code ? `<meta name="google-site-verification" content="${escapeHtmlAttr(seo.google_verification_code)}" />` : "",
      `<meta property="og:title" content="${title}" />`,
      `<meta property="og:description" content="${desc}" />`,
      `<meta property="og:url" content="${escapeHtmlAttr(siteUrl)}" />`,
      `<meta property="og:image" content="${escapeHtmlAttr(ogImage)}" />`,
      `<meta name="twitter:title" content="${title}" />`,
      `<meta name="twitter:description" content="${desc}" />`,
      `<meta name="twitter:image" content="${escapeHtmlAttr(ogImage)}" />`,
      `<script id="clinic-jsonld" type="application/ld+json">${jsonLd}</script>`
    ].filter(Boolean).join("\n    ");
    out = out.replace(/<meta\s+name="description"[^>]*>/i, "").replace(/<meta\s+name="keywords"[^>]*>/i, "").replace(/<meta\s+name="robots"[^>]*>/i, "").replace(/<meta\s+property="og:title"[^>]*>/i, "").replace(/<meta\s+property="og:description"[^>]*>/i, "").replace(/<meta\s+name="twitter:title"[^>]*>/i, "").replace(/<meta\s+name="twitter:description"[^>]*>/i, "").replace("</head>", `    ${extraTags}
  </head>`);
    return out;
  } catch {
    return html;
  }
}
function serializeProfile(row) {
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
    updatedAt: row.updated_at
  };
}
function serializeAppointment(row, attachments) {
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
      viewToken: issueScanViewToken(att.id)
    })),
    status: row.status,
    clinicNote: row.clinic_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}
function contactMatchesAppointment(appt, contactRaw) {
  const contact = contactRaw.trim();
  if (!contact) return false;
  if (contact.toLowerCase() === appt.patient_email.toLowerCase()) {
    return true;
  }
  const inputDigits = contact.replace(/[^0-9]/g, "");
  const storedDigits = appt.patient_phone.replace(/[^0-9]/g, "");
  if (inputDigits.length >= 7 && storedDigits.length >= 7) {
    return storedDigits.endsWith(inputDigits) || inputDigits.endsWith(storedDigits);
  }
  return false;
}
function generateTrackingCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto2.randomBytes(6);
  let code = "DV-";
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}
var uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 3
  }
});
async function startServer() {
  await initializeDatabases();
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: false,
      frameguard: false,
      crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: "strict-origin-when-cross-origin" }
    })
  );
  app.use((req, res, next) => {
    const reqPath = req.path.toLowerCase();
    if (reqPath.startsWith("/data") || reqPath.startsWith("/server") || reqPath.startsWith("/secure_uploads") || /\.(db|sqlite|sqlite3|tmp|env|log|secret)$/.test(reqPath)) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    next();
  });
  app.use("/api/uploads-json", express.json({ limit: "16mb" }));
  app.use("/api/doctor/hero-slides-json", express.json({ limit: "12mb" }));
  app.use(express.json({ limit: "64kb" }));
  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1e3,
    max: 240,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests. Please try again shortly." }
  });
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1e3,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many login attempts. Please try again shortly." }
  });
  const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1e3,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Upload rate limit exceeded. Please wait before uploading more files." }
  });
  const replyEmailLimiter = rateLimit({
    windowMs: 10 * 60 * 1e3,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many reply emails sent. Please wait a few minutes." }
  });
  app.use("/api", apiLimiter);
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", storage: "data-sqlite" });
  });
  app.get("/api/hero-slides", (_req, res) => {
    try {
      res.json({ slides: serializeHeroSlides() });
    } catch {
      res.status(500).json({ error: "Unable to load hero slides." });
    }
  });
  app.get("/api/hero-slides/:slot", (req, res) => {
    const rawSlot = Array.isArray(req.params.slot) ? req.params.slot[0] : req.params.slot;
    const slot = Number(rawSlot);
    if (!Number.isInteger(slot) || slot < 1 || slot > 4) {
      res.status(400).json({ error: "Slide slot must be between 1 and 4." });
      return;
    }
    const row = getHeroSlideBySlot(slot);
    if (!row) {
      res.status(404).json({ error: "Custom slide not found." });
      return;
    }
    try {
      const binPath = safeResolveHeroPath(row.stored_filename);
      if (!fs2.existsSync(binPath)) {
        res.status(404).json({ error: "Stored slide file missing." });
        return;
      }
      res.setHeader("Content-Type", row.detected_mime);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "public, max-age=300");
      fs2.createReadStream(binPath).pipe(res);
    } catch {
      res.status(500).json({ error: "Unable to read hero slide." });
    }
  });
  app.get("/api/clinic/public", (_req, res) => {
    try {
      const profile = getDoctorProfile();
      const treatments = listTreatments().map(serializeTreatment);
      const seo = serializeSeo(getSeoSettings());
      res.json({ profile: serializeProfile(profile), treatments, seo });
    } catch {
      res.status(500).json({ error: "Unable to load clinic profile." });
    }
  });
  app.get("/api/seo", (_req, res) => {
    try {
      res.json({ seo: serializeSeo(getSeoSettings()) });
    } catch {
      res.status(500).json({ error: "Unable to load SEO settings." });
    }
  });
  app.get("/robots.txt", (_req, res) => {
    try {
      const seo = getSeoSettings();
      const siteUrl = normalizeSeoSiteUrl(seo.site_url);
      const lines = seo.allow_indexing !== 0 ? [
        "User-agent: *",
        "Allow: /",
        "Disallow: /api/",
        `Sitemap: ${siteUrl}/sitemap.xml`
      ] : ["User-agent: *", "Disallow: /"];
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300");
      res.send(`${lines.join("\n")}
`);
    } catch {
      res.status(500).send("User-agent: *\nAllow: /\n");
    }
  });
  app.get("/sitemap.xml", (_req, res) => {
    try {
      const seo = getSeoSettings();
      const siteUrl = normalizeSeoSiteUrl(seo.site_url);
      const lastmod = (seo.updated_at || (/* @__PURE__ */ new Date()).toISOString()).slice(0, 10);
      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        "  <url>",
        `    <loc>${escapeXml(siteUrl)}/</loc>`,
        `    <lastmod>${escapeXml(lastmod)}</lastmod>`,
        "    <changefreq>weekly</changefreq>",
        "    <priority>1.0</priority>",
        "  </url>",
        "</urlset>"
      ].join("\n");
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300");
      res.send(xml);
    } catch {
      res.status(500).send("");
    }
  });
  app.get("/api/treatments", (_req, res) => {
    try {
      res.json({ treatments: listTreatments().map(serializeTreatment) });
    } catch {
      res.status(500).json({ error: "Unable to load treatments." });
    }
  });
  app.get("/api/auth/status", (_req, res) => {
    res.json({
      needsBootstrap: needsPrimaryBootstrap(),
      primaryEmail: PRIMARY_ADMIN_EMAIL
    });
  });
  app.post("/api/auth/bootstrap", authLimiter, (req, res) => {
    if (!needsPrimaryBootstrap()) {
      res.status(409).json({ error: "Primary clinic password has already been configured." });
      return;
    }
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: "Password must be between 8 and 128 characters." });
      return;
    }
    try {
      const user = bootstrapPrimaryPassword(password);
      const token = issueDoctorSession(user);
      res.status(201).json({ token, user: serializeDoctorUser(user) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to configure admin password.";
      res.status(400).json({ error: msg });
    }
  });
  app.post("/api/auth/login", authLimiter, (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!EMAIL_PATTERN.test(email) || !password || password.length > 128) {
      res.status(400).json({ error: "Valid email and password are required." });
      return;
    }
    const user = getAuthorizedUserByEmail(email);
    if (!user) {
      res.status(401).json({ error: "Invalid credentials or unauthorized account." });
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
      res.status(401).json({ error: "Invalid credentials or unauthorized account." });
      return;
    }
    const token = issueDoctorSession(user);
    res.json({ token, user: serializeDoctorUser(user) });
  });
  app.get("/api/auth/me", requireDoctorSession, (req, res) => {
    res.json({ user: serializeDoctorUser(req.doctorUser) });
  });
  function persistValidatedUploads(files, rawCategory, res) {
    if (files.length === 0 || files.length > 3) {
      res.status(400).json({ error: "Between 1 and 3 diagnostic files must be provided." });
      return;
    }
    const catStr = typeof rawCategory === "string" ? rawCategory : "panoramic_xray";
    const category = catStr === "dental_photo" || catStr === "medical_report" ? catStr : "panoramic_xray";
    for (const file of files) {
      if (file.buffer.length > 10 * 1024 * 1024) {
        res.status(400).json({ error: "File size exceeds 10 MB limit." });
        return;
      }
      const signature = detectFileSignature(file.buffer);
      if (!signature) {
        res.status(400).json({
          error: `Unsupported or unsafe file signature for "${sanitizeDisplayName(file.originalname)}". Only JPEG, PNG, WebP, and PDF are permitted.`
        });
        return;
      }
    }
    const savedItems = [];
    const now = (/* @__PURE__ */ new Date()).toISOString();
    for (const file of files) {
      const signature = detectFileSignature(file.buffer);
      const uploadId = crypto2.randomUUID().replace(/-/g, "");
      const cleanName = sanitizeDisplayName(file.originalname);
      const storedFilename = `${uploadId}${signature.ext}`;
      const rawUploadToken = crypto2.randomBytes(24).toString("hex");
      const binPath = safeResolveUploadPath(storedFilename);
      fs2.writeFileSync(binPath, file.buffer, { mode: 384 });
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
        created_at: now
      });
      savedItems.push({
        id: uploadId,
        originalName: cleanName,
        mimeType: signature.mime,
        size: file.buffer.length,
        category,
        uploadToken: rawUploadToken
      });
    }
    res.status(201).json({ files: savedItems });
  }
  app.post(
    "/api/uploads",
    uploadLimiter,
    (req, res, next) => {
      uploadMiddleware.array("files", 3)(req, res, (err) => {
        if (err instanceof multer.MulterError) {
          res.status(400).json({ error: `Upload rejected: ${err.message}` });
          return;
        }
        if (err) {
          res.status(400).json({ error: "Invalid multipart upload payload." });
          return;
        }
        next();
      });
    },
    (req, res) => {
      const files = (req.files || []).map((f) => ({
        originalname: f.originalname,
        buffer: f.buffer
      }));
      persistValidatedUploads(files, req.body?.category, res);
    }
  );
  app.post("/api/uploads-json", uploadLimiter, (req, res) => {
    const rawFiles = Array.isArray(req.body?.files) ? req.body.files.slice(0, 3) : [];
    const parsedFiles = [];
    for (const item of rawFiles) {
      if (!item || typeof item !== "object") continue;
      const name = typeof item.name === "string" ? item.name : "dental-scan";
      const dataBase64 = typeof item.dataBase64 === "string" ? item.dataBase64 : "";
      if (!dataBase64) continue;
      const buffer = Buffer.from(dataBase64, "base64");
      parsedFiles.push({ originalname: name, buffer });
    }
    persistValidatedUploads(parsedFiles, req.body?.category, res);
  });
  app.get("/api/uploads/:id", (req, res) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || !/^[a-zA-Z0-9]{16,64}$/.test(id)) {
      res.status(400).json({ error: "Invalid diagnostic file identifier." });
      return;
    }
    const attachment = getAttachmentById(id);
    if (!attachment) {
      res.status(404).json({ error: "Diagnostic file not found." });
      return;
    }
    const doctorSession = authenticateDoctorToken(extractSessionToken(req));
    const uploadTokenHeader = req.headers["x-upload-token"];
    const clientToken = typeof uploadTokenHeader === "string" ? uploadTokenHeader.trim() : "";
    const isAuthorizedPatient = Boolean(clientToken) && (safeTimingEqualString(sha256Hex(clientToken), attachment.upload_token_hash) || verifyScanViewToken(clientToken, id));
    if (!doctorSession && !isAuthorizedPatient) {
      res.status(403).json({ error: "Access denied to this patient record." });
      return;
    }
    try {
      const binPath = safeResolveUploadPath(attachment.stored_filename);
      if (!fs2.existsSync(binPath)) {
        res.status(404).json({ error: "Stored file payload missing." });
        return;
      }
      res.setHeader("Content-Type", attachment.detected_mime);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
      res.setHeader(
        "Content-Disposition",
        attachment.detected_mime === "application/pdf" ? `attachment; filename="scan-${id}.pdf"` : `inline; filename="scan-${id}${attachment.ext}"`
      );
      fs2.createReadStream(binPath).pipe(res);
    } catch {
      res.status(500).json({ error: "Unable to read diagnostic file." });
    }
  });
  app.delete("/api/uploads/:id", (req, res) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id || !/^[a-zA-Z0-9]{16,64}$/.test(id)) {
      res.status(400).json({ error: "Invalid diagnostic file identifier." });
      return;
    }
    const attachment = getAttachmentById(id);
    if (!attachment) {
      res.status(404).json({ error: "Diagnostic file not found." });
      return;
    }
    const doctorSession = authenticateDoctorToken(extractSessionToken(req));
    const uploadTokenHeader = req.headers["x-upload-token"];
    const clientToken = typeof uploadTokenHeader === "string" ? uploadTokenHeader.trim() : "";
    const isUploader = Boolean(clientToken) && attachment.appointment_id === null && safeTimingEqualString(sha256Hex(clientToken), attachment.upload_token_hash);
    if (!doctorSession && !isUploader) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    try {
      const binPath = safeResolveUploadPath(attachment.stored_filename);
      if (fs2.existsSync(binPath)) fs2.unlinkSync(binPath);
      deleteAttachmentRecord(id);
      res.json({ deleted: true });
    } catch {
      res.status(500).json({ error: "Unable to delete diagnostic file." });
    }
  });
  app.post("/api/appointments", (req, res) => {
    const body = req.body;
    const patientName = typeof body.patientName === "string" ? body.patientName.trim().slice(0, 80) : "";
    const patientEmail = typeof body.patientEmail === "string" ? body.patientEmail.trim().toLowerCase().slice(0, 120) : "";
    const patientPhone = typeof body.patientPhone === "string" ? body.patientPhone.trim().slice(0, 25) : "";
    const preferredDate = typeof body.preferredDate === "string" ? body.preferredDate.trim() : "";
    const preferredTime = typeof body.preferredTime === "string" ? body.preferredTime.trim() : "";
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 1e3) : "";
    const allowedLangs = /* @__PURE__ */ new Set(["tr", "en", "de", "ar"]);
    const allowedTreatments = /* @__PURE__ */ new Set([
      "implant",
      "aesthetic",
      "orthodontics",
      "endodontics",
      "checkup",
      "emergency"
    ]);
    const preferredLanguage = typeof body.preferredLanguage === "string" && allowedLangs.has(body.preferredLanguage) ? body.preferredLanguage : "tr";
    const treatmentType = typeof body.treatmentType === "string" && allowedTreatments.has(body.treatmentType) ? body.treatmentType : "checkup";
    if (patientName.length < 2 || !EMAIL_PATTERN.test(patientEmail) || patientPhone.length > 0 && !PHONE_PATTERN.test(patientPhone) || !/^\d{4}-\d{2}-\d{2}$/.test(preferredDate) || !/^\d{2}:\d{2}$/.test(preferredTime)) {
      res.status(400).json({ error: "Valid patient details, date, and time are required." });
      return;
    }
    const rawAttachments = Array.isArray(body.attachments) ? body.attachments.slice(0, 3) : [];
    const verifiedAttachmentIds = [];
    for (const item of rawAttachments) {
      if (!item || typeof item !== "object") continue;
      const attId = typeof item.id === "string" ? item.id : "";
      const uploadToken = typeof item.uploadToken === "string" ? item.uploadToken : "";
      if (!/^[a-zA-Z0-9]{16,64}$/.test(attId) || !uploadToken) {
        res.status(400).json({ error: "Invalid diagnostic attachment verification token." });
        return;
      }
      const existingAtt = getAttachmentById(attId);
      if (!existingAtt || existingAtt.appointment_id !== null || !safeTimingEqualString(sha256Hex(uploadToken), existingAtt.upload_token_hash)) {
        res.status(403).json({ error: "Diagnostic attachment ownership could not be verified." });
        return;
      }
      verifiedAttachmentIds.push(attId);
    }
    const id = crypto2.randomUUID();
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
      attachmentIds: verifiedAttachmentIds
    });
    const attachments = listAttachmentsForAppointment(created.id);
    res.status(201).json({
      appointment: serializeAppointment(created, attachments)
    });
  });
  app.post("/api/appointments/lookup", authLimiter, (req, res) => {
    const trackingCode = typeof req.body?.trackingCode === "string" ? req.body.trackingCode.trim().toUpperCase() : "";
    const contact = typeof req.body?.contact === "string" ? req.body.contact.trim() : "";
    if (!/^DV-[A-Z0-9]{6}$/.test(trackingCode) || contact.length < 4) {
      res.status(400).json({ error: "Valid tracking code and email/phone contact are required." });
      return;
    }
    const appt = getAppointmentByTracking(trackingCode);
    if (!appt || !contactMatchesAppointment(appt, contact)) {
      res.status(404).json({ error: "No matching appointment found." });
      return;
    }
    const attachments = listAttachmentsForAppointment(appt.id);
    res.json({ appointment: serializeAppointment(appt, attachments) });
  });
  app.post("/api/appointments/:id/cancel", authLimiter, (req, res) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const trackingCode = typeof req.body?.trackingCode === "string" ? req.body.trackingCode.trim().toUpperCase() : "";
    const contact = typeof req.body?.contact === "string" ? req.body.contact.trim() : "";
    if (!id || !trackingCode || !contact) {
      res.status(400).json({ error: "Appointment identifier, tracking code, and contact are required." });
      return;
    }
    const existing = getAppointmentById(id);
    if (!existing) {
      res.status(404).json({ error: "Appointment not found." });
      return;
    }
    if (existing.tracking_code !== trackingCode || !contactMatchesAppointment(existing, contact)) {
      res.status(403).json({ error: "Unable to verify appointment ownership." });
      return;
    }
    if (existing.status !== "pending") {
      res.status(400).json({ error: "Only pending appointments can be cancelled." });
      return;
    }
    const updated = cancelAppointmentByPatient(id);
    if (!updated) {
      res.status(400).json({ error: "Appointment could not be cancelled." });
      return;
    }
    const attachments = listAttachmentsForAppointment(updated.id);
    res.json({ appointment: serializeAppointment(updated, attachments) });
  });
  app.get("/api/doctor/appointments", requireDoctorSession, (_req, res) => {
    const rows = listAllAppointments(150);
    const items = rows.map((row) => serializeAppointment(row, listAttachmentsForAppointment(row.id)));
    res.json({ appointments: items });
  });
  app.patch("/api/doctor/appointments/:id", requireDoctorSession, (req, res) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const allowedStatuses = /* @__PURE__ */ new Set(["pending", "confirmed", "completed", "cancelled"]);
    const status = typeof req.body?.status === "string" && allowedStatuses.has(req.body.status) ? req.body.status : null;
    const clinicNote = typeof req.body?.clinicNote === "string" ? req.body.clinicNote.trim().slice(0, 1e3) : "";
    const preferredDate = typeof req.body?.preferredDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.body.preferredDate) ? req.body.preferredDate : void 0;
    const preferredTime = typeof req.body?.preferredTime === "string" && /^\d{2}:\d{2}$/.test(req.body.preferredTime) ? req.body.preferredTime : void 0;
    if (!id || !status) {
      res.status(400).json({ error: "Valid appointment status is required." });
      return;
    }
    const updated = updateAppointmentByDoctor(id, {
      status,
      clinicNote,
      preferredDate,
      preferredTime
    });
    if (!updated) {
      res.status(404).json({ error: "Appointment not found." });
      return;
    }
    const attachments = listAttachmentsForAppointment(updated.id);
    res.json({ appointment: serializeAppointment(updated, attachments) });
  });
  app.post(
    "/api/doctor/appointments/:id/reply",
    replyEmailLimiter,
    requireDoctorSession,
    async (req, res) => {
      const rawId = req.params.id;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      const rawMessage = typeof req.body?.message === "string" ? req.body.message : typeof req.body?.clinicNote === "string" ? req.body.clinicNote : "";
      const message = rawMessage.trim().slice(0, 1e3);
      const allowedStatuses = /* @__PURE__ */ new Set(["pending", "confirmed", "completed", "cancelled"]);
      if (!id) {
        res.status(400).json({ error: "Invalid appointment identifier." });
        return;
      }
      if (!message) {
        res.status(400).json({ error: "L\xFCtfen g\xF6ndermek istedi\u011Finiz yan\u0131t metnini yaz\u0131n." });
        return;
      }
      const existing = getAppointmentById(id);
      if (!existing) {
        res.status(404).json({ error: "Appointment not found." });
        return;
      }
      if (!EMAIL_PATTERN.test(existing.patient_email)) {
        res.status(400).json({ error: "Kay\u0131tta ge\xE7erli bir hasta e-posta adresi bulunamad\u0131." });
        return;
      }
      const nextStatus = typeof req.body?.status === "string" && allowedStatuses.has(req.body.status) ? req.body.status : existing.status;
      const updated = updateAppointmentByDoctor(id, {
        status: nextStatus,
        clinicNote: message
      });
      const currentRecord = updated || existing;
      const serialized = serializeAppointment(
        currentRecord,
        listAttachmentsForAppointment(currentRecord.id)
      );
      if (!isSmtpConfigured()) {
        res.status(503).json({
          appointment: serialized,
          emailSent: false,
          code: "SMTP_NOT_CONFIGURED",
          error: "E-posta sunucusu (SMTP) ayarlar\u0131 tan\u0131mlanmad\u0131\u011F\u0131 i\xE7in e-posta g\xF6nderilemedi. Yan\u0131t\u0131n\u0131z nota kaydedildi."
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
          doctorName: profile?.full_name || "Dr. Muzaffer Aslan",
          clinicPhone: profile?.clinic_phone || "",
          clinicAddress: profile?.clinic_address || "",
          language: currentRecord.preferred_language
        });
        res.json({ appointment: serialized, emailSent: true });
      } catch (err) {
        const errCode = err?.code;
        console.error("Failed to send doctor reply email:", errCode || "SMTP_ERROR");
        res.status(502).json({
          appointment: serialized,
          emailSent: false,
          error: "E-posta g\xF6nderilirken sunucu hatas\u0131 olu\u015Ftu. Yan\u0131t\u0131n\u0131z nota kaydedildi; SMTP ayarlar\u0131n\u0131 kontrol edin."
        });
      }
    }
  );
  app.delete("/api/doctor/appointments/:id", requireDoctorSession, (req, res) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) {
      res.status(400).json({ error: "Invalid appointment identifier." });
      return;
    }
    const existing = getAppointmentById(id);
    if (!existing) {
      res.status(404).json({ error: "Appointment not found." });
      return;
    }
    const removedAttachments = deleteAppointmentAndAttachments(id);
    for (const att of removedAttachments) {
      try {
        const binPath = safeResolveUploadPath(att.stored_filename);
        if (fs2.existsSync(binPath)) fs2.unlinkSync(binPath);
      } catch {
      }
    }
    res.json({ deleted: true });
  });
  app.get("/api/doctor/profile", requireAdminSession, (_req, res) => {
    const profile = getDoctorProfile();
    res.json({ profile: serializeProfile(profile) });
  });
  app.put("/api/doctor/profile", requireAdminSession, (req, res) => {
    const body = req.body;
    const fullName = typeof body.fullName === "string" ? body.fullName.trim().slice(0, 100) : "";
    const roleTitle = typeof body.roleTitle === "string" ? body.roleTitle.trim().slice(0, 120) : "";
    const bio = typeof body.bio === "string" ? body.bio.trim().slice(0, 800) : "";
    const credentials = typeof body.credentials === "string" ? body.credentials.trim().slice(0, 160) : "";
    const experienceYears = typeof body.experienceYears === "string" ? body.experienceYears.trim().slice(0, 40) : "";
    const whatsappNumber = typeof body.whatsappNumber === "string" ? body.whatsappNumber.replace(/[^0-9]/g, "").slice(0, 20) : "";
    const clinicAddress = typeof body.clinicAddress === "string" ? body.clinicAddress.trim().slice(0, 200) : "";
    const clinicHours = typeof body.clinicHours === "string" ? body.clinicHours.trim().slice(0, 120) : "";
    const clinicPhone = typeof body.clinicPhone === "string" ? body.clinicPhone.trim().slice(0, 40) : "";
    if (fullName.length < 2 || roleTitle.length < 2 || bio.length < 10 || whatsappNumber.length < 8) {
      res.status(400).json({ error: "Valid doctor profile details and WhatsApp number are required." });
      return;
    }
    const updated = updateDoctorProfile({
      full_name: fullName,
      role_title: roleTitle,
      bio,
      credentials: credentials || "DDS, PhD",
      experience_years: experienceYears || "30+ Y\u0131l",
      whatsapp_number: whatsappNumber,
      clinic_address: clinicAddress || "Akat Mah. Meydan Cad. Mermerler Sitesi 16B Kat 3 Daire 7 Be\u015Fikta\u015F \u0130stanbul",
      clinic_hours: clinicHours || "Pazartesi \u2013 Cuma \xB7 10:00 \u2013 18:00\nCumartesi \xB7 10:00 \u2013 14:00",
      clinic_phone: clinicPhone || "+90 532 448 41 50"
    });
    res.json({ profile: serializeProfile(updated) });
  });
  function persistHeroSlideBuffer(slot, buffer, res) {
    const maxBytes = 6 * 1024 * 1024;
    if (!buffer || buffer.length === 0 || buffer.length > maxBytes) {
      res.status(400).json({ error: "Image must be non-empty and at most 6 MB." });
      return;
    }
    const signature = detectFileSignature(buffer);
    if (!signature || signature.ext === ".pdf" || signature.mime !== "image/jpeg" && signature.mime !== "image/png" && signature.mime !== "image/webp") {
      res.status(415).json({ error: "Only JPG, PNG, or WebP images are allowed for hero slides." });
      return;
    }
    const previous = getHeroSlideBySlot(slot);
    const storedFilename = `slide-${slot}-${crypto2.randomBytes(12).toString("hex")}${signature.ext}`;
    const binPath = safeResolveHeroPath(storedFilename);
    fs2.writeFileSync(binPath, buffer, { mode: 384 });
    const saved = upsertHeroSlide({
      slot,
      stored_filename: storedFilename,
      detected_mime: signature.mime,
      ext: signature.ext,
      size_bytes: buffer.length,
      updated_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    if (previous && previous.stored_filename !== storedFilename) {
      try {
        const oldPath = safeResolveHeroPath(previous.stored_filename);
        if (fs2.existsSync(oldPath)) fs2.unlinkSync(oldPath);
      } catch {
      }
    }
    res.status(201).json({
      slide: {
        slot: saved.slot,
        isCustom: true,
        url: `/api/hero-slides/${saved.slot}?v=${encodeURIComponent(saved.updated_at)}`,
        updatedAt: saved.updated_at
      },
      slides: serializeHeroSlides()
    });
  }
  app.post(
    "/api/doctor/hero-slides/:slot",
    uploadLimiter,
    requireAdminSession,
    (req, res, next) => {
      uploadMiddleware.single("file")(req, res, (err) => {
        if (err instanceof multer.MulterError) {
          res.status(400).json({ error: `Upload rejected: ${err.message}` });
          return;
        }
        if (err) {
          res.status(400).json({ error: "Invalid multipart upload payload." });
          return;
        }
        next();
      });
    },
    (req, res) => {
      const rawSlot = Array.isArray(req.params.slot) ? req.params.slot[0] : req.params.slot;
      const slot = Number(rawSlot);
      if (!Number.isInteger(slot) || slot < 1 || slot > 4) {
        res.status(400).json({ error: "Slide slot must be between 1 and 4." });
        return;
      }
      if (!req.file?.buffer) {
        res.status(400).json({ error: "Image file is required." });
        return;
      }
      persistHeroSlideBuffer(slot, req.file.buffer, res);
    }
  );
  app.post(
    "/api/doctor/hero-slides-json/:slot",
    uploadLimiter,
    requireAdminSession,
    (req, res) => {
      const rawSlot = Array.isArray(req.params.slot) ? req.params.slot[0] : req.params.slot;
      const slot = Number(rawSlot);
      if (!Number.isInteger(slot) || slot < 1 || slot > 4) {
        res.status(400).json({ error: "Slide slot must be between 1 and 4." });
        return;
      }
      const dataBase64 = typeof req.body?.dataBase64 === "string" ? req.body.dataBase64 : "";
      if (!dataBase64) {
        res.status(400).json({ error: "Image data is required." });
        return;
      }
      persistHeroSlideBuffer(slot, Buffer.from(dataBase64, "base64"), res);
    }
  );
  app.delete(
    "/api/doctor/hero-slides/:slot",
    requireAdminSession,
    (req, res) => {
      const rawSlot = Array.isArray(req.params.slot) ? req.params.slot[0] : req.params.slot;
      const slot = Number(rawSlot);
      if (!Number.isInteger(slot) || slot < 1 || slot > 4) {
        res.status(400).json({ error: "Slide slot must be between 1 and 4." });
        return;
      }
      const deleted = deleteHeroSlide(slot);
      if (deleted) {
        try {
          const oldPath = safeResolveHeroPath(deleted.stored_filename);
          if (fs2.existsSync(oldPath)) fs2.unlinkSync(oldPath);
        } catch {
        }
      }
      res.json({ slides: serializeHeroSlides() });
    }
  );
  app.get("/api/doctor/treatments", requireAdminSession, (_req, res) => {
    res.json({ treatments: listTreatments().map(serializeTreatment) });
  });
  app.post("/api/doctor/treatments", requireAdminSession, (req, res) => {
    const body = req.body;
    const rawSort = Number(body.sortOrder);
    const sortOrder = Number.isFinite(rawSort) && rawSort >= 0 && rawSort <= 999 ? Math.round(rawSort) : listTreatments().length + 1;
    const codeLabel = typeof body.codeLabel === "string" ? body.codeLabel.trim().slice(0, 12) : `${String(sortOrder).padStart(2, "0")}.`;
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
    const duration = typeof body.duration === "string" ? body.duration.trim().slice(0, 60) : "";
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 600) : "";
    if (title.length < 2 || description.length < 5) {
      res.status(400).json({ error: "Tedavi ba\u015Fl\u0131\u011F\u0131 (en az 2 karakter) ve a\xE7\u0131klamas\u0131 (en az 5 karakter) zorunludur." });
      return;
    }
    const created = createTreatment({
      sortOrder,
      codeLabel: codeLabel || `${String(sortOrder).padStart(2, "0")}.`,
      title,
      duration,
      description
    });
    res.status(201).json({
      treatment: serializeTreatment(created),
      treatments: listTreatments().map(serializeTreatment)
    });
  });
  const handleUpdateTreatment = (req, res) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const body = req.body;
    const rawSort = Number(body.sortOrder);
    const sortOrder = Number.isFinite(rawSort) && rawSort >= 0 && rawSort <= 999 ? Math.round(rawSort) : 1;
    const codeLabel = typeof body.codeLabel === "string" ? body.codeLabel.trim().slice(0, 12) : "";
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 120) : "";
    const duration = typeof body.duration === "string" ? body.duration.trim().slice(0, 60) : "";
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 600) : "";
    if (!id || title.length < 2 || description.length < 5) {
      res.status(400).json({ error: "Tedavi ba\u015Fl\u0131\u011F\u0131 (en az 2 karakter) ve a\xE7\u0131klamas\u0131 (en az 5 karakter) zorunludur." });
      return;
    }
    const updated = updateTreatment(id, {
      sortOrder,
      codeLabel: codeLabel || `${String(sortOrder).padStart(2, "0")}.`,
      title,
      duration,
      description
    });
    if (!updated) {
      res.status(404).json({ error: "Tedavi kayd\u0131 bulunamad\u0131." });
      return;
    }
    res.json({
      treatment: serializeTreatment(updated),
      treatments: listTreatments().map(serializeTreatment)
    });
  };
  app.put("/api/doctor/treatments/:id", requireAdminSession, handleUpdateTreatment);
  app.post("/api/doctor/treatments/:id/update", requireAdminSession, handleUpdateTreatment);
  const handleDeleteTreatment = (req, res) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) {
      res.status(400).json({ error: "Ge\xE7ersiz tedavi kimli\u011Fi." });
      return;
    }
    const deleted = deleteTreatment(id);
    if (!deleted) {
      res.status(404).json({ error: "Tedavi kayd\u0131 bulunamad\u0131." });
      return;
    }
    res.json({
      deleted: true,
      treatments: listTreatments().map(serializeTreatment)
    });
  };
  app.delete("/api/doctor/treatments/:id", requireAdminSession, handleDeleteTreatment);
  app.post("/api/doctor/treatments/:id/delete", requireAdminSession, handleDeleteTreatment);
  app.get("/api/doctor/seo", requireAdminSession, (_req, res) => {
    res.json({ seo: serializeSeo(getSeoSettings()) });
  });
  const handleUpdateSeo = (req, res) => {
    const body = req.body;
    const metaTitle = typeof body.metaTitle === "string" ? body.metaTitle.trim().slice(0, 120) : "";
    const metaDescription = typeof body.metaDescription === "string" ? body.metaDescription.trim().slice(0, 320) : "";
    const keywords = typeof body.keywords === "string" ? body.keywords.trim().slice(0, 500) : "";
    const siteUrl = normalizeSeoSiteUrl(body.siteUrl);
    const ogImageUrl = sanitizeSafeUrl(body.ogImageUrl, 300);
    const googleVerificationCode = sanitizeVerificationCode(body.googleVerificationCode);
    const allowIndexing = body.allowIndexing !== false;
    const schemaCity = typeof body.schemaCity === "string" && body.schemaCity.trim() ? body.schemaCity.trim().slice(0, 60) : "\u0130stanbul";
    const schemaDistrict = typeof body.schemaDistrict === "string" && body.schemaDistrict.trim() ? body.schemaDistrict.trim().slice(0, 60) : "Be\u015Fikta\u015F";
    const schemaPostalCode = typeof body.schemaPostalCode === "string" ? body.schemaPostalCode.trim().slice(0, 16) : "";
    if (metaTitle.length < 10 || metaDescription.length < 30) {
      res.status(400).json({
        error: "SEO ba\u015Fl\u0131\u011F\u0131 (en az 10 karakter) ve meta a\xE7\u0131klama (en az 30 karakter) zorunludur."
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
      schemaPostalCode
    });
    res.json({ seo: serializeSeo(updated) });
  };
  app.put("/api/doctor/seo", requireAdminSession, handleUpdateSeo);
  app.post("/api/doctor/seo/update", requireAdminSession, handleUpdateSeo);
  app.get("/api/doctor/users", requireAdminSession, (_req, res) => {
    const users = listAuthorizedUsers().map(serializeDoctorUser);
    res.json({ users });
  });
  app.post("/api/doctor/users", requireAdminSession, (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const displayName = typeof req.body?.displayName === "string" ? req.body.displayName.trim().slice(0, 80) : "";
    const roleTitle = typeof req.body?.roleTitle === "string" ? req.body.roleTitle.trim().slice(0, 80) : "";
    const accessRole = req.body?.accessRole === "admin" ? "admin" : "user";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!EMAIL_PATTERN.test(email) || email.length > 120 || displayName.length < 2 || roleTitle.length < 2 || password.length < 8 || password.length > 128) {
      res.status(400).json({
        error: "Valid email, full name, clinical title, and password (min 8 chars) are required."
      });
      return;
    }
    try {
      const created = createAuthorizedUser({
        email,
        displayName,
        roleTitle,
        accessRole,
        password
      });
      res.status(201).json({ user: serializeDoctorUser(created) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to create authorized user.";
      res.status(409).json({ error: msg });
    }
  });
  app.patch("/api/doctor/users/:id", requireAdminSession, (req, res) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const accessRole = req.body?.accessRole === "admin" ? "admin" : req.body?.accessRole === "user" ? "user" : null;
    if (!id || !accessRole) {
      res.status(400).json({ error: "Ge\xE7erli bir kullan\u0131c\u0131 kimli\u011Fi ve yetki t\xFCr\xFC gereklidir." });
      return;
    }
    if (req.doctorUser?.id === id) {
      res.status(400).json({ error: "Kendi aktif oturumunuzun yetkisini de\u011Fi\u015Ftiremezsiniz." });
      return;
    }
    const updated = updateAuthorizedUserRole(id, accessRole);
    if (!updated) {
      res.status(400).json({ error: "Ana y\xF6neticinin yetkisi de\u011Fi\u015Ftirilemez veya kullan\u0131c\u0131 bulunamad\u0131." });
      return;
    }
    res.json({ user: serializeDoctorUser(updated) });
  });
  app.delete("/api/doctor/users/:id", requireAdminSession, (req, res) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) {
      res.status(400).json({ error: "Invalid user identifier." });
      return;
    }
    if (req.doctorUser?.id === id) {
      res.status(400).json({ error: "Cannot remove your own active session." });
      return;
    }
    const deleted = deleteAuthorizedUser(id);
    if (!deleted) {
      res.status(400).json({ error: "Cannot remove primary administrator or user not found." });
      return;
    }
    res.json({ deleted: true });
  });
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  app.use("/api", (err, _req, res, _next) => {
    const message = err instanceof Error ? err.message : "Unexpected server error.";
    res.status(500).json({ error: message });
  });
  const isProduction = process.env.NODE_ENV === "production";
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path2.resolve(process.cwd(), "dist");
    const indexPath = path2.resolve(distDir, "index.html");
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.includes(`${path2.sep}assets${path2.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        }
      })
    );
    app.get("*", (req, res) => {
      if (req.path.startsWith("/assets/") || req.path.startsWith("/src/assets/") || /\.(js|mjs|css|png|jpg|jpeg|webp|gif|svg|ico|woff|woff2|ttf|map|json)$/i.test(req.path)) {
        res.status(404).end();
        return;
      }
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      try {
        const rawHtml = fs2.readFileSync(indexPath, "utf-8");
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.send(injectSeoIntoHtml(rawHtml));
      } catch {
        res.sendFile(indexPath);
      }
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Dr. Muzaffer Aslan Clinic server running on http://0.0.0.0:${PORT}`);
    console.log(`Data storage initialized at ${DATA_ROOT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
