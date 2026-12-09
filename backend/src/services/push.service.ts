import { Types } from 'mongoose';
import * as webpush from 'web-push';
import { env, pushEnabled } from '../config/env';
import { Booking, Clinic, PushSubscription } from '../models';
import { ApiError } from '../utils/ApiError';
import { ALERT_AHEAD, AlertCandidate, alertMessage, pickAlertTargets } from '../utils/alerts';
import { isTrackingTokenShape } from '../utils/ids';

let configured = false;
function ensureConfigured(): boolean {
  if (!pushEnabled) return false;
  if (!configured) {
    webpush.setVapidDetails(env.vapid.subject, env.vapid.publicKey, env.vapid.privateKey);
    configured = true;
  }
  return true;
}

export function getPushPublicKey(): { enabled: boolean; publicKey: string } {
  return { enabled: pushEnabled, publicKey: pushEnabled ? env.vapid.publicKey : '' };
}

export interface BrowserSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

const MAX_SUBSCRIPTIONS_PER_TOKEN = 5;

async function findOpenBooking(trackingToken: string) {
  if (!isTrackingTokenShape(trackingToken)) throw new ApiError(404, 'Tracking link not found.');
  const booking = await Booking.findOne({ secureTrackingToken: trackingToken }).select(
    'queueSessionId bookingStatus'
  );
  if (!booking) throw new ApiError(404, 'Tracking link not found.');
  return booking;
}

export async function savePushSubscription(trackingToken: string, sub: BrowserSubscription): Promise<void> {
  if (!pushEnabled) throw new ApiError(503, 'Phone notifications are not enabled on this server.', 'PUSH_DISABLED');
  const booking = await findOpenBooking(trackingToken);
  if (!['waiting', 'serving'].includes(booking.bookingStatus)) {
    throw new ApiError(409, 'Alerts can only be turned on for a token that is still waiting.');
  }

  const existing = await PushSubscription.countDocuments({ bookingId: booking._id });
  const already = await PushSubscription.exists({ bookingId: booking._id, endpoint: sub.endpoint });
  if (!already && existing >= MAX_SUBSCRIPTIONS_PER_TOKEN) {
    throw new ApiError(429, 'Too many devices are subscribed for this token.');
  }

  await PushSubscription.updateOne(
    { bookingId: booking._id, endpoint: sub.endpoint },
    {
      $set: { queueSessionId: booking.queueSessionId, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true }
  );
}

export async function removePushSubscription(trackingToken: string, endpoint: string): Promise<void> {
  const booking = await findOpenBooking(trackingToken);
  await PushSubscription.deleteOne({ bookingId: booking._id, endpoint });
}

/**
 * Called after every queue change. Sends "almost your turn" / "your turn" notifications to patients
 * who turned alerts on. Never throws (a failed notification must never break a queue action).
 */
export async function notifyQueueAlerts(sessionId: Types.ObjectId): Promise<void> {
  try {
    if (!ensureConfigured()) return;

    const subs = await PushSubscription.find({ queueSessionId: sessionId }).lean();
    if (subs.length === 0) return;
    const subsByBooking = new Map<string, typeof subs>();
    for (const s of subs) {
      const key = String(s.bookingId);
      subsByBooking.set(key, [...(subsByBooking.get(key) ?? []), s]);
    }

    const open = await Booking.find({ queueSessionId: sessionId, bookingStatus: { $in: ['waiting', 'serving'] } })
      .sort({ tokenNumber: 1 })
      .select('tokenNumber bookingStatus notifiedAlmost notifiedTurn secureTrackingToken clinicId')
      .lean();

    const candidates: AlertCandidate[] = open.map((b) => ({
      id: String(b._id),
      tokenNumber: b.tokenNumber,
      status: b.bookingStatus as 'waiting' | 'serving',
      notifiedAlmost: !!b.notifiedAlmost,
      notifiedTurn: !!b.notifiedTurn,
    }));
    // Position in the line is decided among ALL waiting patients, but only those with a subscription are notified.
    const targets = pickAlertTargets(candidates, ALERT_AHEAD).filter((t) => subsByBooking.has(t.id));
    if (targets.length === 0) return;

    const clinic = await Clinic.findById(open[0].clinicId).select('clinicName').lean();
    const clinicName = clinic?.clinicName ?? 'the clinic';
    const byId = new Map(open.map((b) => [String(b._id), b]));

    for (const target of targets) {
      // Claim the alert atomically so two overlapping queue updates can never send it twice.
      const claimed =
        target.kind === 'turn'
          ? await Booking.findOneAndUpdate(
              { _id: target.id, notifiedTurn: { $ne: true } },
              { $set: { notifiedTurn: true, notifiedAlmost: true } }
            )
          : await Booking.findOneAndUpdate({ _id: target.id, notifiedAlmost: { $ne: true } }, { $set: { notifiedAlmost: true } });
      if (!claimed) continue;

      const booking = byId.get(target.id)!;
      const { title, body } = alertMessage(target.kind, booking.tokenNumber, target.ahead, clinicName);
      const payload = JSON.stringify({
        kind: target.kind,
        title,
        body,
        tag: `smartq-${target.id}`,
        url: `/track/${booking.secureTrackingToken}`,
      });

      await Promise.allSettled(
        (subsByBooking.get(target.id) ?? []).map(async (s) => {
          try {
            await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
              TTL: 600,
              urgency: 'high',
            });
          } catch (err) {
            const code = (err as { statusCode?: number }).statusCode;
            if (code === 404 || code === 410) {
              await PushSubscription.deleteOne({ _id: s._id }); // phone unsubscribed / expired
            } else {
              console.error('[push] send failed', code ?? '', (err as Error).message);
            }
          }
        })
      );
    }
  } catch (err) {
    console.error('[push] notifyQueueAlerts failed', err);
  }
}
