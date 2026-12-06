import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { generateQrDataUrl } from './qrService.js';

let cachedTransporter = null;

async function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  if (env.smtp.host && env.smtp.user && env.smtp.pass) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.pass,
      },
    });
    return cachedTransporter;
  }

  // Fallback to Ethereal test account in dev if possible, otherwise stream/console
  try {
    const testAccount = await nodemailer.createTestAccount();
    cachedTransporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: testAccount.user,
        pass: testAccount.pass,
      },
    });
    return cachedTransporter;
  } catch {
    cachedTransporter = nodemailer.createTransport({
      jsonTransport: true,
    });
    return cachedTransporter;
  }
}

export async function sendTicketEmail({ to, visitorName, booking, slot, ticket }) {
  try {
    const transporter = await getTransporter();
    const qrDataUrl = await generateQrDataUrl(ticket.qr_payload, { width: 260 });

    const html = `
      <div style="font-family: Georgia, serif; max-width: 560px; margin: 0 auto; background: #FAF7F0; color: #141B2D; padding: 28px; border: 1px solid #E5DEC9; border-radius: 12px;">
        <h1 style="margin: 0 0 8px; color: #141B2D; font-size: 24px;">Aurelia National Museum</h1>
        <p style="margin: 0 0 20px; color: #9A7B3E; font-size: 13px; letter-spacing: 1px; text-transform: uppercase;">Official E-Ticket Confirmation</p>
        <p style="font-family: sans-serif; font-size: 15px;">Dear <strong>${visitorName}</strong>,</p>
        <p style="font-family: sans-serif; font-size: 14px; line-height: 1.5;">
          Your museum entry pass is confirmed. Present this QR code at the entrance gate.
        </p>
        <div style="background: #FFFFFF; padding: 18px; border-radius: 8px; border: 1px solid #E5DEC9; margin: 20px 0; font-family: sans-serif; font-size: 14px;">
          <p style="margin: 4px 0;"><strong>Booking ID:</strong> ${booking.id}</p>
          <p style="margin: 4px 0;"><strong>Date:</strong> ${slot.date}</p>
          <p style="margin: 4px 0;"><strong>Time Slot:</strong> ${slot.start_time} – ${slot.end_time}</p>
          <p style="margin: 4px 0;"><strong>Total Paid:</strong> ₹${booking.total_amount.toFixed(2)}</p>
        </div>
        <div style="text-align: center; margin: 24px 0;">
          <img src="${qrDataUrl}" alt="E-Ticket QR Code" style="width: 220px; height: 220px; border: 1px solid #E5DEC9; border-radius: 8px;" />
        </div>
        <p style="font-family: sans-serif; font-size: 12px; color: #6B7280; text-align: center;">
          This ticket is valid for one-time entry only.
        </p>
      </div>
    `;

    const info = await transporter.sendMail({
      from: env.smtp.from,
      to,
      subject: `Your Museum E-Ticket (${slot.date} ${slot.start_time})`,
      html,
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log(`[Email] Ethereal preview URL: ${previewUrl}`);
    } else if (info.message) {
      console.log(`[Email] Console fallback sent e-ticket to ${to} (booking ${booking.id})`);
    }
    return { sent: true, previewUrl: previewUrl || null };
  } catch (err) {
    console.warn('[Email] Failed to send e-ticket email:', err.message);
    return { sent: false, error: err.message };
  }
}
