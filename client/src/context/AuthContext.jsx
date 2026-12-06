import { createContext, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const { i18n } = useTranslation();

  useEffect(() => {
    api
      .get('/auth/me')
      .then((res) => {
        setUser(res.data.user);
        if (res.data.user?.language) {
          i18n.changeLanguage(res.data.user.language);
          localStorage.setItem('smg_lang', res.data.user.language);
        }
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, [i18n]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem('smg_token', res.data.token);
    setUser(res.data.user);
    if (res.data.user?.language) {
      i18n.changeLanguage(res.data.user.language);
      localStorage.setItem('smg_lang', res.data.user.language);
    }
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register', payload);
    localStorage.setItem('smg_token', res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    localStorage.removeItem('smg_token');
    setUser(null);
  };

  const changeLanguage = async (lang) => {
    i18n.changeLanguage(lang);
    localStorage.setItem('smg_lang', lang);
    if (user) {
      try {
        await api.patch('/auth/language', { language: lang });
        setUser((prev) => (prev ? { ...prev, language: lang } : prev));
      } catch {
        // ignore if offline
      }
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, changeLanguage }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
