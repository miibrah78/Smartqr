export interface Doctor {
  id: string;
  doctorId: string;
  fullName: string;
  email: string;
  mobile: string;
  specialization: string;
}

export interface Clinic {
  id: string;
  clinicName: string;
  clinicAddress: string;
  bookingSlug: string;
  bookingUrl: string;
  qrEnabled: boolean;
  consultationStartTime: string;
  consultationEndTime: string;
  timezone: string;
  homeBookingEnabled: boolean;
  maxDailyTokens: number;
}

export interface Profile {
  doctor: Doctor;
  clinic: Clinic;
}

export type QueueStatus = 'not_started' | 'active' | 'paused' | 'closed';
export type BookingStatus = 'waiting' | 'serving' | 'completed' | 'skipped' | 'cancelled';

export interface QueueBooking {
  id: string;
  patientId: string;
  tokenNumber: number;
  patientName: string;
  patientMobile: string;
  bookingTime: string;
  bookingType: 'online' | 'walk_in';
  bookingStatus: BookingStatus;
  consultationStartTime: string | null;
  consultationEndTime: string | null;
}

export interface QueueState {
  clinic: {
    id: string;
    clinicName: string;
    timezone: string;
    homeBookingEnabled: boolean;
    maxDailyTokens: number;
    qrEnabled: boolean;
  };
  session: {
    id: string;
    sessionDate: string;
    queueStatus: QueueStatus;
    currentToken: number;
    lastIssuedToken: number;
    totalPatients: number;
    waitingPatients: number;
    completedPatients: number;
    skippedPatients: number;
    cancelledPatients: number;
    servingNow: boolean;
  };
  nextToken: number | null;
  avgConsultMinutes: number;
  bookings: QueueBooking[];
}

export interface PublicDoctor {
  doctorName: string;
  specialization: string;
  clinicName: string;
  clinicAddress: string;
  consultationStartTime: string;
  consultationEndTime: string;
  timezone: string;
  queue: { status: QueueStatus; currentToken: number; waitingPatients: number };
  bookingAvailable: boolean;
  reason: string | null;
}

export type TrackingStatus = 'waiting' | 'almost_your_turn' | 'your_turn' | 'completed' | 'skipped' | 'cancelled';

export interface TrackingView {
  tokenNumber: number;
  status: TrackingStatus;
  currentToken: number;
  patientsAhead: number;
  queueStatus: QueueStatus;
  estimate: { minutes: number; label: string; paused: boolean } | null;
  isEstimate: boolean;
  canCancel: boolean;
  sessionDate: string;
  isToday: boolean;
  clinic: { doctorName: string; specialization: string; clinicName: string; clinicAddress: string };
  updatedAt: string;
}

export interface PatientRow {
  id: string;
  patientName: string;
  mobile: string;
  age: number | null;
  totalVisits: number;
  totalTokens: number;
  lastVisitAt: string | null;
}

export interface PatientDetail extends PatientRow {
  bookings: {
    id: string;
    tokenNumber: number;
    sessionDate: string;
    bookingTime: string;
    bookingType: 'online' | 'walk_in';
    bookingStatus: BookingStatus;
    consultationStartTime: string | null;
    consultationEndTime: string | null;
  }[];
}

export interface DayRow {
  date: string;
  total: number;
  completed: number;
  skipped: number;
  cancelled: number;
  waiting: number;
  online: number;
  walkIn: number;
  avgConsultMinutes: number | null;
}

export interface ReportSummary {
  preset: string;
  timezone: string;
  range: { from: string; to: string };
  totals: {
    total: number;
    completed: number;
    skipped: number;
    cancelled: number;
    unfinished: number;
    online: number;
    walkIn: number;
  };
  avgConsultMinutes: number | null;
  avgDailyPatients: number;
  busiestDay: { date: string; total: number } | null;
  daily: DayRow[];
}
