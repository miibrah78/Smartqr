import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { requireDoctor } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimit';
import { Doctor } from '../models';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { newBookingSlug } from '../utils/ids';
import { buildQr } from '../utils/qr';
import { changePasswordSchema, profileSchema } from '../validators';
import { audit } from '../services/queue.service';
import { serializeProfile } from './profile.serializer';

const router = Router();
router.use(requireDoctor);

router.get('/profile', (req, res) => {
  res.json(serializeProfile(req.doctor!, req.clinic!));
});

router.put(
  '/profile',
  asyncHandler(async (req, res) => {
    const data = profileSchema.parse(req.body);
    const doctor = req.doctor!;
    const clinic = req.clinic!;

    doctor.fullName = data.fullName;
    doctor.mobile = data.mobile;
    doctor.specialization = data.specialization;
    clinic.clinicName = data.clinicName;
    clinic.clinicAddress = data.clinicAddress;
    clinic.consultationStartTime = data.consultationStartTime;
    clinic.consultationEndTime = data.consultationEndTime;
    await Promise.all([doctor.save(), clinic.save()]);
    res.json(serializeProfile(doctor, clinic));
  })
);

router.post(
  '/change-password',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const doctor = await Doctor.findById(req.doctor!._id).select('+passwordHash');
    if (!doctor || !(await bcrypt.compare(currentPassword, doctor.passwordHash))) {
      throw new ApiError(400, 'Current password is incorrect.');
    }
    doctor.passwordHash = await bcrypt.hash(newPassword, 12);
    await doctor.save();
    await audit(doctor._id, 'password_changed');
    res.json({ ok: true });
  })
);

/* ------------------------------ QR management ------------------------------ */

router.get(
  '/qr',
  asyncHandler(async (req, res) => {
    const clinic = req.clinic!;
    const qr = await buildQr(clinic.bookingSlug);
    if (clinic.qrCode !== qr.png) {
      clinic.qrCode = qr.png; // keep the stored copy in sync if FRONTEND_URL ever changes
      await clinic.save();
    }
    res.json({ bookingUrl: qr.url, png: qr.png, svg: qr.svg, enabled: clinic.qrEnabled });
  })
);

// New slug => the old printed QR stops working. Only done on explicit request.
router.post(
  '/qr/regenerate',
  asyncHandler(async (req, res) => {
    const clinic = req.clinic!;
    clinic.bookingSlug = newBookingSlug(req.doctor!.fullName);
    const qr = await buildQr(clinic.bookingSlug);
    clinic.qrCode = qr.png;
    clinic.qrEnabled = true;
    await clinic.save();
    await audit(req.doctor!._id, 'qr_regenerated');
    res.json({ bookingUrl: qr.url, png: qr.png, svg: qr.svg, enabled: true });
  })
);

router.post(
  '/qr/enabled',
  asyncHandler(async (req, res) => {
    const enabled = req.body?.enabled;
    if (typeof enabled !== 'boolean') throw new ApiError(400, '"enabled" must be true or false');
    req.clinic!.qrEnabled = enabled;
    await req.clinic!.save();
    await audit(req.doctor!._id, enabled ? 'qr_enabled' : 'qr_disabled');
    res.json({ enabled });
  })
);

export default router;
