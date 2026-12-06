import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, ShieldCheck, ScanLine, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function ProfilePage() {
  const { user, login, register, logout } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState('login'); // login | register
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [language, setLanguage] = useState('en');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        const u = await login(email, password);
        showToast(`Welcome back, ${u.name}`, 'success');
      } else {
        const u = await register({ name, email, password, language });
        showToast(`Account created for ${u.name}`, 'success');
      }
    } catch (err) {
      showToast(err.response?.data?.error || 'Authentication failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const quickFill = (demoEmail, demoPass) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPass);
  };

  if (user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-10">
        <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-14 h-14 rounded-2xl bg-ink text-brass flex items-center justify-center">
              <UserCheck className="w-7 h-7" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold">{user.name}</h1>
              <p className="text-sm text-ink/70 dark:text-slate-300">{user.email}</p>
              <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-parchment dark:bg-slate-800 text-xs font-bold uppercase tracking-wider text-brass-dark dark:text-brass">
                Role: {user.role}
              </span>
            </div>
          </div>

          <div className="space-y-3 mb-6">
            {user.role === 'ADMIN' && (
              <Link
                to="/admin"
                className="flex items-center justify-between p-4 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold text-sm"
              >
                <span className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5" />
                  Open Admin Dashboard
                </span>
                <span>→</span>
              </Link>
            )}
            {(user.role === 'STAFF' || user.role === 'ADMIN') && (
              <Link
                to="/staff/scanner"
                className="flex items-center justify-between p-4 rounded-xl border border-brass text-brass-dark dark:text-brass font-semibold text-sm"
              >
                <span className="flex items-center gap-2">
                  <ScanLine className="w-5 h-5" />
                  Open Gate Staff Scanner
                </span>
                <span>→</span>
              </Link>
            )}
          </div>

          <button
            onClick={() => {
              logout();
              showToast('Signed out', 'info');
            }}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 font-semibold text-sm"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-10">
      <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#151D30] border border-border-warm dark:border-slate-800 shadow-sm">
        <div className="flex rounded-xl bg-parchment dark:bg-slate-800 p-1 mb-6">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex-1 py-2 rounded-lg text-sm font-semibold ${
              mode === 'login' ? 'bg-ink text-cream dark:bg-brass dark:text-ink' : ''
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`flex-1 py-2 rounded-lg text-sm font-semibold ${
              mode === 'register' ? 'bg-ink text-cream dark:bg-brass dark:text-ink' : ''
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Preferred Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-cream dark:bg-slate-900 border border-border-warm dark:border-slate-700 text-sm"
              >
                <option value="en">English</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="ta">Tamil (தமிழ்)</option>
                <option value="te">Telugu (తెలుగు)</option>
              </select>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-ink text-cream dark:bg-brass dark:text-ink font-semibold text-sm hover:opacity-90 disabled:opacity-50"
          >
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        {/* Demo Quick Fill */}
        <div className="mt-6 pt-5 border-t border-border-warm dark:border-slate-800">
          <p className="text-xs font-semibold text-ink/60 dark:text-slate-400 mb-2">
            Demo Accounts (click to fill):
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => quickFill('visitor@museum.local', 'Visitor@123')}
              className="py-1.5 px-2 rounded-lg bg-parchment dark:bg-slate-800 text-xs font-semibold hover:border-brass border border-transparent"
            >
              Visitor
            </button>
            <button
              type="button"
              onClick={() => quickFill('staff@museum.local', 'Staff@123')}
              className="py-1.5 px-2 rounded-lg bg-parchment dark:bg-slate-800 text-xs font-semibold hover:border-brass border border-transparent"
            >
              Gate Staff
            </button>
            <button
              type="button"
              onClick={() => quickFill('admin@museum.local', 'Admin@123')}
              className="py-1.5 px-2 rounded-lg bg-parchment dark:bg-slate-800 text-xs font-semibold hover:border-brass border border-transparent"
            >
              Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
