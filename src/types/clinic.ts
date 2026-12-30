export type Language = 'tr' | 'en' | 'de' | 'ar';

export type TreatmentType =
  | 'implant'
  | 'aesthetic'
  | 'orthodontics'
  | 'endodontics'
  | 'checkup'
  | 'emergency';

export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export type ScanCategory = 'panoramic_xray' | 'dental_photo' | 'medical_report';

export interface UploadedScanFile {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  category: ScanCategory;
  uploadToken: string;
}

export interface AppointmentAttachment {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  category: ScanCategory;
  viewToken: string;
}

export interface AppointmentRecord {
  id: string;
  trackingCode: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  preferredLanguage: Language;
  treatmentType: TreatmentType;
  preferredDate: string;
  preferredTime: string;
  notes: string;
  attachments: AppointmentAttachment[];
  status: AppointmentStatus;
  clinicNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface DoctorProfile {
  fullName: string;
  roleTitle: string;
  bio: string;
  credentials: string;
  experienceYears: string;
  whatsappNumber: string;
  clinicAddress: string;
  clinicHours: string;
  clinicPhone: string;
  updatedAt?: string;
}

export type AccessRole = 'admin' | 'user';

export interface AuthorizedUserSummary {
  id: string;
  email: string;
  displayName: string;
  roleTitle: string;
  accessRole: AccessRole;
  isPrimaryAdmin: boolean;
  createdAt: string;
}

export interface DoctorSession {
  token: string;
  user: AuthorizedUserSummary;
}

export interface HeroSlideInfo {
  slot: number;
  isCustom: boolean;
  url: string | null;
  updatedAt: string | null;
}

export interface TreatmentItemRecord {
  id: string;
  sortOrder: number;
  codeLabel: string;
  title: string;
  duration: string;
  description: string;
  updatedAt?: string;
}

export interface SeoSettings {
  metaTitle: string;
  metaDescription: string;
  keywords: string;
  siteUrl: string;
  ogImageUrl: string;
  googleVerificationCode: string;
  allowIndexing: boolean;
  schemaCity: string;
  schemaDistrict: string;
  schemaPostalCode: string;
  updatedAt?: string;
}
