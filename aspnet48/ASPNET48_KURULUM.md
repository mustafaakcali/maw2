# ASP.NET Framework 4.8.0 Hosting (Windows / Plesk / IIS) Kurulum Rehberi

Bu klasör (`/aspnet48`), **ek bir derleme veya Visual Studio / .NET SDK gerektirmeden** doğrudan klasik **ASP.NET Framework 4.8.0** hosting sunucunuzda çalışacak şekilde hazırlanmıştır.

- Harici DLL, NuGet paketi veya SQLite sürücüsü gerekmez (32-bit / 64-bit uyumsuzluğu yaşanmaz).
- Tüm veriler otomatik olarak sunucudaki **`/data`** klasöründe (JSON dosyaları ve şifreli/korumalı yükleme klasörleri olarak) saklanır:
  - `/data/appointments.json` (randevular ve yüklenen dosya kayıtları)
  - `/data/doctors.json` (hekim profili, yetkili kullanıcılar ve 4 slayt bilgisi)
  - `/data/uploads/` (hasta röntgen/fotoğraf/PDF dosyaları — dış erişime kapalı)
  - `/data/hero/` (4 ana sayfa slayt görseli)

---

## 1. Sunucuya Yükleme (FTP / Plesk Dosya Yöneticisi)

1. Bilgisayarınızdaki **`aspnet48/`** klasörünün **içindeki tüm dosya ve klasörleri** (`Web.config`, `Global.asax`, `api.ashx`, `index.html`, `App_Code/`, `assets/`, `src/`) hostinginizdeki site kök dizinine (genellikle `httpdocs/`) yükleyin.
   - *Not: `ASPNET48_KURULUM.md` dosyasını yüklemeniz gerekmez.*
2. Plesk panelinde **ASP.NET Ayarları** bölümünde Framework versiyonunun **4.8.0** seçili olduğundan emin olun.
3. Site kök dizininde `data/` klasörünün yazma izni olduğundan emin olun (**Plesk Dosya Yöneticisi** veya destek üzerinden `IIS_IUSRS` / uygulama havuzu kullanıcısına **Değiştirme / Yazma** izni verin). Klasörü boş oluşturabilirsiniz; site ilk açıldığında içindeki tüm dosya ve alt klasörleri kendiliğinden oluşturur.

---

## 2. Ayarları Düzenleme (`Web.config`)

Yüklediğiniz `Web.config` dosyasındaki `<appSettings>` bölümünü kendi bilgilerinizle güncelleyin:

- `CLINIC_ADMIN_EMAIL`: `mustafa_akcali@yahoo.com` (ana yönetici e-postası)
- `CLINIC_ADMIN_PASSWORD`: Güçlü bir ana hekim şifresi *(boş bırakırsanız ilk Hekim Girişi ekranında tek seferlik şifre belirleme ekranı açılır)*
- `SESSION_SECRET`: En az 32 karakterlik rastgele bir güvenlik anahtarı *(boş bırakılırsa otomatik üretilir)*
- `VITE_CLINIC_WHATSAPP`: Başında `+` olmadan WhatsApp numaranız (ör. `905424749797`)
- **SMTP (Hekim Paneli → Gönder butonuyla hastaya e-posta yanıtı için):**
  - `SMTP_HOST`: E-posta sunucu adresi (ör. `mail.alanadiniz.com`)
  - `SMTP_PORT`: **`587`** *(ASP.NET Framework 4.8'de en sorunsuz çalışan standart STARTTLS portudur)*
  - `SMTP_SECURE`: `true`
  - `SMTP_USER`: Gönderici e-posta adresiniz
  - `SMTP_PASS`: E-posta şifreniz
  - `SMTP_FROM`: Boş bırakılırsa `SMTP_USER` kullanılır
  - `SMTP_FROM_NAME`: `Dr. Öğr. Üyesi Muzaffer ASLAN`

---

## 3. Çalıştırma ve Kontrol

Herhangi bir program çalıştırmanıza gerek yoktur. Dosyaları yükledikten sonra tarayıcınızdan şu adrese gidin:

```
https://alanadiniz.com/api/health
```

`{"status":"ok","storage":"data-json"}` yanıtını görüyorsanız ASP.NET 4.8 arka ucunuz sorunsuz çalışıyor demektir. Ardından ana sayfanızı açıp **Hekim Girişi** bölümünden panelinize girebilir, **Görseller (4 Slayt)** sekmesinden 4 slayt görselinizi yükleyebilirsiniz.

---

## 4. Ön Yüzde Değişiklik Yaparsanız

Proje kök dizininde şu komutu çalıştırmanız güncel arayüz dosyalarını `aspnet48/` içine yeniler (`Web.config`, `Global.asax`, `api.ashx` ve `App_Code/` dosyalarına dokunmaz):

```bash
npm run build:aspnet48
```
