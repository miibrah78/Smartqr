import { InferSchemaType, Schema, model } from 'mongoose';

// Patients are scoped per doctor (doctorId + mobile is unique) so one doctor can never see
// another doctor's patients. Visit history lives in Bookings, not here.
const PatientSchema = new Schema(
  {
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    patientName: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    mobile: { type: String, required: true, trim: true, match: /^\d{10,15}$/ },
    age: { type: Number, min: 0, max: 130 },
    lastVisitAt: { type: Date },
  },
  { timestamps: true }
);

PatientSchema.index({ doctorId: 1, mobile: 1 }, { unique: true });
PatientSchema.index({ doctorId: 1, lastVisitAt: -1 });
PatientSchema.index({ doctorId: 1, patientName: 1 });

export type IPatient = InferSchemaType<typeof PatientSchema>;
export const Patient = model('Patient', PatientSchema);
