import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  QrCode,
  Ticket,
  BookOpen,
  ScanLine,
  ArrowRight,
  Sparkles,
  Printer,
} from 'lucide-react';
import api from '../api/client';

export default function HomePage() {
  const { t, i18n } = useTranslation();
  const [featured, setFeatured] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get('/exhibits', { params: { lang: i18n.language } })
      .then((res) => setFeatured(res.data.exhibits.slice(0, 6)))
      .catch(() => setFeatured([]))
      .finally(() => setLoading(false));
  }, [i18n.language]);

  const steps = [
    { num: '01', title: t('flow.step1Title'), desc: t('flow.step1Desc'), icon: Ticket },
    { num: '02', title: t('flow.step2Title'), desc: t('flow.step2Desc'), icon: ScanLine },
    { num: '03', title: t('flow.step3Title'), desc: t('flow.step3Desc'), icon: QrCode },
    { num: '04', title: t('flow.step4Title'), desc: t('flow.step4Desc'), icon: BookOpen },
  ];

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-ink text-cream border-b border-brass/30">
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, #B68D40 0%, transparent 45%), radial-gradient(circle at 80% 80%, #B68D40 0%, transparent 40%)',
          }}
        />
        <div className="relative max-w-7xl mx-auto px-4 py-14 sm:py-20">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brass/20 border border-brass/40 text-brass text-xs font-semibold uppercase tracking-wider mb-5">
              <Sparkles className="w-3.5 h-3.5" />
              {t('hero.badge')}
            </span>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold leading-tight mb-5">
              {t('hero.title')}
            </h1>
            <p className="text-cream/80 text-base sm:text-lg leading-relaxed mb-8">
              {t('hero.subtitle')}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/scan"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-brass hover:bg-brass-dark text-ink font-semibold text-sm sm:text-base transition-colors shadow-lg"
              >
                <QrCode className="w-5 h-5" />
                {t('hero.scanCta')}
              </Link>
              <Link
                to="/book"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-cream/30 text-cream font-semibold text-sm sm:text-base transition-colors"
              >
                <Ticket className="w-5 h-5" />
                {t('hero.bookCta')}
              </Link>
              <Link
                to="/qr-sheet"
                className="inline-flex items-center gap-2 px-4 py-3.5 rounded-xl border border-brass/40 text-brass hover:bg-brass/10 font-medium text-sm transition-colors"
              >
                <Printer className="w-4 h-4" />
                Demo QR Sheet
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Step Visit Flow */}
      <section className="max-w-7xl mx-auto px-4 py-12">
        <div className="flex items-end justify-between mb-6">
          <h2 className="font-display text-2xl sm:text-3xl font-bold">{t('flow.heading')}</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.num}
                className="p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 shadow-sm"
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold tracking-widest text-brass">{s.num}</span>
                  <div className="w-9 h-9 rounded-lg bg-parchment dark:bg-slate-800 flex items-center justify-center text-brass-dark dark:text-brass">
                    <Icon className="w-5 h-5" />
                  </div>
                </div>
                <h3 className="font-display text-xl font-bold mb-1">{s.title}</h3>
                <p className="text-sm text-ink/70 dark:text-slate-300 leading-relaxed">{s.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Featured Exhibits */}
      <section className="max-w-7xl mx-auto px-4 pb-12">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display text-2xl sm:text-3xl font-bold">{t('featured.heading')}</h2>
          <Link
            to="/exhibits"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-brass-dark dark:text-brass hover:underline"
          >
            {t('featured.viewAll')}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-80 rounded-2xl bg-parchment/70 dark:bg-slate-800/60 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {featured.map((exhibit) => (
              <Link
                key={exhibit.id}
                to={`/e/${exhibit.tag_id}`}
                className="group rounded-2xl overflow-hidden bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 hover:border-brass transition-all shadow-sm hover:shadow-md flex flex-col"
              >
                <div className="aspect-[16/11] bg-ink overflow-hidden relative">
                  <img
                    src={exhibit.image_urls?.[0] || '/exhibits/exh-001.svg'}
                    alt={exhibit.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-ink/85 text-brass text-xs font-mono font-semibold border border-brass/40">
                    {exhibit.tag_id}
                  </span>
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <div className="text-xs font-semibold uppercase tracking-wider text-brass-dark dark:text-brass mb-1">
                    {exhibit.category} • {exhibit.year}
                  </div>
                  <h3 className="font-display text-xl font-bold mb-2 group-hover:text-brass-dark dark:group-hover:text-brass transition-colors">
                    {exhibit.title}
                  </h3>
                  <p className="text-sm text-ink/70 dark:text-slate-300 line-clamp-2 flex-1">
                    {exhibit.description}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
