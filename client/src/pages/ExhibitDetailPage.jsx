import { useEffect, useState } from 'react';
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  Heart,
  Volume2,
  Square,
  MapPin,
  Calendar,
  Tag,
  Sparkles,
} from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const SPEECH_LOCALE = {
  en: 'en-IN',
  hi: 'hi-IN',
  ta: 'ta-IN',
  te: 'te-IN',
};

export default function ExhibitDetailPage() {
  const { tagId } = useParams();
  const [searchParams] = useSearchParams();
  const source = searchParams.get('source') || 'MANUAL';
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [exhibit, setExhibit] = useState(null);
  const [activeImage, setActiveImage] = useState(0);
  const [isFav, setIsFav] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    api
      .get(`/exhibits/tag/${tagId}`, {
        params: { lang: i18n.language, source },
      })
      .then((res) => {
        setExhibit(res.data.exhibit);
        setActiveImage(0);
      })
      .catch((err) => {
        setError(err.response?.data?.error || 'Exhibit not found');
      })
      .finally(() => setLoading(false));

    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [tagId, i18n.language, source]);

  useEffect(() => {
    if (user && exhibit) {
      api
        .get('/favourites')
        .then((res) => {
          setIsFav(res.data.favourites.some((f) => f.id === exhibit.id));
        })
        .catch(() => {});
    }
  }, [user, exhibit]);

  const toggleFavourite = async () => {
    if (!user) {
      showToast('Please sign in to save favourites', 'info');
      navigate('/profile');
      return;
    }
    try {
      if (isFav) {
        await api.delete(`/favourites/${exhibit.id}`);
        setIsFav(false);
        showToast('Removed from favourites', 'info');
      } else {
        await api.post(`/favourites/${exhibit.id}`);
        setIsFav(true);
        showToast('Saved to favourites', 'success');
      }
    } catch {
      showToast('Could not update favourites', 'error');
    }
  };

  const toggleSpeech = () => {
    if (!('speechSynthesis' in window)) {
      showToast('Speech synthesis is not supported in this browser', 'error');
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(`${exhibit.title}. ${exhibit.description}`);
    utterance.lang = SPEECH_LOCALE[i18n.language] || 'en-IN';
    utterance.rate = 0.96;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        <div className="h-72 rounded-2xl bg-parchment dark:bg-slate-800 animate-pulse mb-6" />
        <div className="h-8 w-2/3 bg-parchment dark:bg-slate-800 animate-pulse rounded mb-4" />
        <div className="h-32 bg-parchment dark:bg-slate-800 animate-pulse rounded" />
      </div>
    );
  }

  if (error || !exhibit) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-bold mb-3">Artifact Not Found</h1>
        <p className="text-ink/70 dark:text-slate-300 mb-6">{error}</p>
        <Link
          to="/exhibits"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold"
        >
          Browse Collection
        </Link>
      </div>
    );
  }

  const images = exhibit.image_urls?.length ? exhibit.image_urls : ['/exhibits/exh-001.svg'];

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 sm:py-10">
      <div className="flex items-center justify-between mb-6">
        <Link
          to="/exhibits"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink/70 dark:text-slate-300 hover:text-brass"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Collection
        </Link>

        <button
          onClick={toggleFavourite}
          aria-pressed={isFav}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-semibold transition-colors ${
            isFav
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-600 dark:text-rose-300'
              : 'bg-white dark:bg-[#151D30] border-border-warm dark:border-slate-700 hover:border-brass'
          }`}
        >
          <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
          {isFav ? t('exhibits.savedFav') : t('exhibits.saveFav')}
        </button>
      </div>

      {/* Image Gallery */}
      <div className="rounded-2xl overflow-hidden bg-ink border border-border-warm dark:border-slate-800 mb-6 shadow-md">
        <div className="aspect-[16/10] w-full overflow-hidden">
          <img
            src={images[activeImage]}
            alt={exhibit.title}
            className="w-full h-full object-cover"
          />
        </div>
        {images.length > 1 && (
          <div className="flex gap-2 p-3 bg-ink/90 overflow-x-auto">
            {images.map((img, idx) => (
              <button
                key={img + idx}
                onClick={() => setActiveImage(idx)}
                className={`w-20 h-14 rounded-lg overflow-hidden border-2 shrink-0 ${
                  activeImage === idx ? 'border-brass' : 'border-transparent opacity-60'
                }`}
              >
                <img src={img} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Metadata Badges */}
      <div className="flex flex-wrap gap-2 mb-4">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-ink text-brass text-xs font-mono font-semibold">
          <Tag className="w-3.5 h-3.5" />
          {exhibit.tag_id}
        </span>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-parchment dark:bg-slate-800 text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5 text-brass" />
          {exhibit.category}
        </span>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-parchment dark:bg-slate-800 text-xs font-semibold">
          <Calendar className="w-3.5 h-3.5 text-brass" />
          {exhibit.year}
        </span>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-parchment dark:bg-slate-800 text-xs font-semibold">
          <MapPin className="w-3.5 h-3.5 text-brass" />
          {exhibit.origin} • {exhibit.gallery}
        </span>
      </div>

      <h1 className="font-display text-3xl sm:text-4xl font-bold mb-4 leading-tight">
        {exhibit.title}
      </h1>

      {/* Audio Guide Player */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold">{t('exhibits.audioGuide')}</h2>
          <p className="text-xs text-ink/60 dark:text-slate-400">
            {exhibit.audio_url
              ? 'Curated studio narration'
              : `${t('exhibits.listenTts')} (${i18n.language.toUpperCase()})`}
          </p>
        </div>

        {exhibit.audio_url ? (
          <audio controls src={exhibit.audio_url} className="w-full sm:w-72" />
        ) : (
          <button
            onClick={toggleSpeech}
            className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-colors ${
              speaking
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : 'bg-ink text-cream dark:bg-brass dark:text-ink hover:opacity-90'
            }`}
          >
            {speaking ? <Square className="w-4 h-4 fill-current" /> : <Volume2 className="w-4 h-4" />}
            {speaking ? t('exhibits.stopAudio') : t('exhibits.playAudio')}
          </button>
        )}
      </div>

      {/* Full Description */}
      <div className="p-6 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 leading-relaxed text-base sm:text-lg text-ink/90 dark:text-slate-200">
        {exhibit.description}
      </div>
    </div>
  );
}
