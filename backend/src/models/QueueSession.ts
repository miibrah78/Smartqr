import { HydratedDocument, InferSchemaType, Schema, model } from 'mongoose';

export const QUEUE_STATUSES = ['not_started', 'active', 'paused', 'closed'] as const;

// One session per clinic per calendar day (in the clinic's timezone).
const QueueSessionSchema = new Schema(
  {
    clinicId: { type: Schema.Types.ObjectId, ref: 'Clinic', required: true },
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    sessionDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    currentToken: { type: Number, default: 0, min: 0 },
    // Incremented atomically ($inc) - this is what makes token numbers unique under concurrency.
    lastIssuedToken: { type: Number, default: 0, min: 0 },
    queueStatus: { type: String, enum: QUEUE_STATUSES, default: 'not_started' },
    totalPatients: { type: Number, default: 0, min: 0 },
    completedPatients: { type: Number, default: 0, min: 0 },
    waitingPatients: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

QueueSessionSchema.index({ clinicId: 1, sessionDate: 1 }, { unique: true });
QueueSessionSchema.index({ doctorId: 1, sessionDate: -1 });

export type IQueueSession = InferSchemaType<typeof QueueSessionSchema>;
export type QueueSessionDoc = HydratedDocument<IQueueSession>;
export const QueueSession = model('QueueSession', QueueSessionSchema);
