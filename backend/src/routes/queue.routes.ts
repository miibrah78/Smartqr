import { Router } from 'express';
import { requireDoctor } from '../middleware/auth';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { bookingSchema, settingsSchema } from '../validators';
import {
  BookingAction,
  QueueControl,
  applyAction,
  bookToken,
  callNext,
  getDoctorQueueState,
  setQueueStatus,
  updateSettings,
} from '../services/queue.service';

const router = Router();
router.use(requireDoctor);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json(await getDoctorQueueState(req.clinic!));
  })
);

router.post(
  '/call-next',
  asyncHandler(async (req, res) => {
    const result = await callNext(req.clinic!);
    res.json({ ...result, state: await getDoctorQueueState(req.clinic!) });
  })
);

const CONTROLS: QueueControl[] = ['start', 'pause', 'resume', 'close'];
router.post(
  '/control/:action',
  asyncHandler(async (req, res) => {
    const action = String(req.params.action) as QueueControl;
    if (!CONTROLS.includes(action)) throw new ApiError(400, 'Unknown queue action');
    await setQueueStatus(req.clinic!, action);
    res.json({ state: await getDoctorQueueState(req.clinic!) });
  })
);

router.put(
  '/settings',
  asyncHandler(async (req, res) => {
    await updateSettings(req.clinic!, settingsSchema.parse(req.body));
    res.json({ state: await getDoctorQueueState(req.clinic!) });
  })
);

// Doctor adds a patient standing at the clinic (same queue, booking type "walk_in").
router.post(
  '/walk-in',
  asyncHandler(async (req, res) => {
    const input = bookingSchema.parse(req.body);
    await bookToken(req.clinic!, input, 'walk_in');
    res.status(201).json({ state: await getDoctorQueueState(req.clinic!) });
  })
);

const ACTIONS: BookingAction[] = ['call', 'complete', 'skip', 'recall', 'cancel'];
router.post(
  '/bookings/:id/:action',
  asyncHandler(async (req, res) => {
    const action = String(req.params.action) as BookingAction;
    if (!ACTIONS.includes(action)) throw new ApiError(400, 'Unknown action');
    await applyAction(req.clinic!, String(req.params.id), action);
    res.json({ state: await getDoctorQueueState(req.clinic!) });
  })
);

export default router;
