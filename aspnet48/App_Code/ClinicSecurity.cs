using System;
using System.Collections.Generic;
using System.Configuration;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web;
using System.Web.Script.Serialization;

public static class ClinicSecurity
{
    private const long SessionTtlMs = 8L * 60L * 60L * 1000L;
    private const long ScanTokenTtlMs = 7L * 24L * 60L * 60L * 1000L;
    private const int Pbkdf2Iterations = 60000;

    private static readonly Regex EmailRegex = new Regex(@"^[^\s@]+@[^\s@]+\.[^\s@]+$", RegexOptions.Compiled);
    private static readonly Regex PhoneRegex = new Regex(@"^[+0-9\s\-()]{7,25}$", RegexOptions.Compiled);
    private static readonly Regex DateRegex = new Regex(@"^\d{4}-\d{2}-\d{2}$", RegexOptions.Compiled);
    private static readonly Regex TimeRegex = new Regex(@"^\d{2}:\d{2}$", RegexOptions.Compiled);
    private static readonly Regex TrackingRegex = new Regex(@"^DV-[A-Z0-9]{6}$", RegexOptions.Compiled);
    private static readonly Regex UploadIdRegex = new Regex(@"^[a-zA-Z0-9]{16,64}$", RegexOptions.Compiled);
    private static readonly Regex SafeNameRegex = new Regex(@"[^a-zA-Z0-9._\-\s]", RegexOptions.Compiled);

    private static readonly object SecretLock = new object();
    private static byte[] _cachedSecret = null;

    private static readonly object RateLock = new object();
    private static readonly Dictionary<string, List<long>> RateBuckets = new Dictionary<string, List<long>>();

    public static JavaScriptSerializer CreateSerializer()
    {
        JavaScriptSerializer s = new JavaScriptSerializer();
        s.MaxJsonLength = int.MaxValue;
        return s;
    }

    public static long NowUnixMs()
    {
        DateTime epoch = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        return (long)(DateTime.UtcNow - epoch).TotalMilliseconds;
    }

    public static bool CheckRateLimit(string bucketName, string clientIp, int maxRequests, long windowMs)
    {
        long now = NowUnixMs();
        string key = bucketName + "|" + (string.IsNullOrEmpty(clientIp) ? "unknown" : clientIp);
        lock (RateLock)
        {
            List<long> timestamps;
            if (!RateBuckets.TryGetValue(key, out timestamps))
            {
                timestamps = new List<long>();
                RateBuckets[key] = timestamps;
            }

            int removeCount = 0;
            while (removeCount < timestamps.Count && now - timestamps[removeCount] > windowMs)
            {
                removeCount++;
            }
            if (removeCount > 0)
            {
                timestamps.RemoveRange(0, removeCount);
            }

            if (timestamps.Count >= maxRequests)
            {
                return false;
            }

            timestamps.Add(now);
            return true;
        }
    }

    private static byte[] GetSecretKey()
    {
        if (_cachedSecret != null)
        {
            return _cachedSecret;
        }
        lock (SecretLock)
        {
            if (_cachedSecret != null)
            {
                return _cachedSecret;
            }
            string configured = (ConfigurationManager.AppSettings["SESSION_SECRET"] ?? "").Trim();
            if (configured.Length >= 16)
            {
                _cachedSecret = Encoding.UTF8.GetBytes(configured);
                return _cachedSecret;
            }

            string dataRoot = ClinicStore.DataRoot;
            if (!Directory.Exists(dataRoot))
            {
                Directory.CreateDirectory(dataRoot);
            }
            string secretFile = Path.Combine(dataRoot, ".session.secret");
            if (File.Exists(secretFile))
            {
                string stored = File.ReadAllText(secretFile, Encoding.UTF8).Trim();
                if (stored.Length >= 32)
                {
                    _cachedSecret = Encoding.UTF8.GetBytes(stored);
                    return _cachedSecret;
                }
            }

            string generated = RandomHex(32);
            File.WriteAllText(secretFile, generated, Encoding.UTF8);
            _cachedSecret = Encoding.UTF8.GetBytes(generated);
            return _cachedSecret;
        }
    }

    public static byte[] RandomBytes(int count)
    {
        byte[] buf = new byte[count];
        using (RNGCryptoServiceProvider rng = new RNGCryptoServiceProvider())
        {
            rng.GetBytes(buf);
        }
        return buf;
    }

    public static string RandomHex(int byteLength)
    {
        byte[] bytes = RandomBytes(byteLength);
        return BytesToHex(bytes);
    }

    public static string BytesToHex(byte[] bytes)
    {
        StringBuilder sb = new StringBuilder(bytes.Length * 2);
        for (int i = 0; i < bytes.Length; i++)
        {
            sb.Append(bytes[i].ToString("x2"));
        }
        return sb.ToString();
    }

    public static byte[] HexToBytes(string hex)
    {
        if (string.IsNullOrEmpty(hex) || hex.Length % 2 != 0)
        {
            return null;
        }
        byte[] bytes = new byte[hex.Length / 2];
        for (int i = 0; i < bytes.Length; i++)
        {
            bytes[i] = Convert.ToByte(hex.Substring(i * 2, 2), 16);
        }
        return bytes;
    }

    public static string Sha256Hex(string value)
    {
        using (SHA256 sha = SHA256.Create())
        {
            byte[] hash = sha.ComputeHash(Encoding.UTF8.GetBytes(value ?? ""));
            return BytesToHex(hash);
        }
    }

    public static bool SafeEquals(string a, string b)
    {
        byte[] aBytes = Encoding.UTF8.GetBytes(a ?? "");
        byte[] bBytes = Encoding.UTF8.GetBytes(b ?? "");
        return SafeEqualsBytes(aBytes, bBytes);
    }

    public static bool SafeEqualsBytes(byte[] a, byte[] b)
    {
        if (a == null || b == null || a.Length != b.Length)
        {
            return false;
        }
        int diff = 0;
        for (int i = 0; i < a.Length; i++)
        {
            diff |= a[i] ^ b[i];
        }
        return diff == 0;
    }

    public static string HashPassword(string password)
    {
        byte[] salt = RandomBytes(16);
        using (Rfc2898DeriveBytes kdf = new Rfc2898DeriveBytes(Encoding.UTF8.GetBytes(password), salt, Pbkdf2Iterations, HashAlgorithmName.SHA256))
        {
            byte[] derived = kdf.GetBytes(32);
            return "pbkdf2$" + BytesToHex(salt) + "$" + BytesToHex(derived);
        }
    }

    public static bool VerifyPassword(string password, string storedHash)
    {
        if (string.IsNullOrEmpty(storedHash) || string.IsNullOrEmpty(password))
        {
            return false;
        }
        string[] parts = storedHash.Split('$');
        if (parts.Length != 3 || parts[0] != "pbkdf2")
        {
            return false;
        }
        try
        {
            byte[] salt = HexToBytes(parts[1]);
            byte[] expected = HexToBytes(parts[2]);
            if (salt == null || expected == null)
            {
                return false;
            }
            using (Rfc2898DeriveBytes kdf = new Rfc2898DeriveBytes(Encoding.UTF8.GetBytes(password), salt, Pbkdf2Iterations, HashAlgorithmName.SHA256))
            {
                byte[] actual = kdf.GetBytes(expected.Length);
                return SafeEqualsBytes(actual, expected);
            }
        }
        catch
        {
            return false;
        }
    }

    public static string Base64UrlEncode(byte[] bytes)
    {
        return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }

    public static byte[] Base64UrlDecode(string input)
    {
        string padded = input.Replace('-', '+').Replace('_', '/');
        int mod = padded.Length % 4;
        if (mod == 2) padded += "==";
        else if (mod == 3) padded += "=";
        return Convert.FromBase64String(padded);
    }

    private static string ComputeHmac(string encoded)
    {
        using (HMACSHA256 hmac = new HMACSHA256(GetSecretKey()))
        {
            byte[] sig = hmac.ComputeHash(Encoding.UTF8.GetBytes(encoded));
            return Base64UrlEncode(sig);
        }
    }

    public static string SignToken(Dictionary<string, object> payload)
    {
        JavaScriptSerializer s = CreateSerializer();
        string json = s.Serialize(payload);
        string encoded = Base64UrlEncode(Encoding.UTF8.GetBytes(json));
        string sig = ComputeHmac(encoded);
        return encoded + "." + sig;
    }

    public static Dictionary<string, object> VerifyToken(string token)
    {
        if (string.IsNullOrEmpty(token) || token.Length > 4096)
        {
            return null;
        }
        string[] parts = token.Split('.');
        if (parts.Length != 2 || string.IsNullOrEmpty(parts[0]) || string.IsNullOrEmpty(parts[1]))
        {
            return null;
        }
        string expected = ComputeHmac(parts[0]);
        if (!SafeEquals(parts[1], expected))
        {
            return null;
        }
        try
        {
            string json = Encoding.UTF8.GetString(Base64UrlDecode(parts[0]));
            return CreateSerializer().Deserialize<Dictionary<string, object>>(json);
        }
        catch
        {
            return null;
        }
    }

    public static string IssueDoctorSession(AuthorizedUserData user)
    {
        Dictionary<string, object> payload = new Dictionary<string, object>();
        payload["uid"] = user.Id;
        payload["email"] = user.Email;
        payload["displayName"] = user.DisplayName;
        payload["roleTitle"] = user.RoleTitle;
        payload["accessRole"] = ClinicStore.ResolveAccessRole(user);
        payload["isPrimaryAdmin"] = user.IsPrimaryAdmin;
        payload["exp"] = NowUnixMs() + SessionTtlMs;
        return SignToken(payload);
    }

    public static string IssueScanViewToken(string attachmentId)
    {
        Dictionary<string, object> payload = new Dictionary<string, object>();
        payload["type"] = "scan_view";
        payload["attId"] = attachmentId;
        payload["exp"] = NowUnixMs() + ScanTokenTtlMs;
        return SignToken(payload);
    }

    public static bool VerifyScanViewToken(string token, string attachmentId)
    {
        Dictionary<string, object> payload = VerifyToken(token);
        if (payload == null)
        {
            return false;
        }
        string typeVal = GetDictString(payload, "type");
        string attId = GetDictString(payload, "attId");
        long exp = GetDictLong(payload, "exp");
        return typeVal == "scan_view" && attId == attachmentId && exp > NowUnixMs();
    }

    public static string ExtractSessionToken(HttpRequest request)
    {
        string custom = request.Headers["X-Clinic-Session"];
        if (!string.IsNullOrWhiteSpace(custom))
        {
            return custom.Trim();
        }
        string auth = request.Headers["Authorization"];
        if (!string.IsNullOrWhiteSpace(auth) && auth.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
        {
            return auth.Substring(7).Trim();
        }
        return "";
    }

    public static string GetDictString(Dictionary<string, object> dict, string key)
    {
        object val;
        if (dict != null && dict.TryGetValue(key, out val) && val != null)
        {
            return Convert.ToString(val);
        }
        return "";
    }

    public static long GetDictLong(Dictionary<string, object> dict, string key)
    {
        object val;
        if (dict != null && dict.TryGetValue(key, out val) && val != null)
        {
            long parsed;
            if (long.TryParse(Convert.ToString(val), out parsed))
            {
                return parsed;
            }
        }
        return 0L;
    }

    public static bool IsValidEmail(string value)
    {
        return !string.IsNullOrWhiteSpace(value) && EmailRegex.IsMatch(value);
    }

    public static bool IsValidPhone(string value)
    {
        return PhoneRegex.IsMatch(value ?? "");
    }

    public static bool IsValidDate(string value)
    {
        return DateRegex.IsMatch(value ?? "");
    }

    public static bool IsValidTime(string value)
    {
        return TimeRegex.IsMatch(value ?? "");
    }

    public static bool IsValidTrackingCode(string value)
    {
        return TrackingRegex.IsMatch(value ?? "");
    }

    public static bool IsValidUploadId(string value)
    {
        return UploadIdRegex.IsMatch(value ?? "");
    }

    public static string GenerateTrackingCode()
    {
        const string chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        byte[] bytes = RandomBytes(6);
        StringBuilder sb = new StringBuilder("DV-", 9);
        for (int i = 0; i < 6; i++)
        {
            sb.Append(chars[bytes[i] % chars.Length]);
        }
        return sb.ToString();
    }

    public static FileSignatureResult DetectFileSignature(byte[] buffer)
    {
        if (buffer == null || buffer.Length < 12)
        {
            return null;
        }
        if (buffer[0] == 0xFF && buffer[1] == 0xD8 && buffer[2] == 0xFF)
        {
            return new FileSignatureResult("image/jpeg", ".jpg");
        }
        if (buffer[0] == 0x89 && buffer[1] == 0x50 && buffer[2] == 0x4E && buffer[3] == 0x47 &&
            buffer[4] == 0x0D && buffer[5] == 0x0A && buffer[6] == 0x1A && buffer[7] == 0x0A)
        {
            return new FileSignatureResult("image/png", ".png");
        }
        if (buffer[0] == 0x52 && buffer[1] == 0x49 && buffer[2] == 0x46 && buffer[3] == 0x46 &&
            buffer[8] == 0x57 && buffer[9] == 0x45 && buffer[10] == 0x42 && buffer[11] == 0x50)
        {
            return new FileSignatureResult("image/webp", ".webp");
        }
        int headLen = Math.Min(64, buffer.Length);
        string headAscii = Encoding.ASCII.GetString(buffer, 0, headLen);
        if (headAscii.IndexOf("%PDF-", StringComparison.Ordinal) >= 0)
        {
            return new FileSignatureResult("application/pdf", ".pdf");
        }
        return null;
    }

    public static string SanitizeDisplayName(string rawName)
    {
        string baseName = Path.GetFileName(string.IsNullOrWhiteSpace(rawName) ? "dental-scan" : rawName);
        string cleaned = SafeNameRegex.Replace(baseName, "_");
        if (cleaned.Length > 80) cleaned = cleaned.Substring(0, 80);
        return string.IsNullOrWhiteSpace(cleaned) ? "dental-scan" : cleaned;
    }

    public static string SafeResolvePath(string rootDir, string fileName)
    {
        string safeBase = Path.GetFileName(fileName);
        string fullRoot = Path.GetFullPath(rootDir);
        string resolved = Path.GetFullPath(Path.Combine(fullRoot, safeBase));
        string prefix = fullRoot.EndsWith(Path.DirectorySeparatorChar.ToString())
            ? fullRoot
            : fullRoot + Path.DirectorySeparatorChar;
        if (!resolved.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException("Invalid storage path.");
        }
        return resolved;
    }

    public static bool ContactMatchesAppointment(AppointmentData appt, string contactRaw)
    {
        string contact = (contactRaw ?? "").Trim();
        if (contact.Length == 0)
        {
            return false;
        }
        if (string.Equals(contact, appt.PatientEmail, StringComparison.OrdinalIgnoreCase))
        {
            return true;
        }
        string inputDigits = ExtractDigits(contact);
        string storedDigits = ExtractDigits(appt.PatientPhone ?? "");
        if (inputDigits.Length >= 7 && storedDigits.Length >= 7)
        {
            return storedDigits.EndsWith(inputDigits, StringComparison.Ordinal) ||
                   inputDigits.EndsWith(storedDigits, StringComparison.Ordinal);
        }
        return false;
    }

    public static string ExtractDigits(string input)
    {
        if (string.IsNullOrEmpty(input))
        {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < input.Length; i++)
        {
            if (char.IsDigit(input[i]))
            {
                sb.Append(input[i]);
            }
        }
        return sb.ToString();
    }

    public static string TrimCap(string value, int maxLen)
    {
        string trimmed = (value ?? "").Trim();
        return trimmed.Length > maxLen ? trimmed.Substring(0, maxLen) : trimmed;
    }
}
