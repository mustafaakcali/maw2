# IHS Telekom Hosting (cPanel Node.js) Kurulum Rehberi

Bu proje harici bir bulut veritabanına ihtiyaç duymadan **kök dizindeki `/data` klasörü** içinde kendi SQLite veritabanlarıyla çalışacak şekilde yapılandırılmıştır:

- **`/data/appointments.db`**: Tüm hasta randevu kayıtları, takip kodları, klinik notları ve yüklenen röntgen/fotoğraf üst verileri.
- **`/data/doctors.db`**: Hekim & klinik profili (Dr. Muzaffer Aslan) ve Hekim Girişi yapabilen yetkili kullanıcı hesapları.
- **`/data/uploads/`**: Hastaların yüklediği panoramik röntgen, ağız içi fotoğraf ve PDF epikriz dosyaları (doğrudan HTTP erişimine kapalıdır).

---

## 1. Derleme (Build)
Sunucuya yüklemeden önce veya SSH üzerinden proje kök dizininde aşağıdaki komutları çalıştırın:

```bash
npm install
npm run build
```

Bu işlem:
- Ön yüz dosyalarını `dist/` klasörüne derler.
- Sunucu dosyasını `server.js` olarak kök dizine derler.

## 2. IHS cPanel -> "Setup Node.js App" Ayarları
1. IHS cPanel panelinden **Setup Node.js App** bölümüne girin ve **Create Application** butonuna tıklayın.
2. **Node.js Version**: `20.x` veya `22.x` seçin (en az Node 18 önerilir).
3. **Application Mode**: `Production` seçin (`NODE_ENV=production` otomatik atanır).
4. **Application Root**: Dosyaları yüklediğiniz klasör yolunu yazın (ör. `public_html` dışı özel bir klasör veya `klinikapp`).
5. **Application URL**: Sitenizin alan adını seçin.
6. **Application Startup File**: `server.js` yazın.
7. **Environment Variables** bölümünden şu değişkenleri ekleyin:
   - `CLINIC_ADMIN_EMAIL`: `mustafa_akcali@yahoo.com` (ana yönetici e-postası)
   - `CLINIC_ADMIN_PASSWORD`: Güçlü bir ana hekim şifresi *(boş bırakırsanız ilk Hekim Girişi ekranında tek seferlik şifre belirleme ekranı açılır)*
   - `SESSION_SECRET`: En az 32 karakterlik rastgele bir güvenlik anahtarı
   - `VITE_CLINIC_WHATSAPP`: Başında `+` olmadan WhatsApp numaranız (ör. `905550192837`)
   - `SMTP_HOST`: E-posta sunucu adresi (ör. `mail.alanadiniz.com`)
   - `SMTP_PORT`: `465` (SSL) veya `587` (STARTTLS)
   - `SMTP_SECURE`: `465` için `true`, `587` için `false`
   - `SMTP_USER`: Gönderici e-posta adresiniz (ör. `info@alanadiniz.com`)
   - `SMTP_PASS`: E-posta hesap şifreniz
   - `SMTP_FROM`: İsteğe bağlı gönderici adresi (boşsa `SMTP_USER` kullanılır)
   - `SMTP_FROM_NAME`: Gönderici görünen adı (ör. `Dr. Muzaffer Aslan`)
8. **Create** / **Save** diyerek uygulamayı kaydedin ve **Run NPM Install** butonuna tıklayın.
9. Uygulamayı başlatın (**Start / Restart App**).

## 3. Klasör İzinleri (`/data`)
IHS sunucusunda uygulamanın yazabilmesi için kök dizindeki `data` ve `data/uploads` klasörlerinin yazma iznine (`750` veya `755`) sahip olduğundan emin olun. İlk açılışta `appointments.db` ve `doctors.db` otomatik olarak oluşturulur.

## 4. `.htaccess` Güvenliği
Web sunucusu kök dizininde `/.htaccess.ihs.example` dosyasını `.htaccess` olarak kullanabilirsiniz; böylece Apache seviyesinde de `/data` klasörüne ve `.db` dosyalarına doğrudan erişim engellenir.
