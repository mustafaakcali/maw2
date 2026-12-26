using System.Text.Json;
using System.Threading.RateLimiting;
using ClinicApp.Services;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.RateLimiting;

var builder = WebApplication.CreateBuilder(args);

builder.WebHost.ConfigureKestrel(options =>
{
    options.AddServerHeader = false;
    options.Limits.MaxRequestBodySize = 26 * 1024 * 1024; // 26 MB
});

builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 26 * 1024 * 1024;
});

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    options.SerializerOptions.PropertyNameCaseInsensitive = true;
});

builder.Services.AddSingleton<DatabaseService>();
builder.Services.AddSingleton(sp =>
{
    var db = sp.GetRequiredService<DatabaseService>();
    return new SecurityService(builder.Configuration, db.DataRoot);
});
builder.Services.AddSingleton<MailerService>();

builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, token) =>
    {
        context.HttpContext.Response.ContentType = "application/json";
        await context.HttpContext.Response.WriteAsJsonAsync(
            new { error = "Too many requests. Please try again shortly." }, token);
    };

    static string ClientKey(HttpContext ctx) =>
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";

    options.AddPolicy("api", ctx =>
        RateLimitPartition.GetFixedWindowLimiter(ClientKey(ctx), _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 240,
            Window = TimeSpan.FromMinutes(15),
            QueueLimit = 0
        }));

    options.AddPolicy("auth", ctx =>
        RateLimitPartition.GetFixedWindowLimiter(ClientKey(ctx), _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 25,
            Window = TimeSpan.FromMinutes(15),
            QueueLimit = 0
        }));

    options.AddPolicy("upload", ctx =>
        RateLimitPartition.GetFixedWindowLimiter(ClientKey(ctx), _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 25,
            Window = TimeSpan.FromMinutes(15),
            QueueLimit = 0
        }));

    options.AddPolicy("reply", ctx =>
        RateLimitPartition.GetFixedWindowLimiter(ClientKey(ctx), _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 25,
            Window = TimeSpan.FromMinutes(10),
            QueueLimit = 0
        }));
});

var app = builder.Build();

// Ensure SQLite databases and /data folders exist on boot
_ = app.Services.GetRequiredService<DatabaseService>();

// Security headers & block direct access to /data, /server, and sensitive extensions
app.Use(async (ctx, next) =>
{
    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    ctx.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    ctx.Response.Headers.Remove("X-Powered-By");

    var p = (ctx.Request.Path.Value ?? "").ToLowerInvariant();
    if (p.StartsWith("/data") ||
        p.StartsWith("/server") ||
        p.StartsWith("/secure_uploads") ||
        p.StartsWith("/app_data") ||
        p.EndsWith(".db") || p.EndsWith(".sqlite") || p.EndsWith(".sqlite3") ||
        p.EndsWith(".tmp") || p.EndsWith(".env") || p.EndsWith(".log") || p.EndsWith(".secret"))
    {
        ctx.Response.StatusCode = StatusCodes.Status403Forbidden;
        await ctx.Response.WriteAsJsonAsync(new { error = "Forbidden" });
        return;
    }

    await next();
});

app.UseRateLimiter();

// Helper serialization functions
static object SerializeUser(AuthorizedUserRow u) => new
{
    id = u.Id,
    email = u.Email,
    displayName = u.DisplayName,
    roleTitle = u.RoleTitle,
    accessRole = DatabaseService.ResolveAccessRole(u),
    isPrimaryAdmin = u.IsPrimaryAdmin == 1,
    createdAt = u.CreatedAt
};

static object SerializeTreatment(TreatmentRow r) => new
{
    id = r.Id,
    sortOrder = r.SortOrder,
    codeLabel = r.CodeLabel,
    title = r.Title,
    duration = r.Duration,
    description = r.Description,
    updatedAt = r.UpdatedAt
};

static object SerializeProfile(DoctorProfileRow r) => new
{
    fullName = r.FullName,
    roleTitle = r.RoleTitle,
    bio = r.Bio,
    credentials = r.Credentials,
    experienceYears = r.ExperienceYears,
    whatsappNumber = r.WhatsappNumber,
    clinicAddress = r.ClinicAddress,
    clinicHours = r.ClinicHours,
    clinicPhone = r.ClinicPhone,
    updatedAt = r.UpdatedAt
};

static object SerializeAppointment(AppointmentRow row, IEnumerable<AttachmentRow> attachments, SecurityService sec) => new
{
    id = row.Id,
    trackingCode = row.TrackingCode,
    patientName = row.PatientName,
    patientEmail = row.PatientEmail,
    patientPhone = row.PatientPhone,
    preferredLanguage = row.PreferredLanguage,
    treatmentType = row.TreatmentType,
    preferredDate = row.PreferredDate,
    preferredTime = row.PreferredTime,
    notes = row.Notes,
    attachments = attachments.Select(att => new
    {
        id = att.Id,
        originalName = att.OriginalName,
        mimeType = att.DetectedMime,
        size = att.SizeBytes,
        category = att.Category,
        viewToken = sec.IssueScanViewToken(att.Id)
    }),
    status = row.Status,
    clinicNote = row.ClinicNote,
    createdAt = row.CreatedAt,
    updatedAt = row.UpdatedAt
};

static object[] SerializeHeroSlides(DatabaseService db)
{
    var map = db.ListHeroSlides().ToDictionary(r => r.Slot);
    return Enumerable.Range(1, 4).Select(slot =>
    {
        if (!map.TryGetValue(slot, out var row))
            return (object)new { slot, isCustom = false, url = (string?)null, updatedAt = (string?)null };
        return new
        {
            slot,
            isCustom = true,
            url = $"/api/hero-slides/{slot}?v={Uri.EscapeDataString(row.UpdatedAt)}",
            updatedAt = row.UpdatedAt
        };
    }).ToArray();
}

static AuthorizedUserRow? AuthenticateDoctor(HttpRequest req, DatabaseService db, SecurityService sec)
{
    var token = SecurityService.ExtractSessionToken(req);
    if (string.IsNullOrEmpty(token)) return null;
    var payload = sec.VerifyToken<DoctorSessionPayload>(token);
    if (payload is null || string.IsNullOrEmpty(payload.Uid) || payload.Exp < DateTimeOffset.UtcNow.ToUnixTimeMilliseconds())
        return null;
    var user = db.GetAuthorizedUserById(payload.Uid);
    if (user is null || !string.Equals(user.Email, payload.Email, StringComparison.OrdinalIgnoreCase))
        return null;
    return user;
}

static IResult UnauthorizedDoctor(HttpRequest req) =>
    Results.Json(
        new { error = string.IsNullOrEmpty(SecurityService.ExtractSessionToken(req)) ? "Doctor session token required." : "Invalid or expired doctor session." },
        statusCode: StatusCodes.Status401Unauthorized);

static async Task<IResult> PersistValidatedUploadsAsync(
    List<(string Name, byte[] Buffer)> files,
    string? rawCategory,
    DatabaseService db)
{
    if (files.Count is < 1 or > 3)
        return Results.BadRequest(new { error = "Between 1 and 3 diagnostic files must be provided." });

    var category = rawCategory is "dental_photo" or "medical_report" ? rawCategory : "panoramic_xray";
    var validated = new List<(string Name, byte[] Buffer, FileSignatureInfo Sig)>();

    foreach (var (name, buffer) in files)
    {
        if (buffer.Length > 10 * 1024 * 1024)
            return Results.BadRequest(new { error = "File size exceeds 10 MB limit." });
        var sig = SecurityService.DetectFileSignature(buffer);
        if (sig is null)
            return Results.BadRequest(new { error = $"Unsupported or unsafe file signature for \"{SecurityService.SanitizeDisplayName(name)}\". Only JPEG, PNG, WebP, and PDF are permitted." });
        validated.Add((name, buffer, sig));
    }

    var saved = new List<object>();
    var now = DateTime.UtcNow.ToString("o");

    foreach (var (name, buffer, sig) in validated)
    {
        var uploadId = Guid.NewGuid().ToString("N");
        var cleanName = SecurityService.SanitizeDisplayName(name);
        var storedFilename = $"{uploadId}{sig.Ext}";
        var rawUploadToken = SecurityService.RandomHex(24);

        var destPath = SecurityService.SafeResolvePath(db.UploadsRoot, storedFilename);
        await File.WriteAllBytesAsync(destPath, buffer);

        db.SaveAttachment(new AttachmentRow(
            uploadId, null, cleanName, storedFilename, sig.Mime, sig.Ext,
            buffer.Length, category, SecurityService.Sha256Hex(rawUploadToken), now
        ));

        saved.Add(new
        {
            id = uploadId,
            originalName = cleanName,
            mimeType = sig.Mime,
            size = buffer.Length,
            category,
            uploadToken = rawUploadToken
        });
    }

    return Results.Json(new { files = saved }, statusCode: StatusCodes.Status201Created);
}

static async Task<IResult> PersistHeroSlideAsync(int slot, byte[] buffer, DatabaseService db)
{
    if (buffer.Length == 0 || buffer.Length > 6 * 1024 * 1024)
        return Results.BadRequest(new { error = "Image must be non-empty and at most 6 MB." });

    var sig = SecurityService.DetectFileSignature(buffer);
    if (sig is null || sig.Ext == ".pdf" || sig.Mime is not ("image/jpeg" or "image/png" or "image/webp"))
        return Results.Json(new { error = "Only JPG, PNG, or WebP images are allowed for hero slides." }, statusCode: StatusCodes.Status415UnsupportedMediaType);

    var previous = db.GetHeroSlideBySlot(slot);
    var storedFilename = $"slide-{slot}-{SecurityService.RandomHex(12)}{sig.Ext}";
    var destPath = SecurityService.SafeResolvePath(db.HeroUploadsRoot, storedFilename);
    await File.WriteAllBytesAsync(destPath, buffer);

    var saved = db.UpsertHeroSlide(new HeroSlideRow(
        slot, storedFilename, sig.Mime, sig.Ext, buffer.Length, DateTime.UtcNow.ToString("o")
    ));

    if (previous is not null && previous.StoredFilename != storedFilename)
    {
        try
        {
            var oldPath = SecurityService.SafeResolvePath(db.HeroUploadsRoot, previous.StoredFilename);
            if (File.Exists(oldPath)) File.Delete(oldPath);
        }
        catch { /* Ignore old file cleanup error */ }
    }

    return Results.Json(new
    {
        slide = new
        {
            slot = saved.Slot,
            isCustom = true,
            url = $"/api/hero-slides/{saved.Slot}?v={Uri.EscapeDataString(saved.UpdatedAt)}",
            updatedAt = saved.UpdatedAt
        },
        slides = SerializeHeroSlides(db)
    }, statusCode: StatusCodes.Status201Created);
}

static string GetStr(JsonElement obj, string prop) =>
    obj.TryGetProperty(prop, out var el) && el.ValueKind == JsonValueKind.String ? el.GetString() ?? "" : "";

var api = app.MapGroup("/api").RequireRateLimiting("api");

api.MapGet("/health", () => Results.Ok(new { status = "ok", storage = "data-sqlite" }));

// Public Hero Slides
api.MapGet("/hero-slides", (DatabaseService db) =>
    Results.Ok(new { slides = SerializeHeroSlides(db) }));

api.MapGet("/hero-slides/{slot:int}", (int slot, DatabaseService db, HttpContext ctx) =>
{
    if (slot is < 1 or > 4)
        return Results.BadRequest(new { error = "Slide slot must be between 1 and 4." });
    var row = db.GetHeroSlideBySlot(slot);
    if (row is null)
        return Results.NotFound(new { error = "Custom slide not found." });
    var binPath = SecurityService.SafeResolvePath(db.HeroUploadsRoot, row.StoredFilename);
    if (!File.Exists(binPath))
        return Results.NotFound(new { error = "Stored slide file missing." });

    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    ctx.Response.Headers["Cache-Control"] = "public, max-age=300";
    return Results.File(binPath, row.DetectedMime);
});

// Public Clinic Profile & Treatments
api.MapGet("/clinic/public", (DatabaseService db) =>
    Results.Ok(new
    {
        profile = SerializeProfile(db.GetDoctorProfile()),
        treatments = db.ListTreatments().Select(SerializeTreatment)
    }));

api.MapGet("/treatments", (DatabaseService db) =>
    Results.Ok(new { treatments = db.ListTreatments().Select(SerializeTreatment) }));

// Doctor Auth
api.MapGet("/auth/status", (DatabaseService db) =>
    Results.Ok(new { needsBootstrap = db.NeedsPrimaryBootstrap(), primaryEmail = db.PrimaryAdminEmail }));

api.MapPost("/auth/bootstrap", (JsonElement body, DatabaseService db, SecurityService sec) =>
{
    if (!db.NeedsPrimaryBootstrap())
        return Results.Conflict(new { error = "Primary clinic password has already been configured." });
    var password = GetStr(body, "password");
    if (password.Length is < 8 or > 128)
        return Results.BadRequest(new { error = "Password must be between 8 and 128 characters." });

    try
    {
        var user = db.BootstrapPrimaryPassword(password);
        var token = sec.IssueDoctorSession(user);
        return Results.Json(new { token, user = SerializeUser(user) }, statusCode: StatusCodes.Status201Created);
    }
    catch (Exception ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
}).RequireRateLimiting("auth");

api.MapPost("/auth/login", (JsonElement body, DatabaseService db, SecurityService sec) =>
{
    var email = GetStr(body, "email").Trim().ToLowerInvariant();
    var password = GetStr(body, "password");
    if (!SecurityService.IsValidEmail(email) || string.IsNullOrEmpty(password) || password.Length > 128)
        return Results.BadRequest(new { error = "Valid email and password are required." });

    var user = db.GetAuthorizedUserByEmail(email);
    if (user is null)
        return Results.Json(new { error = "Invalid credentials or unauthorized account." }, statusCode: StatusCodes.Status401Unauthorized);

    bool valid = false;
    if (user.IsPrimaryAdmin == 1 && !string.IsNullOrEmpty(db.EnvAdminPassword))
        valid = SecurityService.SafeEquals(password, db.EnvAdminPassword);
    else if (!string.IsNullOrEmpty(user.PasswordHash))
        valid = SecurityService.VerifyPassword(password, user.PasswordHash);

    if (!valid)
        return Results.Json(new { error = "Invalid credentials or unauthorized account." }, statusCode: StatusCodes.Status401Unauthorized);

    var token = sec.IssueDoctorSession(user);
    return Results.Ok(new { token, user = SerializeUser(user) });
}).RequireRateLimiting("auth");

api.MapGet("/auth/me", (HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    var user = AuthenticateDoctor(req, db, sec);
    return user is null ? UnauthorizedDoctor(req) : Results.Ok(new { user = SerializeUser(user) });
});

// Diagnostic File Uploads
api.MapPost("/uploads", async (HttpRequest req, DatabaseService db) =>
{
    if (!req.HasFormContentType)
        return Results.BadRequest(new { error = "Invalid multipart upload payload." });

    var form = await req.ReadFormAsync();
    var category = form["category"].ToString();
    var uploaded = new List<(string Name, byte[] Buffer)>();

    foreach (var file in form.Files.Take(3))
    {
        if (file.Length > 10 * 1024 * 1024)
            return Results.BadRequest(new { error = "File size exceeds 10 MB limit." });
        using var ms = new MemoryStream();
        await file.CopyToAsync(ms);
        uploaded.Add((file.FileName, ms.ToArray()));
    }

    return await PersistValidatedUploadsAsync(uploaded, category, db);
}).RequireRateLimiting("upload");

api.MapPost("/uploads-json", async (JsonElement body, DatabaseService db) =>
{
    var category = GetStr(body, "category");
    var uploaded = new List<(string Name, byte[] Buffer)>();

    if (body.TryGetProperty("files", out var filesEl) && filesEl.ValueKind == JsonValueKind.Array)
    {
        foreach (var item in filesEl.EnumerateArray().Take(3))
        {
            if (item.ValueKind != JsonValueKind.Object) continue;
            var name = GetStr(item, "name");
            var b64 = GetStr(item, "dataBase64");
            if (string.IsNullOrEmpty(b64)) continue;
            try
            {
                uploaded.Add((string.IsNullOrEmpty(name) ? "dental-scan" : name, Convert.FromBase64String(b64)));
            }
            catch
            {
                return Results.BadRequest(new { error = "Invalid Base64 upload data." });
            }
        }
    }

    return await PersistValidatedUploadsAsync(uploaded, category, db);
}).RequireRateLimiting("upload");

api.MapGet("/uploads/{id}", (string id, HttpRequest req, HttpContext ctx, DatabaseService db, SecurityService sec) =>
{
    if (!SecurityService.IsValidUploadId(id))
        return Results.BadRequest(new { error = "Invalid diagnostic file identifier." });

    var attachment = db.GetAttachmentById(id);
    if (attachment is null)
        return Results.NotFound(new { error = "Diagnostic file not found." });

    var doctor = AuthenticateDoctor(req, db, sec);
    var clientToken = req.Headers["X-Upload-Token"].ToString().Trim();
    var isAuthorizedPatient = !string.IsNullOrEmpty(clientToken) &&
        (SecurityService.SafeEquals(SecurityService.Sha256Hex(clientToken), attachment.UploadTokenHash) ||
         sec.VerifyScanViewToken(clientToken, id));

    if (doctor is null && !isAuthorizedPatient)
        return Results.Json(new { error = "Access denied to this patient record." }, statusCode: StatusCodes.Status403Forbidden);

    var binPath = SecurityService.SafeResolvePath(db.UploadsRoot, attachment.StoredFilename);
    if (!File.Exists(binPath))
        return Results.NotFound(new { error = "Stored file payload missing." });

    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    ctx.Response.Headers["Cache-Control"] = "private, no-store";
    ctx.Response.Headers["Content-Security-Policy"] = "sandbox; default-src 'none'";
    var disposition = attachment.DetectedMime == "application/pdf"
        ? $"attachment; filename=\"scan-{id}.pdf\""
        : $"inline; filename=\"scan-{id}{attachment.Ext}\"";
    ctx.Response.Headers["Content-Disposition"] = disposition;
    return Results.File(binPath, attachment.DetectedMime);
});

api.MapDelete("/uploads/{id}", (string id, HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    if (!SecurityService.IsValidUploadId(id))
        return Results.BadRequest(new { error = "Invalid diagnostic file identifier." });

    var attachment = db.GetAttachmentById(id);
    if (attachment is null)
        return Results.NotFound(new { error = "Diagnostic file not found." });

    var doctor = AuthenticateDoctor(req, db, sec);
    var clientToken = req.Headers["X-Upload-Token"].ToString().Trim();
    var isUploader = !string.IsNullOrEmpty(clientToken) &&
        attachment.AppointmentId is null &&
        SecurityService.SafeEquals(SecurityService.Sha256Hex(clientToken), attachment.UploadTokenHash);

    if (doctor is null && !isUploader)
        return Results.Json(new { error = "Access denied." }, statusCode: StatusCodes.Status403Forbidden);

    var binPath = SecurityService.SafeResolvePath(db.UploadsRoot, attachment.StoredFilename);
    if (File.Exists(binPath)) File.Delete(binPath);
    db.DeleteAttachment(id);
    return Results.Ok(new { deleted = true });
});

// Patient Appointments
api.MapPost("/appointments", (JsonElement body, DatabaseService db, SecurityService sec) =>
{
    static string TrimCap(string v, int max) => v.Trim().Length > max ? v.Trim()[..max] : v.Trim();

    var patientName = TrimCap(GetStr(body, "patientName"), 80);
    var patientEmail = TrimCap(GetStr(body, "patientEmail"), 120).ToLowerInvariant();
    var patientPhone = TrimCap(GetStr(body, "patientPhone"), 25);
    var preferredDate = GetStr(body, "preferredDate").Trim();
    var preferredTime = GetStr(body, "preferredTime").Trim();
    var notes = TrimCap(GetStr(body, "notes"), 1000);

    var rawLang = GetStr(body, "preferredLanguage");
    var preferredLanguage = rawLang is "tr" or "en" or "de" or "ar" ? rawLang : "tr";

    var rawTreat = GetStr(body, "treatmentType");
    var treatmentType = rawTreat is "implant" or "aesthetic" or "orthodontics" or "endodontics" or "checkup" or "emergency"
        ? rawTreat
        : "checkup";

    if (patientName.Length < 2 ||
        !SecurityService.IsValidEmail(patientEmail) ||
        (patientPhone.Length > 0 && !SecurityService.IsValidPhone(patientPhone)) ||
        !SecurityService.IsValidDate(preferredDate) ||
        !SecurityService.IsValidTime(preferredTime))
    {
        return Results.BadRequest(new { error = "Valid patient details, date, and time are required." });
    }

    var verifiedAttachmentIds = new List<string>();
    if (body.TryGetProperty("attachments", out var attEl) && attEl.ValueKind == JsonValueKind.Array)
    {
        foreach (var item in attEl.EnumerateArray().Take(3))
        {
            if (item.ValueKind != JsonValueKind.Object) continue;
            var attId = GetStr(item, "id");
            var uploadToken = GetStr(item, "uploadToken");
            if (!SecurityService.IsValidUploadId(attId) || string.IsNullOrEmpty(uploadToken))
                return Results.BadRequest(new { error = "Invalid diagnostic attachment verification token." });

            var existingAtt = db.GetAttachmentById(attId);
            if (existingAtt is null ||
                existingAtt.AppointmentId is not null ||
                !SecurityService.SafeEquals(SecurityService.Sha256Hex(uploadToken), existingAtt.UploadTokenHash))
            {
                return Results.Json(new { error = "Diagnostic attachment ownership could not be verified." }, statusCode: StatusCodes.Status403Forbidden);
            }
            verifiedAttachmentIds.Add(attId);
        }
    }

    var id = Guid.NewGuid().ToString();
    var trackingCode = SecurityService.GenerateTrackingCode();
    while (db.GetAppointmentByTracking(trackingCode) is not null)
        trackingCode = SecurityService.GenerateTrackingCode();

    var created = db.CreateAppointment(
        id, trackingCode, patientName, patientEmail, patientPhone,
        preferredLanguage, treatmentType, preferredDate, preferredTime, notes, verifiedAttachmentIds
    );
    var attachments = db.ListAttachmentsForAppointment(created.Id);
    return Results.Json(new { appointment = SerializeAppointment(created, attachments, sec) }, statusCode: StatusCodes.Status201Created);
});

api.MapPost("/appointments/lookup", (JsonElement body, DatabaseService db, SecurityService sec) =>
{
    var trackingCode = GetStr(body, "trackingCode").Trim().ToUpperInvariant();
    var contact = GetStr(body, "contact").Trim();

    if (!SecurityService.IsValidTrackingCode(trackingCode) || contact.Length < 4)
        return Results.BadRequest(new { error = "Valid tracking code and email/phone contact are required." });

    var appt = db.GetAppointmentByTracking(trackingCode);
    if (appt is null || !SecurityService.ContactMatchesAppointment(appt, contact))
        return Results.NotFound(new { error = "No matching appointment found." });

    return Results.Ok(new { appointment = SerializeAppointment(appt, db.ListAttachmentsForAppointment(appt.Id), sec) });
}).RequireRateLimiting("auth");

api.MapPost("/appointments/{id}/cancel", (string id, JsonElement body, DatabaseService db, SecurityService sec) =>
{
    var trackingCode = GetStr(body, "trackingCode").Trim().ToUpperInvariant();
    var contact = GetStr(body, "contact").Trim();

    if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(trackingCode) || string.IsNullOrEmpty(contact))
        return Results.BadRequest(new { error = "Appointment identifier, tracking code, and contact are required." });

    var existing = db.GetAppointmentById(id);
    if (existing is null)
        return Results.NotFound(new { error = "Appointment not found." });

    if (existing.TrackingCode != trackingCode || !SecurityService.ContactMatchesAppointment(existing, contact))
        return Results.Json(new { error = "Unable to verify appointment ownership." }, statusCode: StatusCodes.Status403Forbidden);

    if (existing.Status != "pending")
        return Results.BadRequest(new { error = "Only pending appointments can be cancelled." });

    var updated = db.CancelAppointmentByPatient(id);
    if (updated is null)
        return Results.BadRequest(new { error = "Appointment could not be cancelled." });

    return Results.Ok(new { appointment = SerializeAppointment(updated, db.ListAttachmentsForAppointment(updated.Id), sec) });
}).RequireRateLimiting("auth");

// Doctor Portal APIs
api.MapGet("/doctor/appointments", (HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    if (AuthenticateDoctor(req, db, sec) is null) return UnauthorizedDoctor(req);
    var items = db.ListAllAppointments(150)
        .Select(row => SerializeAppointment(row, db.ListAttachmentsForAppointment(row.Id), sec));
    return Results.Ok(new { appointments = items });
});

api.MapPatch("/doctor/appointments/{id}", (string id, JsonElement body, HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    if (AuthenticateDoctor(req, db, sec) is null) return UnauthorizedDoctor(req);

    var rawStatus = GetStr(body, "status");
    if (rawStatus is not ("pending" or "confirmed" or "completed" or "cancelled"))
        return Results.BadRequest(new { error = "Valid appointment status is required." });

    var clinicNote = GetStr(body, "clinicNote").Trim();
    if (clinicNote.Length > 1000) clinicNote = clinicNote[..1000];

    var rawDate = GetStr(body, "preferredDate");
    var preferredDate = SecurityService.IsValidDate(rawDate) ? rawDate : null;

    var rawTime = GetStr(body, "preferredTime");
    var preferredTime = SecurityService.IsValidTime(rawTime) ? rawTime : null;

    var updated = db.UpdateAppointmentByDoctor(id, rawStatus, clinicNote, preferredDate, preferredTime);
    if (updated is null)
        return Results.NotFound(new { error = "Appointment not found." });

    return Results.Ok(new { appointment = SerializeAppointment(updated, db.ListAttachmentsForAppointment(updated.Id), sec) });
});

api.MapPost("/doctor/appointments/{id}/reply", async (string id, JsonElement body, HttpRequest req, DatabaseService db, SecurityService sec, MailerService mailer) =>
{
    if (AuthenticateDoctor(req, db, sec) is null) return UnauthorizedDoctor(req);

    var rawMsg = GetStr(body, "message");
    if (string.IsNullOrEmpty(rawMsg)) rawMsg = GetStr(body, "clinicNote");
    var message = rawMsg.Trim();
    if (message.Length > 1000) message = message[..1000];

    if (string.IsNullOrEmpty(message))
        return Results.BadRequest(new { error = "Lütfen göndermek istediğiniz yanıt metnini yazın." });

    var existing = db.GetAppointmentById(id);
    if (existing is null)
        return Results.NotFound(new { error = "Appointment not found." });

    if (!SecurityService.IsValidEmail(existing.PatientEmail))
        return Results.BadRequest(new { error = "Kayıtta geçerli bir hasta e-posta adresi bulunamadı." });

    var rawStatus = GetStr(body, "status");
    var nextStatus = rawStatus is "pending" or "confirmed" or "completed" or "cancelled" ? rawStatus : existing.Status;

    var updated = db.UpdateAppointmentByDoctor(id, nextStatus, message, null, null) ?? existing;
    var serialized = SerializeAppointment(updated, db.ListAttachmentsForAppointment(updated.Id), sec);

    if (!mailer.IsConfigured())
    {
        return Results.Json(new
        {
            appointment = serialized,
            emailSent = false,
            code = "SMTP_NOT_CONFIGURED",
            error = "E-posta sunucusu (SMTP) ayarları tanımlanmadığı için e-posta gönderilemedi. Yanıtınız nota kaydedildi."
        }, statusCode: StatusCodes.Status503ServiceUnavailable);
    }

    var profile = db.GetDoctorProfile();
    try
    {
        await mailer.SendPatientReplyEmailAsync(new PatientReplyEmailInput(
            updated.PatientEmail,
            updated.PatientName,
            updated.TrackingCode,
            message,
            updated.Notes,
            profile.FullName,
            profile.ClinicPhone,
            profile.ClinicAddress,
            updated.PreferredLanguage
        ));
        return Results.Ok(new { appointment = serialized, emailSent = true });
    }
    catch (Exception ex)
    {
        app.Logger.LogError("Failed to send doctor reply email: {Type}", ex.GetType().Name);
        return Results.Json(new
        {
            appointment = serialized,
            emailSent = false,
            error = "E-posta gönderilirken sunucu hatası oluştu. Yanıtınız nota kaydedildi; SMTP ayarlarını kontrol edin."
        }, statusCode: StatusCodes.Status502BadGateway);
    }
}).RequireRateLimiting("reply");

api.MapDelete("/doctor/appointments/{id}", (string id, HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    if (AuthenticateDoctor(req, db, sec) is null) return UnauthorizedDoctor(req);
    if (db.GetAppointmentById(id) is null)
        return Results.NotFound(new { error = "Appointment not found." });

    var removed = db.DeleteAppointmentAndAttachments(id);
    foreach (var att in removed)
    {
        try
        {
            var binPath = SecurityService.SafeResolvePath(db.UploadsRoot, att.StoredFilename);
            if (File.Exists(binPath)) File.Delete(binPath);
        }
        catch { /* Ignore missing file */ }
    }
    return Results.Ok(new { deleted = true });
});

api.MapGet("/doctor/profile", (HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    var doctor = AuthenticateDoctor(req, db, sec);
    if (doctor is null) return UnauthorizedDoctor(req);
    if (DatabaseService.ResolveAccessRole(doctor) != "admin")
        return Results.Json(new { error = "Bu işlem için yönetici yetkisi gereklidir." }, statusCode: StatusCodes.Status403Forbidden);
    return Results.Ok(new { profile = SerializeProfile(db.GetDoctorProfile()) });
});

api.MapPut("/doctor/profile", (JsonElement body, HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    var doctor = AuthenticateDoctor(req, db, sec);
    if (doctor is null) return UnauthorizedDoctor(req);
    if (DatabaseService.ResolveAccessRole(doctor) != "admin")
        return Results.Json(new { error = "Bu işlem için yönetici yetkisi gereklidir." }, statusCode: StatusCodes.Status403Forbidden);

    static string TrimCap(string v, int max) => v.Trim().Length > max ? v.Trim()[..max] : v.Trim();

    var fullName = TrimCap(GetStr(body, "fullName"), 100);
    var roleTitle = TrimCap(GetStr(body, "roleTitle"), 120);
    var bio = TrimCap(GetStr(body, "bio"), 800);
    var credentials = TrimCap(GetStr(body, "credentials"), 160);
    var experienceYears = TrimCap(GetStr(body, "experienceYears"), 40);
    var waRaw = new string(GetStr(body, "whatsappNumber").Where(char.IsDigit).ToArray());
    var whatsappNumber = waRaw.Length > 20 ? waRaw[..20] : waRaw;
    var clinicAddress = TrimCap(GetStr(body, "clinicAddress"), 200);
    var clinicHours = TrimCap(GetStr(body, "clinicHours"), 120);
    var clinicPhone = TrimCap(GetStr(body, "clinicPhone"), 40);

    if (fullName.Length < 2 || roleTitle.Length < 2 || bio.Length < 10 || whatsappNumber.Length < 8)
        return Results.BadRequest(new { error = "Valid doctor profile details and WhatsApp number are required." });

    var updated = db.UpdateDoctorProfile(
        fullName,
        roleTitle,
        bio,
        string.IsNullOrEmpty(credentials) ? "DDS, PhD" : credentials,
        string.IsNullOrEmpty(experienceYears) ? "30+ Yıl" : experienceYears,
        whatsappNumber,
        string.IsNullOrEmpty(clinicAddress) ? "Akat Mah. Meydan Cad. Mermerler Sitesi 16B Kat 3 Daire 7 Beşiktaş İstanbul" : clinicAddress,
        string.IsNullOrEmpty(clinicHours) ? "Pazartesi – Cuma · 10:00 – 18:00\nCumartesi · 10:00 – 14:00" : clinicHours,
        string.IsNullOrEmpty(clinicPhone) ? "+90 532 448 41 50" : clinicPhone
    );

    return Results.Ok(new { profile = SerializeProfile(updated) });
});

api.MapPost("/doctor/hero-slides/{slot:int}", async (int slot, HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    var doctor = AuthenticateDoctor(req, db, sec);
    if (doctor is null) return UnauthorizedDoctor(req);
    if (DatabaseService.ResolveAccessRole(doctor) != "admin")
        return Results.Json(new { error = "Bu işlem için yönetici yetkisi gereklidir." }, statusCode: StatusCodes.Status403Forbidden);
    if (slot is < 1 or > 4)
        return Results.BadRequest(new { error = "Slide slot must be between 1 and 4." });
    if (!req.HasFormContentType)
        return Results.BadRequest(new { error = "Invalid multipart upload payload." });

    var form = await req.ReadFormAsync();
    var file = form.Files.GetFile("file") ?? form.Files.FirstOrDefault();
    if (file is null)
        return Results.BadRequest(new { error = "Image file is required." });

    using var ms = new MemoryStream();
    await file.CopyToAsync(ms);
    return await PersistHeroSlideAsync(slot, ms.ToArray(), db);
}).RequireRateLimiting("upload");

api.MapPost("/doctor/hero-slides-json/{slot:int}", async (int slot, JsonElement body, HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    var doctor = AuthenticateDoctor(req, db, sec);
    if (doctor is null) return UnauthorizedDoctor(req);
    if (DatabaseService.ResolveAccessRole(doctor) != "admin")
        return Results.Json(new { error = "Bu işlem için yönetici yetkisi gereklidir." }, statusCode: StatusCodes.Status403Forbidden);
    if (slot is < 1 or > 4)
        return Results.BadRequest(new { error = "Slide slot must be between 1 and 4." });

    var b64 = GetStr(body, "dataBase64");
    if (string.IsNullOrEmpty(b64))
        return Results.BadRequest(new { error = "Image data is required." });

    byte[] bytes;
    try
    {
        bytes = Convert.FromBase64String(b64);
    }
    catch
    {
        return Results.BadRequest(new { error = "Invalid Base64 image data." });
    }
    return await PersistHeroSlideAsync(slot, bytes, db);
}).RequireRateLimiting("upload");

api.MapDelete("/doctor/hero-slides/{slot:int}", (int slot, HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    var doctor = AuthenticateDoctor(req, db, sec);
    if (doctor is null) return UnauthorizedDoctor(req);
    if (DatabaseService.ResolveAccessRole(doctor) != "admin")
        return Results.Json(new { error = "Bu işlem için yönetici yetkisi gereklidir." }, statusCode: StatusCodes.Status403Forbidden);
    if (slot is < 1 or > 4)
        return Results.BadRequest(new { error = "Slide slot must be between 1 and 4." });

    var deleted = db.DeleteHeroSlide(slot);
    if (deleted is not null)
    {
        try
        {
            var oldPath = SecurityService.SafeResolvePath(db.HeroUploadsRoot, deleted.StoredFilename);
            if (File.Exists(oldPath)) File.Delete(oldPath);
        }
        catch { /* Ignore file removal error */ }
    }
    return Results.Ok(new { slides = SerializeHeroSlides(db) });
});

api.MapGet("/doctor/treatments", (HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    var doctor = AuthenticateDoctor(req, db, sec);
    if (doctor is null) return UnauthorizedDoctor(req);
    if (DatabaseService.ResolveAccessRole(doctor) != "admin")
        return Results.Json(new { error = "Bu işlem için yönetici yetkisi gereklidir." }, statusCode: StatusCodes.Status403Forbidden);
    return Results.Ok(new { treatments = db.ListTreatments().Select(SerializeTreatment) });
});

api.MapPost("/doctor/treatments", (JsonElement body, HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    var doctor = AuthenticateDoctor(req, db, sec);
    if (doctor is null) return UnauthorizedDoctor(req);
    if (DatabaseService.ResolveAccessRole(doctor) != "admin")
        return Results.Json(new { error = "Bu işlem için yönetici yetkisi gereklidir." }, statusCode: StatusCodes.Status403Forbidden);

    static string TrimCap(string v, int max) => v.Trim().Length > max ? v.Trim()[..max] : v.Trim();
    var sortOrder = body.TryGetProperty("sortOrder", out var soEl) && soEl.TryGetInt32(out var parsed) && parsed is >= 0 and <= 999
        ? parsed
        : db.ListTreatments().Count + 1;
    var codeLabel = TrimCap(GetStr(body, "codeLabel"), 12);
    if (string.IsNullOrEmpty(codeLabel)) codeLabel = $"{sortOrder:00}.";
    var title = TrimCap(GetStr(body, "title"), 120);
    var duration = TrimCap(GetStr(body, "duration"), 60);
    var description = TrimCap(GetStr(body, "description"), 600);

    if (title.Length < 2 || description.Length < 5)
        return Results.BadRequest(new { error = "Tedavi başlığı (en az 2 karakter) ve açıklaması (en az 5 karakter) zorunludur." });

    var created = db.CreateTreatment(sortOrder, codeLabel, title, duration, description);
    return Results.Json(new { treatment = SerializeTreatment(created), treatments = db.ListTreatments().Select(SerializeTreatment) }, statusCode: StatusCodes.Status201Created);
});

IResult HandleUpdateTreatment(string id, JsonElement body, HttpRequest req, DatabaseService db, SecurityService sec)
{
    var doctor = AuthenticateDoctor(req, db, sec);
    if (doctor is null) return UnauthorizedDoctor(req);
    if (DatabaseService.ResolveAccessRole(doctor) != "admin")
        return Results.Json(new { error = "Bu işlem için yönetici yetkisi gereklidir." }, statusCode: StatusCodes.Status403Forbidden);

    static string TrimCap(string v, int max) => v.Trim().Length > max ? v.Trim()[..max] : v.Trim();
    var sortOrder = body.TryGetProperty("sortOrder", out var soEl) && soEl.TryGetInt32(out var parsed) && parsed is >= 0 and <= 999
        ? parsed
        : 1;
    var codeLabel = TrimCap(GetStr(body, "codeLabel"), 12);
    if (string.IsNullOrEmpty(codeLabel)) codeLabel = $"{sortOrder:00}.";
    var title = TrimCap(GetStr(body, "title"), 120);
    var duration = TrimCap(GetStr(body, "duration"), 60);
    var description = TrimCap(GetStr(body, "description"), 600);

    if (title.Length < 2 || description.Length < 5)
        return Results.BadRequest(new { error = "Tedavi başlığı (en az 2 karakter) ve açıklaması (en az 5 karakter) zorunludur." });

    var updated = db.UpdateTreatment(id, sortOrder, codeLabel, title, duration, description);
    if (updated is null) return Results.NotFound(new { error = "Tedavi kaydı bulunamadı." });
    return Results.Ok(new { treatment = SerializeTreatment(updated), treatments = db.ListTreatments().Select(SerializeTreatment) });
}

api.MapPut("/doctor/treatments/{id}", HandleUpdateTreatment);
api.MapPost("/doctor/treatments/{id}/update", HandleUpdateTreatment);

IResult HandleDeleteTreatment(string id, HttpRequest req, DatabaseService db, SecurityService sec)
{
    var doctor = AuthenticateDoctor(req, db, sec);
    if (doctor is null) return UnauthorizedDoctor(req);
    if (DatabaseService.ResolveAccessRole(doctor) != "admin")
        return Results.Json(new { error = "Bu işlem için yönetici yetkisi gereklidir." }, statusCode: StatusCodes.Status403Forbidden);

    if (!db.DeleteTreatment(id)) return Results.NotFound(new { error = "Tedavi kaydı bulunamadı." });
    return Results.Ok(new { deleted = true, treatments = db.ListTreatments().Select(SerializeTreatment) });
}

api.MapDelete("/doctor/treatments/{id}", HandleDeleteTreatment);
api.MapPost("/doctor/treatments/{id}/delete", HandleDeleteTreatment);

api.MapGet("/doctor/users", (HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    var doctor = AuthenticateDoctor(req, db, sec);
    if (doctor is null) return UnauthorizedDoctor(req);
    if (DatabaseService.ResolveAccessRole(doctor) != "admin")
        return Results.Json(new { error = "Bu işlem için yönetici yetkisi gereklidir." }, statusCode: StatusCodes.Status403Forbidden);
    return Results.Ok(new { users = db.ListAuthorizedUsers().Select(SerializeUser) });
});

api.MapPost("/doctor/users", (JsonElement body, HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    var doctor = AuthenticateDoctor(req, db, sec);
    if (doctor is null) return UnauthorizedDoctor(req);
    if (DatabaseService.ResolveAccessRole(doctor) != "admin")
        return Results.Json(new { error = "Bu işlem için yönetici yetkisi gereklidir." }, statusCode: StatusCodes.Status403Forbidden);

    var email = GetStr(body, "email").Trim().ToLowerInvariant();
    var displayName = GetStr(body, "displayName").Trim();
    if (displayName.Length > 80) displayName = displayName[..80];
    var roleTitle = GetStr(body, "roleTitle").Trim();
    if (roleTitle.Length > 80) roleTitle = roleTitle[..80];
    var accessRole = GetStr(body, "accessRole") == "admin" ? "admin" : "user";
    var password = GetStr(body, "password");

    if (!SecurityService.IsValidEmail(email) || email.Length > 120 ||
        displayName.Length < 2 || roleTitle.Length < 2 ||
        password.Length is < 8 or > 128)
    {
        return Results.BadRequest(new { error = "Valid email, full name, clinical title, and password (min 8 chars) are required." });
    }

    try
    {
        var created = db.CreateAuthorizedUser(email, displayName, roleTitle, accessRole, password);
        return Results.Json(new { user = SerializeUser(created) }, statusCode: StatusCodes.Status201Created);
    }
    catch (Exception ex)
    {
        return Results.Conflict(new { error = ex.Message });
    }
});

api.MapPatch("/doctor/users/{id}", (string id, JsonElement body, HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    var doctor = AuthenticateDoctor(req, db, sec);
    if (doctor is null) return UnauthorizedDoctor(req);
    if (DatabaseService.ResolveAccessRole(doctor) != "admin")
        return Results.Json(new { error = "Bu işlem için yönetici yetkisi gereklidir." }, statusCode: StatusCodes.Status403Forbidden);

    var rawRole = GetStr(body, "accessRole");
    if (rawRole is not ("admin" or "user"))
        return Results.BadRequest(new { error = "Geçerli bir yetki türü gereklidir." });
    if (doctor.Id == id)
        return Results.BadRequest(new { error = "Kendi aktif oturumunuzun yetkisini değiştiremezsiniz." });

    var updated = db.UpdateAuthorizedUserRole(id, rawRole);
    return updated is null
        ? Results.BadRequest(new { error = "Ana yöneticinin yetkisi değiştirilemez veya kullanıcı bulunamadı." })
        : Results.Ok(new { user = SerializeUser(updated) });
});

api.MapDelete("/doctor/users/{id}", (string id, HttpRequest req, DatabaseService db, SecurityService sec) =>
{
    var doctor = AuthenticateDoctor(req, db, sec);
    if (doctor is null) return UnauthorizedDoctor(req);
    if (DatabaseService.ResolveAccessRole(doctor) != "admin")
        return Results.Json(new { error = "Bu işlem için yönetici yetkisi gereklidir." }, statusCode: StatusCodes.Status403Forbidden);
    if (doctor.Id == id)
        return Results.BadRequest(new { error = "Cannot remove your own active session." });

    return db.DeleteAuthorizedUser(id)
        ? Results.Ok(new { deleted = true })
        : Results.BadRequest(new { error = "Cannot remove primary administrator or user not found." });
});

api.Map("{**catchAll}", () =>
    Results.Json(new { error = "API endpoint not found." }, statusCode: StatusCodes.Status404NotFound));

// Static SPA frontend from wwwroot/
app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        var name = ctx.File.Name;
        if (string.Equals(name, "index.html", StringComparison.OrdinalIgnoreCase))
        {
            ctx.Context.Response.Headers.CacheControl = "no-cache, no-store, must-revalidate";
        }
        else if (ctx.Context.Request.Path.StartsWithSegments("/assets"))
        {
            ctx.Context.Response.Headers.CacheControl = "public, max-age=31536000, immutable";
        }
    }
});
app.MapFallback(async context =>
{
    var p = context.Request.Path.Value ?? string.Empty;
    if (p.StartsWith("/assets/", StringComparison.OrdinalIgnoreCase) ||
        p.StartsWith("/src/assets/", StringComparison.OrdinalIgnoreCase) ||
        Path.HasExtension(p))
    {
        context.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }
    context.Response.ContentType = "text/html; charset=utf-8";
    context.Response.Headers.CacheControl = "no-cache, no-store, must-revalidate";
    var indexPath = Path.Combine(app.Environment.WebRootPath, "index.html");
    await context.Response.SendFileAsync(indexPath);
});

app.Run();
