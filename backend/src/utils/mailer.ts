import nodemailer from 'nodemailer';
import { env } from '../config/env';

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter | null {
  if (!env.smtp.host) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    });
  }
  return transporter;
}

export async function sendPasswordResetEmail(to: string, link: string): Promise<void> {
  const t = getTransporter();
  if (!t) {
    if (env.isProd) {
      console.warn('[mail] SMTP is not configured - password reset email NOT sent. Set SMTP_* variables.');
    } else {
      console.log(`[mail] (dev) password reset link for ${to}: ${link}`);
    }
    return;
  }
  await t.sendMail({
    from: env.smtp.from,
    to,
    subject: 'Reset your SmartQ password',
    text: `We received a request to reset your SmartQ password.\n\nOpen this link within 30 minutes:\n${link}\n\nIf you did not ask for this, you can ignore this email.`,
    html: `<p>We received a request to reset your SmartQ password.</p><p><a href="${link}">Reset password</a> (valid for 30 minutes)</p><p>If you did not ask for this, you can ignore this email.</p>`,
  });
}
