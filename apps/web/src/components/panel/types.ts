import type {
  Appointment,
  Chamber,
  DoorRequest,
  Gender,
  LocalizedText,
  Patient,
  Report,
  Session,
  Visit,
  VisitType,
} from '@mychamber/shared';

export interface TodayWorkspaceData {
  date: string;
  doctor: {
    id: string;
    name: LocalizedText;
    lateSkipOffset: number;
    assistantPermissions: {
      canViewCash: boolean;
      canViewReports: boolean;
      canViewPrivateNotes: boolean;
      canCapturePrescription: boolean;
    };
  };
  cashVisible: boolean;
  chambers: Chamber[];
  sessions: Session[];
  upcomingOpenSessions: Session[];
  activeSession: Session | null;
  activeChamber: Chamber | null;
  appointments: Appointment[];
  pendingDoorRequests?: DoorRequest[];
  canUndo: boolean;
}

export interface PatientFeeSuggestion {
  visitType: VisitType;
  suggestedFee: number;
  isFreeFollowUp?: boolean;
  reason?: string;
}

export interface PatientSearchResult extends Patient {
  visits: Visit[];
  appointments: Appointment[];
  reports?: Report[];
  feeSuggestions: Record<
    string,
    {
      followUp: PatientFeeSuggestion;
      report: PatientFeeSuggestion;
      newVisit: PatientFeeSuggestion;
    }
  >;
}

export interface QuickPatientDefaults {
  patientId?: string;
  patientName: string;
  age: number;
  gender?: Gender;
  phone: string;
}
