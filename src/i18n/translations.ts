import { AppointmentStatus, Language, ScanCategory, TreatmentType } from '../types/clinic';

export interface TranslationPack {
  dir: 'ltr' | 'rtl';
  langLabel: string;
  nav: {
    treatments: string;
    diagnostics: string;
    doctors: string;
    kvkk: string;
    security: string;
    portal: string;
    bookCta: string;
    specialtySubtitle: string;
    doctorLogin: string;
  };
  hero: {
    eyebrow: string;
    title: string;
    subtitle: string;
    primaryCta: string;
    whatsappCta: string;
    whatsappMessage: string;
    proofMetrics: Array<{ value: string; label: string; context: string }>;
  };
  treatments: {
    heading: string;
    subheading: string;
    items: Array<{
      index: string;
      key: TreatmentType;
      title: string;
      duration: string;
      description: string;
    }>;
  };
  diagnostics: {
    heading: string;
    subheading: string;
    bullets: string[];
    imageAlt: string;
    smileAlt: string;
    smileCaption: string;
  };
  doctors: {
    heading: string;
    subheading: string;
    leadName: string;
    leadRole: string;
    leadBio: string;
    leadCredentials: string;
  };
  security: {
    heading: string;
    subheading: string;
    pillars: Array<{
      title: string;
      detail: string;
    }>;
  };
  appointment: {
    heading: string;
    subheading: string;
    patientName: string;
    patientNamePlaceholder: string;
    patientEmail: string;
    patientEmailPlaceholder: string;
    patientPhone: string;
    patientPhonePlaceholder: string;
    treatmentLabel: string;
    languageLabel: string;
    dateLabel: string;
    timeLabel: string;
    notesLabel: string;
    notesPlaceholder: string;
    submitButton: string;
    submitting: string;
    successTitle: string;
    successBody: string;
    trackingCodeLabel: string;
    trackingCodeHint: string;
    newBookingButton: string;
    validationError: string;
    submitError: string;
    myAppointmentsTitle: string;
    noAppointments: string;
    lookupTitle: string;
    lookupSubtitle: string;
    lookupCodePlaceholder: string;
    lookupContactPlaceholder: string;
    lookupButton: string;
    lookingUp: string;
    lookupNotFound: string;
    cancelButton: string;
    clinicNoteLabel: string;
    attachmentsLabel: string;
    viewScanButton: string;
    whatsappFollowUp: string;
  };
  uploader: {
    title: string;
    subtitle: string;
    categoryLabel: string;
    categories: Record<ScanCategory, string>;
    dropText: string;
    browseText: string;
    formatsText: string;
    uploading: string;
    removeFile: string;
    maxFilesError: string;
    sizeError: string;
    typeError: string;
    uploadFailed: string;
  };
  viewer: {
    title: string;
    close: string;
    loading: string;
    error: string;
    invertXray: string;
    resetView: string;
    contrastHigh: string;
    downloadPdf: string;
  };
  portal: {
    heading: string;
    subheading: string;
    adminOnlyNote: string;
    signOutButton: string;
    filterAll: string;
    updateStatusLabel: string;
    clinicNotePlaceholder: string;
    saveChanges: string;
    saved: string;
    sendReply: string;
    sendingReply: string;
    replySentLabel: string;
    doctorReplyLabel: string;
    replyEmptyError: string;
    replySendError: string;
    deleteAppointment: string;
    noRecords: string;
    patientContact: string;
    trackingLabel: string;
    appointmentsTab: string;
    profileTab: string;
    usersTab: string;
    profileHeading: string;
    profileSubheading: string;
    fullNameLabel: string;
    specialtyLabel: string;
    bioLabel: string;
    credentialsLabel: string;
    experienceLabel: string;
    whatsappLabel: string;
    addressLabel: string;
    hoursLabel: string;
    phoneLabel: string;
    saveProfileButton: string;
    savingProfile: string;
    profileSaved: string;
    usersHeading: string;
    usersSubheading: string;
    primaryAdminLabel: string;
    emailLabel: string;
    emailPlaceholder: string;
    nameLabel: string;
    namePlaceholder: string;
    roleLabel: string;
    rolePlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    addUserButton: string;
    addingUser: string;
    removeUserButton: string;
    userValidationError: string;
    treatmentsTab: string;
    roleAdminLabel: string;
    roleUserLabel: string;
    accessRoleLabel: string;
    accessRoleHint: string;
    treatmentsHeading: string;
    treatmentsSubheading: string;
    treatmentOrderLabel: string;
    treatmentCodeLabel: string;
    treatmentTitleLabel: string;
    treatmentTitlePlaceholder: string;
    treatmentDurationLabel: string;
    treatmentDurationPlaceholder: string;
    treatmentDescriptionLabel: string;
    treatmentDescriptionPlaceholder: string;
    addTreatmentButton: string;
    addingTreatment: string;
    deleteTreatmentButton: string;
    treatmentAdded: string;
    treatmentValidationError: string;
    treatmentSaveError: string;
  };
  doctorAuth: {
    title: string;
    subtitle: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    signInButton: string;
    signingIn: string;
    bootstrapTitle: string;
    bootstrapSubtitle: string;
    bootstrapPasswordLabel: string;
    bootstrapConfirmLabel: string;
    bootstrapButton: string;
    bootstrapMismatch: string;
    bootstrapLengthError: string;
    invalidCredentials: string;
    close: string;
  };
  statusLabels: Record<AppointmentStatus, string>;
  treatmentLabels: Record<TreatmentType, string>;
  whatsapp: {
    floatingLabel: string;
    defaultMessage: string;
  };
  kvkk: {
    heading: string;
    subheading: string;
    items: Array<{
      index: string;
      title: string;
      description: string;
    }>;
    controllerLabel: string;
    controllerNote: string;
  };
  footer: {
    address: string;
    hours: string;
    phone: string;
    copyright: string;
  };
}

export const TRANSLATIONS: Record<Language, TranslationPack> = {
  tr: {
    dir: 'ltr',
    langLabel: 'TR',
    nav: {
      treatments: 'Tedaviler',
      diagnostics: 'Görüntüleme',
      doctors: 'Hekim',
      kvkk: 'KVKK',
      security: 'Güvenlik',
      portal: 'Hekim Paneli',
      bookCta: 'Randevu Al',
      specialtySubtitle: 'Ağız ve Maksillofasiyal Cerrahi & Implantoloji Uzmanı',
      doctorLogin: 'Hekim Girişi',
    },
    hero: {
      eyebrow: 'Dijital Diş Hekimliği & Tedavi Planlama ve Uygulama Merkezi',
      title: 'Kanıta dayalı diş hekimliği, şeffaf ve güvenli dijital randevu.',
      subtitle:
        'Muayeneye gelmeden önce panoramik röntgen veya ağız içi diş fotoğraflarınızı şifreli hasta portalımızdan hekiminize ulaştırın; aynı gün tedavi planı ve WhatsApp ön değerlendirmesi alın.',
      primaryCta: 'Doktorumuza Sorun & Röntgen Yükle',
      whatsappCta: 'WhatsApp ile Danışın',
      whatsappMessage:
        'Merhaba Dr. Muzaffer Aslan Kliniği, diş muayenesi ve ön değerlendirme hakkında bilgi almak istiyorum.',
      proofMetrics: [
        { value: '30+ Yıl', label: 'Klinik Deneyim', context: 'İmplantoloji ve estetik protetik rehabilitasyon' },
        { value: '4 Dil', label: 'Çok Dilli Destek', context: 'Türkçe, English, Deutsch, العربية' },
        { value: '24 Saat', label: 'Röntgen Ön İnceleme', context: 'Yüklenen OPG ve ağız içi görseller için' },
        { value: 'KVKK / GDPR', label: 'İzole Veri Kasası', context: 'Ayrılmış /data veritabanları ve imza kontrolü' },
      ],
    },
    treatments: {
      heading: 'Klinik Uzmanlık Alanları',
      subheading:
        'Her tedavi planı yüksek çözünürlüklü 3D CBCT tomografi ve dijital ağız içi tarama verilerine dayanır.',
      items: [
        {
          index: '01.',
          key: 'implant',
          title: 'Dijital Kılavuzlu İmplantoloji',
          duration: '45–60 dk planlama',
          description:
            '3 boyutlu kemik yoğunluğu analizi ve kişiye özel cerrahi plaklar ile dikişsiz, yüksek hassasiyetli implant uygulamaları.',
        },
        {
          index: '02.',
          key: 'aesthetic',
          title: 'Zigoma (zigomatik) implant',
          duration: 'Cerrahi planlama',
          description:
            'Üst çene kemiğinde ileri derecede erime olduğu için standart diş implantlarının yapılamadığı durumlarda, desteği doğrudan elmacık (zigoma) kemiğinden alan uzun implant sistemidir.',
        },
        {
          index: '03.',
          key: 'orthodontics',
          title: 'Şeffaf Plak & Ortodonti',
          duration: 'Dijital simülasyon',
          description:
            'Ağız içi tarayıcı ile alınan ölçüler sayesinde tedavi sonu diş dizilimini ilk seansta görerek şeffaf plak tedavisi.',
        },
        {
          index: '04.',
          key: 'endodontics',
          title: 'Mikroskobik Kanal & Koruyucu Tedavi',
          duration: 'Tek seans protokol',
          description:
            'Kök ucu görüntüleme ve yüksek büyütmeli endodontik mikroskop ile ağrısız, diş dokusunu koruyan müdahaleler.',
        },
      ],
    },
    diagnostics: {
      heading: 'Randevu Öncesi Panoramik Röntgen Değerlendirmesi',
      subheading:
        'Elinizdeki OPG panoramik röntgen dosyasını veya telefonunuzla çektiğiniz diş fotoğraflarını doğrudan hekim incelemesine sunun.',
      bullets: [
        'JPEG, PNG, WebP ve PDF formatlarında maksimum 10 MB dosya desteği',
        'Yüklenen dosyalar sihirli bayt (magic-byte) imzası ile doğrulanarak zararlı içeriklere karşı taranır',
        'Tüm dosyalar doğrudan web erişimine kapalı özel /data/uploads kasasında saklanır',
      ],
      imageAlt: 'Dijital diş hekimliği CBCT ve panoramik röntgen inceleme odası',
      smileAlt: 'Doğal sağlıklı gülüş estetiği',
      smileCaption: 'Doğal diş yapısını koruyan minimal invaziv yaklaşım',
    },
    doctors: {
      heading: 'Hekimimiz',
      subheading:
        'Uluslararası hasta deneyimine sahip uzman diş hekimimiz tüm süreçlerde doğrudan sizinle iletişim kurar.',
      leadName: 'Dr. Öğr. Üyesi Muzaffer ASLAN',
      leadRole: 'Ağız ve Maksillofasiyal Cerrahi & Implantoloji Uzmanı',
      leadBio:
        '30 yılı aşkın cerrahi tecrübesiyle ileri kemik greftleme, tam çene implant rehabilitasyonu, zigoma implant ve 3D dijital cerrahi planlama alanlarında çalışmaktadır.',
      leadCredentials: 'DDS, PhD · İngilizce ve Almanca konsültasyon',
    },
    security: {
      heading: 'Güvenlik ve Hasta Mahremiyeti Mimarisi',
      subheading:
        'Tıbbi verilerinizi ve röntgen dosyalarınızı dış müdahalelere karşı korumak için ayrıştırılmış veritabanları ve çok katmanlı güvenlik önlemleri uyguluyoruz.',
      pillars: [
        {
          title: 'Ayrılmış Veri Depolama (/data)',
          detail:
            'Randevu ve röntgen kayıtları appointments.db içinde, hekim profilleri ve yetkili kullanıcı hesapları ise ayrı bir doctors.db veritabanında parametreli sorgularla korunur.',
        },
        {
          title: 'İkili Dosya İmza Doğrulaması',
          detail:
            'Yüklenen her röntgen ve fotoğraf yalnızca dosya uzantısına göre değil, gerçek ikili (binary) başlık baytlarına göre sunucuda kontrol edilir; SVG veya çalıştırılabilir script dosyaları kesin olarak reddedilir.',
        },
        {
          title: 'İzole Depolama ve Yetki Kontrolü',
          detail:
            'Hasta görüntüleri herkese açık web klasörlerinde tutulmaz. /data dizinine doğrudan HTTP erişimi sunucu seviyesinde engellenir ve dosyaya yalnızca takip anahtarı veya yetkili hekim erişebilir.',
        },
        {
          title: 'Şifreli Hekim Oturumu & Hız Sınırlama',
          detail:
            'Hekim hesapları scrypt algoritmasıyla tuzlanarak özetlenir, oturumlar HMAC imzalı belirteçlerle doğrulanır ve API uç noktaları kötüye kullanıma karşı hız sınırlaması ile korunur.',
        },
      ],
    },
    appointment: {
      heading: 'Doktorumuza Sorun',
      subheading: 'Dilerseniz panoramik röntgen veya diş fotoğraflarınızı ekleyin.',
      patientName: 'Ad Soyad',
      patientNamePlaceholder: 'Örn. Zeynep Demir',
      patientEmail: 'E-posta Adresi',
      patientEmailPlaceholder: 'ornek@eposta.com',
      patientPhone: 'Telefon / WhatsApp Numarası',
      patientPhonePlaceholder: '+90 555 000 00 00',
      treatmentLabel: 'Tedavi Talebi',
      languageLabel: 'Tercih Edilen Görüşme Dili',
      dateLabel: 'Randevu Tarihi',
      timeLabel: 'Saat Seçimi',
      notesLabel: 'Şikayetiniz veya Klinik Notunuz (İsteğe Bağlı)',
      notesPlaceholder: 'Ağrı durumu, hassasiyet veya önceki tedaviler hakkında kısa bilgi...',
      submitButton: 'Gönder',
      submitting: 'Kaydediliyor...',
      successTitle: 'Randevu Talebiniz Güvenle Alındı',
      successBody:
        'Başvurunuz ve yüklediğiniz görseller hekim veritabanına kaydedildi. Takip kodunuzu aşağıdan saklayabilirsiniz.',
      trackingCodeLabel: 'Randevu Takip Kodunuz',
      trackingCodeHint: 'Bu kodu ve e-posta/telefon bilginizi kullanarak randevunuzu istediğiniz zaman sorgulayabilirsiniz.',
      newBookingButton: 'Yeni Randevu Oluştur',
      validationError: 'Lütfen tüm zorunlu alanları geçerli biçimde doldurun.',
      submitError: 'Randevu kaydedilirken bir hata oluştu. Lütfen tekrar deneyin.',
      myAppointmentsTitle: 'Randevu Takip & Görüntülerim',
      noAppointments: 'Henüz bu oturumda oluşturduğunuz veya sorguladığınız bir randevu yok.',
      lookupTitle: 'Takip Kodu ile Randevu Sorgula',
      lookupSubtitle: 'Daha önce aldığınız randevunun onay durumunu ve hekim notunu görüntüleyin.',
      lookupCodePlaceholder: 'Takip Kodu (Örn. DV-A7K9M2)',
      lookupContactPlaceholder: 'Kayıtlı e-posta veya telefon',
      lookupButton: 'Sorgula',
      lookingUp: 'Sorgulanıyor...',
      lookupNotFound: 'Girilen takip kodu ve iletişim bilgisiyle eşleşen randevu bulunamadı.',
      cancelButton: 'Randevuyu İptal Et',
      clinicNoteLabel: 'Hekim Notu',
      attachmentsLabel: 'Ekli Tıbbi Görüntüler',
      viewScanButton: 'Görüntüle',
      whatsappFollowUp: 'Bu Randevu İçin WhatsApp’tan Yaz',
    },
    uploader: {
      title: 'Panoramik Röntgen veya Diş Fotoğrafı Yükle',
      subtitle: 'Hekiminizin ön değerlendirme yapabilmesi için en fazla 3 dosya ekleyebilirsiniz.',
      categoryLabel: 'Görsel Türü',
      categories: {
        panoramic_xray: 'Panoramik Röntgen (OPG)',
        dental_photo: 'Diş / Ağız İçi Fotoğraf',
        medical_report: 'Epikriz / Tıbbi Rapor (PDF)',
      },
      dropText: 'Dosyaları buraya sürükleyip bırakın veya bilgisayarınızdan seçin',
      browseText: 'Dosya Seç',
      formatsText: 'JPG, PNG, WebP veya PDF · Dosya başı maks. 10 MB',
      uploading: 'Güvenlik taraması yapılıyor ve yükleniyor...',
      removeFile: 'Kaldır',
      maxFilesError: 'En fazla 3 dosya yükleyebilirsiniz.',
      sizeError: 'Dosya boyutu 10 MB sınırını aşamaz.',
      typeError: 'Yalnızca JPG, PNG, WebP ve PDF dosyaları desteklenir.',
      uploadFailed: 'Dosya yüklenemedi. Lütfen dosya formatını kontrol edip tekrar deneyin.',
    },
    viewer: {
      title: 'Güvenli Tıbbi Görüntü İzleyici',
      close: 'Kapat',
      loading: 'Şifreli görüntü getiriliyor...',
      error: 'Görüntü yüklenirken hata oluştu veya erişim yetkiniz yok.',
      invertXray: 'Negatif / Röntgen Ters Çevir',
      resetView: 'Sıfırla',
      contrastHigh: 'Yüksek Kontrast',
      downloadPdf: 'PDF Raporu İndir',
    },
    portal: {
      heading: 'Hekim Randevu & Röntgen İnceleme Paneli',
      subheading: 'appointments.db ve doctors.db veritabanlarındaki tüm kayıtları buradan yönetebilirsiniz.',
      adminOnlyNote: 'Bu alan yalnızca yetkili klinik hekimi oturumu için aktiftir.',
      signOutButton: 'Hekim Çıkışı',
      filterAll: 'Tümü',
      updateStatusLabel: 'Randevu Durumu',
      clinicNotePlaceholder: 'Hastaya gösterilecek hekim değerlendirme notunu yazın...',
      saveChanges: 'Güncelle',
      saved: 'Kaydedildi',
      sendReply: 'Gönder',
      sendingReply: 'Gönderiliyor...',
      replySentLabel: 'E-posta gönderildi',
      doctorReplyLabel: 'Hekim Yanıtı',
      replyEmptyError: 'Lütfen önce yanıt mesajınızı yazın.',
      replySendError: 'E-posta gönderilemedi.',
      deleteAppointment: 'Kaydı Sil',
      noRecords: 'Seçilen filtrede randevu kaydı bulunamadı.',
      patientContact: 'İletişim',
      trackingLabel: 'Takip Kodu',
      appointmentsTab: 'Randevular & Röntgenler',
      profileTab: 'Hekim & Klinik Bilgileri',
      usersTab: 'Yetkili Kullanıcılar',
      profileHeading: 'Hekim & Klinik Profili (doctors.db)',
      profileSubheading: 'Burada yapacağınız güncellemeler doğrudan sitenin genel hekim kartında, iletişim ve WhatsApp alanlarında yayınlanır.',
      fullNameLabel: 'Hekim Adı & Unvanı',
      specialtyLabel: 'Uzmanlık Başlığı',
      bioLabel: 'Hekim Özgeçmişi',
      credentialsLabel: 'Eğitim & Konsültasyon Dilleri',
      experienceLabel: 'Deneyim Süresi (Örn. 30+ Yıl)',
      whatsappLabel: 'WhatsApp Numarası (Sadece Rakam)',
      addressLabel: 'Klinik Adresi',
      hoursLabel: 'Çalışma Saatleri',
      phoneLabel: 'Klinik Telefonu',
      saveProfileButton: 'Profili Kaydet',
      savingProfile: 'Kaydediliyor...',
      profileSaved: 'Hekim profili doctors.db üzerine kaydedildi.',
      usersHeading: 'Yetkili Hekim ve Kullanıcı Tanımlama',
      usersSubheading: 'Buradan tanımladığınız kullanıcılar e-posta ve şifre ile Hekim Girişi yaptığında doğrudan bu paneli açabilir.',
      primaryAdminLabel: 'Ana Klinik Yöneticisi',
      emailLabel: 'E-posta Adresi',
      emailPlaceholder: 'örnek: hekim@klinik.com',
      nameLabel: 'Ad Soyad',
      namePlaceholder: 'örnek: Dt. Ayşe Yılmaz',
      roleLabel: 'Klinik Unvanı',
      rolePlaceholder: 'örnek: Ortodonti Uzmanı',
      passwordLabel: 'Giriş Şifresi (En az 8 karakter)',
      passwordPlaceholder: 'Güçlü bir şifre belirleyin',
      addUserButton: 'Yetkili Kullanıcı Ekle',
      addingUser: 'Ekleniyor...',
      removeUserButton: 'Yetkiyi Kaldır',
      userValidationError: 'Lütfen geçerli bir e-posta, ad soyad, unvan ve en az 8 karakterli şifre girin.',
      treatmentsTab: 'Tedaviler',
      roleAdminLabel: 'Yönetici',
      roleUserLabel: 'Kullanıcı',
      accessRoleLabel: 'Yetki Türü',
      accessRoleHint: 'Kullanıcı yetkisiyle giriş yapan hesaplar yalnızca Randevular & Röntgenler bölümünü görebilir.',
      treatmentsHeading: 'Yeni Tedavi Alanı Ekle',
      treatmentsSubheading: 'Burada eklediğiniz veya düzenlediğiniz bilgiler sitenin ana sayfasındaki Tedaviler bölümünde yayınlanır.',
      treatmentOrderLabel: 'Sıra',
      treatmentCodeLabel: 'No',
      treatmentTitleLabel: 'Tedavi Başlığı',
      treatmentTitlePlaceholder: 'örnek: İmplant Destekli Protez',
      treatmentDurationLabel: 'Planlama / Süre',
      treatmentDurationPlaceholder: 'örnek: Cerrahi planlama',
      treatmentDescriptionLabel: 'Açıklama',
      treatmentDescriptionPlaceholder: 'Tedavi hakkında kısa bilgilendirme metnini yazın...',
      addTreatmentButton: 'Tedavi Ekle',
      addingTreatment: 'Ekleniyor...',
      deleteTreatmentButton: 'Sil',
      treatmentAdded: 'Yeni tedavi eklendi ve siteye yansıtıldı.',
      treatmentValidationError: 'Lütfen en az 2 karakterlik başlık ve en az 5 karakterlik açıklama girin.',
      treatmentSaveError: 'Tedavi kaydedilemedi.',
    },
    doctorAuth: {
      title: 'Hekim Girişi & Panel Erişimi',
      subtitle: 'Randevu listesini, röntgenleri ve hekim veritabanını yönetmek için yetkili hesabınızla giriş yapın.',
      emailLabel: 'Hekim E-posta Adresi',
      emailPlaceholder: 'Mail adresinizi girin',
      passwordLabel: 'Şifre',
      passwordPlaceholder: 'Şifrenizi girin',
      signInButton: 'Giriş Yap',
      signingIn: 'Doğrulanıyor...',
      bootstrapTitle: 'İlk Kurulum: Ana Hekim Şifresini Belirleyin',
      bootstrapSubtitle: 'doctors.db veritabanındaki ana yönetici hesabı için henüz şifre belirlenmemiş. Paneli korumak için güçlü bir şifre oluşturun.',
      bootstrapPasswordLabel: 'Yeni Ana Hekim Şifresi (Min. 8 karakter)',
      bootstrapConfirmLabel: 'Şifreyi Tekrar Girin',
      bootstrapButton: 'Şifreyi Kaydet ve Panele Gir',
      bootstrapMismatch: 'Girilen şifreler birbiriyle eşleşmiyor.',
      bootstrapLengthError: 'Şifre en az 8 karakter uzunluğunda olmalıdır.',
      invalidCredentials: 'E-posta adresi veya şifre hatalı.',
      close: 'Kapat',
    },
    statusLabels: {
      pending: 'Onay Bekliyor',
      confirmed: 'Onaylandı',
      completed: 'Tamamlandı',
      cancelled: 'İptal Edildi',
    },
    treatmentLabels: {
      implant: 'İmplant Tedavisi',
      aesthetic: 'Gülüş Tasarımı & Lamina',
      orthodontics: 'Şeffaf Plak / Ortodonti',
      endodontics: 'Kanal Tedavisi',
      checkup: 'Genel Muayene & Röntgen',
      emergency: 'Acil Diş Ağrısı',
    },
    whatsapp: {
      floatingLabel: 'WhatsApp Destek',
      defaultMessage:
        'Merhaba Dr. Muzaffer Aslan Kliniği, online randevu ve tedavi seçenekleri hakkında destek almak istiyorum.',
    },
    kvkk: {
      heading: 'KVKK Aydınlatma Metni',
      subheading:
        '6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında hastalarımıza ait kişisel ve özel nitelikli sağlık verilerinin işlenmesine ilişkin bilgilendirme.',
      items: [
        {
          index: '01.',
          title: 'Veri Sorumlusu',
          description:
            'Kişisel verileriniz, veri sorumlusu sıfatıyla Dr. Öğr. Üyesi Muzaffer ASLAN muayenehanesi tarafından 6698 sayılı KVKK hükümlerine uygun olarak işlenmektedir.',
        },
        {
          index: '02.',
          title: 'İşlenen Kişisel Veriler',
          description:
            'Kimlik bilgileri (ad-soyad), iletişim bilgileri (e-posta, isteğe bağlı telefon), randevu talebi notları ile ön değerlendirme amacıyla paylaştığınız röntgen ve ağız içi görselleri işlenmektedir.',
        },
        {
          index: '03.',
          title: 'İşleme Amaçları ve Hukuki Sebep',
          description:
            'Verileriniz; tıbbi teşhis öncesi ön değerlendirme, randevu planlama, hasta bilgilendirme ve yasal yükümlülüklerin yerine getirilmesi amaçlarıyla KVKK’nın 5. ve 6. maddeleri kapsamında işlenir.',
        },
        {
          index: '04.',
          title: 'Veri Aktarımı ve Güvenlik',
          description:
            'Paylaşılan kişisel ve sağlık verileri üçüncü kişilerle ticari amaçla paylaşılmaz; yetkisiz erişime karşı şifreli iletişim ve erişim kontrolü gibi teknik ve idari tedbirlerle korunur.',
        },
        {
          index: '05.',
          title: 'Saklama Süresi',
          description:
            'Kişisel verileriniz, ilgili sağlık mevzuatında öngörülen süreler ve randevu/hizmet ilişkisinin gerektirdiği süre boyunca muhafaza edilir; süre sonunda mevzuata uygun şekilde silinir veya anonimleştirilir.',
        },
        {
          index: '06.',
          title: 'İlgili Kişinin Hakları (Madde 11)',
          description:
            'Verilerinizin işlenip işlenmediğini öğrenme, bilgi talep etme, düzeltilmesini veya silinmesini isteme ve kanuna aykırı işleme karşı itiraz etme haklarına sahipsiniz.',
        },
      ],
      controllerLabel: 'KVKK Başvuru ve İletişim',
      controllerNote:
        '6698 sayılı Kanun kapsamındaki taleplerinizi aşağıdaki muayenehane adresi veya telefon numarası üzerinden iletebilirsiniz.',
    },
    footer: {
      address: 'Akat Mah. Meydan Cad. Mermerler Sitesi 16B Kat 3 Daire 7 Beşiktaş İstanbul',
      hours: 'Pazartesi – Cuma · 10:00 – 18:00\nCumartesi · 10:00 – 14:00',
      phone: '+90 532 448 41 50',
      copyright: '© 2026 Dr. Muzaffer Aslan tüm hakları saklıdır.',
    },
  },
  en: {
    dir: 'ltr',
    langLabel: 'EN',
    nav: {
      treatments: 'Treatments',
      diagnostics: 'Imaging',
      doctors: 'Doctor',
      kvkk: 'KVKK / Privacy',
      security: 'Security',
      portal: 'Clinic Portal',
      bookCta: 'Book Visit',
      specialtySubtitle: 'Oral and Maxillofacial Surgery & Implantology Specialist',
      doctorLogin: 'Doctor Login',
    },
    hero: {
      eyebrow: 'Nişantaşı, Istanbul · Digital Dentistry & 3D Diagnostics',
      title: 'Evidence-based dental care with secure online booking.',
      subtitle:
        'Share your panoramic X-ray or intraoral dental photos securely before your visit. Receive same-day treatment planning and direct multilingual WhatsApp support.',
      primaryCta: 'Book Online & Upload X-Ray',
      whatsappCta: 'Consult on WhatsApp',
      whatsappMessage:
        'Hello Dr. Muzaffer Aslan Clinic, I would like information about a dental consultation and pre-assessment.',
      proofMetrics: [
        { value: '30+ Years', label: 'Clinical Practice', context: 'Implantology and aesthetic prosthodontics' },
        { value: '4 Languages', label: 'International Care', context: 'Turkish, English, German, Arabic' },
        { value: '24 Hours', label: 'Radiograph Review', context: 'Pre-visit assessment for OPG & photos' },
        { value: 'KVKK / GDPR', label: 'Isolated Data Vault', context: 'Separated /data databases & binary checks' },
      ],
    },
    treatments: {
      heading: 'Clinical Specialties',
      subheading:
        'Every treatment plan is grounded in high-resolution 3D CBCT tomography and digital intraoral scanning.',
      items: [
        {
          index: '01.',
          key: 'implant',
          title: 'Computer-Guided Implantology',
          duration: '45–60 min planning',
          description:
            '3D bone density mapping and custom surgical guides enabling minimally invasive, high-precision implant placement.',
        },
        {
          index: '02.',
          key: 'aesthetic',
          title: 'Zygoma (Zygomatic) Implant',
          duration: 'Surgical planning',
          description:
            'A long implant system anchored directly in the cheekbone (zygoma) when severe upper jawbone resorption prevents the placement of standard dental implants.',
        },
        {
          index: '03.',
          key: 'orthodontics',
          title: 'Clear Aligners & Orthodontics',
          duration: 'Digital simulation',
          description:
            'Preview your projected tooth alignment on day one using optical intraoral scans with zero traditional impressions.',
        },
        {
          index: '04.',
          key: 'endodontics',
          title: 'Microscopic Endodontics',
          duration: 'Single-visit protocol',
          description:
            'High-magnification root canal therapy and conservative restorations designed to preserve natural tooth structure.',
        },
      ],
    },
    diagnostics: {
      heading: 'Pre-Visit Panoramic X-Ray Assessment',
      subheading:
        'Upload your existing OPG panoramic radiograph or smartphone dental photos directly for clinical pre-evaluation.',
      bullets: [
        'Supports JPEG, PNG, WebP, and PDF files up to 10 MB per file',
        'Every uploaded file undergoes server-side magic-byte signature verification',
        'All scans are stored inside a non-public /data/uploads vault with token-guarded access',
      ],
      imageAlt: 'Digital dentistry CBCT and panoramic radiograph suite',
      smileAlt: 'Natural healthy smile aesthetics',
      smileCaption: 'Minimally invasive care preserving natural tooth structure',
    },
    doctors: {
      heading: 'Our Physician',
      subheading:
        'Our specialist communicates directly with international and local patients throughout every phase of care.',
      leadName: 'Dr. Öğr. Üyesi Muzaffer ASLAN',
      leadRole: 'Oral and Maxillofacial Surgery & Implantology Specialist',
      leadBio:
        'Over 30 years of surgical experience in advanced bone grafting, full-arch implant rehabilitation, zygoma implants, and 3D digital surgical planning.',
      leadCredentials: 'DDS, PhD · Consultations in English & German',
    },
    security: {
      heading: 'Security & Patient Privacy Architecture',
      subheading:
        'Separated local databases and layered server safeguards protect patient appointments, radiographs, and doctor credentials.',
      pillars: [
        {
          title: 'Separated Databases (/data)',
          detail:
            'Patient appointments and radiographs are stored in appointments.db while physician profiles and staff accounts live separately in doctors.db using parameterized queries.',
        },
        {
          title: 'Binary Magic-Byte Inspection',
          detail:
            'Uploaded X-rays and photos are inspected by actual binary file signatures on the server rather than file extensions alone, rejecting scripts and SVGs.',
        },
        {
          title: 'Isolated Private Storage',
          detail:
            'Medical files are never placed in public web folders. HTTP access to /data is strictly blocked and downloads require a valid tracking or physician session token.',
        },
        {
          title: 'Hashed Credentials & Rate Limits',
          detail:
            'Physician passwords use salted scrypt hashes, sessions use HMAC-signed tokens, and API endpoints enforce rate limits against abuse.',
        },
      ],
    },
    appointment: {
      heading: 'Online Appointment & X-Ray Upload',
      subheading:
        'Choose your preferred date and time slot, and attach panoramic radiographs or dental photos if available.',
      patientName: 'Full Name',
      patientNamePlaceholder: 'e.g. Sarah Miller',
      patientEmail: 'Email Address',
      patientEmailPlaceholder: 'name@example.com',
      patientPhone: 'Phone / WhatsApp Number',
      patientPhonePlaceholder: '+44 7700 900077',
      treatmentLabel: 'Treatment Interest',
      languageLabel: 'Preferred Consultation Language',
      dateLabel: 'Preferred Date',
      timeLabel: 'Time Slot',
      notesLabel: 'Symptoms or Clinical Notes (Optional)',
      notesPlaceholder: 'Briefly describe any pain, sensitivity, or previous dental work...',
      submitButton: 'Confirm Appointment Request',
      submitting: 'Submitting...',
      successTitle: 'Appointment Request Received',
      successBody:
        'Your request and attached diagnostic files have been securely stored in our clinical database.',
      trackingCodeLabel: 'Your Tracking Code',
      trackingCodeHint: 'Keep this code along with your email or phone to check status or view scans anytime.',
      newBookingButton: 'Book Another Visit',
      validationError: 'Please complete all required fields with valid contact details.',
      submitError: 'Unable to save appointment. Please try again.',
      myAppointmentsTitle: 'Track Appointment & Uploaded Scans',
      noAppointments: 'No appointment created or looked up in this session yet.',
      lookupTitle: 'Look Up by Tracking Code',
      lookupSubtitle: 'Check confirmation status and doctor notes for an existing booking.',
      lookupCodePlaceholder: 'Tracking Code (e.g. DV-A7K9M2)',
      lookupContactPlaceholder: 'Booked email or phone',
      lookupButton: 'Look Up',
      lookingUp: 'Checking...',
      lookupNotFound: 'No matching appointment found for that tracking code and contact.',
      cancelButton: 'Cancel Request',
      clinicNoteLabel: 'Clinician Note',
      attachmentsLabel: 'Attached Diagnostic Files',
      viewScanButton: 'Inspect',
      whatsappFollowUp: 'Message on WhatsApp About This Visit',
    },
    uploader: {
      title: 'Upload Panoramic X-Ray or Dental Photos',
      subtitle: 'Attach up to 3 diagnostic files for pre-visit doctor review.',
      categoryLabel: 'Document Category',
      categories: {
        panoramic_xray: 'Panoramic X-Ray (OPG)',
        dental_photo: 'Intraoral / Smile Photo',
        medical_report: 'Dental Report (PDF)',
      },
      dropText: 'Drag and drop diagnostic files here, or browse from your device',
      browseText: 'Select Files',
      formatsText: 'JPG, PNG, WebP, or PDF · Max 10 MB per file',
      uploading: 'Running security inspection and uploading...',
      removeFile: 'Remove',
      maxFilesError: 'You can attach a maximum of 3 files.',
      sizeError: 'File size cannot exceed 10 MB.',
      typeError: 'Only JPG, PNG, WebP, and PDF files are permitted.',
      uploadFailed: 'Upload rejected. Please verify the file format and try again.',
    },
    viewer: {
      title: 'Secure Diagnostic Image Viewer',
      close: 'Close',
      loading: 'Retrieving encrypted scan...',
      error: 'Unable to load file or access denied.',
      invertXray: 'Invert Radiograph',
      resetView: 'Reset View',
      contrastHigh: 'High Contrast',
      downloadPdf: 'Download PDF Report',
    },
    portal: {
      heading: 'Physician Appointment & Radiograph Portal',
      subheading: 'Manage appointments.db records, inspect panoramic X-rays, and update doctors.db clinic settings.',
      adminOnlyNote: 'Restricted to authorized clinic physician session.',
      signOutButton: 'Sign Out',
      filterAll: 'All',
      updateStatusLabel: 'Status',
      clinicNotePlaceholder: 'Enter clinical review note visible to the patient...',
      saveChanges: 'Save',
      saved: 'Saved',
      sendReply: 'Send',
      sendingReply: 'Sending...',
      replySentLabel: 'Email sent',
      doctorReplyLabel: 'Doctor Reply',
      replyEmptyError: 'Please enter a reply message first.',
      replySendError: 'Unable to send email.',
      deleteAppointment: 'Delete',
      noRecords: 'No appointment records match this filter.',
      patientContact: 'Contact',
      trackingLabel: 'Tracking',
      appointmentsTab: 'Appointments & Scans',
      profileTab: 'Doctor & Clinic Info',
      usersTab: 'Authorized Users',
      profileHeading: 'Doctor & Clinic Profile (doctors.db)',
      profileSubheading: 'Updates saved here immediately reflect on the public doctor card, contact details, and WhatsApp link.',
      fullNameLabel: 'Doctor Full Name',
      specialtyLabel: 'Clinical Specialty',
      bioLabel: 'Doctor Biography',
      credentialsLabel: 'Credentials & Consultation Languages',
      experienceLabel: 'Experience Label (e.g. 30+ Years)',
      whatsappLabel: 'WhatsApp Number (Digits Only)',
      addressLabel: 'Clinic Address',
      hoursLabel: 'Working Hours',
      phoneLabel: 'Clinic Phone',
      saveProfileButton: 'Save Profile',
      savingProfile: 'Saving...',
      profileSaved: 'Profile saved to doctors.db.',
      usersHeading: 'Authorized Physician Management',
      usersSubheading: 'Users created here can sign in via Doctor Login using their email and password.',
      primaryAdminLabel: 'Primary Clinic Admin',
      emailLabel: 'Email Address',
      emailPlaceholder: 'e.g. doctor@clinic.com',
      nameLabel: 'Full Name',
      namePlaceholder: 'e.g. Dr. Sarah Miller',
      roleLabel: 'Clinical Title',
      rolePlaceholder: 'e.g. Orthodontist',
      passwordLabel: 'Login Password (Min 8 chars)',
      passwordPlaceholder: 'Choose a strong password',
      addUserButton: 'Add Authorized User',
      addingUser: 'Adding...',
      removeUserButton: 'Revoke Access',
      userValidationError: 'Please provide a valid email, full name, title, and min 8-char password.',
      treatmentsTab: 'Treatments',
      roleAdminLabel: 'Admin',
      roleUserLabel: 'User',
      accessRoleLabel: 'Access Role',
      accessRoleHint: 'User accounts can only view and manage Appointments & Scans.',
      treatmentsHeading: 'Add New Treatment',
      treatmentsSubheading: 'Changes made here update the Treatments section displayed on the public site.',
      treatmentOrderLabel: 'Order',
      treatmentCodeLabel: 'No',
      treatmentTitleLabel: 'Treatment Title',
      treatmentTitlePlaceholder: 'e.g. Implant-Supported Prosthetics',
      treatmentDurationLabel: 'Planning / Duration',
      treatmentDurationPlaceholder: 'e.g. Surgical planning',
      treatmentDescriptionLabel: 'Description',
      treatmentDescriptionPlaceholder: 'Enter a short patient-facing description...',
      addTreatmentButton: 'Add Treatment',
      addingTreatment: 'Adding...',
      deleteTreatmentButton: 'Delete',
      treatmentAdded: 'New treatment added.',
      treatmentValidationError: 'Please enter a title (min 2 chars) and description (min 5 chars).',
      treatmentSaveError: 'Unable to save treatment.',
    },
    doctorAuth: {
      title: 'Doctor Sign-In & Portal Access',
      subtitle: 'Sign in with an authorized clinic account to access patient appointments and panoramic radiographs.',
      emailLabel: 'Doctor Email',
      emailPlaceholder: 'Enter your email address',
      passwordLabel: 'Password',
      passwordPlaceholder: 'Enter password',
      signInButton: 'Sign In',
      signingIn: 'Verifying...',
      bootstrapTitle: 'First-Time Setup: Set Primary Admin Password',
      bootstrapSubtitle: 'No password has been set yet in doctors.db for the primary administrator. Create a strong password to lock and access the portal.',
      bootstrapPasswordLabel: 'New Admin Password (Min 8 chars)',
      bootstrapConfirmLabel: 'Confirm Password',
      bootstrapButton: 'Set Password & Open Portal',
      bootstrapMismatch: 'Passwords do not match.',
      bootstrapLengthError: 'Password must be at least 8 characters.',
      invalidCredentials: 'Invalid email or password.',
      close: 'Close',
    },
    statusLabels: {
      pending: 'Pending Review',
      confirmed: 'Confirmed',
      completed: 'Completed',
      cancelled: 'Cancelled',
    },
    treatmentLabels: {
      implant: 'Dental Implants',
      aesthetic: 'Smile Design & Veneers',
      orthodontics: 'Clear Aligners',
      endodontics: 'Root Canal Therapy',
      checkup: 'Checkup & Diagnostics',
      emergency: 'Urgent Dental Care',
    },
    whatsapp: {
      floatingLabel: 'WhatsApp Support',
      defaultMessage:
        'Hello Dr. Muzaffer Aslan Clinic, I would like support regarding an online appointment and dental treatment.',
    },
    kvkk: {
      heading: 'Privacy Notice (KVKK)',
      subheading:
        'Information on how your personal and health data are processed under Law No. 6698 on the Protection of Personal Data (KVKK).',
      items: [
        {
          index: '01.',
          title: 'Data Controller',
          description:
            'Your personal data are processed by the clinic of Asst. Prof. Dr. Muzaffer ASLAN as data controller in accordance with Turkish Law No. 6698 (KVKK).',
        },
        {
          index: '02.',
          title: 'Personal Data Processed',
          description:
            'Identity details (full name), contact information (email, optional phone), appointment notes, and radiographs or intraoral photos submitted for preliminary review.',
        },
        {
          index: '03.',
          title: 'Purposes & Legal Basis',
          description:
            'Data are processed under Articles 5 and 6 of KVKK for preliminary clinical evaluation, appointment scheduling, patient communication, and legal obligations.',
        },
        {
          index: '04.',
          title: 'Transfers & Security',
          description:
            'Personal and health data are never shared for commercial purposes and are protected with technical and administrative safeguards including encrypted communication and restricted access.',
        },
        {
          index: '05.',
          title: 'Retention Period',
          description:
            'Data are retained only for the periods required by applicable health regulations and clinical care, then securely deleted or anonymized.',
        },
        {
          index: '06.',
          title: 'Your Rights (Article 11)',
          description:
            'You have the right to learn whether your data are processed, request information, seek correction or deletion, and object to unlawful processing.',
        },
      ],
      controllerLabel: 'KVKK Requests & Contact',
      controllerNote:
        'You may submit requests regarding your rights under Law No. 6698 using the clinic address or phone number below.',
    },
    footer: {
      address: 'Akat Mah. Meydan Cad. Mermerler Sitesi 16B Kat 3 Daire 7 Beşiktaş İstanbul',
      hours: 'Monday – Friday · 10:00 – 18:00\nSaturday · 10:00 – 14:00',
      phone: '+90 532 448 41 50',
      copyright: '© 2026 Dr. Muzaffer Aslan Clinic. All records protected in isolated /data databases.',
    },
  },
  de: {
    dir: 'ltr',
    langLabel: 'DE',
    nav: {
      treatments: 'Leistungen',
      diagnostics: 'Diagnostik',
      doctors: 'Facharzt',
      kvkk: 'KVKK / Datenschutz',
      security: 'Sicherheit',
      portal: 'Arztportal',
      bookCta: 'Termin buchen',
      specialtySubtitle: 'Facharzt für Mund-, Kiefer- und Gesichtschirurgie & Implantologie',
      doctorLogin: 'Arzt-Login',
    },
    hero: {
      eyebrow: 'Nişantaşı, Istanbul · Digitale Zahnmedizin & 3D-Diagnostik',
      title: 'Evidenzbasierte Zahnmedizin mit sicherer Online-Terminbuchung.',
      subtitle:
        'Laden Sie vor Ihrem Besuch Ihr Panoramaröntgenbild oder Zahnfotos verschlüsselt hoch und erhalten Sie innerhalb von 24 Stunden eine ärztliche Ersteinschätzung sowie WhatsApp-Beratung.',
      primaryCta: 'Termin & Röntgen-Upload',
      whatsappCta: 'WhatsApp-Beratung',
      whatsappMessage:
        'Guten Tag Praxis Dr. Muzaffer Aslan, ich möchte mich über eine zahnärztliche Beratung informieren.',
      proofMetrics: [
        { value: '30+ Jahre', label: 'Klinische Erfahrung', context: 'Implantologie und ästhetische Prothetik' },
        { value: '4 Sprachen', label: 'Internationale Betreuung', context: 'Türkisch, Englisch, Deutsch, Arabisch' },
        { value: '24 Std.', label: 'Röntgen-Vorprüfung', context: 'Ersteinschätzung für OPG und Zahnfotos' },
        { value: 'DSGVO / KVKK', label: 'Isolierte Datenhaltung', context: 'Getrennte /data-Datenbanken & Signaturprüfung' },
      ],
    },
    treatments: {
      heading: 'Klinische Schwerpunkte',
      subheading:
        'Jeder Behandlungsplan basiert auf hochauflösender 3D-DVT-Diagnostik und digitalem Intraoralscan.',
      items: [
        {
          index: '01.',
          key: 'implant',
          title: 'Navigierte 3D-Implantologie',
          duration: '45–60 Min. Planung',
          description:
            'Dreidimensionale Knochendichteanalyse und individuelle Bohrschablonen für präzise, schonende Implantationen.',
        },
        {
          index: '02.',
          key: 'aesthetic',
          title: 'Zygoma-Implantat',
          duration: 'Operationsplanung',
          description:
            'Ein langes Implantatsystem, das bei starkem Knochenabbau im Oberkiefer, wenn Standardimplantate nicht möglich sind, direkt im Jochbein (Zygoma) verankert wird.',
        },
        {
          index: '03.',
          key: 'orthodontics',
          title: 'Transparente Aligner',
          duration: 'Digitale Simulation',
          description:
            'Abdruckfreie Kieferorthopädie mit digitaler Vorschau des voraussichtlichen Behandlungsergebnisses.',
        },
        {
          index: '04.',
          key: 'endodontics',
          title: 'Mikroskopische Endodontie',
          duration: 'Einzelsitzung',
          description:
            'Schmerzfreie Wurzelkanalbehandlung unter optischer Vergrößerung zum langfristigen Zahnerhalt.',
        },
      ],
    },
    diagnostics: {
      heading: 'Panoramaröntgen-Vorprüfung vor der Anreise',
      subheading:
        'Übermitteln Sie vorhandene OPG-Röntgenaufnahmen oder Zahnfotos direkt an unsere Fachärzte.',
      bullets: [
        'Unterstützt JPEG, PNG, WebP und PDF bis zu 10 MB pro Datei',
        'Jede Datei wird serverseitig anhand binärer Magic-Bytes auf Echtheit geprüft',
        'Alle Aufnahmen liegen geschützt in /data/uploads ohne öffentlichen Webzugriff',
      ],
      imageAlt: 'Digitale Zahnmedizin und 3D-Röntgendiagnostik',
      smileAlt: 'Natürliche Zahnästhetik',
      smileCaption: 'Minimalinvasive Behandlung zum Erhalt natürlicher Zähne',
    },
    doctors: {
      heading: 'Unser Facharzt',
      subheading:
        'Unser Facharzt begleitet internationale Patienten persönlich von der ersten Diagnose bis zur Nachsorge.',
      leadName: 'Dr. Öğr. Üyesi Muzaffer ASLAN',
      leadRole: 'Facharzt für Mund-, Kiefer- und Gesichtschirurgie & Implantologie',
      leadBio:
        'Über 30 Jahre chirurgische Erfahrung in Knochenaufbau, Vollkiefer-Implantatrehabilitation, Zygoma-Implantaten und 3D-Operationsplanung.',
      leadCredentials: 'DDS, PhD · Beratung auf Englisch und Deutsch',
    },
    security: {
      heading: 'Sicherheits- & Datenschutzarchitektur',
      subheading:
        'Getrennte lokale Datenbanken und mehrschichtige Schutzmaßnahmen sichern Ihre Röntgenbilder und Patientendaten.',
      pillars: [
        {
          title: 'Getrennte Datenbanken (/data)',
          detail:
            'Termine und Röntgen-Metadaten liegen in appointments.db, Arztprofile und Zugangsdaten getrennt in doctors.db mit parametrisierten Abfragen.',
        },
        {
          title: 'Binäre Signaturprüfung',
          detail:
            'Hochgeladene Dateien werden serverseitig anhand echter Dateikopf-Bytes validiert; ausführbare Skripte oder SVGs werden blockiert.',
        },
        {
          title: 'Isolierte Dateispeicherung',
          detail:
            'Patientenaufnahmen liegen niemals in öffentlichen Ordnern. Direkter HTTP-Zugriff auf /data wird blockiert; Abrufe benötigen ein gültiges Token.',
        },
        {
          title: 'Gehashte Passwörter & Rate-Limiting',
          detail:
            'Arztpasswörter werden mit scrypt gehasht, Sitzungen mit HMAC signiert und API-Anfragen gegen Missbrauch begrenzt.',
        },
      ],
    },
    appointment: {
      heading: 'Online-Termin & Röntgen-Upload',
      subheading:
        'Wählen Sie Datum und Uhrzeit und fügen Sie bei Bedarf Ihr Panoramaröntgenbild hinzu.',
      patientName: 'Vollständiger Name',
      patientNamePlaceholder: 'z. B. Lukas Weber',
      patientEmail: 'E-Mail-Adresse',
      patientEmailPlaceholder: 'name@beispiel.de',
      patientPhone: 'Telefon / WhatsApp',
      patientPhonePlaceholder: '+49 170 1234567',
      treatmentLabel: 'Gewünschte Behandlung',
      languageLabel: 'Bevorzugte Sprache',
      dateLabel: 'Wunschdatum',
      timeLabel: 'Uhrzeit',
      notesLabel: 'Beschwerden oder Hinweise (Optional)',
      notesPlaceholder: 'Kurze Beschreibung zu Schmerzen oder bisherigen Behandlungen...',
      submitButton: 'Terminanfrage sicher senden',
      submitting: 'Wird gespeichert...',
      successTitle: 'Terminanfrage sicher übermittelt',
      successBody:
        'Ihre Anfrage und hochgeladenen Aufnahmen wurden sicher in unserer Klinikdatenbank gespeichert.',
      trackingCodeLabel: 'Ihr Tracking-Code',
      trackingCodeHint: 'Mit diesem Code und Ihrer E-Mail oder Telefonnummer können Sie Ihren Status jederzeit abrufen.',
      newBookingButton: 'Neuen Termin buchen',
      validationError: 'Bitte füllen Sie alle Pflichtfelder gültig aus.',
      submitError: 'Termin konnte nicht gespeichert werden.',
      myAppointmentsTitle: 'Terminstatus & Hochgeladene Bilder',
      noAppointments: 'In dieser Sitzung wurde noch kein Termin erstellt oder abgerufen.',
      lookupTitle: 'Mit Tracking-Code abrufen',
      lookupSubtitle: 'Status und Arztnotiz eines bestehenden Termins einsehen.',
      lookupCodePlaceholder: 'Tracking-Code (z. B. DV-A7K9M2)',
      lookupContactPlaceholder: 'Registrierte E-Mail oder Telefon',
      lookupButton: 'Abrufen',
      lookingUp: 'Wird geprüft...',
      lookupNotFound: 'Kein passender Termin gefunden.',
      cancelButton: 'Anfrage stornieren',
      clinicNoteLabel: 'Arztnotiz',
      attachmentsLabel: 'Angehängte Aufnahmen',
      viewScanButton: 'Ansehen',
      whatsappFollowUp: 'Per WhatsApp nachfragen',
    },
    uploader: {
      title: 'Panoramaröntgen oder Zahnfotos hochladen',
      subtitle: 'Bis zu 3 Dateien für die ärztliche Vorprüfung anhängen.',
      categoryLabel: 'Dokumenttyp',
      categories: {
        panoramic_xray: 'Panoramaröntgen (OPG)',
        dental_photo: 'Zahn- / Mundfoto',
        medical_report: 'Befundbericht (PDF)',
      },
      dropText: 'Dateien hierher ziehen oder vom Gerät auswählen',
      browseText: 'Dateien wählen',
      formatsText: 'JPG, PNG, WebP oder PDF · Max. 10 MB pro Datei',
      uploading: 'Sicherheitsprüfung & Upload läuft...',
      removeFile: 'Entfernen',
      maxFilesError: 'Maximal 3 Dateien erlaubt.',
      sizeError: 'Maximale Dateigröße von 10 MB überschritten.',
      typeError: 'Nur JPG, PNG, WebP und PDF sind zulässig.',
      uploadFailed: 'Upload abgelehnt. Bitte Dateiformat prüfen.',
    },
    viewer: {
      title: 'Geschützter Befund-Betrachter',
      close: 'Schließen',
      loading: 'Verschlüsselte Aufnahme wird geladen...',
      error: 'Aufnahme konnte nicht geladen werden.',
      invertXray: 'Röntgen invertieren',
      resetView: 'Zurücksetzen',
      contrastHigh: 'Hoher Kontrast',
      downloadPdf: 'PDF herunterladen',
    },
    portal: {
      heading: 'Ärztliches Termin- & Röntgenportal',
      subheading: 'Termine (appointments.db) und Arztdaten (doctors.db) zentral verwalten.',
      adminOnlyNote: 'Nur für autorisierte Klinikärzte zugänglich.',
      signOutButton: 'Abmelden',
      filterAll: 'Alle',
      updateStatusLabel: 'Status',
      clinicNotePlaceholder: 'Hinweis für den Patienten eingeben...',
      saveChanges: 'Speichern',
      saved: 'Gespeichert',
      sendReply: 'Senden',
      sendingReply: 'Wird gesendet...',
      replySentLabel: 'E-Mail gesendet',
      doctorReplyLabel: 'Antwort des Arztes',
      replyEmptyError: 'Bitte geben Sie zuerst eine Antwort ein.',
      replySendError: 'E-Mail konnte nicht gesendet werden.',
      deleteAppointment: 'Löschen',
      noRecords: 'Keine Termine gefunden.',
      patientContact: 'Kontakt',
      trackingLabel: 'Code',
      appointmentsTab: 'Termine & Röntgen',
      profileTab: 'Arzt- & Klinikdaten',
      usersTab: 'Autorisierte Nutzer',
      profileHeading: 'Arzt- & Klinikprofil (doctors.db)',
      profileSubheading: 'Änderungen erscheinen direkt auf der öffentlichen Website.',
      fullNameLabel: 'Name des Arztes',
      specialtyLabel: 'Fachrichtung',
      bioLabel: 'Biografie',
      credentialsLabel: 'Qualifikationen & Sprachen',
      experienceLabel: 'Erfahrung',
      whatsappLabel: 'WhatsApp-Nummer',
      addressLabel: 'Klinikadresse',
      hoursLabel: 'Öffnungszeiten',
      phoneLabel: 'Telefonnummer',
      saveProfileButton: 'Profil speichern',
      savingProfile: 'Wird gespeichert...',
      profileSaved: 'Profil in doctors.db gespeichert.',
      usersHeading: 'Autorisierte Ärzte verwalten',
      usersSubheading: 'Hier erstellte Konten können sich per E-Mail und Passwort am Arztportal anmelden.',
      primaryAdminLabel: 'Hauptadministrator',
      emailLabel: 'E-Mail-Adresse',
      emailPlaceholder: 'z. B. arzt@klinik.de',
      nameLabel: 'Vollständiger Name',
      namePlaceholder: 'z. B. Dr. Lukas Weber',
      roleLabel: 'Fachrichtung',
      rolePlaceholder: 'z. B. Kieferorthopädie',
      passwordLabel: 'Passwort (Min. 8 Zeichen)',
      passwordPlaceholder: 'Sicheres Passwort wählen',
      addUserButton: 'Nutzer autorisieren',
      addingUser: 'Wird gespeichert...',
      removeUserButton: 'Zugriff entziehen',
      userValidationError: 'Bitte gültige E-Mail, Name, Fachrichtung und Passwort eingeben.',
      treatmentsTab: 'Leistungen',
      roleAdminLabel: 'Administrator',
      roleUserLabel: 'Benutzer',
      accessRoleLabel: 'Zugriffsrolle',
      accessRoleHint: 'Benutzerkonten sehen ausschließlich den Bereich Termine & Röntgen.',
      treatmentsHeading: 'Neue Leistung hinzufügen',
      treatmentsSubheading: 'Änderungen hier werden im Bereich Leistungen auf der Website veröffentlicht.',
      treatmentOrderLabel: 'Reihenfolge',
      treatmentCodeLabel: 'Nr.',
      treatmentTitleLabel: 'Titel',
      treatmentTitlePlaceholder: 'z. B. Implantatgetragener Zahnersatz',
      treatmentDurationLabel: 'Planung / Dauer',
      treatmentDurationPlaceholder: 'z. B. Chirurgische Planung',
      treatmentDescriptionLabel: 'Beschreibung',
      treatmentDescriptionPlaceholder: 'Kurze Beschreibung für Patienten eingeben...',
      addTreatmentButton: 'Leistung hinzufügen',
      addingTreatment: 'Wird hinzugefügt...',
      deleteTreatmentButton: 'Löschen',
      treatmentAdded: 'Neue Leistung hinzugefügt.',
      treatmentValidationError: 'Bitte Titel (mind. 2 Zeichen) und Beschreibung (mind. 5 Zeichen) eingeben.',
      treatmentSaveError: 'Leistung konnte nicht gespeichert werden.',
    },
    doctorAuth: {
      title: 'Arzt-Login & Portalzugang',
      subtitle: 'Melden Sie sich mit Ihrem autorisierten Klinikkonto an.',
      emailLabel: 'Arzt-E-Mail',
      emailPlaceholder: 'Geben Sie Ihre E-Mail-Adresse ein',
      passwordLabel: 'Passwort',
      passwordPlaceholder: 'Passwort eingeben',
      signInButton: 'Anmelden',
      signingIn: 'Wird geprüft...',
      bootstrapTitle: 'Ersteinrichtung: Hauptpasswort festlegen',
      bootstrapSubtitle: 'Für das Hauptkonto in doctors.db wurde noch kein Passwort festgelegt.',
      bootstrapPasswordLabel: 'Neues Passwort (Min. 8 Zeichen)',
      bootstrapConfirmLabel: 'Passwort bestätigen',
      bootstrapButton: 'Speichern & Portal öffnen',
      bootstrapMismatch: 'Passwörter stimmen nicht überein.',
      bootstrapLengthError: 'Mindestens 8 Zeichen erforderlich.',
      invalidCredentials: 'E-Mail oder Passwort ungültig.',
      close: 'Schließen',
    },
    statusLabels: {
      pending: 'Ausstehend',
      confirmed: 'Bestätigt',
      completed: 'Abgeschlossen',
      cancelled: 'Storniert',
    },
    treatmentLabels: {
      implant: 'Zahnimplantate',
      aesthetic: 'Smile Design & Veneers',
      orthodontics: 'Aligner / Kieferorthopädie',
      endodontics: 'Wurzelbehandlung',
      checkup: 'Untersuchung & Röntgen',
      emergency: 'Akuter Zahnschmerz',
    },
    whatsapp: {
      floatingLabel: 'WhatsApp-Hilfe',
      defaultMessage:
        'Guten Tag Praxis Dr. Muzaffer Aslan, ich benötige Unterstützung bei der Online-Terminbuchung.',
    },
    kvkk: {
      heading: 'Datenschutzhinweis (KVKK)',
      subheading:
        'Informationen über die Verarbeitung Ihrer personenbezogenen und gesundheitsbezogenen Daten gemäß Gesetz Nr. 6698 (KVKK).',
      items: [
        {
          index: '01.',
          title: 'Verantwortlicher',
          description:
            'Verantwortlicher für die Datenverarbeitung ist die Praxis von Dr. Öğr. Üyesi Muzaffer ASLAN gemäß den Bestimmungen des türkischen Datenschutzgesetzes Nr. 6698 (KVKK).',
        },
        {
          index: '02.',
          title: 'Verarbeitete Daten',
          description:
            'Identitätsdaten (Name), Kontaktdaten (E-Mail, optionale Telefonnummer), Terminnotizen sowie freiwillig hochgeladene Röntgenbilder und Fotos zur Vorabbeurteilung.',
        },
        {
          index: '03.',
          title: 'Zwecke & Rechtsgrundlage',
          description:
            'Die Verarbeitung erfolgt gemäß Art. 5 und 6 KVKK zur zahnmedizinischen Vorabbeurteilung, Terminplanung, Patientenkommunikation und Erfüllung gesetzlicher Pflichten.',
        },
        {
          index: '04.',
          title: 'Weitergabe & Sicherheit',
          description:
            'Ihre Daten werden nicht zu kommerziellen Zwecken weitergegeben und durch technische sowie organisatorische Maßnahmen (verschlüsselte Übertragung, Zugriffsschutz) gesichert.',
        },
        {
          index: '05.',
          title: 'Speicherdauer',
          description:
            'Personenbezogene Daten werden nur solange aufbewahrt, wie es gesetzliche Vorschriften und die Behandlung erfordern, und danach gelöscht oder anonymisiert.',
        },
        {
          index: '06.',
          title: 'Ihre Rechte (Artikel 11)',
          description:
            'Sie haben das Recht auf Auskunft, Berichtigung, Löschung sowie Widerspruch gegen eine unrechtmäßige Verarbeitung Ihrer personenbezogenen Daten.',
        },
      ],
      controllerLabel: 'KVKK-Anfragen & Kontakt',
      controllerNote:
        'Anfragen im Rahmen des Gesetzes Nr. 6698 können Sie über die unten genannte Praxisadresse oder Telefonnummer einreichen.',
    },
    footer: {
      address: 'Akat Mah. Meydan Cad. Mermerler Sitesi 16B Kat 3 Daire 7 Beşiktaş İstanbul',
      hours: 'Montag – Freitag · 10:00 – 18:00\nSamstag · 10:00 – 14:00',
      phone: '+90 532 448 41 50',
      copyright: '© 2026 Praxis Dr. Muzaffer Aslan. Geschützt durch isolierte /data-Datenbanken.',
    },
  },
  ar: {
    dir: 'rtl',
    langLabel: 'AR',
    nav: {
      treatments: 'العلاجات',
      diagnostics: 'الأشعة',
      doctors: 'الطبيب',
      kvkk: 'KVKK / الخصوصية',
      security: 'الأمان',
      portal: 'لوحة الطبيب',
      bookCta: 'احجز موعداً',
      specialtySubtitle: 'أخصائي جراحة الفم والوجه والفكين وزراعة الأسنان',
      doctorLogin: 'دخول الطبيب',
    },
    hero: {
      eyebrow: 'نيشانتاشي، إسطنبول · طب الأسنان الرقمي والتشخيص ثلاثي الأبعاد',
      title: 'رعاية أسنان موثوقة مع حجز إلكتروني محمي بالكامل.',
      subtitle:
        'ارفع صورة الأشعة البانورامية أو صور الأسنان عبر نظامنا المشفر قبل زيارتك، واحصل على خطة علاج أولية ودعم فوري عبر واتساب.',
      primaryCta: 'احجز الآن وارفع الأشعة',
      whatsappCta: 'استشارة عبر واتساب',
      whatsappMessage: 'مرحباً عيادة د. مظفر أصلان، أود الاستفسار عن حجز موعد وتقييم أولي للأسنان.',
      proofMetrics: [
        { value: '+30 سنة', label: 'خبرة سريرية', context: 'زراعة الأسنان والتعويضات التجميلية' },
        { value: '4 لغات', label: 'رعاية دولية', context: 'التركية، الإنجليزية، الألمانية، العربية' },
        { value: '24 ساعة', label: 'مراجعة الأشعة', context: 'تقييم أولي لصور البانوراما والأسنان' },
        { value: 'KVKK / GDPR', label: 'عزل البيانات', context: 'قواعد بيانات /data منفصلة وفحص ثنائي' },
      ],
    },
    treatments: {
      heading: 'التخصصات السريرية',
      subheading: 'تعتمد كل خطة علاجية على التصوير المقطعي ثلاثي الأبعاد والمسح الرقمي الدقيق.',
      items: [
        {
          index: '01.',
          key: 'implant',
          title: 'زراعة الأسنان الموجهة رقمياً',
          duration: '45–60 دقيقة تخطيط',
          description:
            'تحليل ثلاثي الأبعاد لكثافة العظم وأدلة جراحية مخصصة لزراعة عالية الدقة بدون جراحة تقليدية.',
        },
        {
          index: '02.',
          key: 'aesthetic',
          title: 'زراعة الزيغوما (الوجنية)',
          duration: 'تخطيط جراحي',
          description:
            'نظام زراعة طويل يستمد ثباته مباشرة من عظم الوجنة (الزيغوما) في الحالات التي يتعذر فيها وضع الزرعات التقليدية بسبب الضمور الشديد في عظم الفك العلوي.',
        },
        {
          index: '03.',
          key: 'orthodontics',
          title: 'التقويم الشفاف الرقمي',
          duration: 'محاكاة رقمية',
          description:
            'معاينة النتيجة المتوقعة لاصطفاف الأسنان منذ الجلسة الأولى عبر المسح الضوئي.',
        },
        {
          index: '04.',
          key: 'endodontics',
          title: 'علاج الجذور بالمجهر',
          duration: 'جلسة واحدة',
          description:
            'علاج قنوات الجذور بدون ألم باستخدام المجهر السريري للحفاظ على السن الطبيعي.',
        },
      ],
    },
    diagnostics: {
      heading: 'تقييم الأشعة البانورامية قبل الزيارة',
      subheading: 'أرفق صورة الأشعة البانورامية أو صور أسنانك ليراجعها الطبيب المختص بأمان.',
      bullets: [
        'يدعم ملفات JPEG و PNG و WebP و PDF بحجم أقصى 10 ميجابايت',
        'يتم فحص التوقيع الثنائي للملفات على الخادم لرفض أي ملفات ضارة',
        'تُحفظ جميع الملفات في مجلد /data/uploads المحمي بعيداً عن الوصول العام',
      ],
      imageAlt: 'غرفة التصوير الرقمي والأشعة البانورامية للأسنان',
      smileAlt: 'ابتسامة صحية طبيعية',
      smileCaption: 'عناية طبية لطيفة تحافظ على بنية الأسنان الطبيعية',
    },
    doctors: {
      heading: 'طبيبنا المختص',
      subheading: 'يتواصل طبيب العيادة مباشرة مع المرضى الدوليين والمحليين في جميع مراحل العلاج.',
      leadName: 'د. مظفر أصلان',
      leadRole: 'أخصائي جراحة الفم والوجه والفكين وزراعة الأسنان',
      leadBio:
        'خبرة جراحية تتجاوز 30 عاماً في ترقيع العظام المتقدم وزراعة الفك الكامل وزراعة الزيغوما والتخطيط الجراحي ثلاثي الأبعاد.',
      leadCredentials: 'DDS, PhD · استشارات بالإنجليزية والألمانية',
    },
    security: {
      heading: 'بنية الأمان وحماية خصوصية المريض',
      subheading: 'قواعد بيانات منفصلة وطبقات حماية متقدمة لمنع الاختراق وحماية بياناتك الطبية.',
      pillars: [
        {
          title: 'قواعد بيانات منفصلة (/data)',
          detail:
            'تُحفظ المواعيد وصور الأشعة في appointments.db، بينما تُحفظ بيانات الطبيب والحسابات المصرحة في doctors.db.',
        },
        {
          title: 'فحص التوقيع الثنائي للملفات',
          detail:
            'يتحقق الخادم من البنية الثنائية الحقيقية لكل صورة أو ملف PDF ويرفض أي نصوص برمجية أو ملفات SVG.',
        },
        {
          title: 'تخزين معزول وصلاحيات دقيقة',
          detail:
            'لا تُحفظ الصور في مجلدات عامة ويُمنع الوصول المباشر إلى /data؛ يتطلب العرض رمز تتبع أو جلسة طبيب موثقة.',
        },
        {
          title: 'تشفير كلمات المرور وحدود الطلبات',
          detail:
            'تُشفر كلمات مرور الأطباء بخوارزمية scrypt وتُحمى نقاط الاتصال بحدود الطلبات.',
        },
      ],
    },
    appointment: {
      heading: 'حجز موعد إلكتروني ورفع الأشعة',
      subheading: 'اختر التاريخ والوقت المناسبين وأرفق صورة الأشعة البانورامية إن وجدت.',
      patientName: 'الاسم الكامل',
      patientNamePlaceholder: 'مثال: أحمد العلي',
      patientEmail: 'البريد الإلكتروني',
      patientEmailPlaceholder: 'name@example.com',
      patientPhone: 'رقم الهاتف / واتساب',
      patientPhonePlaceholder: '+90 555 000 00 00',
      treatmentLabel: 'نوع العلاج المطلوب',
      languageLabel: 'لغة الاستشارة المفضلة',
      dateLabel: 'التاريخ المفضل',
      timeLabel: 'الوقت',
      notesLabel: 'الأعراض أو ملاحظات إضافية (اختياري)',
      notesPlaceholder: 'اكتب باختصار عن أي ألم أو علاجات سابقة...',
      submitButton: 'تأكيد طلب الموعد بأمان',
      submitting: 'جارٍ الحفظ...',
      successTitle: 'تم استلام طلب الموعد بنجاح',
      successBody: 'تم حفظ طلبك والملفات المرفقة بأمان في قاعدة بيانات العيادة.',
      trackingCodeLabel: 'رمز تتبع الموعد',
      trackingCodeHint: 'احتفظ بهذا الرمز مع بريدك الإلكتروني أو رقم هاتفك لمتابعة حالة الموعد في أي وقت.',
      newBookingButton: 'حجز موعد آخر',
      validationError: 'يرجى تعبئة جميع الحقول المطلوبة بشكل صحيح.',
      submitError: 'تعذر حفظ الموعد. يرجى المحاولة مرة أخرى.',
      myAppointmentsTitle: 'متابعة المواعيد وصور الأشعة',
      noAppointments: 'لا توجد مواعيد مسجلة أو مستعلم عنها في هذه الجلسة بعد.',
      lookupTitle: 'الاستعلام برمز التتبع',
      lookupSubtitle: 'تحقق من حالة الموافقة وملاحظة الطبيب لموعدك السابق.',
      lookupCodePlaceholder: 'رمز التتبع (مثال: DV-A7K9M2)',
      lookupContactPlaceholder: 'البريد أو الهاتف المسجل',
      lookupButton: 'استعلام',
      lookingUp: 'جارٍ البحث...',
      lookupNotFound: 'لم يتم العثور على موعد مطابق.',
      cancelButton: 'إلغاء الطلب',
      clinicNoteLabel: 'ملاحظة الطبيب',
      attachmentsLabel: 'الملفات الطبية المرفقة',
      viewScanButton: 'عرض',
      whatsappFollowUp: 'تواصل عبر واتساب بخصوص هذا الموعد',
    },
    uploader: {
      title: 'رفع الأشعة البانورامية أو صور الأسنان',
      subtitle: 'يمكنك إرفاق حتى 3 ملفات للمراجعة الطبية المسبقة.',
      categoryLabel: 'نوع الملف',
      categories: {
        panoramic_xray: 'أشعة بانورامية (OPG)',
        dental_photo: 'صورة للأسنان / الفم',
        medical_report: 'تقرير طبي (PDF)',
      },
      dropText: 'اسحب الملفات وأفلتها هنا أو اخترها من جهازك',
      browseText: 'اختيار الملفات',
      formatsText: 'JPG أو PNG أو WebP أو PDF · بحد أقصى 10 ميجابايت',
      uploading: 'جارٍ الفحص الأمني والرفع...',
      removeFile: 'إزالة',
      maxFilesError: 'الحد الأقصى 3 ملفات فقط.',
      sizeError: 'حجم الملف يتجاوز الحد الأقصى 10 ميجابايت.',
      typeError: 'يُسمح فقط بملفات JPG و PNG و WebP و PDF.',
      uploadFailed: 'تعذر رفع الملف. يرجى التحقق من الصيغة والمحاولة مجدداً.',
    },
    viewer: {
      title: 'عارض الصور الطبية المحمي',
      close: 'إغلاق',
      loading: 'جارٍ جلب الصورة المشفرة...',
      error: 'تعذر تحميل الملف أو الوصول مرفوض.',
      invertXray: 'عكس ألوان الأشعة',
      resetView: 'إعادة ضبط',
      contrastHigh: 'تباين عالٍ',
      downloadPdf: 'تحميل التقرير PDF',
    },
    portal: {
      heading: 'لوحة الطبيب لمراجعة المواعيد والأشعة',
      subheading: 'إدارة سجلات appointments.db ومعاينة الأشعة وتحديث بيانات الطبيب في doctors.db.',
      adminOnlyNote: 'مخصص لطبيب العيادة المصرح له فقط.',
      signOutButton: 'تسجيل الخروج',
      filterAll: 'الكل',
      updateStatusLabel: 'الحالة',
      clinicNotePlaceholder: 'أضف ملاحظة طبية تظهر للمريض...',
      saveChanges: 'حفظ',
      saved: 'تم الحفظ',
      sendReply: 'إرسال',
      sendingReply: 'جارٍ الإرسال...',
      replySentLabel: 'تم إرسال البريد الإلكتروني',
      doctorReplyLabel: 'رد الطبيب',
      replyEmptyError: 'يرجى كتابة نص الرد أولاً.',
      replySendError: 'تعذر إرسال البريد الإلكتروني.',
      deleteAppointment: 'حذف',
      noRecords: 'لا توجد مواعيد مطابقة.',
      patientContact: 'التواصل',
      trackingLabel: 'رمز التتبع',
      appointmentsTab: 'المواعيد والأشعة',
      profileTab: 'بيانات الطبيب والعيادة',
      usersTab: 'المستخدمون المصرح لهم',
      profileHeading: 'ملف الطبيب والعيادة (doctors.db)',
      profileSubheading: 'التحديثات هنا تظهر مباشرة في الصفحة الرئيسية ومعلومات التواصل.',
      fullNameLabel: 'اسم الطبيب',
      specialtyLabel: 'التخصص الطبي',
      bioLabel: 'السيرة المختصرة',
      credentialsLabel: 'المؤهلات واللغات',
      experienceLabel: 'سنوات الخبرة',
      whatsappLabel: 'رقم واتساب',
      addressLabel: 'عنوان العيادة',
      hoursLabel: 'ساعات العمل',
      phoneLabel: 'هاتف العيادة',
      saveProfileButton: 'حفظ الملف',
      savingProfile: 'جارٍ الحفظ...',
      profileSaved: 'تم حفظ بيانات الطبيب في doctors.db.',
      usersHeading: 'إدارة حسابات الأطباء المصرح لهم',
      usersSubheading: 'الحسابات المضافة هنا يمكنها الدخول عبر البريد الإلكتروني وكلمة المرور.',
      primaryAdminLabel: 'مدير العيادة الرئيسي',
      emailLabel: 'البريد الإلكتروني',
      emailPlaceholder: 'مثال: doctor@clinic.com',
      nameLabel: 'الاسم الكامل',
      namePlaceholder: 'مثال: د. سارة العلي',
      roleLabel: 'المسمى الطبي',
      rolePlaceholder: 'مثال: أخصائية تقويم الأسنان',
      passwordLabel: 'كلمة المرور (8 أحرف على الأقل)',
      passwordPlaceholder: 'اختر كلمة مرور قوية',
      addUserButton: 'إضافة مستخدم مصرح',
      addingUser: 'جارٍ الحفظ...',
      removeUserButton: 'إزالة الصلاحية',
      userValidationError: 'يرجى إدخال بريد إلكتروني واسم ومسمى وكلمة مرور صالحة.',
      treatmentsTab: 'العلاجات',
      roleAdminLabel: 'مدير',
      roleUserLabel: 'مستخدم',
      accessRoleLabel: 'نوع الصلاحية',
      accessRoleHint: 'حسابات المستخدم العادية يمكنها فقط عرض وإدارة قسم المواعيد والأشعة.',
      treatmentsHeading: 'إضافة علاج جديد',
      treatmentsSubheading: 'التغييرات هنا تظهر مباشرة في قسم العلاجات على الموقع.',
      treatmentOrderLabel: 'الترتيب',
      treatmentCodeLabel: 'الرقم',
      treatmentTitleLabel: 'عنوان العلاج',
      treatmentTitlePlaceholder: 'مثال: تركيبات مدعومة بالزرعات',
      treatmentDurationLabel: 'التخطيط / المدة',
      treatmentDurationPlaceholder: 'مثال: تخطيط جراحي',
      treatmentDescriptionLabel: 'الوصف',
      treatmentDescriptionPlaceholder: 'اكتب وصفاً موجزاً للعلاج...',
      addTreatmentButton: 'إضافة علاج',
      addingTreatment: 'جارٍ الإضافة...',
      deleteTreatmentButton: 'حذف',
      treatmentAdded: 'تمت إضافة العلاج الجديد.',
      treatmentValidationError: 'يرجى إدخال عنوان (حرفان على الأقل) ووصف (5 أحرف على الأقل).',
      treatmentSaveError: 'تعذر حفظ العلاج.',
    },
    doctorAuth: {
      title: 'دخول الطبيب والوصول للوحة التحكم',
      subtitle: 'سجل الدخول بحسابك المصرح به لفتح لوحة المواعيد والأشعة.',
      emailLabel: 'البريد الإلكتروني للطبيب',
      emailPlaceholder: 'أدخل بريدك الإلكتروني',
      passwordLabel: 'كلمة المرور',
      passwordPlaceholder: 'أدخل كلمة المرور',
      signInButton: 'تسجيل الدخول',
      signingIn: 'جارٍ التحقق...',
      bootstrapTitle: 'الإعداد الأولي: تعيين كلمة مرور المدير',
      bootstrapSubtitle: 'لم يتم تعيين كلمة مرور للمدير الرئيسي في doctors.db بعد.',
      bootstrapPasswordLabel: 'كلمة المرور الجديدة (8 أحرف على الأقل)',
      bootstrapConfirmLabel: 'تأكيد كلمة المرور',
      bootstrapButton: 'حفظ وفتح اللوحة',
      bootstrapMismatch: 'كلمتا المرور غير متطابقتين.',
      bootstrapLengthError: 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.',
      invalidCredentials: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
      close: 'إغلاق',
    },
    statusLabels: {
      pending: 'قيد المراجعة',
      confirmed: 'مؤكد',
      completed: 'مكتمل',
      cancelled: 'ملغى',
    },
    treatmentLabels: {
      implant: 'زراعة الأسنان',
      aesthetic: 'تصميم الابتسامة والعدسات',
      orthodontics: 'التقويم الشفاف',
      endodontics: 'علاج الجذور',
      checkup: 'فحص شامل وأشعة',
      emergency: 'حالة أسنان طارئة',
    },
    whatsapp: {
      floatingLabel: 'دعم واتساب',
      defaultMessage: 'مرحباً عيادة د. مظفر أصلان، أحتاج إلى مساعدة بخصوص حجز موعد إلكتروني.',
    },
    kvkk: {
      heading: 'إشعار حماية البيانات الشخصية (KVKK)',
      subheading:
        'معلومات حول معالجة بياناتكم الشخصية والصحية وفقاً للقانون رقم 6698 لحماية البيانات الشخصية (KVKK).',
      items: [
        {
          index: '01.',
          title: 'مسؤول البيانات',
          description:
            'تتم معالجة بياناتكم الشخصية من قِبل عيادة د. مظفر أصلان بصفتها مسؤول البيانات وفقاً لأحكام القانون التركي رقم 6698 (KVKK).',
        },
        {
          index: '02.',
          title: 'البيانات التي تتم معالجتها',
          description:
            'بيانات الهوية (الاسم الكامل)، ومعلومات الاتصال (البريد الإلكتروني والهاتف اختيارياً)، وملاحظات الموعد، وصور الأشعة أو الصور الفموية المرفوعة للتقييم الأولي.',
        },
        {
          index: '03.',
          title: 'أغراض المعالجة والأساس القانوني',
          description:
            'تُعالج البيانات بموجب المادتين 5 و6 من قانون KVKK لأغراض التقييم الطبي المبدئي وتنظيم المواعيد والتواصل مع المريض والوفاء بالالتزامات القانونية.',
        },
        {
          index: '04.',
          title: 'مشاركة البيانات والأمان',
          description:
            'لا تتم مشاركة البيانات الشخصية أو الصحية لأغراض تجارية، وتُحمى بتدابير تقنية وإدارية تشمل الاتصال المشفر وضبط صلاحيات الوصول.',
        },
        {
          index: '05.',
          title: 'مدة الاحتفاظ بالبيانات',
          description:
            'يُحتفظ بالبيانات للمدة التي تقتضيها اللوائح الصحية المعمول بها ومدة تقديم الخدمة فقط، ثم تُحذف أو تُجهّل هويتها بصورة آمنة.',
        },
        {
          index: '06.',
          title: 'حقوق صاحب البيانات (المادة 11)',
          description:
            'يحق لكم الاستفسار عن معالجة بياناتكم وطلب معلومات عنها أو تصحيحها أو حذفها والاعتراض على أي معالجة غير قانونية.',
        },
      ],
      controllerLabel: 'طلبات KVKK والتواصل',
      controllerNote:
        'يمكنكم تقديم طلباتكم المتعلقة بحقوقكم بموجب القانون رقم 6698 عبر عنوان العيادة أو رقم الهاتف الموضح أدناه.',
    },
    footer: {
      address: 'Akat Mah. Meydan Cad. Mermerler Sitesi 16B Kat 3 Daire 7 Beşiktaş İstanbul',
      hours: 'الإثنين – الجمعة · 10:00 – 18:00\nالسبت · 10:00 – 14:00',
      phone: '+90 532 448 41 50',
      copyright: '© 2026 عيادة د. مظفر أصلان. محمية بقواعد بيانات /data المعزولة.',
    },
  },
};
