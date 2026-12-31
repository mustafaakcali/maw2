<%@ WebHandler Language="C#" Class="ClinicApiHandler" %>

using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Web;
using System.Web.Script.Serialization;

public class ClinicApiHandler : IHttpHandler
{
    public bool IsReusable
    {
        get { return false; }
    }

    public void ProcessRequest(HttpContext ctx)
    {
        HttpRequest req = ctx.Request;
        HttpResponse res = ctx.Response;
        res.TrySkipIisCustomErrors = true;

        string method = (req.HttpMethod ?? "GET").ToUpperInvariant();
        if (method == "OPTIONS")
        {
            res.StatusCode = 204;
            return;
        }

        string clientIp = req.UserHostAddress ?? "unknown";
        if (!ClinicSecurity.CheckRateLimit("api", clientIp, 240, 15L * 60L * 1000L))
        {
            WriteError(res, 429, "Too many requests. Please try again shortly.");
            return;
        }

        string route = req.QueryString["route"];
        if (route == null) route = "";
        route = route.Trim('/');
        string[] segs = route.Length == 0 ? new string[0] : route.Split('/');

        try
        {
            // GET /api/health (always responds with diagnostic JSON even if /data needs permissions)
            if (method == "GET" && route == "health")
            {
                Dictionary<string, object> health = new Dictionary<string, object>();
                try
                {
                    ClinicStore.EnsureInitialized();
                    health["status"] = "ok";
                    health["storage"] = "data-json";
                    WriteJson(res, 200, health);
                }
                catch (Exception ex)
                {
                    health["status"] = "error";
                    health["errorType"] = ex.GetType().Name;
                    health["hint"] = "data/ klasorune yazma izni (Modify/Write) verilmis oldugundan emin olun.";
                    WriteJson(res, 500, health);
                }
                return;
            }

            ClinicStore.EnsureInitialized();

            // GET /api/hero-slides
            if (method == "GET" && route == "hero-slides")
            {
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["slides"] = SerializeHeroSlides();
                WriteJson(res, 200, body);
                return;
            }

            // GET /api/hero-slides/{slot}
            if (method == "GET" && segs.Length == 2 && segs[0] == "hero-slides")
            {
                int slot;
                if (!int.TryParse(segs[1], out slot) || slot < 1 || slot > 4)
                {
                    WriteError(res, 400, "Slide slot must be between 1 and 4.");
                    return;
                }
                HeroSlideData row = ClinicStore.GetHeroSlideBySlot(slot);
                if (row == null)
                {
                    WriteError(res, 404, "Custom slide not found.");
                    return;
                }
                string binPath = ClinicSecurity.SafeResolvePath(ClinicStore.HeroUploadsRoot, row.StoredFilename);
                if (!File.Exists(binPath))
                {
                    WriteError(res, 404, "Stored slide file missing.");
                    return;
                }
                res.ContentType = row.DetectedMime;
                res.Headers["X-Content-Type-Options"] = "nosniff";
                res.Headers["Cache-Control"] = "public, max-age=300";
                res.TransmitFile(binPath);
                return;
            }

            // GET /api/clinic/public
            if (method == "GET" && route == "clinic/public")
            {
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["profile"] = SerializeProfile(ClinicStore.GetDoctorProfile());
                body["treatments"] = SerializeTreatments(ClinicStore.ListTreatments());
                body["seo"] = SerializeSeo(ClinicStore.GetSeoSettings());
                WriteJson(res, 200, body);
                return;
            }

            // GET /api/seo
            if (method == "GET" && route == "seo")
            {
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["seo"] = SerializeSeo(ClinicStore.GetSeoSettings());
                WriteJson(res, 200, body);
                return;
            }

            // GET /robots.txt (rewritten to /api/robots)
            if (method == "GET" && route == "robots")
            {
                SeoSettingsData seo = ClinicStore.GetSeoSettings();
                string siteUrl = NormalizeSiteUrl(seo.SiteUrl);
                string txt = seo.AllowIndexing
                    ? "User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: " + siteUrl + "/sitemap.xml\n"
                    : "User-agent: *\nDisallow: /\n";
                res.Clear();
                res.StatusCode = 200;
                res.ContentType = "text/plain";
                res.ContentEncoding = Encoding.UTF8;
                res.Charset = "utf-8";
                res.Headers["Cache-Control"] = "public, max-age=300";
                res.Write(txt);
                return;
            }

            // GET /sitemap.xml (rewritten to /api/sitemap)
            if (method == "GET" && route == "sitemap")
            {
                SeoSettingsData seo = ClinicStore.GetSeoSettings();
                string siteUrl = NormalizeSiteUrl(seo.SiteUrl);
                string lastmod = DateTime.UtcNow.ToString("yyyy-MM-dd");
                if (!string.IsNullOrEmpty(seo.UpdatedAt) && seo.UpdatedAt.Length >= 10)
                {
                    lastmod = seo.UpdatedAt.Substring(0, 10);
                }
                string xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n"
                    + "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n"
                    + "  <url>\n"
                    + "    <loc>" + EscapeXml(siteUrl) + "/</loc>\n"
                    + "    <lastmod>" + EscapeXml(lastmod) + "</lastmod>\n"
                    + "    <changefreq>weekly</changefreq>\n"
                    + "    <priority>1.0</priority>\n"
                    + "  </url>\n"
                    + "</urlset>";
                res.Clear();
                res.StatusCode = 200;
                res.ContentType = "application/xml";
                res.ContentEncoding = Encoding.UTF8;
                res.Charset = "utf-8";
                res.Headers["Cache-Control"] = "public, max-age=300";
                res.Write(xml);
                return;
            }

            // GET /api/treatments
            if (method == "GET" && route == "treatments")
            {
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["treatments"] = SerializeTreatments(ClinicStore.ListTreatments());
                WriteJson(res, 200, body);
                return;
            }

            // GET /api/auth/status
            if (method == "GET" && route == "auth/status")
            {
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["needsBootstrap"] = ClinicStore.NeedsPrimaryBootstrap();
                body["primaryEmail"] = ClinicStore.PrimaryAdminEmail;
                WriteJson(res, 200, body);
                return;
            }

            // POST /api/auth/bootstrap
            if (method == "POST" && route == "auth/bootstrap")
            {
                if (!ClinicSecurity.CheckRateLimit("auth", clientIp, 25, 15L * 60L * 1000L))
                {
                    WriteError(res, 429, "Too many login attempts. Please try again shortly.");
                    return;
                }
                if (!ClinicStore.NeedsPrimaryBootstrap())
                {
                    WriteError(res, 409, "Primary clinic password has already been configured.");
                    return;
                }
                Dictionary<string, object> input = ReadJsonBody(req);
                string password = ClinicSecurity.GetDictString(input, "password");
                if (password.Length < 8 || password.Length > 128)
                {
                    WriteError(res, 400, "Password must be between 8 and 128 characters.");
                    return;
                }
                AuthorizedUserData user = ClinicStore.BootstrapPrimaryPassword(password);
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["token"] = ClinicSecurity.IssueDoctorSession(user);
                body["user"] = SerializeUser(user);
                WriteJson(res, 201, body);
                return;
            }

            // POST /api/auth/login
            if (method == "POST" && route == "auth/login")
            {
                if (!ClinicSecurity.CheckRateLimit("auth", clientIp, 25, 15L * 60L * 1000L))
                {
                    WriteError(res, 429, "Too many login attempts. Please try again shortly.");
                    return;
                }
                Dictionary<string, object> input = ReadJsonBody(req);
                string email = ClinicSecurity.GetDictString(input, "email").Trim().ToLowerInvariant();
                string password = ClinicSecurity.GetDictString(input, "password");
                if (!ClinicSecurity.IsValidEmail(email) || string.IsNullOrEmpty(password) || password.Length > 128)
                {
                    WriteError(res, 400, "Valid email and password are required.");
                    return;
                }
                AuthorizedUserData user = ClinicStore.GetAuthorizedUserByEmail(email);
                if (user == null)
                {
                    WriteError(res, 401, "Invalid credentials or unauthorized account.");
                    return;
                }
                bool valid = false;
                if (user.IsPrimaryAdmin && !string.IsNullOrEmpty(ClinicStore.EnvAdminPassword))
                {
                    valid = ClinicSecurity.SafeEquals(password, ClinicStore.EnvAdminPassword);
                }
                else if (!string.IsNullOrEmpty(user.PasswordHash))
                {
                    valid = ClinicSecurity.VerifyPassword(password, user.PasswordHash);
                }
                if (!valid)
                {
                    WriteError(res, 401, "Invalid credentials or unauthorized account.");
                    return;
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["token"] = ClinicSecurity.IssueDoctorSession(user);
                body["user"] = SerializeUser(user);
                WriteJson(res, 200, body);
                return;
            }

            // GET /api/auth/me
            if (method == "GET" && route == "auth/me")
            {
                AuthorizedUserData doctor = AuthenticateDoctor(req);
                if (doctor == null)
                {
                    WriteUnauthorized(req, res);
                    return;
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["user"] = SerializeUser(doctor);
                WriteJson(res, 200, body);
                return;
            }

            // POST /api/uploads (multipart)
            if (method == "POST" && route == "uploads")
            {
                if (!ClinicSecurity.CheckRateLimit("upload", clientIp, 25, 15L * 60L * 1000L))
                {
                    WriteError(res, 429, "Upload rate limit exceeded. Please wait before uploading more files.");
                    return;
                }
                string category = req.Form["category"];
                List<KeyValuePair<string, byte[]>> files = new List<KeyValuePair<string, byte[]>>();
                int count = Math.Min(req.Files.Count, 3);
                for (int i = 0; i < count; i++)
                {
                    HttpPostedFile posted = req.Files[i];
                    if (posted == null || posted.ContentLength <= 0) continue;
                    if (posted.ContentLength > 10 * 1024 * 1024)
                    {
                        WriteError(res, 400, "File size exceeds 10 MB limit.");
                        return;
                    }
                    byte[] buf = ReadStreamBytes(posted.InputStream);
                    files.Add(new KeyValuePair<string, byte[]>(posted.FileName, buf));
                }
                PersistValidatedUploads(files, category, res);
                return;
            }

            // POST /api/uploads-json (Base64 fallback)
            if (method == "POST" && route == "uploads-json")
            {
                if (!ClinicSecurity.CheckRateLimit("upload", clientIp, 25, 15L * 60L * 1000L))
                {
                    WriteError(res, 429, "Upload rate limit exceeded. Please wait before uploading more files.");
                    return;
                }
                Dictionary<string, object> input = ReadJsonBody(req);
                string category = ClinicSecurity.GetDictString(input, "category");
                List<KeyValuePair<string, byte[]>> files = new List<KeyValuePair<string, byte[]>>();
                object rawFilesObj;
                if (input != null && input.TryGetValue("files", out rawFilesObj))
                {
                    List<object> rawList = AsObjectList(rawFilesObj);
                    int count = Math.Min(rawList.Count, 3);
                    for (int i = 0; i < count; i++)
                    {
                        Dictionary<string, object> item = rawList[i] as Dictionary<string, object>;
                        if (item == null) continue;
                        string name = ClinicSecurity.GetDictString(item, "name");
                        string b64 = ClinicSecurity.GetDictString(item, "dataBase64");
                        if (string.IsNullOrEmpty(b64)) continue;
                        try
                        {
                            byte[] buf = Convert.FromBase64String(b64);
                            files.Add(new KeyValuePair<string, byte[]>(string.IsNullOrEmpty(name) ? "dental-scan" : name, buf));
                        }
                        catch
                        {
                            WriteError(res, 400, "Invalid Base64 upload data.");
                            return;
                        }
                    }
                }
                PersistValidatedUploads(files, category, res);
                return;
            }

            // GET /api/uploads/{id}
            if (method == "GET" && segs.Length == 2 && segs[0] == "uploads")
            {
                string id = segs[1];
                if (!ClinicSecurity.IsValidUploadId(id))
                {
                    WriteError(res, 400, "Invalid diagnostic file identifier.");
                    return;
                }
                AttachmentData att = ClinicStore.GetAttachmentById(id);
                if (att == null)
                {
                    WriteError(res, 404, "Diagnostic file not found.");
                    return;
                }
                AuthorizedUserData doctor = AuthenticateDoctor(req);
                string clientToken = (req.Headers["X-Upload-Token"] ?? "").Trim();
                bool isPatient = !string.IsNullOrEmpty(clientToken) &&
                    (ClinicSecurity.SafeEquals(ClinicSecurity.Sha256Hex(clientToken), att.UploadTokenHash) ||
                     ClinicSecurity.VerifyScanViewToken(clientToken, id));
                if (doctor == null && !isPatient)
                {
                    WriteError(res, 403, "Access denied to this patient record.");
                    return;
                }
                string binPath = ClinicSecurity.SafeResolvePath(ClinicStore.UploadsRoot, att.StoredFilename);
                if (!File.Exists(binPath))
                {
                    WriteError(res, 404, "Stored file payload missing.");
                    return;
                }
                res.ContentType = att.DetectedMime;
                res.Headers["X-Content-Type-Options"] = "nosniff";
                res.Headers["Cache-Control"] = "private, no-store";
                res.Headers["Content-Security-Policy"] = "sandbox; default-src 'none'";
                string disp = att.DetectedMime == "application/pdf"
                    ? "attachment; filename=\"scan-" + id + ".pdf\""
                    : "inline; filename=\"scan-" + id + att.Ext + "\"";
                res.Headers["Content-Disposition"] = disp;
                res.TransmitFile(binPath);
                return;
            }

            // DELETE /api/uploads/{id}
            if (method == "DELETE" && segs.Length == 2 && segs[0] == "uploads")
            {
                string id = segs[1];
                if (!ClinicSecurity.IsValidUploadId(id))
                {
                    WriteError(res, 400, "Invalid diagnostic file identifier.");
                    return;
                }
                AttachmentData att = ClinicStore.GetAttachmentById(id);
                if (att == null)
                {
                    WriteError(res, 404, "Diagnostic file not found.");
                    return;
                }
                AuthorizedUserData doctor = AuthenticateDoctor(req);
                string clientToken = (req.Headers["X-Upload-Token"] ?? "").Trim();
                bool isUploader = !string.IsNullOrEmpty(clientToken) &&
                    string.IsNullOrEmpty(att.AppointmentId) &&
                    ClinicSecurity.SafeEquals(ClinicSecurity.Sha256Hex(clientToken), att.UploadTokenHash);
                if (doctor == null && !isUploader)
                {
                    WriteError(res, 403, "Access denied.");
                    return;
                }
                string binPath = ClinicSecurity.SafeResolvePath(ClinicStore.UploadsRoot, att.StoredFilename);
                if (File.Exists(binPath)) File.Delete(binPath);
                ClinicStore.DeleteAttachment(id);
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["deleted"] = true;
                WriteJson(res, 200, body);
                return;
            }

            // POST /api/appointments
            if (method == "POST" && route == "appointments")
            {
                Dictionary<string, object> input = ReadJsonBody(req);
                string patientName = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "patientName"), 80);
                string patientEmail = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "patientEmail"), 120).ToLowerInvariant();
                string patientPhone = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "patientPhone"), 25);
                string preferredDate = ClinicSecurity.GetDictString(input, "preferredDate").Trim();
                string preferredTime = ClinicSecurity.GetDictString(input, "preferredTime").Trim();
                string notes = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "notes"), 1000);

                string rawLang = ClinicSecurity.GetDictString(input, "preferredLanguage");
                string preferredLanguage = (rawLang == "tr" || rawLang == "en" || rawLang == "de" || rawLang == "ar") ? rawLang : "tr";

                string rawTreat = ClinicSecurity.GetDictString(input, "treatmentType");
                string treatmentType = (rawTreat == "implant" || rawTreat == "aesthetic" || rawTreat == "orthodontics" ||
                    rawTreat == "endodontics" || rawTreat == "checkup" || rawTreat == "emergency") ? rawTreat : "checkup";

                if (patientName.Length < 2 ||
                    !ClinicSecurity.IsValidEmail(patientEmail) ||
                    (patientPhone.Length > 0 && !ClinicSecurity.IsValidPhone(patientPhone)) ||
                    !ClinicSecurity.IsValidDate(preferredDate) ||
                    !ClinicSecurity.IsValidTime(preferredTime))
                {
                    WriteError(res, 400, "Valid patient details, date, and time are required.");
                    return;
                }

                List<string> verifiedAttIds = new List<string>();
                object rawAttObj;
                if (input != null && input.TryGetValue("attachments", out rawAttObj))
                {
                    List<object> attList = AsObjectList(rawAttObj);
                    int count = Math.Min(attList.Count, 3);
                    for (int i = 0; i < count; i++)
                    {
                        Dictionary<string, object> item = attList[i] as Dictionary<string, object>;
                        if (item == null) continue;
                        string attId = ClinicSecurity.GetDictString(item, "id");
                        string uploadToken = ClinicSecurity.GetDictString(item, "uploadToken");
                        if (!ClinicSecurity.IsValidUploadId(attId) || string.IsNullOrEmpty(uploadToken))
                        {
                            WriteError(res, 400, "Invalid diagnostic attachment verification token.");
                            return;
                        }
                        AttachmentData existingAtt = ClinicStore.GetAttachmentById(attId);
                        if (existingAtt == null ||
                            !string.IsNullOrEmpty(existingAtt.AppointmentId) ||
                            !ClinicSecurity.SafeEquals(ClinicSecurity.Sha256Hex(uploadToken), existingAtt.UploadTokenHash))
                        {
                            WriteError(res, 403, "Diagnostic attachment ownership could not be verified.");
                            return;
                        }
                        verifiedAttIds.Add(attId);
                    }
                }

                AppointmentData appt = new AppointmentData();
                appt.Id = Guid.NewGuid().ToString();
                string code = ClinicSecurity.GenerateTrackingCode();
                while (ClinicStore.GetAppointmentByTracking(code) != null)
                {
                    code = ClinicSecurity.GenerateTrackingCode();
                }
                appt.TrackingCode = code;
                appt.PatientName = patientName;
                appt.PatientEmail = patientEmail;
                appt.PatientPhone = patientPhone;
                appt.PreferredLanguage = preferredLanguage;
                appt.TreatmentType = treatmentType;
                appt.PreferredDate = preferredDate;
                appt.PreferredTime = preferredTime;
                appt.Notes = notes;

                AppointmentData created = ClinicStore.CreateAppointment(appt, verifiedAttIds);
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["appointment"] = SerializeAppointment(created, ClinicStore.ListAttachmentsForAppointment(created.Id));
                WriteJson(res, 201, body);
                return;
            }

            // POST /api/appointments/lookup
            if (method == "POST" && route == "appointments/lookup")
            {
                if (!ClinicSecurity.CheckRateLimit("auth", clientIp, 25, 15L * 60L * 1000L))
                {
                    WriteError(res, 429, "Too many requests. Please try again shortly.");
                    return;
                }
                Dictionary<string, object> input = ReadJsonBody(req);
                string trackingCode = ClinicSecurity.GetDictString(input, "trackingCode").Trim().ToUpperInvariant();
                string contact = ClinicSecurity.GetDictString(input, "contact").Trim();
                if (!ClinicSecurity.IsValidTrackingCode(trackingCode) || contact.Length < 4)
                {
                    WriteError(res, 400, "Valid tracking code and email/phone contact are required.");
                    return;
                }
                AppointmentData appt = ClinicStore.GetAppointmentByTracking(trackingCode);
                if (appt == null || !ClinicSecurity.ContactMatchesAppointment(appt, contact))
                {
                    WriteError(res, 404, "No matching appointment found.");
                    return;
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["appointment"] = SerializeAppointment(appt, ClinicStore.ListAttachmentsForAppointment(appt.Id));
                WriteJson(res, 200, body);
                return;
            }

            // POST /api/appointments/{id}/cancel
            if (method == "POST" && segs.Length == 3 && segs[0] == "appointments" && segs[2] == "cancel")
            {
                if (!ClinicSecurity.CheckRateLimit("auth", clientIp, 25, 15L * 60L * 1000L))
                {
                    WriteError(res, 429, "Too many requests. Please try again shortly.");
                    return;
                }
                string id = segs[1];
                Dictionary<string, object> input = ReadJsonBody(req);
                string trackingCode = ClinicSecurity.GetDictString(input, "trackingCode").Trim().ToUpperInvariant();
                string contact = ClinicSecurity.GetDictString(input, "contact").Trim();
                if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(trackingCode) || string.IsNullOrEmpty(contact))
                {
                    WriteError(res, 400, "Appointment identifier, tracking code, and contact are required.");
                    return;
                }
                AppointmentData existing = ClinicStore.GetAppointmentById(id);
                if (existing == null)
                {
                    WriteError(res, 404, "Appointment not found.");
                    return;
                }
                if (existing.TrackingCode != trackingCode || !ClinicSecurity.ContactMatchesAppointment(existing, contact))
                {
                    WriteError(res, 403, "Unable to verify appointment ownership.");
                    return;
                }
                if (existing.Status != "pending")
                {
                    WriteError(res, 400, "Only pending appointments can be cancelled.");
                    return;
                }
                AppointmentData updated = ClinicStore.CancelAppointmentByPatient(id);
                if (updated == null)
                {
                    WriteError(res, 400, "Appointment could not be cancelled.");
                    return;
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["appointment"] = SerializeAppointment(updated, ClinicStore.ListAttachmentsForAppointment(updated.Id));
                WriteJson(res, 200, body);
                return;
            }

            // -------- Doctor Portal Routes --------

            // GET /api/doctor/appointments
            if (method == "GET" && route == "doctor/appointments")
            {
                if (AuthenticateDoctor(req) == null)
                {
                    WriteUnauthorized(req, res);
                    return;
                }
                List<AppointmentData> rows = ClinicStore.ListAllAppointments(150);
                List<object> items = new List<object>();
                for (int i = 0; i < rows.Count; i++)
                {
                    items.Add(SerializeAppointment(rows[i], ClinicStore.ListAttachmentsForAppointment(rows[i].Id)));
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["appointments"] = items;
                WriteJson(res, 200, body);
                return;
            }

            // PATCH /api/doctor/appointments/{id}
            if (method == "PATCH" && segs.Length == 3 && segs[0] == "doctor" && segs[1] == "appointments")
            {
                if (AuthenticateDoctor(req) == null)
                {
                    WriteUnauthorized(req, res);
                    return;
                }
                string id = segs[2];
                Dictionary<string, object> input = ReadJsonBody(req);
                string status = ClinicSecurity.GetDictString(input, "status");
                if (status != "pending" && status != "confirmed" && status != "completed" && status != "cancelled")
                {
                    WriteError(res, 400, "Valid appointment status is required.");
                    return;
                }
                string clinicNote = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "clinicNote"), 1000);
                string rawDate = ClinicSecurity.GetDictString(input, "preferredDate");
                string preferredDate = ClinicSecurity.IsValidDate(rawDate) ? rawDate : null;
                string rawTime = ClinicSecurity.GetDictString(input, "preferredTime");
                string preferredTime = ClinicSecurity.IsValidTime(rawTime) ? rawTime : null;

                AppointmentData updated = ClinicStore.UpdateAppointmentByDoctor(id, status, clinicNote, preferredDate, preferredTime);
                if (updated == null)
                {
                    WriteError(res, 404, "Appointment not found.");
                    return;
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["appointment"] = SerializeAppointment(updated, ClinicStore.ListAttachmentsForAppointment(updated.Id));
                WriteJson(res, 200, body);
                return;
            }

            // POST /api/doctor/appointments/{id}/reply
            if (method == "POST" && segs.Length == 4 && segs[0] == "doctor" && segs[1] == "appointments" && segs[3] == "reply")
            {
                if (!ClinicSecurity.CheckRateLimit("reply", clientIp, 25, 10L * 60L * 1000L))
                {
                    WriteError(res, 429, "Too many reply emails sent. Please wait a few minutes.");
                    return;
                }
                if (AuthenticateDoctor(req) == null)
                {
                    WriteUnauthorized(req, res);
                    return;
                }
                string id = segs[2];
                Dictionary<string, object> input = ReadJsonBody(req);
                string rawMsg = ClinicSecurity.GetDictString(input, "message");
                if (string.IsNullOrEmpty(rawMsg)) rawMsg = ClinicSecurity.GetDictString(input, "clinicNote");
                string message = ClinicSecurity.TrimCap(rawMsg, 1000);
                if (string.IsNullOrEmpty(message))
                {
                    WriteError(res, 400, "Lütfen göndermek istediğiniz yanıt metnini yazın.");
                    return;
                }
                AppointmentData existing = ClinicStore.GetAppointmentById(id);
                if (existing == null)
                {
                    WriteError(res, 404, "Appointment not found.");
                    return;
                }
                if (!ClinicSecurity.IsValidEmail(existing.PatientEmail))
                {
                    WriteError(res, 400, "Kayıtta geçerli bir hasta e-posta adresi bulunamadı.");
                    return;
                }
                string rawStatus = ClinicSecurity.GetDictString(input, "status");
                string nextStatus = (rawStatus == "pending" || rawStatus == "confirmed" || rawStatus == "completed" || rawStatus == "cancelled")
                    ? rawStatus
                    : existing.Status;

                AppointmentData updated = ClinicStore.UpdateAppointmentByDoctor(id, nextStatus, message, null, null);
                if (updated == null) updated = existing;
                Dictionary<string, object> serializedAppt = SerializeAppointment(updated, ClinicStore.ListAttachmentsForAppointment(updated.Id));

                if (!ClinicMailer.IsConfigured())
                {
                    Dictionary<string, object> body = new Dictionary<string, object>();
                    body["appointment"] = serializedAppt;
                    body["emailSent"] = false;
                    body["code"] = "SMTP_NOT_CONFIGURED";
                    body["error"] = "E-posta sunucusu (SMTP) ayarları tanımlanmadığı için e-posta gönderilemedi. Yanıtınız nota kaydedildi.";
                    WriteJson(res, 503, body);
                    return;
                }

                DoctorProfileData profile = ClinicStore.GetDoctorProfile();
                try
                {
                    ClinicMailer.SendPatientReply(
                        updated.PatientEmail,
                        updated.PatientName,
                        updated.TrackingCode,
                        message,
                        updated.Notes,
                        profile.FullName,
                        profile.ClinicPhone,
                        profile.ClinicAddress,
                        updated.PreferredLanguage
                    );
                    Dictionary<string, object> okBody = new Dictionary<string, object>();
                    okBody["appointment"] = serializedAppt;
                    okBody["emailSent"] = true;
                    WriteJson(res, 200, okBody);
                    return;
                }
                catch
                {
                    Dictionary<string, object> errBody = new Dictionary<string, object>();
                    errBody["appointment"] = serializedAppt;
                    errBody["emailSent"] = false;
                    errBody["error"] = "E-posta gönderilirken sunucu hatası oluştu. Yanıtınız nota kaydedildi; Web.config SMTP ayarlarını (port 587) kontrol edin.";
                    WriteJson(res, 502, errBody);
                    return;
                }
            }

            // DELETE /api/doctor/appointments/{id}
            if (method == "DELETE" && segs.Length == 3 && segs[0] == "doctor" && segs[1] == "appointments")
            {
                if (AuthenticateDoctor(req) == null)
                {
                    WriteUnauthorized(req, res);
                    return;
                }
                string id = segs[2];
                if (ClinicStore.GetAppointmentById(id) == null)
                {
                    WriteError(res, 404, "Appointment not found.");
                    return;
                }
                List<AttachmentData> removed = ClinicStore.DeleteAppointmentAndAttachments(id);
                for (int i = 0; i < removed.Count; i++)
                {
                    try
                    {
                        string binPath = ClinicSecurity.SafeResolvePath(ClinicStore.UploadsRoot, removed[i].StoredFilename);
                        if (File.Exists(binPath)) File.Delete(binPath);
                    }
                    catch { }
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["deleted"] = true;
                WriteJson(res, 200, body);
                return;
            }

            // GET /api/doctor/profile
            if (method == "GET" && route == "doctor/profile")
            {
                if (!RequireAdmin(req, res))
                {
                    return;
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["profile"] = SerializeProfile(ClinicStore.GetDoctorProfile());
                WriteJson(res, 200, body);
                return;
            }

            // PUT /api/doctor/profile
            if (method == "PUT" && route == "doctor/profile")
            {
                if (!RequireAdmin(req, res))
                {
                    return;
                }
                Dictionary<string, object> input = ReadJsonBody(req);
                string fullName = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "fullName"), 100);
                string roleTitle = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "roleTitle"), 120);
                string bio = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "bio"), 800);
                string credentials = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "credentials"), 160);
                string experienceYears = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "experienceYears"), 40);
                string waDigits = ClinicSecurity.ExtractDigits(ClinicSecurity.GetDictString(input, "whatsappNumber"));
                if (waDigits.Length > 20) waDigits = waDigits.Substring(0, 20);
                string clinicAddress = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "clinicAddress"), 200);
                string clinicHours = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "clinicHours"), 120);
                string clinicPhone = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "clinicPhone"), 40);

                if (fullName.Length < 2 || roleTitle.Length < 2 || bio.Length < 10 || waDigits.Length < 8)
                {
                    WriteError(res, 400, "Valid doctor profile details and WhatsApp number are required.");
                    return;
                }

                DoctorProfileData next = new DoctorProfileData();
                next.FullName = fullName;
                next.RoleTitle = roleTitle;
                next.Bio = bio;
                next.Credentials = string.IsNullOrEmpty(credentials) ? "DDS, PhD" : credentials;
                next.ExperienceYears = string.IsNullOrEmpty(experienceYears) ? "30+ Yıl" : experienceYears;
                next.WhatsappNumber = waDigits;
                next.ClinicAddress = string.IsNullOrEmpty(clinicAddress) ? "Akat Mah. Meydan Cad. Mermerler Sitesi 16B Kat 3 Daire 7 Beşiktaş İstanbul" : clinicAddress;
                next.ClinicHours = string.IsNullOrEmpty(clinicHours) ? "Pazartesi – Cuma · 10:00 – 18:00\nCumartesi · 10:00 – 14:00" : clinicHours;
                next.ClinicPhone = string.IsNullOrEmpty(clinicPhone) ? "+90 532 448 41 50" : clinicPhone;

                DoctorProfileData updated = ClinicStore.UpdateDoctorProfile(next);
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["profile"] = SerializeProfile(updated);
                WriteJson(res, 200, body);
                return;
            }

            // POST /api/doctor/hero-slides/{slot} (multipart)
            if (method == "POST" && segs.Length == 3 && segs[0] == "doctor" && segs[1] == "hero-slides")
            {
                if (!ClinicSecurity.CheckRateLimit("upload", clientIp, 25, 15L * 60L * 1000L))
                {
                    WriteError(res, 429, "Upload rate limit exceeded. Please wait before uploading more files.");
                    return;
                }
                if (!RequireAdmin(req, res))
                {
                    return;
                }
                int slot;
                if (!int.TryParse(segs[2], out slot) || slot < 1 || slot > 4)
                {
                    WriteError(res, 400, "Slide slot must be between 1 and 4.");
                    return;
                }
                HttpPostedFile posted = req.Files["file"];
                if (posted == null && req.Files.Count > 0) posted = req.Files[0];
                if (posted == null || posted.ContentLength <= 0)
                {
                    WriteError(res, 400, "Image file is required.");
                    return;
                }
                PersistHeroSlide(slot, ReadStreamBytes(posted.InputStream), res);
                return;
            }

            // POST /api/doctor/hero-slides-json/{slot} (Base64 fallback)
            if (method == "POST" && segs.Length == 3 && segs[0] == "doctor" && segs[1] == "hero-slides-json")
            {
                if (!ClinicSecurity.CheckRateLimit("upload", clientIp, 25, 15L * 60L * 1000L))
                {
                    WriteError(res, 429, "Upload rate limit exceeded. Please wait before uploading more files.");
                    return;
                }
                if (!RequireAdmin(req, res))
                {
                    return;
                }
                int slot;
                if (!int.TryParse(segs[2], out slot) || slot < 1 || slot > 4)
                {
                    WriteError(res, 400, "Slide slot must be between 1 and 4.");
                    return;
                }
                Dictionary<string, object> input = ReadJsonBody(req);
                string b64 = ClinicSecurity.GetDictString(input, "dataBase64");
                if (string.IsNullOrEmpty(b64))
                {
                    WriteError(res, 400, "Image data is required.");
                    return;
                }
                byte[] buf;
                try
                {
                    buf = Convert.FromBase64String(b64);
                }
                catch
                {
                    WriteError(res, 400, "Invalid Base64 image data.");
                    return;
                }
                PersistHeroSlide(slot, buf, res);
                return;
            }

            // DELETE /api/doctor/hero-slides/{slot}
            if (method == "DELETE" && segs.Length == 3 && segs[0] == "doctor" && segs[1] == "hero-slides")
            {
                if (!RequireAdmin(req, res))
                {
                    return;
                }
                int slot;
                if (!int.TryParse(segs[2], out slot) || slot < 1 || slot > 4)
                {
                    WriteError(res, 400, "Slide slot must be between 1 and 4.");
                    return;
                }
                HeroSlideData deleted = ClinicStore.DeleteHeroSlide(slot);
                if (deleted != null)
                {
                    try
                    {
                        string oldPath = ClinicSecurity.SafeResolvePath(ClinicStore.HeroUploadsRoot, deleted.StoredFilename);
                        if (File.Exists(oldPath)) File.Delete(oldPath);
                    }
                    catch { }
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["slides"] = SerializeHeroSlides();
                WriteJson(res, 200, body);
                return;
            }

            // GET /api/doctor/treatments
            if (method == "GET" && route == "doctor/treatments")
            {
                if (!RequireAdmin(req, res))
                {
                    return;
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["treatments"] = SerializeTreatments(ClinicStore.ListTreatments());
                WriteJson(res, 200, body);
                return;
            }

            // POST /api/doctor/treatments
            if (method == "POST" && route == "doctor/treatments")
            {
                if (!RequireAdmin(req, res))
                {
                    return;
                }
                Dictionary<string, object> input = ReadJsonBody(req);
                int sortOrder = GetIntField(input, "sortOrder", ClinicStore.ListTreatments().Count + 1);
                if (sortOrder < 0 || sortOrder > 999) sortOrder = 1;
                string codeLabel = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "codeLabel"), 12);
                if (string.IsNullOrEmpty(codeLabel)) codeLabel = sortOrder.ToString("00") + ".";
                string title = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "title"), 120);
                string duration = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "duration"), 60);
                string description = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "description"), 600);
                if (title.Length < 2 || description.Length < 5)
                {
                    WriteError(res, 400, "Tedavi başlığı (en az 2 karakter) ve açıklaması (en az 5 karakter) zorunludur.");
                    return;
                }
                TreatmentData created = ClinicStore.CreateTreatment(sortOrder, codeLabel, title, duration, description);
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["treatment"] = SerializeTreatment(created);
                body["treatments"] = SerializeTreatments(ClinicStore.ListTreatments());
                WriteJson(res, 201, body);
                return;
            }

            // PUT /api/doctor/treatments/{id} or POST /api/doctor/treatments/{id}/update
            if ((method == "PUT" && segs.Length == 3 && segs[0] == "doctor" && segs[1] == "treatments") ||
                (method == "POST" && segs.Length == 4 && segs[0] == "doctor" && segs[1] == "treatments" && segs[3] == "update"))
            {
                if (!RequireAdmin(req, res))
                {
                    return;
                }
                string id = segs[2];
                Dictionary<string, object> input = ReadJsonBody(req);
                int sortOrder = GetIntField(input, "sortOrder", 1);
                if (sortOrder < 0 || sortOrder > 999) sortOrder = 1;
                string codeLabel = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "codeLabel"), 12);
                if (string.IsNullOrEmpty(codeLabel)) codeLabel = sortOrder.ToString("00") + ".";
                string title = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "title"), 120);
                string duration = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "duration"), 60);
                string description = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "description"), 600);
                if (string.IsNullOrEmpty(id) || title.Length < 2 || description.Length < 5)
                {
                    WriteError(res, 400, "Tedavi başlığı (en az 2 karakter) ve açıklaması (en az 5 karakter) zorunludur.");
                    return;
                }
                TreatmentData updated = ClinicStore.UpdateTreatment(id, sortOrder, codeLabel, title, duration, description);
                if (updated == null)
                {
                    WriteError(res, 404, "Tedavi kaydı bulunamadı.");
                    return;
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["treatment"] = SerializeTreatment(updated);
                body["treatments"] = SerializeTreatments(ClinicStore.ListTreatments());
                WriteJson(res, 200, body);
                return;
            }

            // DELETE /api/doctor/treatments/{id} or POST /api/doctor/treatments/{id}/delete
            if ((method == "DELETE" && segs.Length == 3 && segs[0] == "doctor" && segs[1] == "treatments") ||
                (method == "POST" && segs.Length == 4 && segs[0] == "doctor" && segs[1] == "treatments" && segs[3] == "delete"))
            {
                if (!RequireAdmin(req, res))
                {
                    return;
                }
                string id = segs[2];
                if (!ClinicStore.DeleteTreatment(id))
                {
                    WriteError(res, 404, "Tedavi kaydı bulunamadı.");
                    return;
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["deleted"] = true;
                body["treatments"] = SerializeTreatments(ClinicStore.ListTreatments());
                WriteJson(res, 200, body);
                return;
            }

            // GET /api/doctor/seo
            if (method == "GET" && route == "doctor/seo")
            {
                if (!RequireAdmin(req, res))
                {
                    return;
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["seo"] = SerializeSeo(ClinicStore.GetSeoSettings());
                WriteJson(res, 200, body);
                return;
            }

            // PUT /api/doctor/seo or POST /api/doctor/seo/update
            if ((method == "PUT" && route == "doctor/seo") ||
                (method == "POST" && route == "doctor/seo/update"))
            {
                if (!RequireAdmin(req, res))
                {
                    return;
                }
                Dictionary<string, object> input = ReadJsonBody(req);
                string metaTitle = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "metaTitle"), 120);
                string metaDescription = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "metaDescription"), 320);
                string keywords = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "keywords"), 500);
                string siteUrl = NormalizeSiteUrl(ClinicSecurity.GetDictString(input, "siteUrl"));
                string ogImageUrl = SanitizeSafeUrl(ClinicSecurity.GetDictString(input, "ogImageUrl"), 300);
                string verification = SanitizeVerificationCode(ClinicSecurity.GetDictString(input, "googleVerificationCode"));
                bool allowIndexing = true;
                object rawAllow;
                if (input != null && input.TryGetValue("allowIndexing", out rawAllow) && rawAllow != null)
                {
                    string rawStr = rawAllow.ToString().Trim().ToLowerInvariant();
                    if (rawStr == "false" || rawStr == "0") allowIndexing = false;
                }
                string schemaCity = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "schemaCity"), 60);
                string schemaDistrict = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "schemaDistrict"), 60);
                string schemaPostal = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "schemaPostalCode"), 16);

                if (metaTitle.Length < 10 || metaDescription.Length < 30)
                {
                    WriteError(res, 400, "SEO başlığı (en az 10 karakter) ve meta açıklama (en az 30 karakter) zorunludur.");
                    return;
                }

                SeoSettingsData next = new SeoSettingsData();
                next.MetaTitle = metaTitle;
                next.MetaDescription = metaDescription;
                next.Keywords = keywords;
                next.SiteUrl = siteUrl;
                next.OgImageUrl = ogImageUrl;
                next.GoogleVerificationCode = verification;
                next.AllowIndexing = allowIndexing;
                next.SchemaCity = string.IsNullOrEmpty(schemaCity) ? "İstanbul" : schemaCity;
                next.SchemaDistrict = string.IsNullOrEmpty(schemaDistrict) ? "Beşiktaş" : schemaDistrict;
                next.SchemaPostalCode = schemaPostal;

                SeoSettingsData updated = ClinicStore.UpdateSeoSettings(next);
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["seo"] = SerializeSeo(updated);
                WriteJson(res, 200, body);
                return;
            }

            // GET /api/doctor/users
            if (method == "GET" && route == "doctor/users")
            {
                if (!RequireAdmin(req, res))
                {
                    return;
                }
                List<AuthorizedUserData> users = ClinicStore.ListAuthorizedUsers();
                List<object> items = new List<object>();
                for (int i = 0; i < users.Count; i++)
                {
                    items.Add(SerializeUser(users[i]));
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["users"] = items;
                WriteJson(res, 200, body);
                return;
            }

            // POST /api/doctor/users
            if (method == "POST" && route == "doctor/users")
            {
                if (!RequireAdmin(req, res))
                {
                    return;
                }
                Dictionary<string, object> input = ReadJsonBody(req);
                string email = ClinicSecurity.GetDictString(input, "email").Trim().ToLowerInvariant();
                string displayName = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "displayName"), 80);
                string roleTitle = ClinicSecurity.TrimCap(ClinicSecurity.GetDictString(input, "roleTitle"), 80);
                string accessRole = ClinicSecurity.GetDictString(input, "accessRole") == "admin" ? "admin" : "user";
                string password = ClinicSecurity.GetDictString(input, "password");

                if (!ClinicSecurity.IsValidEmail(email) || email.Length > 120 ||
                    displayName.Length < 2 || roleTitle.Length < 2 ||
                    password.Length < 8 || password.Length > 128)
                {
                    WriteError(res, 400, "Valid email, full name, clinical title, and password (min 8 chars) are required.");
                    return;
                }
                try
                {
                    AuthorizedUserData created = ClinicStore.CreateAuthorizedUser(email, displayName, roleTitle, accessRole, password);
                    Dictionary<string, object> body = new Dictionary<string, object>();
                    body["user"] = SerializeUser(created);
                    WriteJson(res, 201, body);
                    return;
                }
                catch (Exception ex)
                {
                    WriteError(res, 409, ex.Message);
                    return;
                }
            }

            // PATCH /api/doctor/users/{id}
            if (method == "PATCH" && segs.Length == 3 && segs[0] == "doctor" && segs[1] == "users")
            {
                AuthorizedUserData doctor = AuthenticateDoctor(req);
                if (doctor == null)
                {
                    WriteUnauthorized(req, res);
                    return;
                }
                if (ClinicStore.ResolveAccessRole(doctor) != "admin")
                {
                    WriteError(res, 403, "Bu işlem için yönetici yetkisi gereklidir.");
                    return;
                }
                string id = segs[2];
                Dictionary<string, object> input = ReadJsonBody(req);
                string rawRole = ClinicSecurity.GetDictString(input, "accessRole");
                if (string.IsNullOrEmpty(id) || (rawRole != "admin" && rawRole != "user"))
                {
                    WriteError(res, 400, "Geçerli bir kullanıcı kimliği ve yetki türü gereklidir.");
                    return;
                }
                if (doctor.Id == id)
                {
                    WriteError(res, 400, "Kendi aktif oturumunuzun yetkisini değiştiremezsiniz.");
                    return;
                }
                AuthorizedUserData updated = ClinicStore.UpdateAuthorizedUserRole(id, rawRole);
                if (updated == null)
                {
                    WriteError(res, 400, "Ana yöneticinin yetkisi değiştirilemez veya kullanıcı bulunamadı.");
                    return;
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["user"] = SerializeUser(updated);
                WriteJson(res, 200, body);
                return;
            }

            // DELETE /api/doctor/users/{id}
            if (method == "DELETE" && segs.Length == 3 && segs[0] == "doctor" && segs[1] == "users")
            {
                AuthorizedUserData doctor = AuthenticateDoctor(req);
                if (doctor == null)
                {
                    WriteUnauthorized(req, res);
                    return;
                }
                if (ClinicStore.ResolveAccessRole(doctor) != "admin")
                {
                    WriteError(res, 403, "Bu işlem için yönetici yetkisi gereklidir.");
                    return;
                }
                string id = segs[2];
                if (doctor.Id == id)
                {
                    WriteError(res, 400, "Cannot remove your own active session.");
                    return;
                }
                if (!ClinicStore.DeleteAuthorizedUser(id))
                {
                    WriteError(res, 400, "Cannot remove primary administrator or user not found.");
                    return;
                }
                Dictionary<string, object> body = new Dictionary<string, object>();
                body["deleted"] = true;
                WriteJson(res, 200, body);
                return;
            }

            WriteError(res, 404, "API endpoint not found.");
        }
        catch (Exception)
        {
            WriteError(res, 500, "Unexpected server error.");
        }
    }

    private static bool RequireAdmin(HttpRequest req, HttpResponse res)
    {
        AuthorizedUserData doctor = AuthenticateDoctor(req);
        if (doctor == null)
        {
            WriteUnauthorized(req, res);
            return false;
        }
        if (ClinicStore.ResolveAccessRole(doctor) != "admin")
        {
            WriteError(res, 403, "Bu işlem için yönetici yetkisi gereklidir.");
            return false;
        }
        return true;
    }

    private static int GetIntField(Dictionary<string, object> input, string key, int fallback)
    {
        if (input == null || !input.ContainsKey(key) || input[key] == null) return fallback;
        int parsed;
        if (int.TryParse(input[key].ToString(), out parsed)) return parsed;
        return fallback;
    }

    private static AuthorizedUserData AuthenticateDoctor(HttpRequest req)
    {
        string token = ClinicSecurity.ExtractSessionToken(req);
        if (string.IsNullOrEmpty(token)) return null;
        Dictionary<string, object> payload = ClinicSecurity.VerifyToken(token);
        if (payload == null) return null;
        string uid = ClinicSecurity.GetDictString(payload, "uid");
        string email = ClinicSecurity.GetDictString(payload, "email");
        long exp = ClinicSecurity.GetDictLong(payload, "exp");
        if (string.IsNullOrEmpty(uid) || exp < ClinicSecurity.NowUnixMs()) return null;
        AuthorizedUserData user = ClinicStore.GetAuthorizedUserById(uid);
        if (user == null || !string.Equals(user.Email, email, StringComparison.OrdinalIgnoreCase)) return null;
        return user;
    }

    private static void PersistValidatedUploads(List<KeyValuePair<string, byte[]>> files, string rawCategory, HttpResponse res)
    {
        if (files.Count < 1 || files.Count > 3)
        {
            WriteError(res, 400, "Between 1 and 3 diagnostic files must be provided.");
            return;
        }
        string category = (rawCategory == "dental_photo" || rawCategory == "medical_report") ? rawCategory : "panoramic_xray";
        List<FileSignatureResult> sigs = new List<FileSignatureResult>();
        for (int i = 0; i < files.Count; i++)
        {
            byte[] buf = files[i].Value;
            if (buf.Length > 10 * 1024 * 1024)
            {
                WriteError(res, 400, "File size exceeds 10 MB limit.");
                return;
            }
            FileSignatureResult sig = ClinicSecurity.DetectFileSignature(buf);
            if (sig == null)
            {
                WriteError(res, 400, "Unsupported or unsafe file signature for \"" + ClinicSecurity.SanitizeDisplayName(files[i].Key) + "\". Only JPEG, PNG, WebP, and PDF are permitted.");
                return;
            }
            sigs.Add(sig);
        }

        List<object> saved = new List<object>();
        string now = DateTime.UtcNow.ToString("o");
        for (int i = 0; i < files.Count; i++)
        {
            byte[] buf = files[i].Value;
            FileSignatureResult sig = sigs[i];
            string uploadId = Guid.NewGuid().ToString("N");
            string cleanName = ClinicSecurity.SanitizeDisplayName(files[i].Key);
            string storedFilename = uploadId + sig.Ext;
            string rawUploadToken = ClinicSecurity.RandomHex(24);

            string destPath = ClinicSecurity.SafeResolvePath(ClinicStore.UploadsRoot, storedFilename);
            File.WriteAllBytes(destPath, buf);

            AttachmentData row = new AttachmentData();
            row.Id = uploadId;
            row.AppointmentId = null;
            row.OriginalName = cleanName;
            row.StoredFilename = storedFilename;
            row.DetectedMime = sig.Mime;
            row.Ext = sig.Ext;
            row.SizeBytes = buf.Length;
            row.Category = category;
            row.UploadTokenHash = ClinicSecurity.Sha256Hex(rawUploadToken);
            row.CreatedAt = now;
            ClinicStore.SaveAttachment(row);

            Dictionary<string, object> item = new Dictionary<string, object>();
            item["id"] = uploadId;
            item["originalName"] = cleanName;
            item["mimeType"] = sig.Mime;
            item["size"] = buf.Length;
            item["category"] = category;
            item["uploadToken"] = rawUploadToken;
            saved.Add(item);
        }

        Dictionary<string, object> body = new Dictionary<string, object>();
        body["files"] = saved;
        WriteJson(res, 201, body);
    }

    private static void PersistHeroSlide(int slot, byte[] buffer, HttpResponse res)
    {
        if (buffer == null || buffer.Length == 0 || buffer.Length > 6 * 1024 * 1024)
        {
            WriteError(res, 400, "Image must be non-empty and at most 6 MB.");
            return;
        }
        FileSignatureResult sig = ClinicSecurity.DetectFileSignature(buffer);
        if (sig == null || sig.Ext == ".pdf" || (sig.Mime != "image/jpeg" && sig.Mime != "image/png" && sig.Mime != "image/webp"))
        {
            WriteError(res, 415, "Only JPG, PNG, or WebP images are allowed for hero slides.");
            return;
        }
        HeroSlideData previous = ClinicStore.GetHeroSlideBySlot(slot);
        string storedFilename = "slide-" + slot + "-" + ClinicSecurity.RandomHex(12) + sig.Ext;
        string destPath = ClinicSecurity.SafeResolvePath(ClinicStore.HeroUploadsRoot, storedFilename);
        File.WriteAllBytes(destPath, buffer);

        HeroSlideData saved = new HeroSlideData();
        saved.Slot = slot;
        saved.StoredFilename = storedFilename;
        saved.DetectedMime = sig.Mime;
        saved.Ext = sig.Ext;
        saved.SizeBytes = buffer.Length;
        saved.UpdatedAt = DateTime.UtcNow.ToString("o");
        ClinicStore.UpsertHeroSlide(saved);

        if (previous != null && previous.StoredFilename != storedFilename)
        {
            try
            {
                string oldPath = ClinicSecurity.SafeResolvePath(ClinicStore.HeroUploadsRoot, previous.StoredFilename);
                if (File.Exists(oldPath)) File.Delete(oldPath);
            }
            catch { }
        }

        Dictionary<string, object> slideObj = new Dictionary<string, object>();
        slideObj["slot"] = saved.Slot;
        slideObj["isCustom"] = true;
        slideObj["url"] = "/api/hero-slides/" + saved.Slot + "?v=" + Uri.EscapeDataString(saved.UpdatedAt);
        slideObj["updatedAt"] = saved.UpdatedAt;

        Dictionary<string, object> body = new Dictionary<string, object>();
        body["slide"] = slideObj;
        body["slides"] = SerializeHeroSlides();
        WriteJson(res, 201, body);
    }

    private static List<object> SerializeHeroSlides()
    {
        List<HeroSlideData> rows = ClinicStore.ListHeroSlides();
        Dictionary<int, HeroSlideData> bySlot = new Dictionary<int, HeroSlideData>();
        for (int i = 0; i < rows.Count; i++)
        {
            bySlot[rows[i].Slot] = rows[i];
        }
        List<object> list = new List<object>();
        for (int slot = 1; slot <= 4; slot++)
        {
            Dictionary<string, object> item = new Dictionary<string, object>();
            item["slot"] = slot;
            HeroSlideData row;
            if (bySlot.TryGetValue(slot, out row))
            {
                item["isCustom"] = true;
                item["url"] = "/api/hero-slides/" + slot + "?v=" + Uri.EscapeDataString(row.UpdatedAt);
                item["updatedAt"] = row.UpdatedAt;
            }
            else
            {
                item["isCustom"] = false;
                item["url"] = null;
                item["updatedAt"] = null;
            }
            list.Add(item);
        }
        return list;
    }

    private static Dictionary<string, object> SerializeUser(AuthorizedUserData u)
    {
        Dictionary<string, object> d = new Dictionary<string, object>();
        d["id"] = u.Id;
        d["email"] = u.Email;
        d["displayName"] = u.DisplayName;
        d["roleTitle"] = u.RoleTitle;
        d["accessRole"] = ClinicStore.ResolveAccessRole(u);
        d["isPrimaryAdmin"] = u.IsPrimaryAdmin;
        d["createdAt"] = u.CreatedAt;
        return d;
    }

    private static Dictionary<string, object> SerializeTreatment(TreatmentData row)
    {
        Dictionary<string, object> d = new Dictionary<string, object>();
        d["id"] = row.Id;
        d["sortOrder"] = row.SortOrder;
        d["codeLabel"] = row.CodeLabel;
        d["title"] = row.Title;
        d["duration"] = row.Duration;
        d["description"] = row.Description;
        d["updatedAt"] = row.UpdatedAt;
        return d;
    }

    private static List<object> SerializeTreatments(List<TreatmentData> rows)
    {
        List<object> list = new List<object>();
        for (int i = 0; i < rows.Count; i++)
        {
            list.Add(SerializeTreatment(rows[i]));
        }
        return list;
    }

    private static Dictionary<string, object> SerializeSeo(SeoSettingsData s)
    {
        Dictionary<string, object> d = new Dictionary<string, object>();
        d["metaTitle"] = s.MetaTitle ?? "";
        d["metaDescription"] = s.MetaDescription ?? "";
        d["keywords"] = s.Keywords ?? "";
        d["siteUrl"] = string.IsNullOrEmpty(s.SiteUrl) ? "https://drmuzafferaslan.com" : s.SiteUrl;
        d["ogImageUrl"] = s.OgImageUrl ?? "";
        d["googleVerificationCode"] = s.GoogleVerificationCode ?? "";
        d["allowIndexing"] = s.AllowIndexing;
        d["schemaCity"] = string.IsNullOrEmpty(s.SchemaCity) ? "İstanbul" : s.SchemaCity;
        d["schemaDistrict"] = string.IsNullOrEmpty(s.SchemaDistrict) ? "Beşiktaş" : s.SchemaDistrict;
        d["schemaPostalCode"] = s.SchemaPostalCode ?? "";
        d["updatedAt"] = s.UpdatedAt ?? "";
        return d;
    }

    private static string NormalizeSiteUrl(string raw)
    {
        string value = ClinicSecurity.TrimCap(raw, 200).TrimEnd('/');
        if (string.IsNullOrEmpty(value)) return "https://drmuzafferaslan.com";
        if (value.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
            value.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            return value;
        }
        return "https://" + value;
    }

    private static string SanitizeSafeUrl(string raw, int maxLen)
    {
        string value = ClinicSecurity.TrimCap(raw, maxLen);
        if (string.IsNullOrEmpty(value)) return "";
        if (value.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
            value.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ||
            value.StartsWith("/", StringComparison.Ordinal))
        {
            return value;
        }
        return "";
    }

    private static string SanitizeVerificationCode(string raw)
    {
        string value = (raw ?? "").Trim();
        if (string.IsNullOrEmpty(value)) return "";
        System.Text.RegularExpressions.Match m = System.Text.RegularExpressions.Regex.Match(
            value,
            "content=[\"']([^\"']+)[\"']",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase
        );
        if (m.Success) value = m.Groups[1].Value;
        value = value.Replace("<", "").Replace(">", "").Replace("\"", "").Replace("'", "").Replace("`", "");
        return ClinicSecurity.TrimCap(value, 160);
    }

    private static string EscapeXml(string value)
    {
        return (value ?? "")
            .Replace("&", "&amp;")
            .Replace("<", "&lt;")
            .Replace(">", "&gt;")
            .Replace("\"", "&quot;")
            .Replace("'", "&apos;");
    }

    private static Dictionary<string, object> SerializeProfile(DoctorProfileData p)
    {
        Dictionary<string, object> d = new Dictionary<string, object>();
        d["fullName"] = p.FullName;
        d["roleTitle"] = p.RoleTitle;
        d["bio"] = p.Bio;
        d["credentials"] = p.Credentials;
        d["experienceYears"] = p.ExperienceYears;
        d["whatsappNumber"] = p.WhatsappNumber;
        d["clinicAddress"] = p.ClinicAddress;
        d["clinicHours"] = p.ClinicHours;
        d["clinicPhone"] = p.ClinicPhone;
        d["updatedAt"] = p.UpdatedAt;
        return d;
    }

    private static Dictionary<string, object> SerializeAppointment(AppointmentData row, List<AttachmentData> attachments)
    {
        List<object> attItems = new List<object>();
        for (int i = 0; i < attachments.Count; i++)
        {
            AttachmentData a = attachments[i];
            Dictionary<string, object> ad = new Dictionary<string, object>();
            ad["id"] = a.Id;
            ad["originalName"] = a.OriginalName;
            ad["mimeType"] = a.DetectedMime;
            ad["size"] = a.SizeBytes;
            ad["category"] = a.Category;
            ad["viewToken"] = ClinicSecurity.IssueScanViewToken(a.Id);
            attItems.Add(ad);
        }

        Dictionary<string, object> d = new Dictionary<string, object>();
        d["id"] = row.Id;
        d["trackingCode"] = row.TrackingCode;
        d["patientName"] = row.PatientName;
        d["patientEmail"] = row.PatientEmail;
        d["patientPhone"] = row.PatientPhone;
        d["preferredLanguage"] = row.PreferredLanguage;
        d["treatmentType"] = row.TreatmentType;
        d["preferredDate"] = row.PreferredDate;
        d["preferredTime"] = row.PreferredTime;
        d["notes"] = row.Notes;
        d["attachments"] = attItems;
        d["status"] = row.Status;
        d["clinicNote"] = row.ClinicNote;
        d["createdAt"] = row.CreatedAt;
        d["updatedAt"] = row.UpdatedAt;
        return d;
    }

    private static Dictionary<string, object> ReadJsonBody(HttpRequest req)
    {
        try
        {
            if (req.InputStream.CanSeek) req.InputStream.Position = 0;
            using (StreamReader reader = new StreamReader(req.InputStream, Encoding.UTF8))
            {
                string raw = reader.ReadToEnd();
                if (string.IsNullOrWhiteSpace(raw)) return new Dictionary<string, object>();
                Dictionary<string, object> dict = ClinicSecurity.CreateSerializer().Deserialize<Dictionary<string, object>>(raw);
                return dict ?? new Dictionary<string, object>();
            }
        }
        catch
        {
            return new Dictionary<string, object>();
        }
    }

    private static List<object> AsObjectList(object raw)
    {
        List<object> list = new List<object>();
        if (raw == null) return list;
        ArrayList al = raw as ArrayList;
        if (al != null)
        {
            for (int i = 0; i < al.Count; i++) list.Add(al[i]);
            return list;
        }
        object[] arr = raw as object[];
        if (arr != null)
        {
            for (int i = 0; i < arr.Length; i++) list.Add(arr[i]);
            return list;
        }
        return list;
    }

    private static byte[] ReadStreamBytes(Stream stream)
    {
        using (MemoryStream ms = new MemoryStream())
        {
            stream.CopyTo(ms);
            return ms.ToArray();
        }
    }

    private static void WriteUnauthorized(HttpRequest req, HttpResponse res)
    {
        string token = ClinicSecurity.ExtractSessionToken(req);
        WriteError(res, 401, string.IsNullOrEmpty(token) ? "Doctor session token required." : "Invalid or expired doctor session.");
    }

    private static void WriteError(HttpResponse res, int statusCode, string message)
    {
        Dictionary<string, object> err = new Dictionary<string, object>();
        err["error"] = message;
        WriteJson(res, statusCode, err);
    }

    private static void WriteJson(HttpResponse res, int statusCode, object payload)
    {
        res.StatusCode = statusCode;
        res.ContentType = "application/json; charset=utf-8";
        res.Headers["Cache-Control"] = "no-store";
        res.Write(ClinicSecurity.CreateSerializer().Serialize(payload));
    }
}
