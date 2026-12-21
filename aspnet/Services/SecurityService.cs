using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace ClinicApp.Services;

public sealed record FileSignatureInfo(string Mime, string Ext);

public sealed record DoctorSessionPayload(
    string Uid,
    string Email,
    string DisplayName,
    string RoleTitle,
    bool IsPrimaryAdmin,
    long Exp
);

public sealed record ScanViewTokenPayload(
    string Type,
    string AttId,
    long Exp
);

public sealed class SecurityService
{
    public const long TokenTtlMs = 8L * 60 * 60 * 1000;
    public const long ScanTokenTtlMs = 7L * 24 * 60 * 60 * 1000;
    private const int Pbkdf2Iterations = 120_000;

    private static readonly Regex EmailPattern = new(@"^[^\s@]+@[^\s@]+\.[^\s@]+$", RegexOptions.Compiled);
    private static readonly Regex PhonePattern = new(@"^[+0-9\s\-()]{7,25}$", RegexOptions.Compiled);
    private static readonly Regex DatePattern = new(@"^\d{4}-\d{2}-\d{2}$", RegexOptions.Compiled);
    private static readonly Regex TimePattern = new(@"^\d{2}:\d{2}$", RegexOptions.Compiled);
    private static readonly Regex TrackingPattern = new(@"^DV-[A-Z0-9]{6}$", RegexOptions.Compiled);
    private static readonly Regex UploadIdPattern = new(@"^[a-zA-Z0-9]{16,64}$", RegexOptions.Compiled);
    private static readonly Regex SafeNameRegex = new(@"[^a-zA-Z0-9._\-\s]", RegexOptions.Compiled);
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    private readonly byte[] _secretKey;

    public SecurityService(IConfiguration config, string dataRoot)
    {
        Directory.CreateDirectory(dataRoot);
        var configured = (config["Clinic:SessionSecret"] ?? Environment.GetEnvironmentVariable("SESSION_SECRET") ?? "").Trim();
        if (configured.Length >= 16)
        {
            _secretKey = Encoding.UTF8.GetBytes(configured);
            return;
        }

        var secretFile = Path.Combine(dataRoot, ".session.secret");
        if (File.Exists(secretFile))
        {
            var stored = File.ReadAllText(secretFile, Encoding.UTF8).Trim();
            if (stored.Length >= 32)
            {
                _secretKey = Encoding.UTF8.GetBytes(stored);
                return;
            }
        }

        var generated = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
        File.WriteAllText(secretFile, generated, Encoding.UTF8);
        _secretKey = Encoding.UTF8.GetBytes(generated);
    }

    public static bool IsValidEmail(string value) => !string.IsNullOrWhiteSpace(value) && EmailPattern.IsMatch(value);
    public static bool IsValidPhone(string value) => PhonePattern.IsMatch(value);
    public static bool IsValidDate(string value) => DatePattern.IsMatch(value);
    public static bool IsValidTime(string value) => TimePattern.IsMatch(value);
    public static bool IsValidTrackingCode(string value) => TrackingPattern.IsMatch(value);
    public static bool IsValidUploadId(string value) => UploadIdPattern.IsMatch(value);

    public static string HashPassword(string password)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var derived = Rfc2898DeriveBytes.Pbkdf2(password, salt, Pbkdf2Iterations, HashAlgorithmName.SHA256, 32);
        return $"pbkdf2${Convert.ToHexString(salt).ToLowerInvariant()}${Convert.ToHexString(derived).ToLowerInvariant()}";
    }

    public static bool VerifyPassword(string password, string storedHash)
    {
        if (string.IsNullOrWhiteSpace(storedHash)) return false;

        var parts = storedHash.Split('$');
        if (parts.Length == 3 && parts[0] == "pbkdf2")
        {
            try
            {
                var salt = Convert.FromHexString(parts[1]);
                var expected = Convert.FromHexString(parts[2]);
                var actual = Rfc2898DeriveBytes.Pbkdf2(password, salt, Pbkdf2Iterations, HashAlgorithmName.SHA256, expected.Length);
                return CryptographicOperations.FixedTimeEquals(actual, expected);
            }
            catch
            {
                return false;
            }
        }

        return false;
    }

    public static bool SafeEquals(string a, string b)
    {
        var aBytes = Encoding.UTF8.GetBytes(a);
        var bBytes = Encoding.UTF8.GetBytes(b);
        return aBytes.Length == bBytes.Length && CryptographicOperations.FixedTimeEquals(aBytes, bBytes);
    }

    public static string Sha256Hex(string value)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(value));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    public static string RandomHex(int byteLength)
    {
        return Convert.ToHexString(RandomNumberGenerator.GetBytes(byteLength)).ToLowerInvariant();
    }

    public static string GenerateTrackingCode()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        var bytes = RandomNumberGenerator.GetBytes(6);
        var sb = new StringBuilder("DV-", 9);
        for (var i = 0; i < 6; i++)
        {
            sb.Append(chars[bytes[i] % chars.Length]);
        }
        return sb.ToString();
    }

    public string SignToken<T>(T payload)
    {
        var json = JsonSerializer.Serialize(payload, JsonOptions);
        var encoded = Base64UrlEncode(Encoding.UTF8.GetBytes(json));
        var sig = ComputeHmac(encoded);
        return $"{encoded}.{sig}";
    }

    public T? VerifyToken<T>(string token) where T : class
    {
        if (string.IsNullOrWhiteSpace(token) || token.Length > 4096) return null;
        var parts = token.Split('.');
        if (parts.Length != 2 || string.IsNullOrEmpty(parts[0]) || string.IsNullOrEmpty(parts[1]))
            return null;

        var expected = ComputeHmac(parts[0]);
        if (!SafeEquals(parts[1], expected)) return null;

        try
        {
            var jsonBytes = Base64UrlDecode(parts[0]);
            return JsonSerializer.Deserialize<T>(jsonBytes, JsonOptions);
        }
        catch
        {
            return null;
        }
    }

    public string IssueDoctorSession(AuthorizedUserRow user)
    {
        var payload = new DoctorSessionPayload(
            user.Id,
            user.Email,
            user.DisplayName,
            user.RoleTitle,
            user.IsPrimaryAdmin == 1,
            DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() + TokenTtlMs
        );
        return SignToken(payload);
    }

    public string IssueScanViewToken(string attachmentId)
    {
        var payload = new ScanViewTokenPayload(
            "scan_view",
            attachmentId,
            DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() + ScanTokenTtlMs
        );
        return SignToken(payload);
    }

    public bool VerifyScanViewToken(string token, string attachmentId)
    {
        var payload = VerifyToken<ScanViewTokenPayload>(token);
        if (payload is null || payload.Type != "scan_view" || payload.AttId != attachmentId)
            return false;
        return payload.Exp > DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
    }

    public static FileSignatureInfo? DetectFileSignature(byte[] buffer)
    {
        if (buffer.Length < 12) return null;

        if (buffer[0] == 0xFF && buffer[1] == 0xD8 && buffer[2] == 0xFF)
            return new FileSignatureInfo("image/jpeg", ".jpg");

        if (buffer[0] == 0x89 && buffer[1] == 0x50 && buffer[2] == 0x4E && buffer[3] == 0x47 &&
            buffer[4] == 0x0D && buffer[5] == 0x0A && buffer[6] == 0x1A && buffer[7] == 0x0A)
            return new FileSignatureInfo("image/png", ".png");

        if (buffer[0] == 0x52 && buffer[1] == 0x49 && buffer[2] == 0x46 && buffer[3] == 0x46 &&
            buffer[8] == 0x57 && buffer[9] == 0x45 && buffer[10] == 0x42 && buffer[11] == 0x50)
            return new FileSignatureInfo("image/webp", ".webp");

        var headLen = Math.Min(64, buffer.Length);
        var headAscii = Encoding.ASCII.GetString(buffer, 0, headLen);
        if (headAscii.Contains("%PDF-", StringComparison.Ordinal))
            return new FileSignatureInfo("application/pdf", ".pdf");

        return null;
    }

    public static string SanitizeDisplayName(string? rawName)
    {
        var baseName = Path.GetFileName(string.IsNullOrWhiteSpace(rawName) ? "dental-scan" : rawName);
        var cleaned = SafeNameRegex.Replace(baseName, "_");
        if (cleaned.Length > 80) cleaned = cleaned[..80];
        return string.IsNullOrWhiteSpace(cleaned) ? "dental-scan" : cleaned;
    }

    public static string SafeResolvePath(string rootDir, string fileName)
    {
        var safeBase = Path.GetFileName(fileName);
        var fullRoot = Path.GetFullPath(rootDir);
        var resolved = Path.GetFullPath(Path.Combine(fullRoot, safeBase));
        if (!resolved.StartsWith(fullRoot + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Invalid storage path.");
        return resolved;
    }

    public static bool ContactMatchesAppointment(AppointmentRow appt, string contactRaw)
    {
        var contact = (contactRaw ?? "").Trim();
        if (string.IsNullOrEmpty(contact)) return false;
        if (string.Equals(contact, appt.PatientEmail, StringComparison.OrdinalIgnoreCase))
            return true;

        var inputDigits = new string(contact.Where(char.IsDigit).ToArray());
        var storedDigits = new string((appt.PatientPhone ?? "").Where(char.IsDigit).ToArray());
        if (inputDigits.Length >= 7 && storedDigits.Length >= 7)
            return storedDigits.EndsWith(inputDigits, StringComparison.Ordinal) ||
                   inputDigits.EndsWith(storedDigits, StringComparison.Ordinal);

        return false;
    }

    public static string ExtractSessionToken(HttpRequest request)
    {
        if (request.Headers.TryGetValue("X-Clinic-Session", out var custom))
        {
            var val = custom.ToString().Trim();
            if (!string.IsNullOrEmpty(val)) return val;
        }
        var auth = request.Headers.Authorization.ToString();
        if (auth.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return auth["Bearer ".Length..].Trim();
        return "";
    }

    private string ComputeHmac(string encoded)
    {
        var hash = HMACSHA256.HashData(_secretKey, Encoding.UTF8.GetBytes(encoded));
        return Base64UrlEncode(hash);
    }

    private static string Base64UrlEncode(byte[] bytes) =>
        Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string input)
    {
        var padded = input.Replace('-', '+').Replace('_', '/');
        switch (padded.Length % 4)
        {
            case 2: padded += "=="; break;
            case 3: padded += "="; break;
        }
        return Convert.FromBase64String(padded);
    }
}
