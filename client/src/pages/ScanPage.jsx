import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Html5Qrcode } from 'html5-qrcode';
import { QrCode, SmartphoneNfc, Keyboard, Camera, CameraOff, Printer } from 'lucide-react';
import { useToast } from '../context/ToastContext';

const DEMO_TAGS = ['EXH-001', 'EXH-002', 'EXH-003', 'EXH-004', 'EXH-005', 'EXH-006'];

export default function ScanPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [manualTag, setManualTag] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [nfcListening, setNfcListening] = useState(false);
  const scannerRef = useRef(null);
  const nfcSupported = typeof window !== 'undefined' && 'NDEFReader' in window;

  const extractTagAndNavigate = (decodedText, source) => {
    navigator.vibrate?.(120);
    let tag = decodedText.trim();
    // Handle full URLs like http://localhost:5173/e/EXH-001
    const match = tag.match(/\/e\/([A-Za-z0-9_-]+)/i);
    if (match) {
      tag = match[1];
    }
    showToast(`Detected tag ${tag}`, 'success');
    navigate(`/e/${tag.toUpperCase()}?source=${source}`);
  };

  const startCamera = async () => {
    try {
      const scanner = new Html5Qrcode('qr-reader-region');
      scannerRef.current = scanner;
      setCameraActive(true);
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          stopCamera();
          extractTagAndNavigate(decodedText, 'QR');
        },
        () => {}
      );
    } catch {
      setCameraActive(false);
      showToast('Camera unavailable or permission denied. Use Manual Tag ID below.', 'error');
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

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const handleNfcTap = async () => {
    if (!nfcSupported) {
      showToast(t('scan.nfcUnsupported'), 'info');
      return;
    }
    try {
      const ndef = new window.NDEFReader();
      await ndef.scan();
      setNfcListening(true);
      showToast('Hold your phone near the exhibit NFC tag...', 'info');
      ndef.onreading = (event) => {
        for (const record of event.message.records) {
          if (record.recordType === 'url' || record.recordType === 'text') {
            const decoder = new TextDecoder(record.encoding || 'utf-8');
            const val = decoder.decode(record.data);
            setNfcListening(false);
            extractTagAndNavigate(val, 'NFC');
            break;
          }
        }
      };
    } catch {
      setNfcListening(false);
      showToast('Could not start NFC reader. Check Android NFC settings.', 'error');
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualTag.trim()) return;
    extractTagAndNavigate(manualTag, 'MANUAL');
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="text-center mb-8">
        <h1 className="font-display text-3xl sm:text-4xl font-bold mb-2">{t('scan.title')}</h1>
        <p className="text-sm text-ink/70 dark:text-slate-300">{t('scan.subtitle')}</p>
      </div>

      {/* Camera QR Scanner Card */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 shadow-sm mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2 font-semibold">
            <QrCode className="w-5 h-5 text-brass" />
            <span>{t('scan.cameraTab')}</span>
          </div>
          {cameraActive ? (
            <button
              onClick={stopCamera}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
            >
              <CameraOff className="w-4 h-4" />
              Stop Camera
            </button>
          ) : (
            <button
              onClick={startCamera}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink text-xs font-semibold"
            >
              <Camera className="w-4 h-4" />
              Start Camera
            </button>
          )}
        </div>

        <div className="relative rounded-xl overflow-hidden bg-ink/95 min-h-[240px] flex items-center justify-center">
          <div id="qr-reader-region" className="w-full" />
          {!cameraActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-cream/70 p-6 text-center">
              <div className="w-24 h-24 rounded-2xl border-2 border-dashed border-brass/60 flex items-center justify-center mb-3">
                <QrCode className="w-10 h-10 text-brass" />
              </div>
              <p className="text-sm">Tap "Start Camera" to scan an exhibit plaque</p>
            </div>
          )}
        </div>
      </div>

      {/* Web NFC Card */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 shadow-sm mb-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-parchment dark:bg-slate-800 flex items-center justify-center text-brass shrink-0">
              <SmartphoneNfc className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-semibold text-base">NFC Tap-to-Learn</h2>
              <p className="text-xs text-ink/70 dark:text-slate-400">
                {nfcSupported ? 'Web NFC supported on this device' : t('scan.nfcUnsupported')}
              </p>
            </div>
          </div>
          <button
            onClick={handleNfcTap}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
              nfcListening
                ? 'bg-emerald-600 text-white animate-pulse'
                : nfcSupported
                ? 'bg-brass text-ink hover:bg-brass-dark'
                : 'bg-parchment dark:bg-slate-800 text-ink/60 dark:text-slate-400'
            }`}
          >
            {nfcListening ? 'Listening...' : t('scan.nfcBtn')}
          </button>
        </div>
      </div>

      {/* Manual Tag ID Fallback */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 shadow-sm">
        <form onSubmit={handleManualSubmit} className="mb-4">
          <label className="flex items-center gap-2 text-sm font-semibold mb-2">
            <Keyboard className="w-4 h-4 text-brass" />
            {t('scan.manualLabel')}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualTag}
              onChange={(e) => setManualTag(e.target.value)}
              placeholder={t('scan.manualPlaceholder')}
              className="flex-1 px-4 py-2.5 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 focus:outline-none focus:border-brass text-sm uppercase font-mono"
            />
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold text-sm"
            >
              {t('scan.goBtn')}
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-border-warm dark:border-slate-800">
          <span className="text-xs text-ink/60 dark:text-slate-400">Quick demo tags:</span>
          {DEMO_TAGS.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => extractTagAndNavigate(tag, 'MANUAL')}
              className="px-2.5 py-1 rounded-lg bg-parchment dark:bg-slate-800 hover:border-brass border border-transparent text-xs font-mono font-semibold"
            >
              {tag}
            </button>
          ))}
          <Link
            to="/qr-sheet"
            className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-brass-dark dark:text-brass hover:underline"
          >
            <Printer className="w-3.5 h-3.5" />
            Printable QR Sheet
          </Link>
        </div>
      </div>
    </div>
  );
}
