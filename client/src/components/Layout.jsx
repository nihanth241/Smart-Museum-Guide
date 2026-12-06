import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Home,
  QrCode,
  Ticket,
  Heart,
  User,
  Landmark,
  Sun,
  Moon,
  ShieldCheck,
  ScanLine,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const LANGS = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हिं' },
  { code: 'ta', label: 'த' },
  { code: 'te', label: 'తె' },
];

export default function Layout({ children }) {
  const { t, i18n } = useTranslation();
  const { user, changeLanguage } = useAuth();
  const { dark, toggleTheme } = useTheme();
  const { pathname } = useLocation();

  const bottomNav = [
    { to: '/', label: t('nav.home'), icon: Home },
    { to: '/scan', label: t('nav.scan'), icon: QrCode },
    { to: '/my-tickets', label: t('nav.tickets'), icon: Ticket },
    { to: '/favourites', label: t('nav.favourites'), icon: Heart },
    { to: '/profile', label: t('nav.profile'), icon: User },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-cream dark:bg-[#0D121F] text-ink dark:text-[#F5F0E6] transition-colors">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 bg-ink text-cream px-4 py-2 rounded-lg"
      >
        Skip to content
      </a>

      {/* Top Museum Header */}
      <header className="no-print sticky top-0 z-40 backdrop-blur-md bg-cream/90 dark:bg-[#0D121F]/90 border-b border-border-warm dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-lg bg-ink dark:bg-brass/20 border border-brass/50 flex items-center justify-center text-brass">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <span className="font-display text-lg sm:text-xl font-bold tracking-tight block leading-none">
                {t('brand')}
              </span>
              <span className="text-[11px] uppercase tracking-widest text-brass-dark dark:text-brass hidden sm:block">
                {t('tagline')}
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <Link
              to="/exhibits"
              className={`hover:text-brass transition-colors ${
                pathname === '/exhibits' ? 'text-brass font-semibold' : ''
              }`}
            >
              {t('nav.exhibits')}
            </Link>
            <Link
              to="/scan"
              className={`hover:text-brass transition-colors ${
                pathname === '/scan' ? 'text-brass font-semibold' : ''
              }`}
            >
              {t('nav.scan')}
            </Link>
            <Link
              to="/book"
              className={`hover:text-brass transition-colors ${
                pathname === '/book' ? 'text-brass font-semibold' : ''
              }`}
            >
              {t('nav.book')}
            </Link>
            <Link
              to="/my-tickets"
              className={`hover:text-brass transition-colors ${
                pathname === '/my-tickets' ? 'text-brass font-semibold' : ''
              }`}
            >
              {t('nav.tickets')}
            </Link>
            <Link
              to="/favourites"
              className={`hover:text-brass transition-colors ${
                pathname === '/favourites' ? 'text-brass font-semibold' : ''
              }`}
            >
              {t('nav.favourites')}
            </Link>
            {user?.role === 'ADMIN' && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-ink text-cream dark:bg-brass dark:text-ink text-xs font-semibold"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {t('nav.admin')}
              </Link>
            )}
            {(user?.role === 'STAFF' || user?.role === 'ADMIN') && (
              <Link
                to="/staff/scanner"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-brass text-brass-dark dark:text-brass text-xs font-semibold"
              >
                <ScanLine className="w-3.5 h-3.5" />
                {t('nav.scanner')}
              </Link>
            )}
          </nav>

          {/* Right controls: Language + Theme + Profile */}
          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Language switcher"
              className="flex items-center bg-parchment dark:bg-slate-800 rounded-lg p-0.5 border border-border-warm dark:border-slate-700"
            >
              {LANGS.map((l) => (
                <button
                  key={l.code}
                  onClick={() => changeLanguage(l.code)}
                  className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors ${
                    i18n.language === l.code
                      ? 'bg-ink text-cream dark:bg-brass dark:text-ink'
                      : 'text-ink/70 dark:text-slate-300 hover:text-ink'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <button
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              className="p-2 rounded-lg border border-border-warm dark:border-slate-700 bg-white/70 dark:bg-slate-800 hover:border-brass transition-colors"
            >
              {dark ? <Sun className="w-4 h-4 text-brass" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to="/profile"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border-warm dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium hover:border-brass"
            >
              <User className="w-4 h-4 text-brass" />
              <span>{user ? user.name.split(' ')[0] : t('nav.profile')}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="flex-1 pb-24 md:pb-12">
        {children}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#131A2C]/95 backdrop-blur-md border-t border-border-warm dark:border-slate-800 px-2 py-1.5"
      >
        <div className="flex items-center justify-around">
          {bottomNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex flex-col items-center justify-center min-w-[56px] py-1 px-2 rounded-xl text-[11px] font-medium transition-colors ${
                  active
                    ? 'text-brass-dark dark:text-brass font-semibold'
                    : 'text-ink/60 dark:text-slate-400'
                }`}
              >
                <Icon className={`w-5 h-5 mb-0.5 ${active ? 'stroke-[2.3]' : ''}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
