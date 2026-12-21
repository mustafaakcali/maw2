# ASP.NET Core 8.0 Hosting (Windows / Plesk / IIS) Kurulum Rehberi

Bu klasör (`/aspnet`), sitenin **tamamen ASP.NET Core 8.0 + SQLite** üzerinde çalışan sürümünü içerir. Arayüz dosyaları (`wwwroot/`), mevcut React ön yüzünün birebir derlenmiş halidir.

> **Klasör yapısı**
> - `ClinicApp.csproj` — .NET 8.0 Web API + statik dosya sunucusu
> - `Program.cs` — Tüm API uç noktaları (`/api/*`) ve güvenlik katmanı
> - `Services/DatabaseService.cs` — `/data/appointments.db` ve `/data/doctors.db` SQLite yönetimi
> - `Services/SecurityService.cs` — PBKDF2 şifre doğrulama, HMAC oturum belirteçleri ve magic-byte dosya kontrolü
> - `Services/MailerService.cs` — Hekim paneli **Gönder** butonu için SMTP (SSL 465 / STARTTLS 587) e-posta gönderimi
> - `appsettings.json` — Yönetici, oturum ve SMTP ayarları
> - `web.config` — Windows IIS / Plesk yapılandırması (`/data` ve `.db` erişimini engeller)
> - `wwwroot/` — Derlenmiş web sitesi arayüzü

---

## 1. Ön Yüzü Güncelleyip `wwwroot/` Oluşturma (İsteğe Bağlı)

Ön yüzde değişiklik yaptığınızda proje kök dizininde şu komutu çalıştırmanız yeterlidir:

```bash
npm run build:aspnet
```

Bu komut güncel arayüzü derleyip otomatik olarak `aspnet/wwwroot/` klasörüne kopyalar.

---

## 2. .NET 8 ile Yayınlama (Publish)

Bilgisayarınızda **.NET 8.0 SDK** kuruluysa `aspnet` klasöründe şu komutu çalıştırın:

```bash
cd aspnet
dotnet restore
dotnet publish -c Release -o ./publish
```

> Sunucunuzda .NET 8 Hosting Bundle yüklü değilse kendi kendine yeten (self-contained) paket oluşturabilirsiniz:
> ```bash
> dotnet publish -c Release -r win-x64 --self-contained false -o ./publish
> ```
> (Windows Hosting panelinde genellikle **ASP.NET Core 8.0 Runtime / Hosting Bundle** hazırdır.)

---

## 3. Hosting Paneline (Plesk / IIS / IHS Windows Hosting) Yükleme

1. `publish/` klasörünün içindeki **tüm dosya ve klasörleri** sitenizin kök dizinine (`httpdocs` veya hosting panelindeki uygulama klasörüne) yükleyin.
2. Mevcut verilerinizi taşımak istiyorsanız kök dizindeki `data/` klasörünü (`appointments.db`, `doctors.db`, `uploads/`, `hero/`) aynı konuma yükleyin ve IIS uygulama havuzuna (`IIS_IUSRS` / `ApplicationPoolIdentity`) `data/` klasörü için **yazma (Modify)** izni verin.
3. `appsettings.json` dosyasını (veya hosting panelindeki **Environment Variables** bölümünü) düzenleyin:
   - `Clinic:AdminEmail`: `mustafa_akcali@yahoo.com`
   - `Clinic:AdminPassword`: Güçlü bir ana yönetici şifresi *(boş bırakırsanız ilk Hekim Girişi ekranında tek seferlik şifre belirleme açılır)*
   - `Clinic:SessionSecret`: En az 32 karakterlik rastgele bir güvenlik anahtarı
   - `Clinic:DefaultWhatsApp`: Başında `+` olmadan numara (ör. `905424749797`)
   - `Smtp:Host`: E-posta sunucu adresi (ör. `mail.alanadiniz.com`)
   - `Smtp:Port`: `465` (SSL) veya `587` (STARTTLS)
   - `Smtp:Secure`: `true` (465 ve 587 için)
   - `Smtp:User`: E-posta adresiniz
   - `Smtp:Pass`: E-posta şifreniz
   - `Smtp:From`: Boş bırakılırsa `Smtp:User` kullanılır
   - `Smtp:FromName`: `Dr. Öğr. Üyesi Muzaffer ASLAN`
4. Plesk panelinde **ASP.NET Settings / Hosting Settings** altından .NET Core 8.0'ı etkinleştirin ve uygulama havuzunu yeniden başlatın (**Recycle**).

> **Not — Eski Node.js veritabanını taşıyorsanız:** Node.js sürümü şifreleri `scrypt` ile, ASP.NET Core sürümü ise standart `.NET PBKDF2-SHA256` ile doğrular. İlk giriş için `Clinic:AdminPassword` alanını doldurarak hemen giriş yapabilirsiniz; yeni eklenen hekim hesapları doğrudan ASP.NET Core formatında kaydedilir. Randevu kayıtları, yüklenen röntgenler, klinik profili ve 4 hero slaytı birebir aynı SQLite şemasıyla çalışır.

---

## 4. Kontrol

Site açıldıktan sonra tarayıcınızda şu adrese gidin:

```
https://alanadiniz.com/api/health
```

`{"status":"ok","storage":"data-sqlite"}` yanıtını görüyorsanız kurulum başarıyla tamamlanmıştır.
