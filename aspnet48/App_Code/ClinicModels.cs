using System;
using System.Collections.Generic;

public class DoctorProfileData
{
    public string FullName { get; set; }
    public string RoleTitle { get; set; }
    public string Bio { get; set; }
    public string Credentials { get; set; }
    public string ExperienceYears { get; set; }
    public string WhatsappNumber { get; set; }
    public string ClinicAddress { get; set; }
    public string ClinicHours { get; set; }
    public string ClinicPhone { get; set; }
    public string UpdatedAt { get; set; }
}

public class AuthorizedUserData
{
    public string Id { get; set; }
    public string Email { get; set; }
    public string DisplayName { get; set; }
    public string RoleTitle { get; set; }
    public string AccessRole { get; set; }
    public string PasswordHash { get; set; }
    public bool IsPrimaryAdmin { get; set; }
    public string CreatedAt { get; set; }
    public string UpdatedAt { get; set; }
}

public class TreatmentData
{
    public string Id { get; set; }
    public int SortOrder { get; set; }
    public string CodeLabel { get; set; }
    public string Title { get; set; }
    public string Duration { get; set; }
    public string Description { get; set; }
    public string CreatedAt { get; set; }
    public string UpdatedAt { get; set; }
}

public class HeroSlideData
{
    public int Slot { get; set; }
    public string StoredFilename { get; set; }
    public string DetectedMime { get; set; }
    public string Ext { get; set; }
    public long SizeBytes { get; set; }
    public string UpdatedAt { get; set; }
}

public class SeoSettingsData
{
    public string MetaTitle { get; set; }
    public string MetaDescription { get; set; }
    public string Keywords { get; set; }
    public string SiteUrl { get; set; }
    public string OgImageUrl { get; set; }
    public string GoogleVerificationCode { get; set; }
    public bool AllowIndexing { get; set; }
    public string SchemaCity { get; set; }
    public string SchemaDistrict { get; set; }
    public string SchemaPostalCode { get; set; }
    public string UpdatedAt { get; set; }
}

public class DoctorsDatabaseData
{
    public DoctorProfileData Profile { get; set; }
    public List<AuthorizedUserData> Users { get; set; }
    public List<HeroSlideData> HeroSlides { get; set; }
    public List<TreatmentData> Treatments { get; set; }
    public SeoSettingsData Seo { get; set; }

    public DoctorsDatabaseData()
    {
        Users = new List<AuthorizedUserData>();
        HeroSlides = new List<HeroSlideData>();
        Treatments = new List<TreatmentData>();
    }
}

public class AttachmentData
{
    public string Id { get; set; }
    public string AppointmentId { get; set; }
    public string OriginalName { get; set; }
    public string StoredFilename { get; set; }
    public string DetectedMime { get; set; }
    public string Ext { get; set; }
    public long SizeBytes { get; set; }
    public string Category { get; set; }
    public string UploadTokenHash { get; set; }
    public string CreatedAt { get; set; }
}

public class AppointmentData
{
    public string Id { get; set; }
    public string TrackingCode { get; set; }
    public string PatientName { get; set; }
    public string PatientEmail { get; set; }
    public string PatientPhone { get; set; }
    public string PreferredLanguage { get; set; }
    public string TreatmentType { get; set; }
    public string PreferredDate { get; set; }
    public string PreferredTime { get; set; }
    public string Notes { get; set; }
    public string Status { get; set; }
    public string ClinicNote { get; set; }
    public string CreatedAt { get; set; }
    public string UpdatedAt { get; set; }
}

public class AppointmentsDatabaseData
{
    public List<AppointmentData> Appointments { get; set; }
    public List<AttachmentData> Attachments { get; set; }

    public AppointmentsDatabaseData()
    {
        Appointments = new List<AppointmentData>();
        Attachments = new List<AttachmentData>();
    }
}

public class FileSignatureResult
{
    public string Mime { get; set; }
    public string Ext { get; set; }

    public FileSignatureResult(string mime, string ext)
    {
        Mime = mime;
        Ext = ext;
    }
}
