import { HydratedDocument, InferSchemaType, Schema, model } from 'mongoose';

const DoctorSchema = new Schema(
  {
    doctorId: { type: String, required: true, unique: true },
    fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 160 },
    mobile: { type: String, required: true, trim: true, maxlength: 20 },
    passwordHash: { type: String, required: true, select: false },
    specialization: { type: String, required: true, trim: true, maxlength: 100 },
    clinicId: { type: Schema.Types.ObjectId, ref: 'Clinic' },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

export type IDoctor = InferSchemaType<typeof DoctorSchema>;
export type DoctorDoc = HydratedDocument<IDoctor>;
export const Doctor = model('Doctor', DoctorSchema);
