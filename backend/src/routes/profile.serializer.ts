import { ClinicDoc, DoctorDoc } from '../models';
import { bookingUrlFor } from '../utils/qr';

/** Shape sent to the logged-in doctor. Never includes passwordHash or reset fields. */
export function serializeProfile(doctor: DoctorDoc, clinic: ClinicDoc) {
  return {
    doctor: {
      id: String(doctor._id),
      doctorId: doctor.doctorId,
      fullName: doctor.fullName,
      email: doctor.email,
      mobile: doctor.mobile,
      specialization: doctor.specialization,
    },
    clinic: {
      id: String(clinic._id),
      clinicName: clinic.clinicName,
      clinicAddress: clinic.clinicAddress,
      bookingSlug: clinic.bookingSlug,
      bookingUrl: bookingUrlFor(clinic.bookingSlug),
      qrEnabled: clinic.qrEnabled,
      consultationStartTime: clinic.consultationStartTime,
      consultationEndTime: clinic.consultationEndTime,
      timezone: clinic.timezone,
      homeBookingEnabled: clinic.homeBookingEnabled,
      maxDailyTokens: clinic.maxDailyTokens,
    },
  };
}
