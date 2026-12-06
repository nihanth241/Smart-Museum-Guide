import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Calendar,
  Clock,
  Users,
  CreditCard,
  Smartphone,
  CheckCircle2,
  AlertTriangle,
  Download,
  Minus,
  Plus,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function BookTicketsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [slots, setSlots] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [ticketTypes, setTicketTypes] = useState([]);
  const [counts, setCounts] = useState({});
  const [step, setStep] = useState('SELECT'); // SELECT | PAYMENT | CONFIRMED
  const [pendingBooking, setPendingBooking] = useState(null);
  const [paymentOrder, setPaymentOrder] = useState(null);
  const [payMethod, setPayMethod] = useState('UPI');
  const [simulateOutcome, setSimulateOutcome] = useState('success');
  const [confirmedTicket, setConfirmedTicket] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadSlots = (targetDate) => {
    api
      .get('/slots', { params: { date: targetDate } })
      .then((res) => {
        setSlots(res.data.slots || []);
        setSelectedSlot(null);
      })
      .catch(() => setSlots([]));
  };

  useEffect(() => {
    loadSlots(date);
  }, [date]);

  useEffect(() => {
    api.get('/ticket-types').then((res) => {
      const types = res.data.ticketTypes || [];
      setTicketTypes(types);
      const initial = {};
      types.forEach((tt, idx) => {
        initial[tt.id] = idx === 0 ? 1 : 0;
      });
      setCounts(initial);
    });
  }, []);

  const totalVisitors = Object.values(counts).reduce((a, b) => a + b, 0);
  const totalAmount = ticketTypes.reduce(
    (sum, tt) => sum + (counts[tt.id] || 0) * tt.price,
    0
  );

  const updateCount = (id, delta) => {
    setCounts((prev) => ({
      ...prev,
      [id]: Math.max(0, Math.min(15, (prev[id] || 0) + delta)),
    }));
  };

  const handleProceedToPayment = async () => {
    if (!user) {
      showToast('Please sign in to book tickets', 'info');
      navigate('/profile');
      return;
    }
    if (!selectedSlot) {
      showToast('Please select a time slot', 'error');
      return;
    }
    if (totalVisitors === 0) {
      showToast('Select at least 1 ticket', 'error');
      return;
    }

    setBusy(true);
    try {
      const items = Object.entries(counts)
        .filter(([, q]) => q > 0)
        .map(([ticketTypeId, quantity]) => ({ ticketTypeId, quantity }));

      const bookingRes = await api.post('/bookings', {
        slotId: selectedSlot.id,
        items,
      });
      const booking = bookingRes.data.booking;
      setPendingBooking(booking);

      const orderRes = await api.post('/payments/create-order', { bookingId: booking.id });
      setPaymentOrder(orderRes.data.order);
      setStep('PAYMENT');
    } catch (err) {
      const msg = err.response?.data?.error || 'Could not reserve slot';
      showToast(msg, 'error');
      loadSlots(date);
    } finally {
      setBusy(false);
    }
  };

  const handleCompletePayment = async () => {
    if (!pendingBooking || !paymentOrder) return;
    setBusy(true);
    try {
      const res = await api.post('/payments/verify', {
        bookingId: pendingBooking.id,
        provider: paymentOrder.provider,
        orderId: paymentOrder.orderId,
        paymentId: `pay_${Date.now()}`,
        simulateStatus: simulateOutcome,
      });

      if (res.data.verified) {
        setConfirmedTicket(res.data);
        setStep('CONFIRMED');
        showToast('Payment verified! E-ticket issued.', 'success');
      }
    } catch (err) {
      const msg = err.response?.data?.error || 'Payment failed. Reserved seats released.';
      showToast(msg, 'error');
      // Return to slot selection so visitor can retry
      setStep('SELECT');
      setPendingBooking(null);
      setPaymentOrder(null);
      loadSlots(date);
    } finally {
      setBusy(false);
    }
  };

  if (step === 'CONFIRMED' && confirmedTicket) {
    return (
      <div className="max-w-xl mx-auto px-4 py-10">
        <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#151D30] border border-emerald-500/40 shadow-lg text-center">
          <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="font-display text-3xl font-bold mb-1">Booking Confirmed</h1>
          <p className="text-sm text-ink/70 dark:text-slate-300 mb-6">
            Your e-ticket is ready and a copy has been dispatched via email.
          </p>

          <div className="p-4 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-left text-sm space-y-1.5 mb-6">
            <div className="flex justify-between">
              <span className="text-ink/60 dark:text-slate-400">Booking ID</span>
              <span className="font-mono font-bold">{confirmedTicket.booking.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink/60 dark:text-slate-400">Date & Slot</span>
              <span className="font-semibold">
                {selectedSlot?.date} ({selectedSlot?.start_time}–{selectedSlot?.end_time})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink/60 dark:text-slate-400">Total Paid</span>
              <span className="font-bold text-brass-dark dark:text-brass">
                ₹{confirmedTicket.booking.total_amount.toFixed(2)}
              </span>
            </div>
          </div>

          <img
            src={confirmedTicket.ticket.qrDataUrl}
            alt="E-Ticket QR Code"
            className="w-52 h-52 mx-auto rounded-xl border border-border-warm dark:border-slate-700 mb-6 bg-white p-2"
          />

          <div className="flex flex-wrap justify-center gap-3">
            <a
              href={`/api/tickets/${confirmedTicket.booking.id}/download`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold text-sm"
            >
              <Download className="w-4 h-4" />
              Download QR PNG
            </a>
            <Link
              to="/my-tickets"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-border-warm dark:border-slate-700 font-semibold text-sm"
            >
              View My Tickets
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'PAYMENT' && paymentOrder && pendingBooking) {
    return (
      <div className="max-w-xl mx-auto px-4 py-10">
        <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 shadow-lg">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-border-warm dark:border-slate-800">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-brass">
                {paymentOrder.provider === 'MOCK' ? 'Mock Payment Gateway' : 'Razorpay Checkout'}
              </span>
              <h1 className="font-display text-2xl font-bold">Complete Payment</h1>
            </div>
            <div className="text-right">
              <div className="text-xs text-ink/60 dark:text-slate-400">Amount Due</div>
              <div className="text-2xl font-bold text-brass-dark dark:text-brass">
                ₹{pendingBooking.total_amount.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Payment Method Tabs */}
          <div className="grid grid-cols-2 gap-3 mb-6">
            <button
              type="button"
              onClick={() => setPayMethod('UPI')}
              className={`flex items-center justify-center gap-2 p-3 rounded-xl border font-semibold text-sm ${
                payMethod === 'UPI'
                  ? 'border-brass bg-parchment dark:bg-slate-800'
                  : 'border-border-warm dark:border-slate-700'
              }`}
            >
              <Smartphone className="w-4 h-4 text-brass" />
              UPI / QR
            </button>
            <button
              type="button"
              onClick={() => setPayMethod('CARD')}
              className={`flex items-center justify-center gap-2 p-3 rounded-xl border font-semibold text-sm ${
                payMethod === 'CARD'
                  ? 'border-brass bg-parchment dark:bg-slate-800'
                  : 'border-border-warm dark:border-slate-700'
              }`}
            >
              <CreditCard className="w-4 h-4 text-brass" />
              Credit / Debit Card
            </button>
          </div>

          {payMethod === 'UPI' ? (
            <div className="mb-6">
              <label className="block text-xs font-semibold mb-1.5">UPI ID</label>
              <input
                type="text"
                defaultValue="visitor@okaxis"
                className="w-full px-4 py-2.5 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
              />
            </div>
          ) : (
            <div className="space-y-3 mb-6">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Card Number (Test)</label>
                <input
                  type="text"
                  defaultValue="4111 •••• •••• 1111"
                  className="w-full px-4 py-2.5 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  defaultValue="12/29"
                  aria-label="Expiry"
                  className="px-4 py-2.5 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm font-mono"
                />
                <input
                  type="text"
                  defaultValue="123"
                  aria-label="CVV"
                  className="px-4 py-2.5 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm font-mono"
                />
              </div>
            </div>
          )}

          {/* Simulated Success/Failure Toggle for Demo */}
          {paymentOrder.provider === 'MOCK' && (
            <div className="p-3.5 rounded-xl bg-parchment/80 dark:bg-slate-800/80 border border-border-warm dark:border-slate-700 mb-6">
              <div className="text-xs font-semibold mb-2 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-brass" />
                Demo Gateway Simulation Toggle
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSimulateOutcome('success')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${
                    simulateOutcome === 'success'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-900'
                  }`}
                >
                  Simulate Success
                </button>
                <button
                  type="button"
                  onClick={() => setSimulateOutcome('failure')}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${
                    simulateOutcome === 'failure'
                      ? 'bg-rose-600 text-white'
                      : 'bg-white dark:bg-slate-900'
                  }`}
                >
                  Simulate Failure
                </button>
              </div>
            </div>
          )}

          <button
            onClick={handleCompletePayment}
            disabled={busy}
            className="w-full py-3.5 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold text-sm hover:opacity-90 disabled:opacity-50"
          >
            {busy ? 'Verifying Payment...' : `Pay ₹${pendingBooking.total_amount.toFixed(2)}`}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="font-display text-3xl sm:text-4xl font-bold mb-6">{t('booking.title')}</h1>

      <div className="space-y-6">
        {/* Step 1: Date */}
        <section className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
          <h2 className="font-display text-xl font-bold mb-3 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-brass" />
            {t('booking.selectDate')}
          </h2>
          <input
            type="date"
            value={date}
            min={new Date().toLocaleDateString('en-CA')}
            onChange={(e) => setDate(e.target.value)}
            className="px-4 py-2.5 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm font-medium"
          />
        </section>

        {/* Step 2: Time Slot */}
        <section className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
          <h2 className="font-display text-xl font-bold mb-3 flex items-center gap-2">
            <Clock className="w-5 h-5 text-brass" />
            {t('booking.selectSlot')}
          </h2>
          {slots.length === 0 ? (
            <p className="text-sm text-ink/60 dark:text-slate-400">
              No slots available for this date. Please choose another date.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {slots.map((slot) => {
                const disabled =
                  slot.availability === 'SOLD_OUT' || slot.availability === 'CLOSED';
                const active = selectedSlot?.id === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedSlot(slot)}
                    className={`p-4 rounded-xl border text-left transition-all flex items-center justify-between ${
                      disabled
                        ? 'opacity-50 cursor-not-allowed bg-parchment/40 dark:bg-slate-900/40 border-border-warm dark:border-slate-800'
                        : active
                        ? 'border-brass bg-parchment dark:bg-slate-800 ring-2 ring-brass/40'
                        : 'border-border-warm dark:border-slate-700 hover:border-brass'
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-base">
                        {slot.start_time} – {slot.end_time}
                      </div>
                      <div className="text-xs text-ink/60 dark:text-slate-400">
                        {slot.remaining} {t('booking.available')}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase ${
                        slot.availability === 'SOLD_OUT'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                          : slot.availability === 'CLOSED'
                          ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          : slot.availability === 'FILLING_FAST'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      }`}
                    >
                      {slot.availability === 'SOLD_OUT'
                        ? t('booking.slotFull')
                        : slot.availability === 'CLOSED'
                        ? t('booking.closed')
                        : slot.availability === 'FILLING_FAST'
                        ? t('booking.fillingFast')
                        : 'Open'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Step 3: Ticket Types */}
        <section className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
          <h2 className="font-display text-xl font-bold mb-3 flex items-center gap-2">
            <Users className="w-5 h-5 text-brass" />
            {t('booking.chooseTickets')}
          </h2>
          <div className="divide-y divide-border-warm dark:divide-slate-800">
            {ticketTypes.map((tt) => (
              <div key={tt.id} className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="font-semibold">{tt.name}</div>
                  <div className="text-xs text-ink/60 dark:text-slate-400">{tt.description}</div>
                  <div className="text-sm font-bold text-brass-dark dark:text-brass mt-0.5">
                    ₹{tt.price}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label={`Decrease ${tt.name}`}
                    onClick={() => updateCount(tt.id, -1)}
                    className="w-9 h-9 rounded-lg border border-border-warm dark:border-slate-700 flex items-center justify-center hover:border-brass"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-6 text-center font-bold">{counts[tt.id] || 0}</span>
                  <button
                    type="button"
                    aria-label={`Increase ${tt.name}`}
                    onClick={() => updateCount(tt.id, 1)}
                    className="w-9 h-9 rounded-lg border border-border-warm dark:border-slate-700 flex items-center justify-center hover:border-brass"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Step 4: Review & Pay */}
        <section className="p-5 rounded-2xl bg-ink text-cream flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-brass">
              {totalVisitors} Visitor(s) {selectedSlot ? `• ${selectedSlot.start_time}` : ''}
            </div>
            <div className="font-display text-2xl font-bold">Total: ₹{totalAmount.toFixed(2)}</div>
          </div>
          <button
            type="button"
            disabled={busy || !selectedSlot || totalVisitors === 0}
            onClick={handleProceedToPayment}
            className="px-6 py-3 rounded-xl bg-brass text-ink font-semibold text-sm hover:bg-brass-dark disabled:opacity-40 transition-colors"
          >
            {busy ? 'Reserving Seats...' : t('booking.proceedPay')}
          </button>
        </section>
      </div>
    </div>
  );
}
