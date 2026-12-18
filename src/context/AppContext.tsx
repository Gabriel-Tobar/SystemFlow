import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { api } from '../api';
import { BASE_SETTINGS } from '../defaults';
import { translate, type TKey } from '../i18n';
import { formatMoney, formatNumber, formatPercent, localeOf } from '../lib/format';
import type { Currency, Language, Settings, User } from '../types';

export type Stage = 'boot' | 'login' | 'pending' | 'loading' | 'app';
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ToastItem {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

interface ProfilePayload {
  name: string;
  loginEmail: string;
  role: string;
  bio: string;
  phone: string;
  location: string;
  avatar: string | null;
  statusLabel: string;
  statusIcon: string;
  statusColor?: string;
}

interface AppContextValue {
  stage: Stage;
  user: User | null;
  settings: Settings;
  language: Language;
  locale: string;
  t: (key: TKey, vars?: Record<string, string | number>) => string;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  refreshSession: () => Promise<boolean>;
  logout: () => Promise<void>;
  finishLoading: () => void;
  updateSettings: (patch: DeepPartial<Settings>) => Promise<Settings | undefined>;
  updateProfile: (payload: ProfilePayload) => Promise<User>;
  refreshUser: () => Promise<User | null>;
  money: (valueInBRL: number, options?: { cents?: boolean; compact?: boolean }) => string;
  number: (value: number, compact?: boolean) => string;
  percent: (value: number, digits?: number) => string;
  toast: (message: string, type?: 'success' | 'error' | 'info') => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

function mergeDeep<T>(base: T, patch: unknown): T {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
    const current = out[key];
    if (value && typeof value === 'object' && !Array.isArray(value) && current && typeof current === 'object' && !Array.isArray(current)) {
      out[key] = mergeDeep(current, value);
    } else if (value !== undefined) {
      out[key] = value;
    }
  }
  return out as T;
}

const LANGUAGES: Language[] = ['pt', 'pt-PT', 'en', 'es'];
const HTML_LANG: Record<Language, string> = { pt: 'pt-BR', 'pt-PT': 'pt-PT', en: 'en', es: 'es' };

function storedLanguage(): Language {
  try {
    const stored = window.localStorage.getItem('sf_lang') as Language | null;
    return stored && LANGUAGES.includes(stored) ? stored : 'pt';
  } catch {
    return 'pt';
  }
}

function initialSettings(): Settings {
  return { ...BASE_SETTINGS, language: storedLanguage() };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [stage, setStage] = useState<Stage>('boot');
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<Settings>(initialSettings);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{ options: ConfirmOptions; resolve: (value: boolean) => void } | null>(null);
  const toastId = useRef(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const t = useCallback(
    (key: TKey, vars?: Record<string, string | number>) => translate(settings.language, key, vars),
    [settings.language],
  );

  const toast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'success') => {
    toastId.current += 1;
    const id = toastId.current;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => setConfirmState({ options, resolve }));
  }, []);

  const closeConfirm = (result: boolean) => {
    confirmState?.resolve(result);
    setConfirmState(null);
  };

  // Apply theme, accent and visual preferences to the document.
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      if (!user || stage === 'login' || stage === 'pending' || stage === 'boot') {
        root.dataset.theme = 'dark';
        root.dataset.accent = 'lime';
        root.dataset.motion = 'full';
        root.dataset.density = 'comfortable';
        root.dataset.fx = 'on';
        root.lang = HTML_LANG[settings.language] || 'pt-BR';
        return;
      }
      const resolved = settings.theme === 'system'
        ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
        : settings.theme;
      root.dataset.theme = resolved;
      root.dataset.accent = 'lime';
      root.dataset.motion = settings.motion;
      root.dataset.density = settings.density;
      root.dataset.fx = settings.backgroundFx ? 'on' : 'off';
      root.lang = HTML_LANG[settings.language] || 'pt-BR';
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', resolved === 'light' ? '#f1f4f0' : '#080b09');
    };
    apply();
    if (user && stage !== 'login' && stage !== 'pending' && stage !== 'boot' && settings.theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [settings, user, stage]);

  // Persist language for the pre-auth (login) screen.
  useEffect(() => {
    try {
      window.localStorage.setItem('sf_lang', settings.language);
    } catch {
      /* storage unavailable */
    }
  }, [settings.language]);

  // Restore session on first load.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await api<{ pending?: boolean; user: User; settings: Settings }>('/api/auth/me');
        if (cancelled) return;
        setUser(data.user);
        setSettings(data.settings);
        setStage(data.pending ? 'pending' : 'loading');
      } catch {
        if (!cancelled) setStage('login');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // React to expired sessions.
  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      setStage('login');
    };
    window.addEventListener('sf:unauthorized', onUnauthorized);
    return () => window.removeEventListener('sf:unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await api<{ pending?: boolean; user: User; settings: Settings }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setUser(data.user);
    setSettings(data.settings);
    setStage(data.pending ? 'pending' : 'loading');
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const data = await api<{ pending?: boolean; user: User; settings: Settings }>('/api/auth/register', {
      method: 'POST',
      body: { name, email, password },
    });
    setUser(data.user);
    setSettings(data.settings);
    setStage('pending');
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const data = await api<{ pending?: boolean; user: User; settings: Settings }>('/api/auth/me');
      if (data.pending || !data.user) return false;
      setUser(data.user);
      setSettings(data.settings);
      setStage('loading');
      return true;
    } catch {
      return false;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch {
      /* ignore network errors on logout */
    }
    setUser(null);
    setStage('login');
  }, []);

  const finishLoading = useCallback(() => setStage('app'), []);

  const updateSettings = useCallback(
    async (patch: DeepPartial<Settings>) => {
      const previous = settingsRef.current;
      const optimistic = mergeDeep(previous, patch);
      setSettings(optimistic);
      try {
        const data = await api<{ settings: Settings }>('/api/settings', { method: 'PUT', body: patch });
        setSettings(data.settings);
        return data.settings;
      } catch (error) {
        setSettings(previous);
        toast(error instanceof Error ? error.message : translate(previous.language, 'common.error'), 'error');
        throw error;
      }
    },
    [toast],
  );

  const refreshUser = useCallback(async () => {
    try {
      const data = await api<{ user: User }>('/api/auth/me');
      setUser(data.user);
      return data.user;
    } catch {
      return null;
    }
  }, []);

  const updateProfile = useCallback(async (payload: ProfilePayload) => {
    const data = await api<{ user: User }>('/api/profile', { method: 'PUT', body: payload });
    setUser(data.user);
    return data.user;
  }, []);

  const language = settings.language;
  const locale = localeOf(language);

  const money = useCallback(
    (valueInBRL: number, options?: { cents?: boolean; compact?: boolean }) =>
      formatMoney(valueInBRL, settings.currency as Currency, language, options),
    [settings.currency, language],
  );
  const number = useCallback((value: number, compact = false) => formatNumber(value, language, compact), [language]);
  const percent = useCallback((value: number, digits = 0) => formatPercent(value, language, digits), [language]);

  const value = useMemo<AppContextValue>(
    () => ({
      stage, user, settings, language, locale, t, login, register, refreshSession, logout, finishLoading, updateSettings,
      updateProfile, refreshUser, money, number, percent, toast, confirm,
    }),
    [stage, user, settings, language, locale, t, login, register, refreshSession, logout, finishLoading, updateSettings, updateProfile, refreshUser, money, number, percent, toast, confirm],
  );

  return (
    <AppContext.Provider value={value}>
      {children}

      <div className="toast-viewport" aria-live="polite">
        {toasts.map((item) => (
          <div key={item.id} className={`toast toast-${item.type}`} role="status">
            <span className="toast-icon">
              {item.type === 'success' ? <CheckCircle2 size={18} /> : item.type === 'error' ? <AlertTriangle size={18} /> : <Info size={18} />}
            </span>
            <span className="toast-message">{item.message}</span>
            <button type="button" className="toast-close" aria-label={t('common.close')} onClick={() => setToasts((prev) => prev.filter((x) => x.id !== item.id))}>
              <X size={15} />
            </button>
          </div>
        ))}
      </div>

      {confirmState && (
        <div className="modal-overlay confirm-overlay" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) closeConfirm(false); }}>
          <div className="modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
            <div className="confirm-head">
              <span className={`confirm-icon ${confirmState.options.danger ? 'is-danger' : ''}`}>
                <AlertTriangle size={22} />
              </span>
              <div>
                <h3 id="confirm-title">{confirmState.options.title}</h3>
                {confirmState.options.message && <p>{confirmState.options.message}</p>}
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-ghost" onClick={() => closeConfirm(false)}>
                <span>{confirmState.options.cancelLabel || t('common.cancel')}</span>
              </button>
              <button type="button" className={`btn ${confirmState.options.danger ? 'btn-danger-solid' : 'btn-primary'}`} onClick={() => closeConfirm(true)} autoFocus>
                <span>{confirmState.options.confirmLabel || t('common.confirm')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
