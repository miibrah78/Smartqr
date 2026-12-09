import { InferSchemaType, Schema, model } from 'mongoose';

export const BOOKING_STATUSES = ['waiting', 'serving', 'completed', 'skipped', 'cancelled'] as const;
export const BOOKING_TYPES = ['online', 'walk_in'] as const;

const BookingSchema = new Schema(
  {
    clinicId: { type: Schema.Types.ObjectId, ref: 'Clinic', required: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    patientId: { type: Schema.Types.ObjectId, ref: 'Patient', required: true },
    queueSessionId: { type: Schema.Types.ObjectId, ref: 'QueueSession', required: true },
    sessionDate: { type: String, required: true }, // clinic-local YYYY-MM-DD, makes date-range reports simple
    tokenNumber: { type: Number, required: true, min: 1 },
    bookingType: { type: String, enum: BOOKING_TYPES, required: true },
    bookingStatus: { type: String, enum: BOOKING_STATUSES, default: 'waiting' },
    bookingTime: { type: Date, default: () => new Date() },
    consultationStartTime: { type: Date },
    consultationEndTime: { type: Date },
    secureTrackingToken: { type: String, required: true, unique: true },
    // Snapshot of what was entered at booking time (history stays correct even if the patient record changes).
    patientName: { type: String, required: true, trim: true, maxlength: 100 },
    patientMobile: { type: String, required: true },
    patientAge: { type: Number, min: 0, max: 130 },
    // Set while the booking is still "open" (waiting/serving/skipped), removed when completed/cancelled.
    // A partial unique index on it stops the same patient holding two open tokens in one session.
    activeKey: { type: String },
    // Alerts are sent once per token; these flags are claimed atomically before sending.
    notifiedAlmost: { type: Boolean, default: false },
    notifiedTurn: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Token numbers can never repeat inside a session (second safety net next to the atomic counter).
BookingSchema.index({ queueSessionId: 1, tokenNumber: 1 }, { unique: true });
// At most ONE patient can be "serving" per session - guards against concurrent Call Next requests.
BookingSchema.index(
  { queueSessionId: 1 },
  { unique: true, partialFilterExpression: { bookingStatus: 'serving' }, name: 'one_serving_per_session' }
);
// One open token per patient per session.
BookingSchema.index(
  { queueSessionId: 1, activeKey: 1 },
  { unique: true, partialFilterExpression: { activeKey: { $type: 'string' } }, name: 'one_open_token_per_patient' }
);
BookingSchema.index({ queueSessionId: 1, bookingStatus: 1, tokenNumber: 1 });
BookingSchema.index({ doctorId: 1, sessionDate: 1 });
BookingSchema.index({ doctorId: 1, bookingStatus: 1, consultationEndTime: -1 });
BookingSchema.index({ patientId: 1, bookingTime: -1 });

export type IBooking = InferSchemaType<typeof BookingSchema>;
export const Booking = model('Booking', BookingSchema);
