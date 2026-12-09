import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { env } from '../config/env';
import { requireDoctor, signToken } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimit';
import { Clinic, Doctor } from '../models';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { newBookingSlug, newDoctorId, sha256 } from '../utils/ids';
import { sendPasswordResetEmail } from '../utils/mailer';
import { buildQr } from '../utils/qr';
import { forgotSchema, loginSchema, registerSchema, resetSchema } from '../validators';
import { serializeProfile } from './profile.serializer';

const router = Router();
const BCRYPT_ROUNDS = 12;
// Used so a login attempt for an unknown e-mail takes as long as one for a real account.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

router.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const data = registerSchema.parse(req.body);

    if (await Doctor.exists({ email: data.email })) {
      throw new ApiError(409, 'An account with this email already exists.', 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    const doctor = await Doctor.create({
      doctorId: newDoctorId(),
      fullName: data.fullName,
      email: data.email,
      mobile: data.mobile,
      passwordHash,
      specialization: data.specialization,
    });

    try {
      // Permanent, unique booking slug. A rare slug collision is retried with a new random suffix.
      let clinic = null;
      for (let attempt = 0; attempt < 5 && !clinic; attempt++) {
        try {
          clinic = await Clinic.create({
            doctorId: doctor._id,
            clinicName: data.clinicName,
            clinicAddress: data.clinicAddress,
            bookingSlug: newBookingSlug(data.fullName),
            consultationStartTime: data.consultationStartTime,
            consultationEndTime: data.consultationEndTime,
          });
        } catch (err) {
          if ((err as { code?: number })?.code !== 11000 || attempt === 4) throw err;
        }
      }
      if (!clinic) throw new Error('Could not create clinic');

      const qr = await buildQr(clinic.bookingSlug);
      clinic.qrCode = qr.png;
      await clinic.save();
      doctor.clinicId = clinic._id;
      await doctor.save();

      res.status(201).json({ token: signToken(String(doctor._id)), ...serializeProfile(doctor, clinic) });
    } catch (err) {
      // No multi-document transaction (works on any MongoDB tier), so undo manually.
      await Clinic.deleteMany({ doctorId: doctor._id });
      await Doctor.deleteOne({ _id: doctor._id });
      throw err;
    }
  })
);

router.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const doctor = await Doctor.findOne({ email }).select('+passwordHash');
    const ok = await bcrypt.compare(password, doctor?.passwordHash ?? DUMMY_HASH);
    if (!doctor || !ok) throw new ApiError(401, 'Incorrect email or password.', 'BAD_CREDENTIALS');

    const clinic = await Clinic.findOne({ doctorId: doctor._id });
    if (!clinic) throw new ApiError(409, 'Clinic profile missing for this account.');
    res.json({ token: signToken(String(doctor._id)), ...serializeProfile(doctor, clinic) });
  })
);

router.get(
  '/me',
  requireDoctor,
  asyncHandler(async (req, res) => {
    res.json(serializeProfile(req.doctor!, req.clinic!));
  })
);

// JWTs are stateless: "logout" = the browser forgets the token (and closes its socket).
router.post('/logout', requireDoctor, (_req, res) => {
  res.json({ ok: true });
});

router.post(
  '/forgot-password',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email } = forgotSchema.parse(req.body);
    const doctor = await Doctor.findOne({ email });
    if (doctor) {
      const raw = crypto.randomBytes(32).toString('hex');
      doctor.passwordResetTokenHash = sha256(raw);
      doctor.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
      await doctor.save();
      try {
        await sendPasswordResetEmail(doctor.email, `${env.primaryFrontendUrl}/reset-password?token=${raw}`);
      } catch (err) {
        console.error('[mail] failed to send reset email', err);
      }
    }
    // Same answer whether or not the account exists (no account enumeration).
    res.json({ ok: true, message: 'If that email is registered, a reset link has been sent.' });
  })
);

router.post(
  '/reset-password',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { token, password } = resetSchema.parse(req.body);
    const doctor = await Doctor.findOne({
      passwordResetTokenHash: sha256(token),
      passwordResetExpires: { $gt: new Date() },
    }).select('+passwordHash +passwordResetTokenHash +passwordResetExpires');
    if (!doctor) throw new ApiError(400, 'This reset link is invalid or has expired.', 'BAD_RESET');

    doctor.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    doctor.passwordResetTokenHash = undefined;
    doctor.passwordResetExpires = undefined;
    await doctor.save();
    res.json({ ok: true });
  })
);

export default router;
