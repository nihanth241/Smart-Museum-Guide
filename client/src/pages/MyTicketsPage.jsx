import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ticket, Download, XCircle, CheckCircle2, Clock } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function MyTicketsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadBookings = () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .get('/bookings/mine')
      .then((res) => setBookings(res.data.bookings || []))
      .catch(() => setBookings([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadBookings();
  }, [user]);

  const handleCancel = async (id) => {
    try {
      await api.post(`/bookings/${id}/cancel`);
      showToast('Booking cancelled and seats released.', 'info');
      loadBookings();
    } catch (err) {
      showToast(err.response?.data?.error || 'Could not cancel booking', 'error');
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <Ticket className="w-12 h-12 text-brass mx-auto mb-3" />
        <h1 className="font-display text-3xl font-bold mb-2">My E-Tickets</h1>
        <p className="text-sm text-ink/70 dark:text-slate-300 mb-6">
          Sign in to view your upcoming museum passes and QR codes.
        </p>
        <Link
          to="/profile"
          className="inline-flex px-6 py-2.5 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold text-sm"
        >
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-display text-3xl font-bold">My E-Tickets</h1>
        <Link
          to="/book"
          className="px-4 py-2 rounded-xl bg-brass text-ink font-semibold text-sm"
        >
          + Book New
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-parchment dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="text-center py-14 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
          <p className="text-ink/70 dark:text-slate-300 mb-4">You have no bookings yet.</p>
          <Link
            to="/book"
            className="inline-flex px-5 py-2.5 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold text-sm"
          >
            Book Your Visit
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => (
            <div
              key={b.id}
              className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 flex flex-col sm:flex-row gap-5 items-center justify-between shadow-sm"
            >
              <div className="flex-1 w-full">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-parchment dark:bg-slate-800">
                    {b.id}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      b.status === 'CONFIRMED'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : b.status === 'CANCELLED' || b.status === 'EXPIRED'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {b.status}
                  </span>
                  {b.used_at && (
                    <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Used at gate
                    </span>
                  )}
                </div>

                <div className="font-display text-xl font-bold">
                  {b.slot_date} • {b.start_time} – {b.end_time}
                </div>
                <div className="text-sm text-ink/70 dark:text-slate-300 mt-1">
                  {b.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')} • Total ₹
                  {b.total_amount.toFixed(2)}
                </div>

                {b.status === 'CONFIRMED' && !b.used_at && (
                  <div className="flex flex-wrap gap-2 mt-4">
                    <a
                      href={`/api/tickets/${b.id}/download`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-ink text-cream dark:bg-brass dark:text-ink text-xs font-semibold"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download QR
                    </a>
                    <button
                      onClick={() => handleCancel(b.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Cancel Ticket
                    </button>
                  </div>
                )}
              </div>

              {b.qrDataUrl && b.status === 'CONFIRMED' && (
                <div className="shrink-0 text-center">
                  <img
                    src={b.qrDataUrl}
                    alt={`QR for ${b.id}`}
                    className="w-32 h-32 rounded-xl border border-border-warm dark:border-slate-700 bg-white p-1.5"
                  />
                  <span className="text-[11px] text-ink/60 dark:text-slate-400 inline-flex items-center gap-1 mt-1">
                    <Clock className="w-3 h-3" />
                    Single-use entry
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
