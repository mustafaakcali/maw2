using System.Net;
using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;

namespace ClinicApp.Services;

public sealed record PatientReplyEmailInput(
    string To,
    string PatientName,
    string TrackingCode,
    string ReplyMessage,
    string OriginalMessage,
    string DoctorName,
    string ClinicPhone,
    string ClinicAddress,
    string Language
);

public sealed class MailerService
{
    private readonly IConfiguration _config;

    public MailerService(IConfiguration config)
    {
        _config = config;
    }

    private sealed record SmtpSettings(string Host, int Port, bool Secure, string User, string Pass, string From, string FromName);

    private SmtpSettings? GetSettings()
    {
        var host = (_config["Smtp:Host"] ?? Environment.GetEnvironmentVariable("SMTP_HOST") ?? "").Trim();
        var user = (_config["Smtp:User"] ?? Environment.GetEnvironmentVariable("SMTP_USER") ?? "").Trim();
        var pass = _config["Smtp:Pass"] ?? Environment.GetEnvironmentVariable("SMTP_PASS") ?? "";
        if (string.IsNullOrEmpty(host) || string.IsNullOrEmpty(user) || string.IsNullOrEmpty(pass))
            return null;

        var rawPort = _config["Smtp:Port"] ?? Environment.GetEnvironmentVariable("SMTP_PORT") ?? "465";
        var port = int.TryParse(rawPort, out var parsed) && parsed > 0 && parsed <= 65535 ? parsed : 465;

        var rawSecure = (_config["Smtp:Secure"] ?? Environment.GetEnvironmentVariable("SMTP_SECURE") ?? "").Trim().ToLowerInvariant();
        var secure = rawSecure is "true" or "1" ? true : rawSecure is "false" or "0" ? false : port is 465 or 587;

        var from = StripHeader((_config["Smtp:From"] ?? Environment.GetEnvironmentVariable("SMTP_FROM") ?? user).Trim());
        var fromName = StripHeader((_config["Smtp:FromName"] ?? Environment.GetEnvironmentVariable("SMTP_FROM_NAME") ?? "Dr. Öğr. Üyesi Muzaffer ASLAN").Trim());

        return new SmtpSettings(host, port, secure, user, pass, from, fromName);
    }

    public bool IsConfigured() => GetSettings() is not null;

    public async Task SendPatientReplyEmailAsync(PatientReplyEmailInput input)
    {
        var cfg = GetSettings() ?? throw new InvalidOperationException("SMTP_NOT_CONFIGURED");

        var (dir, subjectPrefix, greeting, intro, originalLabel, trackingLabel, regards) = input.Language switch
        {
            "en" => ("ltr", "Doctor Reply", $"Hello {input.PatientName.Trim()},", "Our doctor has reviewed your inquiry and sent the following response:", "Your message:", "Tracking code", "Best regards,"),
            "de" => ("ltr", "Antwort des Arztes", $"Guten Tag {input.PatientName.Trim()},", "Unser Arzt hat Ihre Anfrage geprüft und folgende Antwort gesendet:", "Ihre Nachricht:", "Referenzcode", "Mit freundlichen Grüßen,"),
            "ar" => ("rtl", "رد الطبيب", $"مرحباً {input.PatientName.Trim()}،", "قام طبيبنا بمراجعة رسالتك وأرسل لك الرد التالي:", "رسالتك:", "رمز المتابعة", "مع خالص التحيات،"),
            _ => ("ltr", "Hekim Yanıtı", $"Sayın {input.PatientName.Trim()},", "İletiniz hekimimiz tarafından değerlendirilmiş olup yanıtınız aşağıdadır:", "İletiniz:", "Takip kodu", "Sağlıklı günler dileriz,")
        };

        var safeDoctor = StripHeader(string.IsNullOrWhiteSpace(input.DoctorName) ? "Dr. Öğr. Üyesi Muzaffer ASLAN" : input.DoctorName);
        var safeTracking = StripHeader(input.TrackingCode);
        var safeTo = StripHeader(input.To);
        var safeReply = input.ReplyMessage.Trim();
        var safeOriginal = input.OriginalMessage.Trim();
        var safePhone = input.ClinicPhone.Trim();
        var safeAddress = input.ClinicAddress.Trim();

        var textLines = new List<string> { greeting, "", intro, "", safeReply };
        if (!string.IsNullOrEmpty(safeOriginal))
        {
            textLines.AddRange(["", "---", originalLabel, safeOriginal]);
        }
        textLines.AddRange(["", $"{trackingLabel}: {safeTracking}", "", regards, safeDoctor]);
        if (!string.IsNullOrEmpty(safePhone)) textLines.Add(safePhone);
        if (!string.IsNullOrEmpty(safeAddress)) textLines.Add(safeAddress);

        var replyHtml = WebUtility.HtmlEncode(safeReply).Replace("\r\n", "<br>").Replace("\n", "<br>");
        var originalHtml = string.IsNullOrEmpty(safeOriginal)
            ? ""
            : $@"<div style=""margin-top:20px;padding:12px 14px;background:#f8faf9;border-left:3px solid #cbd5e1;color:#475569;font-size:13px;line-height:1.5;"">
                   <div style=""font-weight:600;margin-bottom:4px;color:#334155;"">{WebUtility.HtmlEncode(originalLabel)}</div>
                   <div>{WebUtility.HtmlEncode(safeOriginal).Replace("\r\n", "<br>").Replace("\n", "<br>")}</div>
                 </div>";

        var footerMeta = string.Join("",
            new[] { safePhone, safeAddress }
                .Where(s => !string.IsNullOrEmpty(s))
                .Select(s => $@"<div style=""color:#64748b;font-size:12px;"">{WebUtility.HtmlEncode(s)}</div>"));

        var html = $@"<!doctype html>
<html lang=""{WebUtility.HtmlEncode(input.Language)}"" dir=""{dir}"">
  <body style=""margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;"">
    <div style=""max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;"">
      <div style=""background:#0f5c54;color:#ffffff;padding:18px 24px;"">
        <div style=""font-size:17px;font-weight:700;"">{WebUtility.HtmlEncode(safeDoctor)}</div>
        <div style=""font-size:12px;opacity:0.9;margin-top:2px;"">{WebUtility.HtmlEncode(trackingLabel)}: {WebUtility.HtmlEncode(safeTracking)}</div>
      </div>
      <div style=""padding:24px;font-size:14px;line-height:1.6;"">
        <p style=""margin:0 0 12px 0;font-weight:600;"">{WebUtility.HtmlEncode(greeting)}</p>
        <p style=""margin:0 0 16px 0;color:#334155;"">{WebUtility.HtmlEncode(intro)}</p>
        <div style=""padding:14px 16px;background:#f0fdfa;border:1px solid #99f6e4;border-radius:8px;color:#0f172a;font-size:14px;line-height:1.6;"">
          {replyHtml}
        </div>
        {originalHtml}
        <div style=""margin-top:24px;padding-top:16px;border-top:1px solid #e2e8f0;"">
          <div style=""font-size:13px;color:#334155;"">{WebUtility.HtmlEncode(regards)}</div>
          <div style=""font-size:14px;font-weight:600;color:#0f172a;margin-top:2px;"">{WebUtility.HtmlEncode(safeDoctor)}</div>
          {footerMeta}
        </div>
      </div>
    </div>
  </body>
</html>";

        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(cfg.FromName, cfg.From));
        message.To.Add(MailboxAddress.Parse(safeTo));
        message.ReplyTo.Add(new MailboxAddress(cfg.FromName, cfg.From));
        message.Subject = StripHeader($"{subjectPrefix} ({safeTracking}) - {safeDoctor}");
        message.Body = new BodyBuilder
        {
            TextBody = string.Join("\n", textLines),
            HtmlBody = html
        }.ToMessageBody();

        using var client = new SmtpClient { Timeout = 15000 };
        var socketOpt = !cfg.Secure
            ? SecureSocketOptions.Auto
            : cfg.Port == 465
                ? SecureSocketOptions.SslOnConnect
                : SecureSocketOptions.StartTls;

        await client.ConnectAsync(cfg.Host, cfg.Port, socketOpt);
        await client.AuthenticateAsync(cfg.User, cfg.Pass);
        await client.SendAsync(message);
        await client.DisconnectAsync(true);
    }

    private static string StripHeader(string value) =>
        value.Replace("\r", " ").Replace("\n", " ").Trim();
}
