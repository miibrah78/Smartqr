import { Types } from 'mongoose';
import { Booking, Patient } from '../models';
import { ApiError } from '../utils/ApiError';
import { escapeRegex } from '../utils/mobile';

const PAGE_SIZE = 20;

export async function listPatients(doctorId: Types.ObjectId, search: string, page: number) {
  const filter: Record<string, unknown> = { doctorId };
  const term = search.trim().slice(0, 60);
  if (term) {
    const rx = new RegExp(escapeRegex(term), 'i'); // user input is escaped, so it can't inject regex
    const digits = term.replace(/\D/g, '');
    filter.$or = [{ patientName: rx }, ...(digits ? [{ mobile: new RegExp(escapeRegex(digits)) }] : [])];
  }

  const skip = (Math.max(1, page) - 1) * PAGE_SIZE;
  const [patients, total] = await Promise.all([
    Patient.find(filter).sort({ lastVisitAt: -1, createdAt: -1 }).skip(skip).limit(PAGE_SIZE).lean(),
    Patient.countDocuments(filter),
  ]);

  const ids = patients.map((p) => p._id);
  const stats = await Booking.aggregate<{ _id: Types.ObjectId; tokens: number; visits: number; last: Date }>([
    { $match: { doctorId, patientId: { $in: ids } } },
    {
      $group: {
        _id: '$patientId',
        tokens: { $sum: 1 },
        visits: { $sum: { $cond: [{ $eq: ['$bookingStatus', 'completed'] }, 1, 0] } },
        last: { $max: '$bookingTime' },
      },
    },
  ]);
  const byId = new Map(stats.map((s) => [String(s._id), s]));

  return {
    page,
    pageSize: PAGE_SIZE,
    total,
    patients: patients.map((p) => {
      const s = byId.get(String(p._id));
      return {
        id: String(p._id),
        patientName: p.patientName,
        mobile: p.mobile,
        age: p.age ?? null,
        totalVisits: s?.visits ?? 0, // completed consultations
        totalTokens: s?.tokens ?? 0, // every token ever issued
        lastVisitAt: s?.last ?? p.lastVisitAt ?? null,
      };
    }),
  };
}

export async function getPatientDetail(doctorId: Types.ObjectId, patientId: string) {
  if (!Types.ObjectId.isValid(patientId)) throw new ApiError(400, 'Invalid patient id');
  const patient = await Patient.findOne({ _id: patientId, doctorId }).lean(); // doctorId scope = no cross-doctor access
  if (!patient) throw new ApiError(404, 'Patient not found');

  const bookings = await Booking.find({ doctorId, patientId: patient._id })
    .sort({ bookingTime: -1 })
    .limit(200)
    .select('tokenNumber sessionDate bookingTime bookingType bookingStatus consultationStartTime consultationEndTime')
    .lean();

  return {
    id: String(patient._id),
    patientName: patient.patientName,
    mobile: patient.mobile,
    age: patient.age ?? null,
    totalVisits: bookings.filter((b) => b.bookingStatus === 'completed').length,
    totalTokens: bookings.length,
    lastVisitAt: bookings[0]?.bookingTime ?? null,
    bookings: bookings.map((b) => ({
      id: String(b._id),
      tokenNumber: b.tokenNumber,
      sessionDate: b.sessionDate,
      bookingTime: b.bookingTime,
      bookingType: b.bookingType,
      bookingStatus: b.bookingStatus,
      consultationStartTime: b.consultationStartTime ?? null,
      consultationEndTime: b.consultationEndTime ?? null,
    })),
  };
}
