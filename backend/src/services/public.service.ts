import { Booking, Clinic, ClinicDoc, Doctor, QueueSession } from '../models';
import { ApiError } from '../utils/ApiError';
import { ALERT_AHEAD } from '../utils/alerts';
import { estimateWait } from '../utils/estimate';
import { isTrackingTokenShape } from '../utils/ids';
import { ymdInTz } from '../utils/time';
import { getAvgConsultMinutes } from './stats';

/* Everything in this file is reachable WITHOUT login, so it must never return
   mobile numbers, other patients' names or any history. */

export async function findClinicBySlug(slug: string): Promise<ClinicDoc> {
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) throw new ApiError(404, 'This booking link is not valid.');
  const clinic = await Clinic.findOne({ bookingSlug: slug });
  if (!clinic) throw new ApiError(404, 'This booking link is not valid.');
  return clinic;
}

export async function getPublicDoctorInfo(slug: string) {
  const clinic = await findClinicBySlug(slug);
  if (!clinic.qrEnabled) throw new ApiError(404, 'This booking link has been disabled by the clinic.');

  const doctor = await Doctor.findById(clinic.doctorId).select('fullName specialization').lean();
  if (!doctor) throw new ApiError(404, 'This booking link is not valid.');

  const today = ymdInTz(new Date(), clinic.timezone);
  const session = await QueueSession.findOne({ clinicId: clinic._id, sessionDate: today }).lean();
  const queueStatus = session?.queueStatus ?? 'not_started';
  const lastIssued = session?.lastIssuedToken ?? 0;

  let bookingAvailable = true;
  let reason: string | null = null;
  if (!clinic.homeBookingEnabled) {
    bookingAvailable = false;
    reason = 'Online booking is switched off right now. Please take a token at the clinic.';
  } else if (queueStatus === 'closed') {
    bookingAvailable = false;
    reason = "Today's queue is closed.";
  } else if (lastIssued >= clinic.maxDailyTokens) {
    bookingAvailable = false;
    reason = "Today's token limit has been reached.";
  }

  return {
    doctorName: doctor.fullName,
    specialization: doctor.specialization,
    clinicName: clinic.clinicName,
    clinicAddress: clinic.clinicAddress,
    consultationStartTime: clinic.consultationStartTime,
    consultationEndTime: clinic.consultationEndTime,
    timezone: clinic.timezone,
    queue: {
      status: queueStatus,
      currentToken: session?.currentToken ?? 0,
      waitingPatients: session?.waitingPatients ?? 0,
    },
    bookingAvailable,
    reason,
  };
}

export type TrackingStatus = 'waiting' | 'almost_your_turn' | 'your_turn' | 'completed' | 'skipped' | 'cancelled';

export async function getTrackingView(token: string) {
  if (!isTrackingTokenShape(token)) throw new ApiError(404, 'Tracking link not found.');
  const booking = await Booking.findOne({ secureTrackingToken: token }).lean();
  if (!booking) throw new ApiError(404, 'Tracking link not found.');

  const [clinic, doctor, session, serving] = await Promise.all([
    Clinic.findById(booking.clinicId).lean(),
    Doctor.findById(booking.doctorId).select('fullName specialization').lean(),
    QueueSession.findById(booking.queueSessionId).lean(),
    Booking.findOne({ queueSessionId: booking.queueSessionId, bookingStatus: 'serving' })
      .select('tokenNumber consultationStartTime')
      .lean(),
  ]);
  if (!clinic || !doctor || !session) throw new ApiError(404, 'Tracking link not found.');

  let ahead = 0;
  if (booking.bookingStatus === 'waiting') {
    ahead = await Booking.countDocuments({
      queueSessionId: booking.queueSessionId,
      bookingStatus: 'waiting',
      tokenNumber: { $lt: booking.tokenNumber },
    });
  }

  let status: TrackingStatus;
  switch (booking.bookingStatus) {
    case 'serving':
      status = 'your_turn';
      break;
    case 'waiting':
      status = ahead <= ALERT_AHEAD ? 'almost_your_turn' : 'waiting';
      break;
    case 'completed':
      status = 'completed';
      break;
    case 'skipped':
      status = 'skipped';
      break;
    default:
      status = 'cancelled';
  }

  const isPaused = session.queueStatus === 'paused';
  const avg = await getAvgConsultMinutes(booking.doctorId);
  const estimate =
    booking.bookingStatus === 'waiting'
      ? estimateWait({
          patientsAhead: ahead,
          avgMinutes: avg,
          servingStartedAt: serving?.consultationStartTime ?? null,
          isPaused,
        })
      : null;

  const today = ymdInTz(new Date(), clinic.timezone);

  return {
    tokenNumber: booking.tokenNumber,
    status,
    currentToken: serving ? serving.tokenNumber : session.currentToken,
    patientsAhead: ahead,
    queueStatus: session.queueStatus,
    estimate,
    isEstimate: true, // wait time is an estimate, never a guaranteed appointment time
    canCancel: booking.bookingStatus === 'waiting',
    sessionDate: booking.sessionDate,
    isToday: booking.sessionDate === today,
    clinic: {
      doctorName: doctor.fullName,
      specialization: doctor.specialization,
      clinicName: clinic.clinicName,
      clinicAddress: clinic.clinicAddress,
    },
    updatedAt: new Date().toISOString(),
  };
}
