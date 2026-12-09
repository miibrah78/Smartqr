import { InferSchemaType, Schema, model } from 'mongoose';

const AuditLogSchema = new Schema({
  doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
  action: { type: String, required: true, maxlength: 60 },
  bookingId: { type: Schema.Types.ObjectId, ref: 'Booking' },
  meta: { type: Schema.Types.Mixed },
  timestamp: { type: Date, default: () => new Date() },
});

AuditLogSchema.index({ doctorId: 1, timestamp: -1 });

export type IAuditLog = InferSchemaType<typeof AuditLogSchema>;
export const AuditLog = model('AuditLog', AuditLogSchema);
