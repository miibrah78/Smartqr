import crypto from 'crypto';

export const newDoctorId = (): string => 'DR-' + crypto.randomBytes(4).toString('hex').toUpperCase();

/** 192 bits of randomness -> 32 url-safe chars. Not guessable. */
export const newTrackingToken = (): string => crypto.randomBytes(24).toString('base64url');

export const isTrackingTokenShape = (t: string): boolean => /^[A-Za-z0-9_-]{20,64}$/.test(t);

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'doctor';
}

export function newBookingSlug(doctorName: string): string {
  return `${slugify(doctorName)}-${crypto.randomBytes(3).toString('hex')}`;
}

export const sha256 = (s: string): string => crypto.createHash('sha256').update(s).digest('hex');
