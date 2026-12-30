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
                admin.AccessRole = "admin";
                admin.PasswordHash = "";
                admin.IsPrimaryAdmin = true;
                admin.CreatedAt = now;
                admin.UpdatedAt = now;
                docDb.Users.Add(admin);

                docDb.Treatments = BuildDefaultTreatments(now);
                docDb.Seo = BuildDefaultSeo(now);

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

    private static List<TreatmentData> BuildDefaultTreatments(string now)
    {
        List<TreatmentData> list = new List<TreatmentData>();
        TreatmentData t1 = new TreatmentData();
        t1.Id = "implant";
        t1.SortOrder = 1;
        t1.CodeLabel = "01.";
        t1.Title = "Dijital Kılavuzlu İmplantoloji";
        t1.Duration = "45–60 dk planlama";
        t1.Description = "3 boyutlu kemik yoğunluğu analizi ve kişiye özel cerrahi plaklar ile dikişsiz, yüksek hassasiyetli implant uygulamaları.";
        t1.CreatedAt = now;
        t1.UpdatedAt = now;
        list.Add(t1);

        TreatmentData t2 = new TreatmentData();
        t2.Id = "aesthetic";
        t2.SortOrder = 2;
        t2.CodeLabel = "02.";
        t2.Title = "Zigoma (zigomatik) implant";
        t2.Duration = "Cerrahi planlama";
        t2.Description = "Üst çene kemiğinde ileri derecede erime olduğu için standart diş implantlarının yapılamadığı durumlarda, desteği doğrudan elmacık (zigoma) kemiğinden alan uzun implant sistemidir.";
        t2.CreatedAt = now;
        t2.UpdatedAt = now;
        list.Add(t2);

        TreatmentData t3 = new TreatmentData();
        t3.Id = "orthodontics";
        t3.SortOrder = 3;
        t3.CodeLabel = "03.";
        t3.Title = "Şeffaf Plak & Ortodonti";
        t3.Duration = "Dijital simülasyon";
        t3.Description = "Ağız içi tarayıcı ile alınan ölçüler sayesinde tedavi sonu diş dizilimini ilk seansta görerek şeffaf plak tedavisi.";
        t3.CreatedAt = now;
        t3.UpdatedAt = now;
        list.Add(t3);

        TreatmentData t4 = new TreatmentData();
        t4.Id = "endodontics";
        t4.SortOrder = 4;
        t4.CodeLabel = "04.";
        t4.Title = "Mikroskobik Kanal & Koruyucu Tedavi";
        t4.Duration = "Tek seans protokol";
        t4.Description = "Kök ucu görüntüleme ve yüksek büyütmeli endodontik mikroskop ile ağrısız, diş dokusunu koruyan müdahaleler.";
        t4.CreatedAt = now;
        t4.UpdatedAt = now;
        list.Add(t4);

        return list;
    }

    public static string ResolveAccessRole(AuthorizedUserData user)
    {
        if (user == null) return "user";
        if (user.IsPrimaryAdmin) return "admin";
        return user.AccessRole == "user" ? "user" : "admin";
    }

    private static DoctorsDatabaseData LoadDoctors()
    {
        EnsureInitialized();
        DoctorsDatabaseData db = LoadJson<DoctorsDatabaseData>(DoctorsFile);
        if (db.Users == null) db.Users = new List<AuthorizedUserData>();
        if (db.HeroSlides == null) db.HeroSlides = new List<HeroSlideData>();
        bool changed = false;
        for (int i = 0; i < db.Users.Count; i++)
        {
            if (db.Users[i].IsPrimaryAdmin && db.Users[i].AccessRole != "admin")
            {
                db.Users[i].AccessRole = "admin";
                changed = true;
            }
            else if (string.IsNullOrEmpty(db.Users[i].AccessRole))
            {
                db.Users[i].AccessRole = "admin";
                changed = true;
            }
        }
        if (db.Treatments == null || db.Treatments.Count == 0)
        {
            db.Treatments = BuildDefaultTreatments(DateTime.UtcNow.ToString("o"));
            changed = true;
        }
        if (db.Seo == null || string.IsNullOrEmpty(db.Seo.MetaTitle))
        {
            db.Seo = BuildDefaultSeo(DateTime.UtcNow.ToString("o"));
            changed = true;
        }
        if (changed)
        {
            SaveJsonAtomic(DoctorsFile, db);
        }
        return db;
    }

    private static SeoSettingsData BuildDefaultSeo(string now)
    {
        SeoSettingsData seo = new SeoSettingsData();
        seo.MetaTitle = "Dr. Öğr. Üyesi Muzaffer ASLAN | Beşiktaş Diş & İmplant";
        seo.MetaDescription = "Beşiktaş İstanbul'da zigoma implant, dijital implantoloji ve çene cerrahisi. Online randevu alın, panoramik röntgen gönderip aynı gün ön değerlendirme alın.";
        seo.Keywords = "beşiktaş diş hekimi, zigoma implant istanbul, dijital implantoloji, çene cerrahisi, muzaffer aslan, gömülü diş tedavisi, çene botoksu";
        seo.SiteUrl = "https://drmuzafferaslan.com";
        seo.OgImageUrl = "";
        seo.GoogleVerificationCode = "";
        seo.AllowIndexing = true;
        seo.SchemaCity = "İstanbul";
        seo.SchemaDistrict = "Beşiktaş";
        seo.SchemaPostalCode = "34335";
        seo.UpdatedAt = now;
        return seo;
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

    public static AuthorizedUserData CreateAuthorizedUser(string email, string displayName, string roleTitle, string accessRole, string password)
    {
        string cleanEmail = (email ?? "").Trim().ToLowerInvariant();
        string normalizedRole = accessRole == "admin" ? "admin" : "user";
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
            user.AccessRole = normalizedRole;
            user.PasswordHash = ClinicSecurity.HashPassword(password);
            user.IsPrimaryAdmin = false;
            user.CreatedAt = now;
            user.UpdatedAt = now;

            db.Users.Add(user);
            SaveJsonAtomic(DoctorsFile, db);
            return user;
        }
    }

    public static AuthorizedUserData UpdateAuthorizedUserRole(string id, string accessRole)
    {
        string normalizedRole = accessRole == "admin" ? "admin" : "user";
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            for (int i = 0; i < db.Users.Count; i++)
            {
                if (db.Users[i].Id == id)
                {
                    if (db.Users[i].IsPrimaryAdmin)
                    {
                        return null;
                    }
                    db.Users[i].AccessRole = normalizedRole;
                    db.Users[i].UpdatedAt = DateTime.UtcNow.ToString("o");
                    SaveJsonAtomic(DoctorsFile, db);
                    return db.Users[i];
                }
            }
            return null;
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

    // ---------- Treatments ----------

    public static List<TreatmentData> ListTreatments()
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            List<TreatmentData> list = new List<TreatmentData>(db.Treatments);
            list.Sort(delegate (TreatmentData a, TreatmentData b)
            {
                int cmp = a.SortOrder.CompareTo(b.SortOrder);
                if (cmp != 0) return cmp;
                return string.Compare(a.CreatedAt, b.CreatedAt, StringComparison.Ordinal);
            });
            return list;
        }
    }

    public static TreatmentData CreateTreatment(int sortOrder, string codeLabel, string title, string duration, string description)
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            string now = DateTime.UtcNow.ToString("o");
            TreatmentData row = new TreatmentData();
            row.Id = Guid.NewGuid().ToString();
            row.SortOrder = sortOrder;
            row.CodeLabel = codeLabel;
            row.Title = title;
            row.Duration = duration ?? "";
            row.Description = description;
            row.CreatedAt = now;
            row.UpdatedAt = now;
            db.Treatments.Add(row);
            SaveJsonAtomic(DoctorsFile, db);
            return row;
        }
    }

    public static TreatmentData UpdateTreatment(string id, int sortOrder, string codeLabel, string title, string duration, string description)
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            for (int i = 0; i < db.Treatments.Count; i++)
            {
                if (db.Treatments[i].Id == id)
                {
                    db.Treatments[i].SortOrder = sortOrder;
                    db.Treatments[i].CodeLabel = codeLabel;
                    db.Treatments[i].Title = title;
                    db.Treatments[i].Duration = duration ?? "";
                    db.Treatments[i].Description = description;
                    db.Treatments[i].UpdatedAt = DateTime.UtcNow.ToString("o");
                    SaveJsonAtomic(DoctorsFile, db);
                    return db.Treatments[i];
                }
            }
            return null;
        }
    }

    public static bool DeleteTreatment(string id)
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            for (int i = 0; i < db.Treatments.Count; i++)
            {
                if (db.Treatments[i].Id == id)
                {
                    db.Treatments.RemoveAt(i);
                    SaveJsonAtomic(DoctorsFile, db);
                    return true;
                }
            }
            return false;
        }
    }

    // ---------- SEO Settings ----------

    public static SeoSettingsData GetSeoSettings()
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            if (db.Seo == null)
            {
                db.Seo = BuildDefaultSeo(DateTime.UtcNow.ToString("o"));
                SaveJsonAtomic(DoctorsFile, db);
            }
            return db.Seo;
        }
    }

    public static SeoSettingsData UpdateSeoSettings(SeoSettingsData input)
    {
        lock (StoreLock)
        {
            DoctorsDatabaseData db = LoadDoctors();
            input.UpdatedAt = DateTime.UtcNow.ToString("o");
            db.Seo = input;
            SaveJsonAtomic(DoctorsFile, db);
            return input;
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
