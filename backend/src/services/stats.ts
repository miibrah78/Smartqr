import { Types } from 'mongoose';
import { Booking } from '../models';
import { ROLLING_WINDOW, rollingAverage } from '../utils/estimate';

/** Rolling average (minutes) of this doctor's most recent completed consultations. */
export async function getAvgConsultMinutes(doctorId: Types.ObjectId): Promise<number> {
  const recent = await Booking.find({
    doctorId,
    bookingStatus: 'completed',
    consultationStartTime: { $exists: true },
    consultationEndTime: { $exists: true },
  })
    .sort({ consultationEndTime: -1 })
    .limit(ROLLING_WINDOW)
    .select('consultationStartTime consultationEndTime')
    .lean();

  const minutes = recent.map((b) => {
    if (!b.consultationStartTime || !b.consultationEndTime) return NaN;
    return (b.consultationEndTime.getTime() - b.consultationStartTime.getTime()) / 60000;
  });
  return rollingAverage(minutes);
}
