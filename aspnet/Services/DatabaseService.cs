using Microsoft.Data.Sqlite;

namespace ClinicApp.Services;

public sealed record DoctorProfileRow(
    string Id,
    string FullName,
    string RoleTitle,
    string Bio,
    string Credentials,
    string ExperienceYears,
    string WhatsappNumber,
    string ClinicAddress,
    string ClinicHours,
    string ClinicPhone,
    string UpdatedAt
);

public sealed record AuthorizedUserRow(
    string Id,
    string Email,
    string DisplayName,
    string RoleTitle,
    string AccessRole,
    string PasswordHash,
    int IsPrimaryAdmin,
    string CreatedAt,
    string UpdatedAt
);

public sealed record TreatmentRow(
    string Id,
    int SortOrder,
    string CodeLabel,
    string Title,
    string Duration,
    string Description,
    string CreatedAt,
    string UpdatedAt
);

public sealed record AppointmentRow(
    string Id,
    string TrackingCode,
    string PatientName,
    string PatientEmail,
    string PatientPhone,
    string PreferredLanguage,
    string TreatmentType,
    string PreferredDate,
    string PreferredTime,
    string Notes,
    string Status,
    string ClinicNote,
    string CreatedAt,
    string UpdatedAt
);

public sealed record AttachmentRow(
    string Id,
    string? AppointmentId,
    string OriginalName,
    string StoredFilename,
    string DetectedMime,
    string Ext,
    long SizeBytes,
    string Category,
    string UploadTokenHash,
    string CreatedAt
);

public sealed record HeroSlideRow(
    int Slot,
    string StoredFilename,
    string DetectedMime,
    string Ext,
    long SizeBytes,
    string UpdatedAt
);

public sealed class DatabaseService
{
    public string DataRoot { get; }
    public string UploadsRoot { get; }
    public string HeroUploadsRoot { get; }
    public string AppointmentsDbPath { get; }
    public string DoctorsDbPath { get; }
    public string PrimaryAdminEmail { get; }
    private readonly string _envAdminPassword;
    private readonly string _defaultWhatsApp;
    private readonly object _lock = new();

    public DatabaseService(IConfiguration config, IWebHostEnvironment env)
    {
        DataRoot = Path.GetFullPath(Path.Combine(env.ContentRootPath, "data"));
        UploadsRoot = Path.Combine(DataRoot, "uploads");
        HeroUploadsRoot = Path.Combine(DataRoot, "hero");
        AppointmentsDbPath = Path.Combine(DataRoot, "appointments.db");
        DoctorsDbPath = Path.Combine(DataRoot, "doctors.db");

        PrimaryAdminEmail = (config["Clinic:AdminEmail"]
            ?? Environment.GetEnvironmentVariable("CLINIC_ADMIN_EMAIL")
            ?? "mustafa_akcali@yahoo.com").Trim().ToLowerInvariant();

        _envAdminPassword = (config["Clinic:AdminPassword"]
            ?? Environment.GetEnvironmentVariable("CLINIC_ADMIN_PASSWORD")
            ?? "").Trim();

        var rawWa = config["Clinic:DefaultWhatsApp"]
            ?? Environment.GetEnvironmentVariable("VITE_CLINIC_WHATSAPP")
            ?? "905424749797";
        var digitsWa = new string(rawWa.Where(char.IsDigit).ToArray());
        _defaultWhatsApp = string.IsNullOrEmpty(digitsWa) ? "905424749797" : digitsWa;

        Initialize();
    }

    public string EnvAdminPassword => _envAdminPassword;

    private SqliteConnection OpenConnection(string dbPath)
    {
        var conn = new SqliteConnection($"Data Source={dbPath};Cache=Shared");
        conn.Open();
        return conn;
    }

    private void Initialize()
    {
        Directory.CreateDirectory(DataRoot);
        Directory.CreateDirectory(UploadsRoot);
        Directory.CreateDirectory(HeroUploadsRoot);

        lock (_lock)
        {
            using (var apptConn = OpenConnection(AppointmentsDbPath))
            using (var cmd = apptConn.CreateCommand())
            {
                cmd.CommandText = @"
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
                ";
                cmd.ExecuteNonQuery();
            }

            using (var docConn = OpenConnection(DoctorsDbPath))
            {
                using (var cmd = docConn.CreateCommand())
                {
                    cmd.CommandText = @"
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
                    ";
                    cmd.ExecuteNonQuery();
                }

                // Safe migration for existing doctors.db missing access_role column
                var hasAccessRoleCol = false;
                using (var colCmd = docConn.CreateCommand())
                {
                    colCmd.CommandText = "PRAGMA table_info(authorized_users)";
                    using var colReader = colCmd.ExecuteReader();
                    while (colReader.Read())
                    {
                        if (string.Equals(colReader.GetString(1), "access_role", StringComparison.OrdinalIgnoreCase))
                        {
                            hasAccessRoleCol = true;
                            break;
                        }
                    }
                }
                if (!hasAccessRoleCol)
                {
                    using var alterCmd = docConn.CreateCommand();
                    alterCmd.CommandText = "ALTER TABLE authorized_users ADD COLUMN access_role TEXT NOT NULL DEFAULT 'admin'";
                    alterCmd.ExecuteNonQuery();
                }
                using (var fixAdmin = docConn.CreateCommand())
                {
                    fixAdmin.CommandText = "UPDATE authorized_users SET access_role = 'admin' WHERE is_primary_admin = 1";
                    fixAdmin.ExecuteNonQuery();
                }

                var now = DateTime.UtcNow.ToString("o");
                using (var countCmd = docConn.CreateCommand())
                {
                    countCmd.CommandText = "SELECT COUNT(*) FROM doctor_profiles";
                    var cnt = Convert.ToInt64(countCmd.ExecuteScalar() ?? 0);
                    if (cnt == 0)
                    {
                        using var ins = docConn.CreateCommand();
                        ins.CommandText = @"
                            INSERT INTO doctor_profiles (
                                id, full_name, role_title, bio, credentials, experience_years,
                                whatsapp_number, clinic_address, clinic_hours, clinic_phone, updated_at
                            ) VALUES (
                                'primary', $name, $role, $bio, $creds, $exp, $wa, $addr, $hours, $phone, $now
                            )";
                        ins.Parameters.AddWithValue("$name", "Dr. Öğr. Üyesi Muzaffer ASLAN");
                        ins.Parameters.AddWithValue("$role", "Ağız ve Maksillofasiyal Cerrahi & Implantoloji Uzmanı");
                        ins.Parameters.AddWithValue("$bio", "30 yılı aşkın cerrahi tecrübesiyle ileri kemik greftleme, tam çene implant rehabilitasyonu, zigoma implant ve 3D dijital cerrahi planlama alanlarında çalışmaktadır.");
                        ins.Parameters.AddWithValue("$creds", "DDS, PhD · İngilizce ve Almanca konsültasyon");
                        ins.Parameters.AddWithValue("$exp", "30+ Yıl");
                        ins.Parameters.AddWithValue("$wa", _defaultWhatsApp);
                        ins.Parameters.AddWithValue("$addr", "Akat Mah. Meydan Cad. Mermerler Sitesi 16B Kat 3 Daire 7 Beşiktaş İstanbul");
                        ins.Parameters.AddWithValue("$hours", "Pazartesi – Cuma · 10:00 – 18:00\nCumartesi · 10:00 – 14:00");
                        ins.Parameters.AddWithValue("$phone", "+90 532 448 41 50");
                        ins.Parameters.AddWithValue("$now", now);
                        ins.ExecuteNonQuery();
                    }
                }

                using (var checkAdmin = docConn.CreateCommand())
                {
                    checkAdmin.CommandText = "SELECT COUNT(*) FROM authorized_users WHERE email = $email";
                    checkAdmin.Parameters.AddWithValue("$email", PrimaryAdminEmail);
                    var hasAdmin = Convert.ToInt64(checkAdmin.ExecuteScalar() ?? 0) > 0;
                    if (!hasAdmin)
                    {
                        using var insAdmin = docConn.CreateCommand();
                        insAdmin.CommandText = @"
                            INSERT INTO authorized_users (
                                id, email, display_name, role_title, access_role, password_hash, is_primary_admin, created_at, updated_at
                            ) VALUES ($id, $email, $name, $role, 'admin', '', 1, $now, $now)";
                        insAdmin.Parameters.AddWithValue("$id", Guid.NewGuid().ToString());
                        insAdmin.Parameters.AddWithValue("$email", PrimaryAdminEmail);
                        insAdmin.Parameters.AddWithValue("$name", "Dr. Öğr. Üyesi Muzaffer ASLAN");
                        insAdmin.Parameters.AddWithValue("$role", "Ana Klinik Yöneticisi");
                        insAdmin.Parameters.AddWithValue("$now", now);
                        insAdmin.ExecuteNonQuery();
                    }
                }

                using (var treatCountCmd = docConn.CreateCommand())
                {
                    treatCountCmd.CommandText = "SELECT COUNT(*) FROM treatments";
                    var treatCount = Convert.ToInt64(treatCountCmd.ExecuteScalar() ?? 0);
                    if (treatCount == 0)
                    {
                        var seeds = new[]
                        {
                            ("implant", 1, "01.", "Dijital Kılavuzlu İmplantoloji", "45–60 dk planlama", "3 boyutlu kemik yoğunluğu analizi ve kişiye özel cerrahi plaklar ile dikişsiz, yüksek hassasiyetli implant uygulamaları."),
                            ("aesthetic", 2, "02.", "Zigoma (zigomatik) implant", "Cerrahi planlama", "Üst çene kemiğinde ileri derecede erime olduğu için standart diş implantlarının yapılamadığı durumlarda, desteği doğrudan elmacık (zigoma) kemiğinden alan uzun implant sistemidir."),
                            ("orthodontics", 3, "03.", "Şeffaf Plak & Ortodonti", "Dijital simülasyon", "Ağız içi tarayıcı ile alınan ölçüler sayesinde tedavi sonu diş dizilimini ilk seansta görerek şeffaf plak tedavisi."),
                            ("endodontics", 4, "04.", "Mikroskobik Kanal & Koruyucu Tedavi", "Tek seans protokol", "Kök ucu görüntüleme ve yüksek büyütmeli endodontik mikroskop ile ağrısız, diş dokusunu koruyan müdahaleler."),
                        };
                        foreach (var (sId, sOrder, sCode, sTitle, sDur, sDesc) in seeds)
                        {
                            using var insT = docConn.CreateCommand();
                            insT.CommandText = @"
                                INSERT INTO treatments (id, sort_order, code_label, title, duration, description, created_at, updated_at)
                                VALUES ($id, $order, $code, $title, $dur, $desc, $now, $now)";
                            insT.Parameters.AddWithValue("$id", sId);
                            insT.Parameters.AddWithValue("$order", sOrder);
                            insT.Parameters.AddWithValue("$code", sCode);
                            insT.Parameters.AddWithValue("$title", sTitle);
                            insT.Parameters.AddWithValue("$dur", sDur);
                            insT.Parameters.AddWithValue("$desc", sDesc);
                            insT.Parameters.AddWithValue("$now", now);
                            insT.ExecuteNonQuery();
                        }
                    }
                }
            }
        }
    }

    // ---------- Doctor Profile ----------

    public DoctorProfileRow GetDoctorProfile()
    {
        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT id, full_name, role_title, bio, credentials, experience_years, whatsapp_number, clinic_address, clinic_hours, clinic_phone, updated_at FROM doctor_profiles WHERE id = 'primary'";
            using var r = cmd.ExecuteReader();
            if (!r.Read()) throw new InvalidOperationException("Primary doctor profile missing.");
            return new DoctorProfileRow(
                r.GetString(0), r.GetString(1), r.GetString(2), r.GetString(3), r.GetString(4),
                r.GetString(5), r.GetString(6), r.GetString(7), r.GetString(8), r.GetString(9), r.GetString(10)
            );
        }
    }

    public DoctorProfileRow UpdateDoctorProfile(
        string fullName, string roleTitle, string bio, string credentials,
        string experienceYears, string whatsappNumber, string clinicAddress,
        string clinicHours, string clinicPhone)
    {
        lock (_lock)
        {
            var now = DateTime.UtcNow.ToString("o");
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = @"
                UPDATE doctor_profiles
                SET full_name = $name, role_title = $role, bio = $bio, credentials = $creds,
                    experience_years = $exp, whatsapp_number = $wa, clinic_address = $addr,
                    clinic_hours = $hours, clinic_phone = $phone, updated_at = $now
                WHERE id = 'primary'";
            cmd.Parameters.AddWithValue("$name", fullName);
            cmd.Parameters.AddWithValue("$role", roleTitle);
            cmd.Parameters.AddWithValue("$bio", bio);
            cmd.Parameters.AddWithValue("$creds", credentials);
            cmd.Parameters.AddWithValue("$exp", experienceYears);
            cmd.Parameters.AddWithValue("$wa", whatsappNumber);
            cmd.Parameters.AddWithValue("$addr", clinicAddress);
            cmd.Parameters.AddWithValue("$hours", clinicHours);
            cmd.Parameters.AddWithValue("$phone", clinicPhone);
            cmd.Parameters.AddWithValue("$now", now);
            cmd.ExecuteNonQuery();
        }
        return GetDoctorProfile();
    }

    // ---------- Authorized Users ----------

    public static string ResolveAccessRole(AuthorizedUserRow user) =>
        user.IsPrimaryAdmin == 1 ? "admin" : (user.AccessRole == "user" ? "user" : "admin");

    public AuthorizedUserRow? GetAuthorizedUserByEmail(string email)
    {
        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT id, email, display_name, role_title, access_role, password_hash, is_primary_admin, created_at, updated_at FROM authorized_users WHERE email = $email";
            cmd.Parameters.AddWithValue("$email", email.Trim().ToLowerInvariant());
            using var r = cmd.ExecuteReader();
            if (!r.Read()) return null;
            return ReadUser(r);
        }
    }

    public AuthorizedUserRow? GetAuthorizedUserById(string id)
    {
        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT id, email, display_name, role_title, access_role, password_hash, is_primary_admin, created_at, updated_at FROM authorized_users WHERE id = $id";
            cmd.Parameters.AddWithValue("$id", id);
            using var r = cmd.ExecuteReader();
            if (!r.Read()) return null;
            return ReadUser(r);
        }
    }

    public List<AuthorizedUserRow> ListAuthorizedUsers()
    {
        lock (_lock)
        {
            var list = new List<AuthorizedUserRow>();
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT id, email, display_name, role_title, access_role, '' AS password_hash, is_primary_admin, created_at, updated_at FROM authorized_users ORDER BY is_primary_admin DESC, created_at ASC";
            using var r = cmd.ExecuteReader();
            while (r.Read()) list.Add(ReadUser(r));
            return list;
        }
    }

    public bool NeedsPrimaryBootstrap()
    {
        if (!string.IsNullOrEmpty(_envAdminPassword)) return false;
        var primary = GetAuthorizedUserByEmail(PrimaryAdminEmail);
        return primary is not null && string.IsNullOrEmpty(primary.PasswordHash);
    }

    public AuthorizedUserRow BootstrapPrimaryPassword(string password)
    {
        var primary = GetAuthorizedUserByEmail(PrimaryAdminEmail)
            ?? throw new InvalidOperationException("Primary admin record missing.");
        if (!string.IsNullOrEmpty(primary.PasswordHash))
            throw new InvalidOperationException("Primary admin password already configured.");

        var hashed = SecurityService.HashPassword(password);
        var now = DateTime.UtcNow.ToString("o");
        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "UPDATE authorized_users SET password_hash = $hash, updated_at = $now WHERE id = $id";
            cmd.Parameters.AddWithValue("$hash", hashed);
            cmd.Parameters.AddWithValue("$now", now);
            cmd.Parameters.AddWithValue("$id", primary.Id);
            cmd.ExecuteNonQuery();
        }
        return GetAuthorizedUserById(primary.Id)!;
    }

    public AuthorizedUserRow CreateAuthorizedUser(string email, string displayName, string roleTitle, string accessRole, string password)
    {
        var cleanEmail = email.Trim().ToLowerInvariant();
        var normalizedRole = accessRole == "admin" ? "admin" : "user";
        if (GetAuthorizedUserByEmail(cleanEmail) is not null)
            throw new InvalidOperationException("User with this email already exists.");

        var id = Guid.NewGuid().ToString();
        var now = DateTime.UtcNow.ToString("o");
        var hashed = SecurityService.HashPassword(password);

        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = @"
                INSERT INTO authorized_users (
                    id, email, display_name, role_title, access_role, password_hash, is_primary_admin, created_at, updated_at
                ) VALUES ($id, $email, $name, $role, $access, $hash, 0, $now, $now)";
            cmd.Parameters.AddWithValue("$id", id);
            cmd.Parameters.AddWithValue("$email", cleanEmail);
            cmd.Parameters.AddWithValue("$name", displayName);
            cmd.Parameters.AddWithValue("$role", roleTitle);
            cmd.Parameters.AddWithValue("$access", normalizedRole);
            cmd.Parameters.AddWithValue("$hash", hashed);
            cmd.Parameters.AddWithValue("$now", now);
            cmd.ExecuteNonQuery();
        }
        return new AuthorizedUserRow(id, cleanEmail, displayName, roleTitle, normalizedRole, "", 0, now, now);
    }

    public AuthorizedUserRow? UpdateAuthorizedUserRole(string id, string accessRole)
    {
        var existing = GetAuthorizedUserById(id);
        if (existing is null || existing.IsPrimaryAdmin == 1) return null;
        var normalizedRole = accessRole == "admin" ? "admin" : "user";
        var now = DateTime.UtcNow.ToString("o");
        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "UPDATE authorized_users SET access_role = $role, updated_at = $now WHERE id = $id AND is_primary_admin = 0";
            cmd.Parameters.AddWithValue("$role", normalizedRole);
            cmd.Parameters.AddWithValue("$now", now);
            cmd.Parameters.AddWithValue("$id", id);
            cmd.ExecuteNonQuery();
        }
        return existing with { AccessRole = normalizedRole, PasswordHash = "", UpdatedAt = now };
    }

    public bool DeleteAuthorizedUser(string id)
    {
        var user = GetAuthorizedUserById(id);
        if (user is null || user.IsPrimaryAdmin == 1) return false;
        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "DELETE FROM authorized_users WHERE id = $id AND is_primary_admin = 0";
            cmd.Parameters.AddWithValue("$id", id);
            cmd.ExecuteNonQuery();
        }
        return true;
    }

    // ---------- Attachments ----------

    public void SaveAttachment(AttachmentRow row)
    {
        lock (_lock)
        {
            using var conn = OpenConnection(AppointmentsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = @"
                INSERT INTO appointment_attachments (
                    id, appointment_id, original_name, stored_filename, detected_mime,
                    ext, size_bytes, category, upload_token_hash, created_at
                ) VALUES ($id, $apptId, $orig, $stored, $mime, $ext, $size, $cat, $hash, $now)";
            cmd.Parameters.AddWithValue("$id", row.Id);
            cmd.Parameters.AddWithValue("$apptId", (object?)row.AppointmentId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("$orig", row.OriginalName);
            cmd.Parameters.AddWithValue("$stored", row.StoredFilename);
            cmd.Parameters.AddWithValue("$mime", row.DetectedMime);
            cmd.Parameters.AddWithValue("$ext", row.Ext);
            cmd.Parameters.AddWithValue("$size", row.SizeBytes);
            cmd.Parameters.AddWithValue("$cat", row.Category);
            cmd.Parameters.AddWithValue("$hash", row.UploadTokenHash);
            cmd.Parameters.AddWithValue("$now", row.CreatedAt);
            cmd.ExecuteNonQuery();
        }
    }

    public AttachmentRow? GetAttachmentById(string id)
    {
        lock (_lock)
        {
            using var conn = OpenConnection(AppointmentsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT id, appointment_id, original_name, stored_filename, detected_mime, ext, size_bytes, category, upload_token_hash, created_at FROM appointment_attachments WHERE id = $id";
            cmd.Parameters.AddWithValue("$id", id);
            using var r = cmd.ExecuteReader();
            if (!r.Read()) return null;
            return ReadAttachment(r);
        }
    }

    public List<AttachmentRow> ListAttachmentsForAppointment(string appointmentId)
    {
        lock (_lock)
        {
            var list = new List<AttachmentRow>();
            using var conn = OpenConnection(AppointmentsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT id, appointment_id, original_name, stored_filename, detected_mime, ext, size_bytes, category, upload_token_hash, created_at FROM appointment_attachments WHERE appointment_id = $id ORDER BY created_at ASC";
            cmd.Parameters.AddWithValue("$id", appointmentId);
            using var r = cmd.ExecuteReader();
            while (r.Read()) list.Add(ReadAttachment(r));
            return list;
        }
    }

    public AttachmentRow? DeleteAttachment(string id)
    {
        var existing = GetAttachmentById(id);
        if (existing is null) return null;
        lock (_lock)
        {
            using var conn = OpenConnection(AppointmentsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "DELETE FROM appointment_attachments WHERE id = $id";
            cmd.Parameters.AddWithValue("$id", id);
            cmd.ExecuteNonQuery();
        }
        return existing;
    }

    // ---------- Appointments ----------

    public AppointmentRow CreateAppointment(
        string id, string trackingCode, string patientName, string patientEmail,
        string patientPhone, string preferredLanguage, string treatmentType,
        string preferredDate, string preferredTime, string notes, IReadOnlyList<string> attachmentIds)
    {
        var now = DateTime.UtcNow.ToString("o");
        lock (_lock)
        {
            using var conn = OpenConnection(AppointmentsDbPath);
            using var tx = conn.BeginTransaction();
            using (var cmd = conn.CreateCommand())
            {
                cmd.Transaction = tx;
                cmd.CommandText = @"
                    INSERT INTO appointments (
                        id, tracking_code, patient_name, patient_email, patient_phone,
                        preferred_language, treatment_type, preferred_date, preferred_time,
                        notes, status, clinic_note, created_at, updated_at
                    ) VALUES (
                        $id, $code, $name, $email, $phone,
                        $lang, $treat, $date, $time,
                        $notes, 'pending', '', $now, $now
                    )";
                cmd.Parameters.AddWithValue("$id", id);
                cmd.Parameters.AddWithValue("$code", trackingCode);
                cmd.Parameters.AddWithValue("$name", patientName);
                cmd.Parameters.AddWithValue("$email", patientEmail);
                cmd.Parameters.AddWithValue("$phone", patientPhone);
                cmd.Parameters.AddWithValue("$lang", preferredLanguage);
                cmd.Parameters.AddWithValue("$treat", treatmentType);
                cmd.Parameters.AddWithValue("$date", preferredDate);
                cmd.Parameters.AddWithValue("$time", preferredTime);
                cmd.Parameters.AddWithValue("$notes", notes);
                cmd.Parameters.AddWithValue("$now", now);
                cmd.ExecuteNonQuery();
            }

            foreach (var attId in attachmentIds)
            {
                using var link = conn.CreateCommand();
                link.Transaction = tx;
                link.CommandText = "UPDATE appointment_attachments SET appointment_id = $apptId WHERE id = $attId AND appointment_id IS NULL";
                link.Parameters.AddWithValue("$apptId", id);
                link.Parameters.AddWithValue("$attId", attId);
                link.ExecuteNonQuery();
            }
            tx.Commit();
        }
        return GetAppointmentById(id)!;
    }

    public AppointmentRow? GetAppointmentById(string id)
    {
        lock (_lock)
        {
            using var conn = OpenConnection(AppointmentsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT id, tracking_code, patient_name, patient_email, patient_phone, preferred_language, treatment_type, preferred_date, preferred_time, notes, status, clinic_note, created_at, updated_at FROM appointments WHERE id = $id";
            cmd.Parameters.AddWithValue("$id", id);
            using var r = cmd.ExecuteReader();
            if (!r.Read()) return null;
            return ReadAppointment(r);
        }
    }

    public AppointmentRow? GetAppointmentByTracking(string trackingCode)
    {
        lock (_lock)
        {
            using var conn = OpenConnection(AppointmentsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT id, tracking_code, patient_name, patient_email, patient_phone, preferred_language, treatment_type, preferred_date, preferred_time, notes, status, clinic_note, created_at, updated_at FROM appointments WHERE tracking_code = $code";
            cmd.Parameters.AddWithValue("$code", trackingCode.Trim().ToUpperInvariant());
            using var r = cmd.ExecuteReader();
            if (!r.Read()) return null;
            return ReadAppointment(r);
        }
    }

    public List<AppointmentRow> ListAllAppointments(int limit = 150)
    {
        lock (_lock)
        {
            var list = new List<AppointmentRow>();
            using var conn = OpenConnection(AppointmentsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT id, tracking_code, patient_name, patient_email, patient_phone, preferred_language, treatment_type, preferred_date, preferred_time, notes, status, clinic_note, created_at, updated_at FROM appointments ORDER BY preferred_date DESC, preferred_time DESC LIMIT $lim";
            cmd.Parameters.AddWithValue("$lim", limit);
            using var r = cmd.ExecuteReader();
            while (r.Read()) list.Add(ReadAppointment(r));
            return list;
        }
    }

    public AppointmentRow? UpdateAppointmentByDoctor(string id, string status, string clinicNote, string? preferredDate, string? preferredTime)
    {
        var existing = GetAppointmentById(id);
        if (existing is null) return null;

        var now = DateTime.UtcNow.ToString("o");
        lock (_lock)
        {
            using var conn = OpenConnection(AppointmentsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = @"
                UPDATE appointments
                SET status = $status, clinic_note = $note, preferred_date = $date, preferred_time = $time, updated_at = $now
                WHERE id = $id";
            cmd.Parameters.AddWithValue("$status", status);
            cmd.Parameters.AddWithValue("$note", clinicNote);
            cmd.Parameters.AddWithValue("$date", string.IsNullOrEmpty(preferredDate) ? existing.PreferredDate : preferredDate);
            cmd.Parameters.AddWithValue("$time", string.IsNullOrEmpty(preferredTime) ? existing.PreferredTime : preferredTime);
            cmd.Parameters.AddWithValue("$now", now);
            cmd.Parameters.AddWithValue("$id", id);
            cmd.ExecuteNonQuery();
        }
        return GetAppointmentById(id);
    }

    public AppointmentRow? CancelAppointmentByPatient(string id)
    {
        var existing = GetAppointmentById(id);
        if (existing is null || existing.Status != "pending") return null;

        var now = DateTime.UtcNow.ToString("o");
        lock (_lock)
        {
            using var conn = OpenConnection(AppointmentsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "UPDATE appointments SET status = 'cancelled', updated_at = $now WHERE id = $id AND status = 'pending'";
            cmd.Parameters.AddWithValue("$now", now);
            cmd.Parameters.AddWithValue("$id", id);
            cmd.ExecuteNonQuery();
        }
        return GetAppointmentById(id);
    }

    public List<AttachmentRow> DeleteAppointmentAndAttachments(string id)
    {
        var attachments = ListAttachmentsForAppointment(id);
        lock (_lock)
        {
            using var conn = OpenConnection(AppointmentsDbPath);
            using var tx = conn.BeginTransaction();
            using (var delAtt = conn.CreateCommand())
            {
                delAtt.Transaction = tx;
                delAtt.CommandText = "DELETE FROM appointment_attachments WHERE appointment_id = $id";
                delAtt.Parameters.AddWithValue("$id", id);
                delAtt.ExecuteNonQuery();
            }
            using (var delAppt = conn.CreateCommand())
            {
                delAppt.Transaction = tx;
                delAppt.CommandText = "DELETE FROM appointments WHERE id = $id";
                delAppt.Parameters.AddWithValue("$id", id);
                delAppt.ExecuteNonQuery();
            }
            tx.Commit();
        }
        return attachments;
    }

    // ---------- Hero Slides ----------

    public List<HeroSlideRow> ListHeroSlides()
    {
        lock (_lock)
        {
            var list = new List<HeroSlideRow>();
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT slot, stored_filename, detected_mime, ext, size_bytes, updated_at FROM hero_slides ORDER BY slot ASC";
            using var r = cmd.ExecuteReader();
            while (r.Read()) list.Add(ReadHeroSlide(r));
            return list;
        }
    }

    public HeroSlideRow? GetHeroSlideBySlot(int slot)
    {
        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT slot, stored_filename, detected_mime, ext, size_bytes, updated_at FROM hero_slides WHERE slot = $slot";
            cmd.Parameters.AddWithValue("$slot", slot);
            using var r = cmd.ExecuteReader();
            if (!r.Read()) return null;
            return ReadHeroSlide(r);
        }
    }

    public HeroSlideRow UpsertHeroSlide(HeroSlideRow row)
    {
        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = @"
                INSERT INTO hero_slides (slot, stored_filename, detected_mime, ext, size_bytes, updated_at)
                VALUES ($slot, $file, $mime, $ext, $size, $now)
                ON CONFLICT(slot) DO UPDATE SET
                    stored_filename = excluded.stored_filename,
                    detected_mime = excluded.detected_mime,
                    ext = excluded.ext,
                    size_bytes = excluded.size_bytes,
                    updated_at = excluded.updated_at";
            cmd.Parameters.AddWithValue("$slot", row.Slot);
            cmd.Parameters.AddWithValue("$file", row.StoredFilename);
            cmd.Parameters.AddWithValue("$mime", row.DetectedMime);
            cmd.Parameters.AddWithValue("$ext", row.Ext);
            cmd.Parameters.AddWithValue("$size", row.SizeBytes);
            cmd.Parameters.AddWithValue("$now", row.UpdatedAt);
            cmd.ExecuteNonQuery();
        }
        return row;
    }

    public HeroSlideRow? DeleteHeroSlide(int slot)
    {
        var existing = GetHeroSlideBySlot(slot);
        if (existing is null) return null;
        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "DELETE FROM hero_slides WHERE slot = $slot";
            cmd.Parameters.AddWithValue("$slot", slot);
            cmd.ExecuteNonQuery();
        }
        return existing;
    }

    public List<TreatmentRow> ListTreatments()
    {
        lock (_lock)
        {
            var list = new List<TreatmentRow>();
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT id, sort_order, code_label, title, duration, description, created_at, updated_at FROM treatments ORDER BY sort_order ASC, created_at ASC";
            using var r = cmd.ExecuteReader();
            while (r.Read()) list.Add(ReadTreatment(r));
            return list;
        }
    }

    public TreatmentRow? GetTreatmentById(string id)
    {
        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT id, sort_order, code_label, title, duration, description, created_at, updated_at FROM treatments WHERE id = $id";
            cmd.Parameters.AddWithValue("$id", id);
            using var r = cmd.ExecuteReader();
            if (!r.Read()) return null;
            return ReadTreatment(r);
        }
    }

    public TreatmentRow CreateTreatment(int sortOrder, string codeLabel, string title, string duration, string description)
    {
        var id = Guid.NewGuid().ToString();
        var now = DateTime.UtcNow.ToString("o");
        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = @"
                INSERT INTO treatments (id, sort_order, code_label, title, duration, description, created_at, updated_at)
                VALUES ($id, $order, $code, $title, $dur, $desc, $now, $now)";
            cmd.Parameters.AddWithValue("$id", id);
            cmd.Parameters.AddWithValue("$order", sortOrder);
            cmd.Parameters.AddWithValue("$code", codeLabel);
            cmd.Parameters.AddWithValue("$title", title);
            cmd.Parameters.AddWithValue("$dur", duration);
            cmd.Parameters.AddWithValue("$desc", description);
            cmd.Parameters.AddWithValue("$now", now);
            cmd.ExecuteNonQuery();
        }
        return new TreatmentRow(id, sortOrder, codeLabel, title, duration, description, now, now);
    }

    public TreatmentRow? UpdateTreatment(string id, int sortOrder, string codeLabel, string title, string duration, string description)
    {
        var existing = GetTreatmentById(id);
        if (existing is null) return null;
        var now = DateTime.UtcNow.ToString("o");
        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = @"
                UPDATE treatments
                SET sort_order = $order, code_label = $code, title = $title, duration = $dur, description = $desc, updated_at = $now
                WHERE id = $id";
            cmd.Parameters.AddWithValue("$order", sortOrder);
            cmd.Parameters.AddWithValue("$code", codeLabel);
            cmd.Parameters.AddWithValue("$title", title);
            cmd.Parameters.AddWithValue("$dur", duration);
            cmd.Parameters.AddWithValue("$desc", description);
            cmd.Parameters.AddWithValue("$now", now);
            cmd.Parameters.AddWithValue("$id", id);
            cmd.ExecuteNonQuery();
        }
        return existing with { SortOrder = sortOrder, CodeLabel = codeLabel, Title = title, Duration = duration, Description = description, UpdatedAt = now };
    }

    public bool DeleteTreatment(string id)
    {
        var existing = GetTreatmentById(id);
        if (existing is null) return false;
        lock (_lock)
        {
            using var conn = OpenConnection(DoctorsDbPath);
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "DELETE FROM treatments WHERE id = $id";
            cmd.Parameters.AddWithValue("$id", id);
            cmd.ExecuteNonQuery();
        }
        return true;
    }

    private static AuthorizedUserRow ReadUser(SqliteDataReader r) => new(
        r.GetString(0), r.GetString(1), r.GetString(2), r.GetString(3),
        r.GetString(4), r.GetString(5), r.GetInt32(6), r.GetString(7), r.GetString(8)
    );

    private static TreatmentRow ReadTreatment(SqliteDataReader r) => new(
        r.GetString(0), r.GetInt32(1), r.GetString(2), r.GetString(3),
        r.GetString(4), r.GetString(5), r.GetString(6), r.GetString(7)
    );

    private static AttachmentRow ReadAttachment(SqliteDataReader r) => new(
        r.GetString(0), r.IsDBNull(1) ? null : r.GetString(1), r.GetString(2), r.GetString(3),
        r.GetString(4), r.GetString(5), r.GetInt64(6), r.GetString(7), r.GetString(8), r.GetString(9)
    );

    private static AppointmentRow ReadAppointment(SqliteDataReader r) => new(
        r.GetString(0), r.GetString(1), r.GetString(2), r.GetString(3), r.GetString(4),
        r.GetString(5), r.GetString(6), r.GetString(7), r.GetString(8), r.GetString(9),
        r.GetString(10), r.GetString(11), r.GetString(12), r.GetString(13)
    );

    private static HeroSlideRow ReadHeroSlide(SqliteDataReader r) => new(
        r.GetInt32(0), r.GetString(1), r.GetString(2), r.GetString(3), r.GetInt64(4), r.GetString(5)
    );
}
