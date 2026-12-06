import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Search, Filter } from 'lucide-react';
import api from '../api/client';

export default function ExhibitsPage() {
  const { t, i18n } = useTranslation();
  const [exhibits, setExhibits] = useState([]);
  const [categories, setCategories] = useState([]);
  const [galleries, setGalleries] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [gallery, setGallery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/exhibits/filters')
      .then((res) => {
        setCategories(res.data.categories || []);
        setGalleries(res.data.galleries || []);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => {
      api
        .get('/exhibits', {
          params: { search, category, gallery, lang: i18n.language },
        })
        .then((res) => setExhibits(res.data.exhibits || []))
        .catch(() => setExhibits([]))
        .finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(timer);
  }, [search, category, gallery, i18n.language]);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="font-display text-3xl sm:text-4xl font-bold mb-2">{t('exhibits.title')}</h1>
        <p className="text-sm text-ink/70 dark:text-slate-300">
          Tap any exhibit to read its story, view gallery plates, or listen to the audio guide.
        </p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-8">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40 dark:text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('exhibits.searchPlaceholder')}
            aria-label={t('exhibits.searchPlaceholder')}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-700 focus:outline-none focus:border-brass text-sm"
          />
        </div>

        <div className="relative">
          <Filter className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink/40 dark:text-slate-400" />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-700 focus:outline-none focus:border-brass text-sm"
          >
            <option value="">{t('exhibits.allCategories')}</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <select
          value={gallery}
          onChange={(e) => setGallery(e.target.value)}
          aria-label="Filter by gallery"
          className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-700 focus:outline-none focus:border-brass text-sm"
        >
          <option value="">{t('exhibits.allGalleries')}</option>
          {galleries.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-80 rounded-2xl bg-parchment/70 dark:bg-slate-800/60 animate-pulse"
            />
          ))}
        </div>
      ) : exhibits.length === 0 ? (
        <div className="text-center py-16 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
          <p className="text-ink/70 dark:text-slate-300">{t('exhibits.empty')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {exhibits.map((exhibit) => (
            <Link
              key={exhibit.id}
              to={`/e/${exhibit.tag_id}`}
              className="group rounded-2xl overflow-hidden bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 hover:border-brass transition-all shadow-sm flex flex-col"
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
                  {exhibit.category} • {exhibit.gallery}
                </div>
                <h2 className="font-display text-xl font-bold mb-2 group-hover:text-brass-dark dark:group-hover:text-brass transition-colors">
                  {exhibit.title}
                </h2>
                <p className="text-sm text-ink/70 dark:text-slate-300 line-clamp-2 flex-1">
                  {exhibit.description}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
