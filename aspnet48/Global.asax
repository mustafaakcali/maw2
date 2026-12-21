<%@ Application Language="C#" %>
<script runat="server">
    void Application_Start(object sender, EventArgs e)
    {
        // Enable TLS 1.2 for secure SMTP connections on .NET Framework 4.8.
        // Do NOT fail Application_Start on disk permission issues; /api/health reports them cleanly.
        try
        {
            System.Net.ServicePointManager.SecurityProtocol = System.Net.SecurityProtocolType.Tls12;
        }
        catch { }
    }
</script>
