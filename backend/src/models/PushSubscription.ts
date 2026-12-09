import { InferSchemaType, Schema, model } from 'mongoose';

// A patient's phone/browser that agreed to receive alerts for ONE token (booking).
// Holds only the push endpoint + encryption keys - no name or mobile number.
const PushSubscriptionSchema = new Schema({
  bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
  queueSessionId: { type: Schema.Types.ObjectId, ref: 'QueueSession', required: true },
  endpoint: { type: String, required: true, maxlength: 600 },
  p256dh: { type: String, required: true, maxlength: 200 },
  auth: { type: String, required: true, maxlength: 100 },
  createdAt: { type: Date, default: () => new Date() },
});

PushSubscriptionSchema.index({ bookingId: 1, endpoint: 1 }, { unique: true });
PushSubscriptionSchema.index({ queueSessionId: 1 });
// A token is only relevant for a day; stale subscriptions clean themselves up after 2 days.
PushSubscriptionSchema.index({ createdAt: 1 }, { expireAfterSeconds: 2 * 24 * 60 * 60 });

export type IPushSubscription = InferSchemaType<typeof PushSubscriptionSchema>;
export const PushSubscription = model('PushSubscription', PushSubscriptionSchema);
