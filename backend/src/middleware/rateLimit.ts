import rateLimit from 'express-rate-limit';

const make = (windowMs: number, max: number, message: string) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: message, code: 'RATE_LIMITED' },
  });

/** Applied to the whole API. */
export const globalLimiter = make(15 * 60 * 1000, 600, 'Too many requests. Please slow down.');
/** Login / register / password reset - slows brute force. */
export const authLimiter = make(15 * 60 * 1000, 30, 'Too many attempts. Please try again in a few minutes.');
/** Public token booking - stops queue flooding by one device. */
export const bookingLimiter = make(15 * 60 * 1000, 12, 'Too many booking attempts. Please try again later.');
/** Public tracking reads (patients' pages also poll as a fallback). */
export const trackingLimiter = make(60 * 1000, 120, 'Too many requests. Please slow down.');
