using System;
using System.Configuration;
using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Text;

public static class ClinicMailer
{
    public static bool IsConfigured()
    {
        string host = (ConfigurationManager.AppSettings["SMTP_HOST"] ?? "").Trim();
        string user = (ConfigurationManager.AppSettings["SMTP_USER"] ?? "").Trim();
        string pass = ConfigurationManager.AppSettings["SMTP_PASS"] ?? "";
        return !string.IsNullOrEmpty(host) && !string.IsNullOrEmpty(user) && !string.IsNullOrEmpty(pass);
    }

    private static string StripHeader(string value)
    {
        return (value ?? "").Replace("\r", " ").Replace("\n", " ").Trim();
    }

    public static void SendPatientReply(
        string to,
        string patientName,
        string trackingCode,
        string replyMessage,
        string originalMessage,
        string doctorName,
        string clinicPhone,
        string clinicAddress,
        string language)
    {
        string host = (ConfigurationManager.AppSettings["SMTP_HOST"] ?? "").Trim();
        string user = (ConfigurationManager.AppSettings["SMTP_USER"] ?? "").Trim();
        string pass = ConfigurationManager.AppSettings["SMTP_PASS"] ?? "";
        if (string.IsNullOrEmpty(host) || string.IsNullOrEmpty(user) || string.IsNullOrEmpty(pass))
        {
            throw new InvalidOperationException("SMTP_NOT_CONFIGURED");
        }

        int port = 587;
        int parsedPort;
        if (int.TryParse(ConfigurationManager.AppSettings["SMTP_PORT"], out parsedPort) && parsedPort > 0 && parsedPort <= 65535)
        {
            port = parsedPort;
        }

        string rawSecure = (ConfigurationManager.AppSettings["SMTP_SECURE"] ?? "true").Trim().ToLowerInvariant();
        bool enableSsl = !(rawSecure == "false" || rawSecure == "0");

        string fromEmail = StripHeader(ConfigurationManager.AppSettings["SMTP_FROM"]);
        if (string.IsNullOrEmpty(fromEmail)) fromEmail = StripHeader(user);

        string fromName = StripHeader(ConfigurationManager.AppSettings["SMTP_FROM_NAME"]);
        if (string.IsNullOrEmpty(fromName)) fromName = "Dr. Öğr. Üyesi Muzaffer ASLAN";

        string dir = "ltr";
        string subjectPrefix = "Hekim Yanıtı";
        string greeting = "Sayın " + patientName.Trim() + ",";
        string intro = "İletiniz hekimimiz tarafından değerlendirilmiş olup yanıtınız aşağıdadır:";
        string originalLabel = "İletiniz:";
        string trackingLabel = "Takip kodu";
        string regards = "Sağlıklı günler dileriz,";

        if (language == "en")
        {
            subjectPrefix = "Doctor Reply";
            greeting = "Hello " + patientName.Trim() + ",";
            intro = "Our doctor has reviewed your inquiry and sent the following response:";
            originalLabel = "Your message:";
            trackingLabel = "Tracking code";
            regards = "Best regards,";
        }
        else if (language == "de")
        {
            subjectPrefix = "Antwort des Arztes";
            greeting = "Guten Tag " + patientName.Trim() + ",";
            intro = "Unser Arzt hat Ihre Anfrage geprüft und folgende Antwort gesendet:";
            originalLabel = "Ihre Nachricht:";
            trackingLabel = "Referenzcode";
            regards = "Mit freundlichen Grüßen,";
        }
        else if (language == "ar")
        {
            dir = "rtl";
            subjectPrefix = "رد الطبيب";
            greeting = "مرحباً " + patientName.Trim() + "،";
            intro = "قام طبيبنا بمراجعة رسالتك وأرسل لك الرد التالي:";
            originalLabel = "رسالتك:";
            trackingLabel = "رمز المتابعة";
            regards = "مع خالص التحيات،";
        }

        string safeDoctor = StripHeader(string.IsNullOrWhiteSpace(doctorName) ? "Dr. Öğr. Üyesi Muzaffer ASLAN" : doctorName);
        string safeTracking = StripHeader(trackingCode);
        string safeTo = StripHeader(to);
        string safeReply = (replyMessage ?? "").Trim();
        string safeOriginal = (originalMessage ?? "").Trim();
        string safePhone = (clinicPhone ?? "").Trim();
        string safeAddress = (clinicAddress ?? "").Trim();

        StringBuilder textSb = new StringBuilder();
        textSb.AppendLine(greeting);
        textSb.AppendLine();
        textSb.AppendLine(intro);
        textSb.AppendLine();
        textSb.AppendLine(safeReply);
        if (!string.IsNullOrEmpty(safeOriginal))
        {
            textSb.AppendLine();
            textSb.AppendLine("---");
            textSb.AppendLine(originalLabel);
            textSb.AppendLine(safeOriginal);
        }
        textSb.AppendLine();
        textSb.AppendLine(trackingLabel + ": " + safeTracking);
        textSb.AppendLine();
        textSb.AppendLine(regards);
        textSb.AppendLine(safeDoctor);
        if (!string.IsNullOrEmpty(safePhone)) textSb.AppendLine(safePhone);
        if (!string.IsNullOrEmpty(safeAddress)) textSb.AppendLine(safeAddress);

        string replyHtml = WebUtility.HtmlEncode(safeReply).Replace("\r\n", "<br>").Replace("\n", "<br>");
        string originalHtml = "";
        if (!string.IsNullOrEmpty(safeOriginal))
        {
            originalHtml = "<div style=\"margin-top:20px;padding:12px 14px;background:#f8faf9;border-left:3px solid #cbd5e1;color:#475569;font-size:13px;line-height:1.5;\">"
                + "<div style=\"font-weight:600;margin-bottom:4px;color:#334155;\">" + WebUtility.HtmlEncode(originalLabel) + "</div>"
                + "<div>" + WebUtility.HtmlEncode(safeOriginal).Replace("\r\n", "<br>").Replace("\n", "<br>") + "</div>"
                + "</div>";
        }

        StringBuilder footerMeta = new StringBuilder();
        if (!string.IsNullOrEmpty(safePhone))
            footerMeta.Append("<div style=\"color:#64748b;font-size:12px;\">" + WebUtility.HtmlEncode(safePhone) + "</div>");
        if (!string.IsNullOrEmpty(safeAddress))
            footerMeta.Append("<div style=\"color:#64748b;font-size:12px;\">" + WebUtility.HtmlEncode(safeAddress) + "</div>");

        string html = "<!doctype html>"
            + "<html lang=\"" + WebUtility.HtmlEncode(language ?? "tr") + "\" dir=\"" + dir + "\">"
            + "<body style=\"margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;\">"
            + "<div style=\"max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;\">"
            + "<div style=\"background:#0f5c54;color:#ffffff;padding:18px 24px;\">"
            + "<div style=\"font-size:17px;font-weight:700;\">" + WebUtility.HtmlEncode(safeDoctor) + "</div>"
            + "<div style=\"font-size:12px;opacity:0.9;margin-top:2px;\">" + WebUtility.HtmlEncode(trackingLabel) + ": " + WebUtility.HtmlEncode(safeTracking) + "</div>"
            + "</div>"
            + "<div style=\"padding:24px;font-size:14px;line-height:1.6;\">"
            + "<p style=\"margin:0 0 12px 0;font-weight:600;\">" + WebUtility.HtmlEncode(greeting) + "</p>"
            + "<p style=\"margin:0 0 16px 0;color:#334155;\">" + WebUtility.HtmlEncode(intro) + "</p>"
            + "<div style=\"padding:14px 16px;background:#f0fdfa;border:1px solid #99f6e4;border-radius:8px;color:#0f172a;font-size:14px;line-height:1.6;\">"
            + replyHtml
            + "</div>"
            + originalHtml
            + "<div style=\"margin-top:24px;padding-top:16px;border-top:1px solid #e2e8f0;\">"
            + "<div style=\"font-size:13px;color:#334155;\">" + WebUtility.HtmlEncode(regards) + "</div>"
            + "<div style=\"font-size:14px;font-weight:600;color:#0f172a;margin-top:2px;\">" + WebUtility.HtmlEncode(safeDoctor) + "</div>"
            + footerMeta.ToString()
            + "</div></div></div></body></html>";

        using (MailMessage msg = new MailMessage())
        {
            msg.From = new MailAddress(fromEmail, fromName, Encoding.UTF8);
            msg.To.Add(new MailAddress(safeTo));
            msg.ReplyToList.Add(new MailAddress(fromEmail, fromName, Encoding.UTF8));
            msg.Subject = StripHeader(subjectPrefix + " (" + safeTracking + ") - " + safeDoctor);
            msg.SubjectEncoding = Encoding.UTF8;
            msg.BodyEncoding = Encoding.UTF8;

            AlternateView plainView = AlternateView.CreateAlternateViewFromString(textSb.ToString(), Encoding.UTF8, MediaTypeNames.Text.Plain);
            AlternateView htmlView = AlternateView.CreateAlternateViewFromString(html, Encoding.UTF8, MediaTypeNames.Text.Html);
            msg.AlternateViews.Add(plainView);
            msg.AlternateViews.Add(htmlView);

            using (SmtpClient client = new SmtpClient(host, port))
            {
                client.EnableSsl = enableSsl;
                client.DeliveryMethod = SmtpDeliveryMethod.Network;
                client.UseDefaultCredentials = false;
                client.Credentials = new NetworkCredential(user, pass);
                client.Timeout = 15000;
                client.Send(msg);
            }
        }
    }
}
