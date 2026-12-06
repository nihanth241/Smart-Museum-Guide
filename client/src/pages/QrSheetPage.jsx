import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Printer } from 'lucide-react';
import api from '../api/client';

export default function QrSheetPage() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    api.get('/exhibits').then(async (res) => {
      const origin = window.location.origin;
      const withQr = await Promise.all(
        (res.data.exhibits || []).map(async (ex) => {
          const url = `${origin}/e/${ex.tag_id}?source=QR`;
          const qr = await QRCode.toDataURL(url, { width: 220, margin: 1 });
          return { ...ex, url, qr };
        })
      );
      setItems(withQr);
    });
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="no-print flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-3xl font-bold">Printable Exhibit QR Labels</h1>
          <p className="text-sm text-ink/70 dark:text-slate-300">
            Scan any plaque below with the Visitor Scanner or your phone camera.
          </p>
        </div>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold text-sm"
        >
          <Printer className="w-4 h-4" />
          Print Label Sheet
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {items.map((ex) => (
          <div
            key={ex.id}
            className="p-4 rounded-xl bg-white text-ink border border-border-warm flex flex-col items-center text-center shadow-sm break-inside-avoid"
          >
            <span className="text-[11px] font-bold uppercase tracking-widest text-brass-dark mb-1">
              {ex.gallery}
            </span>
            <img src={ex.qr} alt={`QR for ${ex.tag_id}`} className="w-36 h-36 my-2" />
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-parchment mb-1">
              {ex.tag_id}
            </span>
            <h2 className="font-display text-sm font-bold leading-snug line-clamp-2">{ex.title}</h2>
          </div>
        ))}
      </div>
    </div>
  );
}
