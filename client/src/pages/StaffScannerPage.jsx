import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  XCircle,
  Keyboard,
  History,
  ShieldAlert,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function StaffScannerPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [cameraActive, setCameraActive] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [result, setResult] = useState(null);
  const [recentScans, setRecentScans] = useState([]);
  const [busy, setBusy] = useState(false);
  const scannerRef = useRef(null);

  const loadRecent = () => {
    api
      .get('/tickets/recent-scans')
      .then((res) => setRecentScans(res.data.scans || []))
      .catch(() => {});
  };

  useEffect(() => {
    if (user && (user.role === 'STAFF' || user.role === 'ADMIN')) {
      loadRecent();
    }
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, [user]);

  const validateCode = async (code) => {
    if (!code.trim() || busy) return;
    setBusy(true);
    try {
      const res = await api.post('/tickets/validate', { code: code.trim() });
      setResult(res.data);
      navigator.vibrate?.(res.data.valid ? [100, 50, 100] : [250]);
      if (res.data.valid) {
        loadRecent();
      }
    } catch (err) {
      setResult({
        valid: false,
        code: 'ERROR',
        message: err.response?.data?.error || 'Validation request failed',
      });
    } finally {
      setBusy(false);
    }
  };

  const startCamera = async () => {
    try {
      const scanner = new Html5Qrcode('gate-qr-reader');
      scannerRef.current = scanner;
      setCameraActive(true);
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 250, height: 250 } },
        (decoded) => {
          stopCamera();
          validateCode(decoded);
        },
        () => {}
      );
    } catch {
      setCameraActive(false);
      showToast('Camera unavailable. Use manual booking ID entry.', 'error');
    }
  };

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  if (!user || (user.role !== 'STAFF' && user.role !== 'ADMIN')) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <ShieldAlert className="w-12 h-12 text-brass mx-auto mb-3" />
        <h1 className="font-display text-3xl font-bold mb-2">Gate Staff Access Only</h1>
        <p className="text-sm text-ink/70 dark:text-slate-300 mb-6">
          Sign in with a Gate Staff or Admin account to validate visitor e-tickets.
        </p>
        <Link
          to="/profile"
          className="inline-flex px-6 py-2.5 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold text-sm"
        >
          Go to Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 sm:py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-brass">
            Entrance Control
          </span>
          <h1 className="font-display text-3xl font-bold">Gate Ticket Scanner</h1>
        </div>
        {cameraActive ? (
          <button
            onClick={stopCamera}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
          >
            <CameraOff className="w-4 h-4" />
            Stop Camera
          </button>
        ) : (
          <button
            onClick={startCamera}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink text-xs font-semibold"
          >
            <Camera className="w-4 h-4" />
            Scan E-Ticket
          </button>
        )}
      </div>

      {/* Validation Result Banner */}
      {result && (
        <div
          role="status"
          className={`p-6 rounded-2xl mb-6 border-2 shadow-lg transition-all ${
            result.valid
              ? 'bg-emerald-600 text-white border-emerald-400'
              : 'bg-rose-600 text-white border-rose-400'
          }`}
        >
          <div className="flex items-start gap-4">
            {result.valid ? (
              <CheckCircle2 className="w-10 h-10 shrink-0" />
            ) : (
              <XCircle className="w-10 h-10 shrink-0" />
            )}
            <div className="flex-1">
              <div className="text-xs font-bold uppercase tracking-widest opacity-90">
                {result.valid ? 'ENTRY GRANTED' : `REJECTED • ${result.code}`}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold mt-0.5">
                {result.message}
              </h2>
              {result.visitorName && (
                <p className="text-sm opacity-95 mt-1">
                  Visitor: <strong>{result.visitorName}</strong> • Booking:{' '}
                  <span className="font-mono">{result.bookingId}</span>
                </p>
              )}
              {result.slotTime && (
                <p className="text-xs opacity-90 mt-0.5">
                  Slot: {result.slotDate} ({result.slotTime})
                </p>
              )}
            </div>
            <button
              onClick={() => setResult(null)}
              className="text-xs underline opacity-80 hover:opacity-100"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Camera Viewfinder */}
      <div className="rounded-2xl overflow-hidden bg-ink mb-6 min-h-[240px] relative flex items-center justify-center">
        <div id="gate-qr-reader" className="w-full" />
        {!cameraActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-cream/70 p-6 text-center">
            <Camera className="w-10 h-10 text-brass mb-2" />
            <p className="text-sm">Camera idle. Tap "Scan E-Ticket" or enter Booking ID below.</p>
          </div>
        )}
      </div>

      {/* Manual Booking ID Fallback */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          validateCode(manualCode);
        }}
        className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 mb-6"
      >
        <label className="flex items-center gap-2 text-sm font-semibold mb-2">
          <Keyboard className="w-4 h-4 text-brass" />
          Manual Booking / Ticket ID Fallback
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Paste QR payload or enter SMG-XXXXXXXX"
            className="flex-1 px-4 py-2.5 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm font-mono"
          />
          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold text-sm disabled:opacity-50"
          >
            Validate
          </button>
        </div>
      </form>

      {/* Recent Validated Scans */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
        <h2 className="font-display text-xl font-bold mb-3 flex items-center gap-2">
          <History className="w-5 h-5 text-brass" />
          Recent Gate Entries
        </h2>
        {recentScans.length === 0 ? (
          <p className="text-sm text-ink/60 dark:text-slate-400">No entries recorded yet.</p>
        ) : (
          <div className="divide-y divide-border-warm dark:divide-slate-800">
            {recentScans.map((s) => (
              <div key={s.ticket_id} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <span className="font-semibold">{s.visitor_name}</span>{' '}
                  <span className="font-mono text-xs text-brass-dark dark:text-brass">
                    ({s.booking_id})
                  </span>
                  <div className="text-xs text-ink/60 dark:text-slate-400">
                    {s.total_visitors} visitor(s) • {s.slot_date} {s.start_time}
                  </div>
                </div>
                <span className="text-xs text-ink/60 dark:text-slate-400 font-mono">
                  {new Date(s.used_at).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
