import crypto from 'crypto';
import Razorpay from 'razorpay';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';

export function isRazorpayConfigured() {
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
}

function getRazorpayClient() {
  if (!isRazorpayConfigured()) return null;
  return new Razorpay({
    key_id: env.razorpayKeyId,
    key_secret: env.razorpayKeySecret,
  });
}

/**
 * Creates a payment order using Razorpay (if configured) or the built-in Mock Gateway.
 */
export async function createPaymentOrder({ amountInInr, bookingId }) {
  const client = getRazorpayClient();
  if (client) {
    const order = await client.orders.create({
      amount: Math.round(amountInInr * 100), // paise
      currency: 'INR',
      receipt: `rcpt_${bookingId.slice(0, 12)}`,
      notes: { bookingId },
    });
    return {
      provider: 'RAZORPAY',
      orderId: order.id,
      amount: amountInInr,
      currency: 'INR',
      keyId: env.razorpayKeyId,
    };
  }

  return {
    provider: 'MOCK',
    orderId: `mock_order_${uuidv4().replace(/-/g, '').slice(0, 16)}`,
    amount: amountInInr,
    currency: 'INR',
    keyId: 'mock_key_id',
  };
}

/**
 * Verifies a payment signature (Razorpay) or simulated status (Mock).
 */
export function verifyPaymentSignature({
  provider,
  orderId,
  paymentId,
  signature,
  simulateStatus = 'success',
}) {
  if (provider === 'RAZORPAY') {
    if (!env.razorpayKeySecret || !orderId || !paymentId || !signature) {
      return { verified: false, reason: 'Missing Razorpay verification parameters' };
    }
    const expected = crypto
      .createHmac('sha256', env.razorpayKeySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const a = Buffer.from(signature, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    const match = a.length === b.length && crypto.timingSafeEqual(a, b);
    return match
      ? { verified: true, paymentId }
      : { verified: false, reason: 'Invalid Razorpay signature' };
  }

  // MOCK provider
  if (simulateStatus === 'failure') {
    return { verified: false, reason: 'Simulated payment declined by Mock Gateway' };
  }
  return {
    verified: true,
    paymentId: paymentId || `mock_pay_${uuidv4().replace(/-/g, '').slice(0, 14)}`,
  };
}
