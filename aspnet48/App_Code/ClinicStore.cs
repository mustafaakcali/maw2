using System;
using System.Collections.Generic;
using System.Configuration;
using System.IO;
using System.Text;
using System.Web.Hosting;
using System.Web.Script.Serialization;

public static class ClinicStore
{
    private static readonly object StoreLock = new object();
    private static bool _initialized = false;

    public static string DataRoot
    {
        get
        {
            string mapped = HostingEnvironment.MapPath("~/data");
            return string.IsNullOrEmpty(mapped) ? Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "data") : mapped;
        }
    }

    public static string UploadsRoot
    {
        get { return Path.Combine(DataRoot, "uploads"); }
    }

    public static string HeroUploadsRoot
    {
        get { return Path.Combine(DataRoot, "hero"); }
    }

    private static string DoctorsFile
    {
        get { return Path.Combine(DataRoot, "doctors.json"); }
    }

    private static string AppointmentsFile
    {
        get { return Path.Combine(DataRoot, "appointments.json"); }
    }

    public static string PrimaryAdminEmail
    {
        get
        {
            string val = ConfigurationManager.AppSettings["CLINIC_ADMIN_EMAIL"];
            if (string.IsNullOrWhiteSpace(val)) val = "mustafa_akcali@yahoo.com";
            return val.Trim().ToLowerInvariant();
        }
    }

    public static string EnvAdminPassword
    {
        get
        {
            return (ConfigurationManager.AppSettings["CLINIC_ADMIN_PASSWORD"] ?? "").Trim();
        }
    }

    private static string DefaultWhatsApp
    {
        get
        {
            string raw = ConfigurationManager.AppSettings["VITE_CLINIC_WHATSAPP"] ?? "905424749797";
            string digits = ClinicSecurity.ExtractDigits(raw);
            return string.IsNullOrEmpty(digits) ? "905424749797" : digits;
        }
    }

    public static void EnsureInitialized()
    {
        lock (StoreLock)
        {
            if (_initialized && File.Exists(DoctorsFile) && File.Exists(AppointmentsFile))
            {
                return;
            }
            if (!Directory.Exists(DataRoot)) Directory.CreateDirectory(DataRoot);
            if (!Directory.Exists(UploadsRoot)) Directory.CreateDirectory(UploadsRoot);
            if (!Directory.Exists(HeroUploadsRoot)) Directory.CreateDirectory(HeroUploadsRoot);

            if (!File.Exists(DoctorsFile))
            {
                string now = DateTime.UtcNow.ToString("o");
                DoctorsDatabaseData docDb = new DoctorsDatabaseData();
                docDb.Profile = new DoctorProfileData();
                docDb.Profile.FullName = "Dr. Öğr. Üyesi Muzaffer ASLAN";
                docDb.Profile.RoleTitle = "Ağız ve Maksillofasiyal Cerrahi & Implantoloji Uzmanı";
                docDb.Profile.Bio = "30 yılı aşkın cerrahi tecrübesiyle ileri kemik greftleme, tam çene implant rehabilitasyonu, zigoma implant ve 3D dijital cerrahi planlama alanlarında çalışmaktadır.";
                docDb.Profile.Credentials = "DDS, PhD · İngilizce ve Almanca konsültasyon";
                docDb.Profile.ExperienceYears = "30+ Yıl";
                docDb.Profile.WhatsappNumber = DefaultWhatsApp;
                docDb.Profile.ClinicAddress = "Akat Mah. Meydan Cad. Mermerler Sitesi 16B Kat 3 Daire 7 Beşiktaş İstanbul";
                docDb.Profile.ClinicHours = "Pazartesi – Cuma · 10:00 – 18:00\nCumartesi · 10:00 – 14:00";
                docDb.Profile.ClinicPhone = "+90 532 448 41 50";
                docDb.Profile.UpdatedAt = now;

                AuthorizedUserData admin = new AuthorizedUserData();
                admin.Id = Guid.NewGuid().ToString();
                admin.Email = PrimaryAdminEmail;
                admin.DisplayName = "Dr. Öğr. Üyesi Muzaffer ASLAN";
                admin.RoleTitle = "Ana Klinik Yöneticisi";
                admin.PasswordHash = "";
                admin.IsPrimaryAdmin = true;
                admin.CreatedAt = now;
                admin.UpdatedAt = now;
                docDb.Users.Add(admin);

                SaveJsonAtomic(DoctorsFile, docDb);
            }

            if (!File.Exists(AppointmentsFile))
            {
                AppointmentsDatabaseData apptDb = new AppointmentsDatabaseData();
                SaveJsonAtomic(AppointmentsFile, apptDb);
            }

            _initialized = true;
        }
    }

    private static T LoadJson<T>(string path) where T : new()
    {
        if (!File.Exists(path))
        {
            return new T();
        }
        string raw = File.ReadAllText(path, Encoding.UTF8);
        if (string.IsNullOrWhiteSpace(raw))
        {
            return new T();
        }
        JavaScriptSerializer s = ClinicSecurity.CreateSerializer();
        T parsed = s.Deserialize<T>(raw);
        return parsed == null ? new T() : parsed;
    }

    private static void SaveJsonAtomic(string path, object data)
    {
        JavaScriptSerializer s = ClinicSecurity.CreateSerializer();
        string json = s.Serialize(data);
        string tmp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        File.WriteAllText(tmp, json, Encoding.UTF8);
        if (File.Exists(path))
        {
            File.Copy(tmp, path, true);
            File.Delete(tmp);
        }
        else
        {
            File.Move(tmp, path);
        }
    }

    private static DoctorsDatabaseData LoadDoctors()
    {
        EnsureInitialized();
        DoctorsDatabaseData db = LoadJson<DoctorsDatabaseData>(DoctorsFile);
        if (db.Users == null) db.Users = new List<AuthorizedUserData>();
        if (db.HeroSlides == null) db.HeroSlides = new List<HeroSlideData>();
        return db;
    }

    private static AppointmentsDatabaseData LoadAppointments()
    {
        EnsureInitialized();
        AppointmentsDatabaseData db = LoadJson<AppointmentsDatabaseData>(AppointmentsFile);
        if (db.Appointments == null) db.Appointments = new List<AppointmentData>();
        if (db.Attachments == null) db.Attachments = new List<AttachmentData>();
        return db;
    }

    // ---------- Doctor Profile ----------

    public static DoctorProfileData GetDoctorProfile()
    {
        lock (StoreLock)
        {
            return LoadDoctors().Profile;
        }
    }

    public static DoctorProfileData UpdateDoctorProfile(DoctorProfileData input)
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            input.UpdatedAt = DateTime.UtcNow.ToString("o");
            db.Profile = input;
            SaveJsonAtomic(DoctorsFile, db);
            return input;
        }
    }

    // ---------- Authorized Users ----------

    public static AuthorizedUserData GetAuthorizedUserByEmail(string email)
    {
        string target = (email ?? "").Trim().ToLowerInvariant();
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            for (int i = 0; i < db.Users.Count; i++)
            {
                if (string.Equals(db.Users[i].Email, target, StringComparison.OrdinalIgnoreCase))
                {
                    return db.Users[i];
                }
            }
            return null;
        }
    }

    public static AuthorizedUserData GetAuthorizedUserById(string id)
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            for (int i = 0; i < db.Users.Count; i++)
            {
                if (db.Users[i].Id == id)
                {
                    return db.Users[i];
                }
            }
            return null;
        }
    }

    public static List<AuthorizedUserData> ListAuthorizedUsers()
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            List<AuthorizedUserData> list = new List<AuthorizedUserData>(db.Users);
            list.Sort(delegate (AuthorizedUserData a, AuthorizedUserData b)
            {
                if (a.IsPrimaryAdmin != b.IsPrimaryAdmin)
                {
                    return a.IsPrimaryAdmin ? -1 : 1;
                }
                return string.Compare(a.CreatedAt, b.CreatedAt, StringComparison.Ordinal);
            });
            return list;
        }
    }

    public static bool NeedsPrimaryBootstrap()
    {
        if (!string.IsNullOrEmpty(EnvAdminPassword))
        {
            return false;
        }
        AuthorizedUserData primary = GetAuthorizedUserByEmail(PrimaryAdminEmail);
        return primary != null && string.IsNullOrEmpty(primary.PasswordHash);
    }

    public static AuthorizedUserData BootstrapPrimaryPassword(string password)
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            AuthorizedUserData primary = null;
            for (int i = 0; i < db.Users.Count; i++)
            {
                if (string.Equals(db.Users[i].Email, PrimaryAdminEmail, StringComparison.OrdinalIgnoreCase))
                {
                    primary = db.Users[i];
                    break;
                }
            }
            if (primary == null) throw new InvalidOperationException("Primary admin record missing.");
            if (!string.IsNullOrEmpty(primary.PasswordHash)) throw new InvalidOperationException("Primary admin password already configured.");

            primary.PasswordHash = ClinicSecurity.HashPassword(password);
            primary.UpdatedAt = DateTime.UtcNow.ToString("o");
            SaveJsonAtomic(DoctorsFile, db);
            return primary;
        }
    }

    public static AuthorizedUserData CreateAuthorizedUser(string email, string displayName, string roleTitle, string password)
    {
        string cleanEmail = (email ?? "").Trim().ToLowerInvariant();
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            for (int i = 0; i < db.Users.Count; i++)
            {
                if (string.Equals(db.Users[i].Email, cleanEmail, StringComparison.OrdinalIgnoreCase))
                {
                    throw new InvalidOperationException("User with this email already exists.");
                }
            }

            string now = DateTime.UtcNow.ToString("o");
            AuthorizedUserData user = new AuthorizedUserData();
            user.Id = Guid.NewGuid().ToString();
            user.Email = cleanEmail;
            user.DisplayName = displayName;
            user.RoleTitle = roleTitle;
            user.PasswordHash = ClinicSecurity.HashPassword(password);
            user.IsPrimaryAdmin = false;
            user.CreatedAt = now;
            user.UpdatedAt = now;

            db.Users.Add(user);
            SaveJsonAtomic(DoctorsFile, db);
            return user;
        }
    }

    public static bool DeleteAuthorizedUser(string id)
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            for (int i = 0; i < db.Users.Count; i++)
            {
                if (db.Users[i].Id == id)
                {
                    if (db.Users[i].IsPrimaryAdmin)
                    {
                        return false;
                    }
                    db.Users.RemoveAt(i);
                    SaveJsonAtomic(DoctorsFile, db);
                    return true;
                }
            }
            return false;
        }
    }

    // ---------- Hero Slides ----------

    public static List<HeroSlideData> ListHeroSlides()
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            List<HeroSlideData> list = new List<HeroSlideData>(db.HeroSlides);
            list.Sort(delegate (HeroSlideData a, HeroSlideData b) { return a.Slot.CompareTo(b.Slot); });
            return list;
        }
    }

    public static HeroSlideData GetHeroSlideBySlot(int slot)
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            for (int i = 0; i < db.HeroSlides.Count; i++)
            {
                if (db.HeroSlides[i].Slot == slot) return db.HeroSlides[i];
            }
            return null;
        }
    }

    public static HeroSlideData UpsertHeroSlide(HeroSlideData row)
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            bool found = false;
            for (int i = 0; i < db.HeroSlides.Count; i++)
            {
                if (db.HeroSlides[i].Slot == row.Slot)
                {
                    db.HeroSlides[i] = row;
                    found = true;
                    break;
                }
            }
            if (!found) db.HeroSlides.Add(row);
            SaveJsonAtomic(DoctorsFile, db);
            return row;
        }
    }

    public static HeroSlideData DeleteHeroSlide(int slot)
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            for (int i = 0; i < db.HeroSlides.Count; i++)
            {
                if (db.HeroSlides[i].Slot == slot)
                {
                    HeroSlideData removed = db.HeroSlides[i];
                    db.HeroSlides.RemoveAt(i);
                    SaveJsonAtomic(DoctorsFile, db);
                    return removed;
                }
            }
            return null;
        }
    }

    // ---------- Attachments ----------

    public static void SaveAttachment(AttachmentData row)
    {
        lock (StoreLock)
        {
            AppointmentsDatabaseData db = LoadAppointments();
            db.Attachments.Add(row);
            SaveJsonAtomic(AppointmentsFile, db);
        }
    }

    public static AttachmentData GetAttachmentById(string id)
    {
        lock (StoreLock)
        {
            AppointmentsDatabaseData db = LoadAppointments();
            for (int i = 0; i < db.Attachments.Count; i++)
            {
                if (db.Attachments[i].Id == id) return db.Attachments[i];
            }
            return null;
        }
    }

    public static List<AttachmentData> ListAttachmentsForAppointment(string appointmentId)
    {
        lock (StoreLock)
        {
            AppointmentsDatabaseData db = LoadAppointments();
            List<AttachmentData> list = new List<AttachmentData>();
            for (int i = 0; i < db.Attachments.Count; i++)
            {
                if (db.Attachments[i].AppointmentId == appointmentId) list.Add(db.Attachments[i]);
            }
            list.Sort(delegate (AttachmentData a, AttachmentData b)
            {
                return string.Compare(a.CreatedAt, b.CreatedAt, StringComparison.Ordinal);
            });
            return list;
        }
    }

    public static AttachmentData DeleteAttachment(string id)
    {
        lock (StoreLock)
        {
            AppointmentsDatabaseData db = LoadAppointments();
            for (int i = 0; i < db.Attachments.Count; i++)
            {
                if (db.Attachments[i].Id == id)
                {
                    AttachmentData removed = db.Attachments[i];
                    db.Attachments.RemoveAt(i);
                    SaveJsonAtomic(AppointmentsFile, db);
                    return removed;
                }
            }
            return null;
        }
    }

    // ---------- Appointments ----------

    public static AppointmentData CreateAppointment(AppointmentData appt, List<string> attachmentIds)
    {
        lock (StoreLock)
        {
            AppointmentsDatabaseData db = LoadAppointments();
            string now = DateTime.UtcNow.ToString("o");
            appt.Status = "pending";
            appt.ClinicNote = "";
            appt.CreatedAt = now;
            appt.UpdatedAt = now;
            db.Appointments.Add(appt);

            if (attachmentIds != null)
            {
                for (int i = 0; i < attachmentIds.Count; i++)
                {
                    string attId = attachmentIds[i];
                    for (int j = 0; j < db.Attachments.Count; j++)
                    {
                        if (db.Attachments[j].Id == attId && string.IsNullOrEmpty(db.Attachments[j].AppointmentId))
                        {
                            db.Attachments[j].AppointmentId = appt.Id;
                            break;
                        }
                    }
                }
            }

            SaveJsonAtomic(AppointmentsFile, db);
            return appt;
        }
    }

    public static AppointmentData GetAppointmentById(string id)
    {
        lock (StoreLock)
        {
            AppointmentsDatabaseData db = LoadAppointments();
            for (int i = 0; i < db.Appointments.Count; i++)
            {
                if (db.Appointments[i].Id == id) return db.Appointments[i];
            }
            return null;
        }
    }

    public static AppointmentData GetAppointmentByTracking(string trackingCode)
    {
        string code = (trackingCode ?? "").Trim().ToUpperInvariant();
        lock (StoreLock)
        {
            AppointmentsDatabaseData db = LoadAppointments();
            for (int i = 0; i < db.Appointments.Count; i++)
            {
                if (db.Appointments[i].TrackingCode == code) return db.Appointments[i];
            }
            return null;
        }
    }

    public static List<AppointmentData> ListAllAppointments(int limitCount)
    {
        lock (StoreLock)
        {
            AppointmentsDatabaseData db = LoadAppointments();
            List<AppointmentData> list = new List<AppointmentData>(db.Appointments);
            list.Sort(delegate (AppointmentData a, AppointmentData b)
            {
                int cmp = string.Compare(b.PreferredDate, a.PreferredDate, StringComparison.Ordinal);
                if (cmp != 0) return cmp;
                return string.Compare(b.PreferredTime, a.PreferredTime, StringComparison.Ordinal);
            });
            if (list.Count > limitCount)
            {
                return list.GetRange(0, limitCount);
            }
            return list;
        }
    }

    public static AppointmentData UpdateAppointmentByDoctor(string id, string status, string clinicNote, string preferredDate, string preferredTime)
    {
        lock (StoreLock)
        {
            AppointmentsDatabaseData db = LoadAppointments();
            for (int i = 0; i < db.Appointments.Count; i++)
            {
                AppointmentData row = db.Appointments[i];
                if (row.Id == id)
                {
                    row.Status = status;
                    row.ClinicNote = clinicNote ?? "";
                    if (!string.IsNullOrEmpty(preferredDate)) row.PreferredDate = preferredDate;
                    if (!string.IsNullOrEmpty(preferredTime)) row.PreferredTime = preferredTime;
                    row.UpdatedAt = DateTime.UtcNow.ToString("o");
                    SaveJsonAtomic(AppointmentsFile, db);
                    return row;
                }
            }
            return null;
        }
    }

    public static AppointmentData CancelAppointmentByPatient(string id)
    {
        lock (StoreLock)
        {
            AppointmentsDatabaseData db = LoadAppointments();
            for (int i = 0; i < db.Appointments.Count; i++)
            {
                AppointmentData row = db.Appointments[i];
                if (row.Id == id)
                {
                    if (row.Status != "pending") return null;
                    row.Status = "cancelled";
                    row.UpdatedAt = DateTime.UtcNow.ToString("o");
                    SaveJsonAtomic(AppointmentsFile, db);
                    return row;
                }
            }
            return null;
        }
    }

    public static List<AttachmentData> DeleteAppointmentAndAttachments(string id)
    {
        lock (StoreLock)
        {
            AppointmentsDatabaseData db = LoadAppointments();
            List<AttachmentData> removed = new List<AttachmentData>();
            for (int i = db.Attachments.Count - 1; i >= 0; i--)
            {
                if (db.Attachments[i].AppointmentId == id)
                {
                    removed.Add(db.Attachments[i]);
                    db.Attachments.RemoveAt(i);
                }
            }
            for (int i = db.Appointments.Count - 1; i >= 0; i--)
            {
                if (db.Appointments[i].Id == id)
                {
                    db.Appointments.RemoveAt(i);
                }
            }
            SaveJsonAtomic(AppointmentsFile, db);
            return removed;
        }
    }
}
