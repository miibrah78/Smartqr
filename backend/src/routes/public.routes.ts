import { Router } from 'express';
import { bookingLimiter, trackingLimiter } from '../middleware/rateLimit';
import { asyncHandler } from '../utils/asyncHandler';
import { trackingUrlFor } from '../utils/qr';
import { bookingSchema, pushRemoveSchema, pushSubscribeSchema } from '../validators';
import { bookToken, cancelByPatient } from '../services/queue.service';
import { getPushPublicKey, removePushSubscription, savePushSubscription } from '../services/push.service';
import { findClinicBySlug, getPublicDoctorInfo, getTrackingView } from '../services/public.service';

// Unauthenticated endpoints used by patients. They never return mobile numbers or other patients' data.
const router = Router();

router.get(
  '/doctor/:slug',
  trackingLimiter,
  asyncHandler(async (req, res) => {
    res.json(await getPublicDoctorInfo(String(req.params.slug)));
  })
);

router.post(
  '/doctor/:slug/book',
  bookingLimiter,
  asyncHandler(async (req, res) => {
    const input = bookingSchema.parse(req.body);
    const clinic = await findClinicBySlug(String(req.params.slug));
    const booking = await bookToken(clinic, input, 'online');
    const view = await getTrackingView(booking.secureTrackingToken);
    res.status(201).json({
      message: 'Your token has been successfully generated. You can now track your position in the queue from your mobile.',
      trackingToken: booking.secureTrackingToken,
      trackingUrl: trackingUrlFor(booking.secureTrackingToken),
      view,
    });
  })
);

router.get(
  '/track/:token',
  trackingLimiter,
  asyncHandler(async (req, res) => {
    res.json(await getTrackingView(String(req.params.token)));
  })
);

router.post(
  '/track/:token/cancel',
  bookingLimiter,
  asyncHandler(async (req, res) => {
    const token = String(req.params.token);
    await getTrackingView(token); // validates the token shape / existence
    await cancelByPatient(token);
    res.json(await getTrackingView(token));
  })
);

/* ------------------- phone notifications (Web Push) ------------------- */

// Public VAPID key the browser needs in order to subscribe. Not a secret.
router.get('/push/key', trackingLimiter, (_req, res) => {
  res.json(getPushPublicKey());
});

router.post(
  '/track/:token/push',
  bookingLimiter,
  asyncHandler(async (req, res) => {
    const { subscription } = pushSubscribeSchema.parse(req.body);
    await savePushSubscription(String(req.params.token), subscription);
    res.status(201).json({ ok: true });
  })
);

router.post(
  '/track/:token/push/remove',
  trackingLimiter,
  asyncHandler(async (req, res) => {
    const { endpoint } = pushRemoveSchema.parse(req.body);
    await removePushSubscription(String(req.params.token), endpoint);
    res.json({ ok: true });
  })
);

export default router;
