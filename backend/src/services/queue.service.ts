import { Types } from 'mongoose';
import { AuditLog, Booking, ClinicDoc, Patient, QueueSession, QueueSessionDoc } from '../models';
import { emitQueueUpdate } from '../socket';
import { ApiError } from '../utils/ApiError';
import { newTrackingToken } from '../utils/ids';
import { ymdInTz } from '../utils/time';
import { notifyQueueAlerts } from './push.service';
import { getAvgConsultMinutes } from './stats';

/* -------------------------------------------------------------------------- */
/* Locking: queue actions of one session run one after another                 */
/* (a DB partial unique index additionally guarantees only one "serving" row). */
/* -------------------------------------------------------------------------- */

const locks = new Map<string, Promise<void>>();

export async function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const chain = prev.then(() => gate);
  locks.set(key, chain);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(key) === chain) locks.delete(key);
  }
}

export async function audit(
  doctorId: Types.ObjectId,
  action: string,
  bookingId?: Types.ObjectId,
  meta?: Record<string, unknown>
): Promise<void> {
  try {
    await AuditLog.create({ doctorId, action, bookingId, meta, timestamp: new Date() });
  } catch (err) {
    console.error('[audit] failed to write audit log', err);
  }
}

/* -------------------------------------------------------------------------- */
/* Sessions                                                                    */
/* -------------------------------------------------------------------------- */

export async function getOrCreateSession(clinic: ClinicDoc): Promise<QueueSessionDoc> {
  const sessionDate = ymdInTz(new Date(), clinic.timezone);
  const filter = { clinicId: clinic._id, sessionDate };
  try {
    const s = await QueueSession.findOneAndUpdate(
      filter,
      { $setOnInsert: { doctorId: clinic.doctorId } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return s as QueueSessionDoc;
  } catch (err) {
    // Two requests created the day's session at the same moment: the unique index rejected one - just read it.
    if ((err as { code?: number })?.code === 11000) {
      const existing = await QueueSession.findOne(filter);
      if (existing) return existing;
    }
    throw err;
  }
}

async function recalcSession(sessionId: Types.ObjectId) {
  const rows = await Booking.aggregate<{ _id: string; n: number }>([
    { $match: { queueSessionId: sessionId } },
    { $group: { _id: '$bookingStatus', n: { $sum: 1 } } },
  ]);
  const c: Record<string, number> = {};
  let total = 0;
  for (const r of rows) {
    c[r._id] = r.n;
    total += r.n;
  }
  return QueueSession.findByIdAndUpdate(
    sessionId,
    { $set: { totalPatients: total, completedPatients: c.completed || 0, waitingPatients: c.waiting || 0 } },
    { new: true }
  );
}

/** Recount, persist and broadcast. Called after every change. */
export async function finalize(sessionId: Types.ObjectId): Promise<void> {
  const session = await recalcSession(sessionId);
  if (session) {
    emitQueueUpdate(session._id, session.doctorId, {
      currentToken: session.currentToken,
      queueStatus: session.queueStatus,
      waitingPatients: session.waitingPatients,
    });
    // Phone notifications for patients whose turn is near. Runs in the background and never throws.
    void notifyQueueAlerts(session._id);
  }
}

/* -------------------------------------------------------------------------- */
/* Booking a token                                                             */
/* -------------------------------------------------------------------------- */

export interface BookingInput {
  patientName: string;
  mobile: string; // already normalised
  age?: number;
}

async function upsertPatient(doctorId: Types.ObjectId, input: BookingInput) {
  const filter = { doctorId, mobile: input.mobile };
  try {
    const p = await Patient.findOneAndUpdate(
      filter,
      { $setOnInsert: { patientName: input.patientName, ...(input.age !== undefined ? { age: input.age } : {}) } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return p!;
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      const existing = await Patient.findOne(filter);
      if (existing) return existing;
    }
    throw err;
  }
}

export async function bookToken(clinic: ClinicDoc, input: BookingInput, type: 'online' | 'walk_in') {
  if (type === 'online') {
    if (!clinic.qrEnabled) throw new ApiError(403, 'This booking link is currently disabled.', 'LINK_DISABLED');
    if (!clinic.homeBookingEnabled) {
      throw new ApiError(
        403,
        'Online booking is switched off by the doctor right now. Please take a token at the clinic.',
        'BOOKING_DISABLED'
      );
    }
  }

  const session = await getOrCreateSession(clinic);
  if (session.queueStatus === 'closed') {
    throw new ApiError(409, "Today's queue is closed. Please try again on the next consultation day.", 'QUEUE_CLOSED');
  }

  const patient = await upsertPatient(clinic.doctorId, input);

  const alreadyOpen = await Booking.exists({
    queueSessionId: session._id,
    patientId: patient._id,
    activeKey: { $exists: true },
  });
  if (alreadyOpen) {
    throw new ApiError(
      409,
      'This mobile number already has an active token today. Open the tracking link you received, or ask the clinic.',
      'ALREADY_BOOKED'
    );
  }

  // ATOMIC token number: the database increments and returns the new value in one step, so two
  // patients booking at the same millisecond can never receive the same number.
  // The same step enforces "queue not closed" and the daily token limit.
  const updated = await QueueSession.findOneAndUpdate(
    {
      _id: session._id,
      queueStatus: { $ne: 'closed' },
      $expr: { $lt: ['$lastIssuedToken', clinic.maxDailyTokens] },
    },
    { $inc: { lastIssuedToken: 1 } },
    { new: true }
  );
  if (!updated) {
    const fresh = await QueueSession.findById(session._id);
    if (fresh?.queueStatus === 'closed') {
      throw new ApiError(409, "Today's queue is closed.", 'QUEUE_CLOSED');
    }
    throw new ApiError(409, "Today's token limit has been reached. Please try again tomorrow.", 'LIMIT_REACHED');
  }

  const bookingTime = new Date();
  const booking = await Booking.create({
    clinicId: clinic._id,
    doctorId: clinic.doctorId,
    patientId: patient._id,
    queueSessionId: session._id,
    sessionDate: session.sessionDate,
    tokenNumber: updated.lastIssuedToken,
    bookingType: type,
    bookingStatus: 'waiting',
    bookingTime,
    secureTrackingToken: newTrackingToken(),
    patientName: input.patientName,
    patientMobile: input.mobile,
    patientAge: input.age,
    activeKey: String(patient._id),
  });

  await Patient.updateOne({ _id: patient._id }, { $set: { lastVisitAt: bookingTime } });
  await finalize(session._id);
  await audit(clinic.doctorId, type === 'walk_in' ? 'walk_in_added' : 'online_booking', booking._id, {
    token: booking.tokenNumber,
  });
  return booking;
}

/* -------------------------------------------------------------------------- */
/* Doctor actions                                                              */
/* -------------------------------------------------------------------------- */

export type BookingAction = 'call' | 'complete' | 'skip' | 'recall' | 'cancel';

async function transition(
  bookingId: Types.ObjectId,
  from: string[],
  set: Record<string, unknown>,
  unset: Record<string, 1> = {}
): Promise<void> {
  const update: Record<string, unknown> = { $set: set };
  if (Object.keys(unset).length) update.$unset = unset;
  const res = await Booking.updateOne({ _id: bookingId, bookingStatus: { $in: from } }, update);
  if (res.matchedCount === 0) {
    throw new ApiError(409, 'This token was just changed by someone else. The list has been refreshed.', 'STALE');
  }
}

/** Finish whoever is inside (if anyone) - used by Call Next and Call Patient. */
async function completeCurrentServing(sessionId: Types.ObjectId, exceptId?: Types.ObjectId) {
  const filter: Record<string, unknown> = { queueSessionId: sessionId, bookingStatus: 'serving' };
  if (exceptId) filter._id = { $ne: exceptId };
  return Booking.findOneAndUpdate(
    filter,
    { $set: { bookingStatus: 'completed', consultationEndTime: new Date() }, $unset: { activeKey: 1 } },
    { new: true }
  );
}

function assertCanCall(status: string) {
  if (status === 'paused') throw new ApiError(409, 'The queue is paused. Resume it to call patients.', 'QUEUE_PAUSED');
  if (status === 'closed') throw new ApiError(409, "Today's queue is closed. Start the queue again to continue.", 'QUEUE_CLOSED');
}

export async function callNext(clinic: ClinicDoc) {
  const session = await getOrCreateSession(clinic);
  const result = await withLock(String(session._id), async () => {
    const fresh = (await QueueSession.findById(session._id))!;
    assertCanCall(fresh.queueStatus);

    const finished = await completeCurrentServing(session._id);
    const now = new Date();
    const next = await Booking.findOneAndUpdate(
      { queueSessionId: session._id, bookingStatus: 'waiting' },
      { $set: { bookingStatus: 'serving', consultationStartTime: now }, $unset: { consultationEndTime: 1 } },
      { sort: { tokenNumber: 1 }, new: true }
    );

    if (next) {
      await QueueSession.updateOne(
        { _id: session._id },
        { $set: { queueStatus: 'active', currentToken: next.tokenNumber } }
      );
    }
    if (finished) await audit(clinic.doctorId, 'booking_complete', finished._id, { token: finished.tokenNumber });
    if (next) await audit(clinic.doctorId, 'call_next', next._id, { token: next.tokenNumber });

    return { completedToken: finished?.tokenNumber ?? null, calledToken: next?.tokenNumber ?? null };
  });
  await finalize(session._id);
  return result;
}

export async function applyAction(clinic: ClinicDoc, bookingId: string, action: BookingAction) {
  if (!Types.ObjectId.isValid(bookingId)) throw new ApiError(400, 'Invalid token id');
  const session = await getOrCreateSession(clinic);

  await withLock(String(session._id), async () => {
    const booking = await Booking.findOne({
      _id: bookingId,
      doctorId: clinic.doctorId, // a doctor can only ever touch their own bookings
      queueSessionId: session._id,
    });
    if (!booking) throw new ApiError(404, "Token not found in today's queue");

    switch (action) {
      case 'call': {
        const fresh = (await QueueSession.findById(session._id))!;
        assertCanCall(fresh.queueStatus);
        if (!['waiting', 'skipped'].includes(booking.bookingStatus)) {
          throw new ApiError(409, 'Only waiting or skipped patients can be called.');
        }
        const finished = await completeCurrentServing(session._id, booking._id);
        if (finished) await audit(clinic.doctorId, 'booking_complete', finished._id, { token: finished.tokenNumber });
        await transition(
          booking._id,
          ['waiting', 'skipped'],
          { bookingStatus: 'serving', consultationStartTime: new Date() },
          { consultationEndTime: 1 }
        );
        await QueueSession.updateOne(
          { _id: session._id },
          { $set: { queueStatus: 'active', currentToken: booking.tokenNumber } }
        );
        break;
      }
      case 'complete':
        await transition(
          booking._id,
          ['serving'],
          { bookingStatus: 'completed', consultationEndTime: new Date() },
          { activeKey: 1 }
        );
        break;
      case 'skip':
        // A skipped patient keeps the token and can be recalled later; consultation timing is discarded.
        await transition(
          booking._id,
          ['waiting', 'serving'],
          { bookingStatus: 'skipped' },
          { consultationStartTime: 1, consultationEndTime: 1 }
        );
        break;
      case 'recall':
        await transition(booking._id, ['skipped'], { bookingStatus: 'waiting' });
        break;
      case 'cancel':
        await transition(
          booking._id,
          ['waiting', 'serving', 'skipped'],
          { bookingStatus: 'cancelled' },
          { activeKey: 1, consultationStartTime: 1, consultationEndTime: 1 }
        );
        break;
    }
    await audit(clinic.doctorId, `booking_${action}`, booking._id, { token: booking.tokenNumber });
  });

  await finalize(session._id);
}

export async function cancelByPatient(trackingToken: string) {
  const booking = await Booking.findOne({ secureTrackingToken: trackingToken });
  if (!booking) throw new ApiError(404, 'Tracking link not found');
  await withLock(String(booking.queueSessionId), async () => {
    const res = await Booking.updateOne(
      { _id: booking._id, bookingStatus: 'waiting' },
      { $set: { bookingStatus: 'cancelled' }, $unset: { activeKey: 1 } }
    );
    if (res.matchedCount === 0) throw new ApiError(409, 'Only tokens that are still waiting can be cancelled.');
  });
  await audit(booking.doctorId, 'patient_cancel', booking._id, { token: booking.tokenNumber });
  await finalize(booking.queueSessionId);
}

export type QueueControl = 'start' | 'pause' | 'resume' | 'close';

export async function setQueueStatus(clinic: ClinicDoc, control: QueueControl) {
  const session = await getOrCreateSession(clinic);
  await withLock(String(session._id), async () => {
    const cur = (await QueueSession.findById(session._id))!;
    const s = cur.queueStatus;

    if (control === 'start') {
      if (s === 'active') throw new ApiError(409, 'The queue is already running.');
      if (s === 'paused') throw new ApiError(409, 'The queue is paused - use Resume.');
      await QueueSession.updateOne({ _id: session._id }, { $set: { queueStatus: 'active' } });
    } else if (control === 'pause') {
      if (s !== 'active') throw new ApiError(409, 'Only a running queue can be paused.');
      await QueueSession.updateOne({ _id: session._id }, { $set: { queueStatus: 'paused' } });
    } else if (control === 'resume') {
      if (s !== 'paused') throw new ApiError(409, 'The queue is not paused.');
      await QueueSession.updateOne({ _id: session._id }, { $set: { queueStatus: 'active' } });
    } else {
      if (s === 'closed') throw new ApiError(409, "Today's queue is already closed.");
      // Whoever is inside is completed, everyone still waiting is marked skipped (not seen today).
      await completeCurrentServing(session._id);
      await Booking.updateMany({ queueSessionId: session._id, bookingStatus: 'waiting' }, { $set: { bookingStatus: 'skipped' } });
      await QueueSession.updateOne({ _id: session._id }, { $set: { queueStatus: 'closed' } });
    }
    await audit(clinic.doctorId, `queue_${control}`, undefined, { sessionDate: session.sessionDate });
  });
  await finalize(session._id);
}

export async function updateSettings(
  clinic: ClinicDoc,
  patch: { homeBookingEnabled?: boolean; maxDailyTokens?: number }
) {
  if (patch.homeBookingEnabled !== undefined) clinic.homeBookingEnabled = patch.homeBookingEnabled;
  if (patch.maxDailyTokens !== undefined) clinic.maxDailyTokens = patch.maxDailyTokens;
  await clinic.save();
  await audit(clinic.doctorId, 'settings_changed', undefined, patch as Record<string, unknown>);
  const session = await getOrCreateSession(clinic);
  await finalize(session._id);
}

/* -------------------------------------------------------------------------- */
/* Read model for the doctor dashboard                                         */
/* -------------------------------------------------------------------------- */

export async function getDoctorQueueState(clinic: ClinicDoc) {
  const session = await getOrCreateSession(clinic);
  const [bookings, avg] = await Promise.all([
    Booking.find({ queueSessionId: session._id }).sort({ tokenNumber: 1 }).lean(),
    getAvgConsultMinutes(clinic.doctorId),
  ]);

  const count = (st: string) => bookings.filter((b) => b.bookingStatus === st).length;
  const serving = bookings.find((b) => b.bookingStatus === 'serving');
  const nextWaiting = bookings.find((b) => b.bookingStatus === 'waiting');

  return {
    clinic: {
      id: String(clinic._id),
      clinicName: clinic.clinicName,
      timezone: clinic.timezone,
      homeBookingEnabled: clinic.homeBookingEnabled,
      maxDailyTokens: clinic.maxDailyTokens,
      qrEnabled: clinic.qrEnabled,
    },
    session: {
      id: String(session._id),
      sessionDate: session.sessionDate,
      queueStatus: session.queueStatus,
      currentToken: serving ? serving.tokenNumber : session.currentToken,
      lastIssuedToken: session.lastIssuedToken,
      totalPatients: bookings.length,
      waitingPatients: count('waiting'),
      completedPatients: count('completed'),
      skippedPatients: count('skipped'),
      cancelledPatients: count('cancelled'),
      servingNow: !!serving,
    },
    nextToken: nextWaiting ? nextWaiting.tokenNumber : null,
    avgConsultMinutes: Math.round(avg * 10) / 10,
    bookings: bookings.map((b) => ({
      id: String(b._id),
      patientId: String(b.patientId),
      tokenNumber: b.tokenNumber,
      patientName: b.patientName,
      patientMobile: b.patientMobile,
      bookingTime: b.bookingTime,
      bookingType: b.bookingType,
      bookingStatus: b.bookingStatus,
      consultationStartTime: b.consultationStartTime ?? null,
      consultationEndTime: b.consultationEndTime ?? null,
    })),
  };
}
