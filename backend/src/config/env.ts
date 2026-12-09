import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';

function required(name: string): string {
  const v = process.env[name];
  if (!v || !v.trim()) {
    throw new Error(`Missing required environment variable: ${name}. See backend/.env.example`);
  }
  return v.trim();
}

const jwtSecret = required('JWT_SECRET');
if (nodeEnv === 'production' && jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production');
}

const frontendUrls = (process.env.FRONTEND_URL || (nodeEnv === 'production' ? '' : 'http://localhost:3000'))
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (frontendUrls.length === 0) {
  throw new Error('FRONTEND_URL is required in production (e.g. https://your-app.vercel.app)');
}

export const env = {
  nodeEnv,
  isProd: nodeEnv === 'production',
  port: Number(process.env.PORT) || 5000,
  mongoUri: required('MONGODB_URI'),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  frontendUrls,
  /** Used to build public booking / tracking links and QR codes. */
  primaryFrontendUrl: frontendUrls[0],
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'SmartQ <no-reply@smartq.local>',
  },
  /** Web Push (phone notifications). Optional: without keys only the in-page bell works. */
  vapid: {
    publicKey: (process.env.VAPID_PUBLIC_KEY || '').trim(),
    privateKey: (process.env.VAPID_PRIVATE_KEY || '').trim(),
    subject: (process.env.VAPID_SUBJECT || 'mailto:admin@example.com').trim(),
  },
};

export const pushEnabled = !!(env.vapid.publicKey && env.vapid.privateKey);
