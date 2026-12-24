import type {
  BookingMode,
  ContentItem,
  Holiday,
  Locale,
  LocalizedText,
  ScheduleRule,
  SessionStatus,
  ThemePreset,
} from '@mychamber/shared';

export interface PublicDoctor {
  id: string;
  slug: string;
  name: LocalizedText;
  degrees: LocalizedText;
  specialty: LocalizedText;
  designation?: LocalizedText;
  bio: LocalizedText;
  bmdcNo: string;
  isDemo: boolean;
  phone: string;
  whatsapp?: string;
  email?: string;
  photoUrl?: string;
  languages: string[];
  experienceYears?: number;
  defaultLocale: Locale;
  theme: {
    preset: ThemePreset;
    showTestimonials: boolean;
    sectionOrder?: string[];
  };
}

export interface PublicChamber {
  id: string;
  doctorId: string;
  slug: string;
  name: LocalizedText;
  area: LocalizedText;
  address: LocalizedText;
  mapUrl?: string;
  geo?: { lat: number; lng: number };
  contactPhone: string;
  bookingMode: BookingMode;
  fees: {
    new: number;
    followUp: number;
    report: number;
  };
  followUpDays: number;
  reportFreeDays: number;
  avgConsultMinutes: number;
  lateSkipOffset: number;
  active: boolean;
}

export interface PublicSession {
  id: string;
  chamberId: string;
  date: string;
  startTime: string;
  endTime: string;
  onlineCapacity: number;
  walkInCapacity: number;
  capacity: number;
  onlineBooked: number;
  walkInBooked: number;
  booked: number;
  currentSerial: number;
  delayMinutes: number;
  status: SessionStatus;
}

export interface PublicSiteData {
  doctor: PublicDoctor;
  chambers: PublicChamber[];
  scheduleRules: ScheduleRule[];
  sessions: PublicSession[];
  holidays: Holiday[];
  contents: ContentItem[];
}
