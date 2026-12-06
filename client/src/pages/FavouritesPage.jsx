import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function FavouritesPage() {
  const { user } = useAuth();
  const { i18n } = useTranslation();
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadFavs = () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .get('/favourites', { params: { lang: i18n.language } })
      .then((res) => setItems(res.data.favourites || []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadFavs();
  }, [user, i18n.language]);

  const removeFav = async (id) => {
    try {
      await api.delete(`/favourites/${id}`);
      setItems((prev) => prev.filter((item) => item.id !== id));
      showToast('Removed from favourites', 'info');
    } catch {
      showToast('Failed to remove favourite', 'error');
    }
  };

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <Heart className="w-12 h-12 text-brass mx-auto mb-3" />
        <h1 className="font-display text-3xl font-bold mb-2">Saved Exhibits</h1>
        <p className="text-sm text-ink/70 dark:text-slate-300 mb-6">
          Sign in to bookmark your favourite artifacts across galleries.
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
    <div className="max-w-5xl mx-auto px-4 py-8">
      <h1 className="font-display text-3xl font-bold mb-6">Saved Favourites</h1>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 rounded-2xl bg-parchment dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-14 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800">
          <p className="text-ink/70 dark:text-slate-300 mb-4">No favourites saved yet.</p>
          <Link
            to="/exhibits"
            className="inline-flex px-5 py-2.5 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold text-sm"
          >
            Explore Exhibits
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {items.map((ex) => (
            <div
              key={ex.id}
              className="p-4 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 flex gap-4 items-center"
            >
              <Link to={`/e/${ex.tag_id}`} className="w-24 h-24 rounded-xl overflow-hidden shrink-0">
                <img
                  src={ex.image_urls?.[0] || '/exhibits/exh-001.svg'}
                  alt={ex.title}
                  className="w-full h-full object-cover"
                />
              </Link>
              <div className="flex-1 min-w-0">
                <span className="text-xs font-mono text-brass-dark dark:text-brass font-semibold">
                  {ex.tag_id}
                </span>
                <Link to={`/e/${ex.tag_id}`}>
                  <h2 className="font-display text-lg font-bold truncate hover:text-brass">
                    {ex.title}
                  </h2>
                </Link>
                <p className="text-xs text-ink/60 dark:text-slate-400">{ex.gallery}</p>
              </div>
              <button
                onClick={() => removeFav(ex.id)}
                aria-label="Remove favourite"
                className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
