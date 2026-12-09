import { HydratedDocument, InferSchemaType, Schema, model } from 'mongoose';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// A clinic references its doctor, and a doctor references a clinicId, so later one doctor can
// own several clinics (or a clinic can have several doctors) without changing the queue model.
const ClinicSchema = new Schema(
  {
    clinicName: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    clinicAddress: { type: String, required: true, trim: true, maxlength: 300 },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
    bookingSlug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    qrCode: { type: String, default: '' }, // PNG data URL of the booking link (no personal data inside)
    qrEnabled: { type: Boolean, default: true },
    consultationStartTime: { type: String, required: true, match: TIME_RE },
    consultationEndTime: { type: String, required: true, match: TIME_RE },
    timezone: { type: String, default: 'Asia/Kolkata' },
    homeBookingEnabled: { type: Boolean, default: true },
    maxDailyTokens: { type: Number, default: 100, min: 1, max: 1000 },
  },
  { timestamps: true }
);

export type IClinic = InferSchemaType<typeof ClinicSchema>;
export type ClinicDoc = HydratedDocument<IClinic>;
export const Clinic = model('Clinic', ClinicSchema);
