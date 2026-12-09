import { z } from 'zod';
import { isValidMobile, normalizeMobile } from './utils/mobile';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const mobile = z
  .string({ required_error: 'Mobile number is required' })
  .trim()
  .transform(normalizeMobile)
  .refine(isValidMobile, 'Enter a valid mobile number (10-15 digits)');

const password = z
  .string({ required_error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .max(100, 'Password is too long')
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Password must contain letters and numbers');

const time = z.string().regex(TIME_RE, 'Time must be in HH:mm format');

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter the doctor name').max(100),
    email: z.string().trim().toLowerCase().email('Enter a valid email address').max(160),
    mobile,
    password,
    confirmPassword: z.string(),
    clinicName: z.string().trim().min(2, 'Enter the clinic name').max(120),
    clinicAddress: z.string().trim().min(5, 'Enter the clinic address').max(300),
    specialization: z.string().trim().min(2, 'Enter the specialization').max(100),
    consultationStartTime: time,
    consultationEndTime: time,
  })
  .refine((v) => v.password === v.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] })
  .refine((v) => v.consultationStartTime !== v.consultationEndTime, {
    message: 'Start and end time cannot be the same',
    path: ['consultationEndTime'],
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required').max(100),
});

export const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email() });

export const resetSchema = z.object({
  token: z.string().min(20).max(200),
  password,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(100),
  newPassword: password,
});

export const profileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100),
    mobile,
    specialization: z.string().trim().min(2).max(100),
    clinicName: z.string().trim().min(2).max(120),
    clinicAddress: z.string().trim().min(5).max(300),
    consultationStartTime: time,
    consultationEndTime: time,
  })
  .refine((v) => v.consultationStartTime !== v.consultationEndTime, {
    message: 'Start and end time cannot be the same',
    path: ['consultationEndTime'],
  });

export const bookingSchema = z.object({
  patientName: z.string().trim().min(2, 'Enter the patient name').max(100),
  mobile,
  age: z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((v) => (v === undefined || v === null || v === '' ? undefined : Number(v)))
    .refine((v) => v === undefined || (Number.isInteger(v) && v >= 0 && v <= 130), 'Age must be between 0 and 130'),
});

const pushEndpoint = z
  .string()
  .url('Invalid push endpoint')
  .max(600)
  .refine((u) => u.startsWith('https://'), 'Push endpoint must be https');

export const pushSubscribeSchema = z.object({
  subscription: z.object({
    endpoint: pushEndpoint,
    keys: z.object({
      p256dh: z.string().min(10).max(200),
      auth: z.string().min(10).max(100),
    }),
  }),
});

export const pushRemoveSchema = z.object({ endpoint: pushEndpoint });

export const settingsSchema = z
  .object({
    homeBookingEnabled: z.boolean().optional(),
    maxDailyTokens: z.number().int().min(1, 'Minimum is 1').max(1000, 'Maximum is 1000').optional(),
  })
  .refine((v) => v.homeBookingEnabled !== undefined || v.maxDailyTokens !== undefined, 'Nothing to update');

export const reportQuerySchema = z.object({
  range: z.enum(['today', 'yesterday', 'last7', 'last30', 'month', 'custom']).default('today'),
  from: z.string().optional(),
  to: z.string().optional(),
});
