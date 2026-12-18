import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle, ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, LogOut, Mail, ShieldCheck, UserRound,
} from 'lucide-react';
import { LogoMark, Wordmark } from '../components/Logo';
import { WaveCanvas } from '../components/WaveCanvas';
import { useApp } from '../context/AppContext';
import { ApiError, api } from '../api';

export function Login() {
  const { t, login, register } = useApp();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [boost, setBoost] = useState(false);

  const toggleMode = () => {
    setMode((m) => (m === 'login' ? 'register' : 'login'));
    setError('');
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    if (mode === 'register') {
      if (name.trim().length < 2 || !email.trim() || password.length < 6) {
        setError(t('pending.required'));
        return;
      }
    } else if (!email.trim() || !password) {
      setError(t('login.required'));
      return;
    }
    setSubmitting(true);
    try {
      if (mode === 'register') await register(name.trim(), email.trim(), password);
      else await login(email.trim(), password);
      navigate('/inicio', { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setError(err.message);
      else if (err instanceof ApiError && (err.status === 401 || err.status === 400)) setError(err.message || t('login.invalid'));
      else if (mode === 'register' && err instanceof Error) setError(err.message);
      else setError(t('login.serverError'));
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`login-root ${boost ? 'is-boosted' : ''}`.trim()}
      onMouseMove={() => { if (!boost) setBoost(true); }}
      onMouseLeave={() => setBoost(false)}
    >
      <div className="login-backdrop" aria-hidden="true">
        <span className="aurora aurora-a" />
        <span className="aurora aurora-b" />
        <span className="aurora aurora-c" />
      </div>
      <WaveCanvas boost={boost} />
      <div className="login-grid" aria-hidden="true" />
      <div className="login-vignette" aria-hidden="true" />

      <div className="login-meta-top" aria-hidden="true">
        <span className="login-meta-pill"><span className="live-dot" /> SystemFlow</span>
        <span className="login-meta-version">v1.0</span>
      </div>

      <main className="login-center">
        <section className="login-card page-enter" aria-labelledby="login-title">
          <div className="login-logo">
            <LogoMark size={48} />
            <Wordmark className="login-wordmark" />
          </div>

          <h1 id="login-title">{mode === 'register' ? t('pending.requestTitle') : t('login.title')}</h1>
          <p className="login-sub">{mode === 'register' ? t('pending.requestSub') : t('login.subtitle')}</p>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            {mode === 'register' && (
              <label className="field">
                <span className="field-label">{t('pending.name')}</span>
                <span className="input-with-icon">
                  <UserRound size={16} aria-hidden="true" />
                  <input
                    type="text"
                    name="name"
                    autoComplete="name"
                    placeholder={t('pending.name')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={120}
                    autoFocus
                  />
                </span>
              </label>
            )}

            <label className="field">
              <span className="field-label">{t('login.email')}</span>
              <span className="input-with-icon">
                <Mail size={16} aria-hidden="true" />
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  placeholder={t('login.emailPlaceholder')}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  spellCheck={false}
                  autoFocus={mode === 'login'}
                />
              </span>
            </label>

            <label className="field">
              <span className="field-label">{t('login.password')}</span>
              <span className="input-with-icon">
                <LockKeyhole size={16} aria-hidden="true" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  placeholder={t('login.passwordPlaceholder')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-icon btn-ghost input-reveal"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? t('login.hidePassword') : t('login.showPassword')}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
              {mode === 'register' && <small className="field-hint">{t('users.passwordHint')}</small>}
            </label>

            {error && (
              <div className="form-error" role="alert">
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" className="btn btn-primary btn-login" disabled={submitting}>
              <span>
                {submitting
                  ? t('login.submitting')
                  : mode === 'register' ? t('pending.requestSubmit') : t('login.submit')}
              </span>
              {submitting ? <LoaderCircle size={18} className="spin" /> : <ArrowRight size={18} />}
            </button>
          </form>

          <button type="button" className="login-mode-toggle" onClick={toggleMode}>
            {mode === 'register' ? t('pending.haveAccount') : t('pending.noAccount')}
          </button>

          <div className="login-footnote">
            <span><ShieldCheck size={13} /> {t('login.exclusive')}</span>
            <span className="dot-sep" aria-hidden="true" />
            <span>{t('login.secure')}</span>
          </div>
        </section>
      </main>

      <footer className="login-credit">Created by Gabriel Tobar</footer>
    </div>
  );
}

/* ────────────────────────────────────────────── Pending approval screen */
export function PendingApproval() {
  const { t, user, logout, refreshSession } = useApp();
  const [denied, setDenied] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let active = true;
    let timer = 0;
    const check = async () => {
      try {
        const res = await api<{ approved: boolean }>('/api/auth/status');
        if (!active) return;
        if (res.approved) {
          const ok = await refreshSession();
          if (ok) return;
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          setDenied(true);
          return;
        }
      }
      if (active) timer = window.setTimeout(check, 2500);
    };
    timer = window.setTimeout(check, 800);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [refreshSession]);

  const back = async () => {
    if (leaving) return;
    setLeaving(true);
    await logout();
  };

  const logo = (
    <div className="pending-brand">
      <LogoMark size={42} />
      <Wordmark />
    </div>
  );

  if (denied) {
    return (
      <div className="pending-root">
        <div className="login-backdrop" aria-hidden="true">
          <span className="aurora aurora-a" />
          <span className="aurora aurora-b" />
        </div>
        <WaveCanvas />
        <div className="pending-card page-enter" role="alert">
          {logo}
          <div className="pending-denied-icon"><AlertCircle size={30} /></div>
          <h1>{t('pending.denied')}</h1>
          <p>{t('pending.deniedText')}</p>
          <button type="button" className="btn btn-primary btn-block" onClick={back} disabled={leaving}>
            <LogOut size={16} />
            <span>{t('pending.back')}</span>
          </button>
        </div>
      </div>
    );
  }

  const displayName = user?.name || '';

  return (
    <div className="pending-root">
      <div className="login-backdrop" aria-hidden="true">
        <span className="aurora aurora-a" />
        <span className="aurora aurora-b" />
        <span className="aurora aurora-c" />
      </div>
      <WaveCanvas />
      <div className="login-grid" aria-hidden="true" />
      <div className="login-vignette" aria-hidden="true" />

      <div className="login-meta-top" aria-hidden="true">
        <span className="login-meta-pill"><span className="live-dot" /> SystemFlow</span>
        <span className="login-meta-version">v1.0</span>
      </div>

      <main className="pending-center">
        <section className="pending-card page-enter" aria-live="polite">
          {logo}

          <div className="pending-motion" aria-hidden="true">
            <span className="pending-orbit orbit-a" />
            <span className="pending-orbit orbit-b" />
            <span className="pending-orbit orbit-c" />
            <span className="pending-scan" />
            <span className="pending-core"><LogoMark size={34} /></span>
          </div>

          <h1>{t('pending.title')}</h1>
          <p className="pending-text">{t('pending.text', { name: displayName })}</p>

          <div className="pending-status" role="status">
            <span className="pending-dots" aria-hidden="true"><i /><i /><i /></span>
            <span>{t('pending.hint')}</span>
          </div>

          <div className="pending-steps" aria-hidden="true">
            <span className="is-done">1 · {t('pending.requestTitle')}</span>
            <span className="is-active">2 · {t('pending.title')}</span>
            <span>3 · SystemFlow</span>
          </div>

          <button type="button" className="btn btn-ghost pending-back" onClick={back} disabled={leaving}>
            <LogOut size={15} />
            <span>{t('pending.back')}</span>
          </button>
        </section>
      </main>

      <footer className="login-credit">Created by Gabriel Tobar</footer>
    </div>
  );
}
