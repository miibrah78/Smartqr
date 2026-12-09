import QRCode from 'qrcode';
import { env } from '../config/env';

/** The QR only contains the public booking URL - never any personal data. */
export const bookingUrlFor = (slug: string): string => `${env.primaryFrontendUrl}/doctor/${slug}`;
export const trackingUrlFor = (token: string): string => `${env.primaryFrontendUrl}/track/${token}`;

export async function buildQr(slug: string): Promise<{ url: string; png: string; svg: string }> {
  const url = bookingUrlFor(slug);
  const opts = { margin: 2, errorCorrectionLevel: 'M' as const };
  const [png, svg] = await Promise.all([
    QRCode.toDataURL(url, { ...opts, width: 768 }),
    QRCode.toString(url, { ...opts, type: 'svg' }),
  ]);
  return { url, png, svg };
}
