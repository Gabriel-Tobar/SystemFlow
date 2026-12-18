import { Suspense, useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, Building2, CalendarDays, CheckSquare, Handshake, LayoutDashboard, Megaphone, MessageCircle, Settings as SettingsIcon,
  Sparkles, User, UsersRound, Wallet, X,
} from 'lucide-react';
import { api } from '../api';
import { Instagram, Linkedin, Youtube, type IconComponent } from './icons';
import { useApp } from '../context/AppContext';
import type { TKey } from '../i18n';
import { fmtDate, capitalize, relativeDayLabel } from '../lib/dates';
import { formatMoney } from '../lib/format';
import type { Language, NotificationItem, Settings } from '../types';
import { Avatar } from './Avatar';
import { LogoMark, Wordmark } from './Logo';
import { Tour } from './Tour';

interface NavItem {
  to: string;
  key: TKey;
  icon: IconComponent;
  module?: keyof Settings['modules'];
}

const MAIN_NAV: NavItem[] = [
  { to: '/inicio', key: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/tarefas', key: 'nav.tasks', icon: CheckSquare, module: 'tasks' },
  { to: '/agenda', key: 'nav.calendar', icon: CalendarDays, module: 'calendar' },
  { to: '/financeiro', key: 'nav.finance', icon: Wallet, module: 'finance' },
  { to: '/crm', key: 'nav.crm', icon: Handshake, module: 'marketing' },
  { to: '/clientes', key: 'nav.clients', icon: Building2 },
  { to: '/chat', key: 'nav.chat', icon: MessageCircle },
  { to: '/usuarios', key: 'nav.users', icon: UsersRound },
  { to: '/ia', key: 'nav.ai', icon: Sparkles },
];

const ACCOUNT_NAV: NavItem[] = [
  { to: '/perfil', key: 'nav.profile', icon: User },
  { to: '/configuracoes', key: 'nav.settings', icon: SettingsIcon },
];

function useVisibleNav() {
  const { settings } = useApp();
  const visible = (item: NavItem) => !item.module || settings.modules[item.module];
  return { main: MAIN_NAV.filter(visible), account: ACCOUNT_NAV, footerPages: [...MAIN_NAV, ...ACCOUNT_NAV].filter(visible) };
}

/* ────────────────────────────────────────────── Notification persistence */
const READ_KEY = 'sf_notif_read';
const CLEARED_KEY = 'sf_notif_cleared';

function readIds(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((v) => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeIds(key: string, ids: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids.slice(-400)));
  } catch {
    /* storage unavailable */
  }
}

/* ────────────────────────────────────────────── Topbar */
function notifDetail(item: NotificationItem, t: (key: TKey, vars?: Record<string, string | number>) => string, language: Language, currency: Settings['currency']): { label: string; body: string; color: string; to: string; Icon: IconComponent } {
  const meta = item.meta as Record<string, string | number | boolean | null | undefined>;
  if (item.kind === 'task') {
    const overdue = item.date < new Date().toISOString().slice(0, 10);
    return {
      label: overdue ? t('notif.taskOverdue') : t('notif.taskDue'),
      body: [meta.board, meta.column].filter(Boolean).join(' · '),
      color: overdue ? '#ff8a7a' : '#a8f06a',
      to: '/tarefas',
      Icon: CheckSquare,
    };
  }
  if (item.kind === 'event') {
    const dateLabel = meta.allDay
      ? `${fmtDate(item.date, 'dd MMM', language)} · ${t('calendar.allDay')}`
      : fmtDate(item.date, 'dd MMM · HH:mm', language);
    return {
      label: t('notif.eventSoon'),
      body: [dateLabel, meta.location].filter(Boolean).join(' · '),
      color: String(meta.color || '#7cb8ff'),
      to: '/agenda',
      Icon: CalendarDays,
    };
  }
  if (item.kind === 'finance') {
    const isIncome = meta.type === 'income';
    const overdue = meta.status === 'overdue';
    const label = isIncome ? (overdue ? t('notif.receivableOverdue') : t('notif.receivableDue')) : (overdue ? t('notif.billOverdue') : t('notif.billDue'));
    return {
      label,
      body: `${formatMoney(Number(meta.amount) || 0, currency, language)} · ${fmtDate(item.date, 'dd MMM', language)}`,
      color: overdue ? '#ff8a7a' : isIncome ? '#a8f06a' : '#ffc66d',
      to: '/financeiro',
      Icon: Wallet,
    };
  }
  return {
    label: t('notif.postScheduled'),
    body: `${meta.channel} · ${fmtDate(String(meta.scheduledAt || item.date), 'dd MMM · HH:mm', language)}`,
    color: '#f7a8d8',
    to: '/crm',
    Icon: Handshake,
  };
}

function Topbar() {
  const { t, language, settings, user, toast } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [launcherOpen, setLauncherOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [readSet, setReadSet] = useState<Set<string>>(() => new Set(readIds(READ_KEY)));
  const [clearedSet, setClearedSet] = useState<Set<string>>(() => new Set(readIds(CLEARED_KEY)));
  const [chatUnread, setChatUnread] = useState(0);
  const bellRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLDivElement>(null);
  const { main } = useVisibleNav();

  const visibleNotifications = notifications.filter((item) => !clearedSet.has(item.id));
  const unreadCount = visibleNotifications.filter((item) => !readSet.has(item.id)).length;

  const today = new Date();
  const dateLabel = capitalize(fmtDate(today, language === 'en' || language === 'es' ? 'EEEE, MMMM d' : "EEEE, d 'de' MMMM", language));

  const loadNotifications = useCallback((active: () => boolean) => {
    setNotifLoading(true);
    api<{ items: NotificationItem[] }>('/api/notifications')
      .then((data) => { if (active()) setNotifications(data.items || []); })
      .catch(() => { if (active()) setNotifications([]); })
      .finally(() => { if (active()) setNotifLoading(false); });
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    let isActive = true;
    loadNotifications(() => isActive);
    return () => { isActive = false; };
  }, [notifOpen, loadNotifications]);

  // Prefetch once so the dot can hint that there are unread alerts.
  useEffect(() => {
    let isActive = true;
    api<{ items: NotificationItem[] }>('/api/notifications')
      .then((data) => { if (isActive) setNotifications((prev) => (prev.length ? prev : (data.items || []))); })
      .catch(() => undefined);
    return () => { isActive = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const load = () => {
      api<{ unread: number }>('/api/chat/summary')
        .then((data) => { if (active) setChatUnread(Number(data.unread) || 0); })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [location.pathname]);

  useEffect(() => {
    setNotifOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (bellRef.current && !bellRef.current.contains(target)) setNotifOpen(false);
      if (launcherRef.current && !launcherRef.current.contains(target)) setLauncherOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotifOpen(false);
        setLauncherOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const markAllRead = () => {
    const next = new Set(readSet);
    for (const item of visibleNotifications) next.add(item.id);
    setReadSet(next);
    writeIds(READ_KEY, [...next]);
    toast(t('notif.readDone'), 'success');
  };

  const clearAll = () => {
    const next = new Set(clearedSet);
    for (const item of visibleNotifications) next.add(item.id);
    setClearedSet(next);
    writeIds(CLEARED_KEY, [...next]);
    toast(t('notif.cleared'), 'info');
  };

  return (
    <header className="topbar">
      <div className="topbar-left">
        <Link to="/inicio" className="topbar-brand" aria-label="SystemFlow">
          <LogoMark size={34} />
          <Wordmark />
        </Link>

        <div className="launcher-wrap" ref={launcherRef}>
          <button
            type="button"
            className={`btn btn-icon btn-ghost launcher-btn ${launcherOpen ? 'is-open' : ''}`.trim()}
            onClick={() => setLauncherOpen((v) => !v)}
            aria-label={launcherOpen ? t('topbar.closeLauncher') : t('topbar.openLauncher')}
            aria-expanded={launcherOpen}
            aria-haspopup="menu"
            title={launcherOpen ? t('topbar.closeLauncher') : t('topbar.openLauncher')}
          >
            <span className="launcher-bars" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </button>

          {launcherOpen && (
            <nav className="launcher-panel" role="menu" aria-label={t('topbar.openLauncher')}>
              {main.map((item) => {
                const Icon = item.icon;
                const active = location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    role="menuitem"
                    className={`launcher-link ${active ? 'is-active' : ''}`.trim()}
                    onClick={() => setLauncherOpen(false)}
                    aria-current={active ? 'page' : undefined}
                  >
                    <span className="launcher-link-icon"><Icon size={17} /></span>
                    <span>{t(item.key)}</span>
                  </Link>
                );
              })}
            </nav>
          )}
        </div>

        <div className="topbar-title">
          <span className="topbar-date">{dateLabel}</span>
        </div>
      </div>

      <div className="topbar-right">
        <Link
          to="/configuracoes"
          className={`btn btn-icon btn-ghost topbar-btn topbar-gear ${location.pathname === '/configuracoes' ? 'is-active' : ''}`.trim()}
          aria-label={t('nav.settings')}
          title={t('nav.settings')}
        >
          <SettingsIcon size={18} />
        </Link>

        <Link
          to="/chat"
          className={`btn btn-icon btn-ghost topbar-btn topbar-chat ${location.pathname === '/chat' ? 'is-active' : ''}`.trim()}
          aria-label={t('nav.chat')}
          title={t('nav.chat')}
        >
          <MessageCircle size={18} />
          {chatUnread > 0 && <span className="chat-badge" aria-label={`${chatUnread}`}>{chatUnread > 9 ? '9+' : chatUnread}</span>}
        </Link>

        <div className="topbar-bell-wrap" ref={bellRef}>
          <button
            type="button"
            className={`btn btn-icon btn-ghost topbar-btn ${notifOpen ? 'is-active' : ''}`.trim()}
            onClick={() => setNotifOpen((v) => !v)}
            aria-label={t('topbar.notifications')}
            aria-expanded={notifOpen}
            title={t('topbar.notifications')}
          >
            <Bell size={18} />
            {unreadCount > 0 && <span className="bell-dot" aria-hidden="true" />}
          </button>

          {notifOpen && (
            <div className="notif-panel" role="dialog" aria-label={t('notif.title')}>
              <div className="notif-head">
                <h3>{t('notif.title')}</h3>
                <span className="notif-count">{visibleNotifications.length}</span>
              </div>
              {visibleNotifications.length > 0 && (
                <div className="notif-actions">
                  <button type="button" className="notif-action" onClick={markAllRead}>
                    <CheckSquare size={13} /> {t('notif.markAllRead')}
                  </button>
                  <button type="button" className="notif-action is-danger" onClick={clearAll}>
                    <X size={13} /> {t('notif.clearAll')}
                  </button>
                </div>
              )}
              <div className="notif-list">
                {notifLoading && visibleNotifications.length === 0 && <div className="notif-empty">{t('common.loading')}</div>}
                {!notifLoading && visibleNotifications.length === 0 && (
                  <div className="notif-empty">
                    <Bell size={22} />
                    <strong>{t('topbar.noNotifications')}</strong>
                    <span>{t('topbar.noNotificationsSub')}</span>
                  </div>
                )}
                {visibleNotifications.map((item) => {
                  const info = notifDetail(item, t, language, settings.currency);
                  const Icon = info.Icon;
                  const isRead = readSet.has(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`notif-item ${isRead ? 'is-read' : ''}`.trim()}
                      onClick={() => {
                        const next = new Set(readSet);
                        next.add(item.id);
                        setReadSet(next);
                        writeIds(READ_KEY, [...next]);
                        setNotifOpen(false);
                        navigate(info.to);
                      }}
                    >
                      <span className="notif-icon" style={{ color: info.color, borderColor: `${info.color}44`, backgroundColor: `${info.color}14` }}>
                        <Icon size={16} />
                      </span>
                      <span className="notif-copy">
                        <span className="notif-kind" style={{ color: info.color }}>{info.label}</span>
                        <strong>{item.title}</strong>
                        <span className="notif-meta">{info.body}</span>
                      </span>
                      <span className="notif-day">{relativeDayLabel(item.date, new Date(), language)}</span>
                    </button>
                  );
                })}
              </div>
              <div className="notif-foot">
                <Link to="/configuracoes" className="notif-settings-link" onClick={() => setNotifOpen(false)}>
                  <SettingsIcon size={14} /> {t('nav.settings')}
                </Link>
              </div>
            </div>
          )}
        </div>

        {user && (
          <Link to="/perfil" className="topbar-user" aria-label={t('nav.profile')}>
            <Avatar name={user.name} src={user.avatar} color={user.statusColor} size={34} />
            <span className="topbar-user-copy">
              <strong>{user.name.split(' ')[0]}</strong>
              <span><span className="presence-dot" style={{ backgroundColor: 'var(--accent)' }} /> {user.statusLabel}</span>
            </span>
          </Link>
        )}
      </div>
    </header>
  );
}

/* ────────────────────────────────────────────── Footer */
function Footer() {
  const { t, settings } = useApp();
  const { footerPages } = useVisibleNav();
  const footerRef = useRef<HTMLElement>(null);
  const year = new Date().getFullYear();
  const socials = [
    { label: 'Instagram', href: 'https://www.instagram.com/', Icon: Instagram },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/', Icon: Linkedin },
    { label: 'YouTube', href: 'https://www.youtube.com/', Icon: Youtube },
  ];

  const handlePointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const el = footerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    el.style.setProperty('--my', `${event.clientY - rect.top}px`);
  };

  return (
    <footer className="site-footer" ref={footerRef} onPointerMove={handlePointerMove}>
      <span className="footer-glow" aria-hidden="true" />
      <div className="footer-top">
        <div className="footer-brand">
          <Link to="/inicio" className="footer-logo" aria-label="SystemFlow">
            <LogoMark size={42} />
            <Wordmark />
          </Link>
        </div>

        <div className="footer-col">
          <h4>{t('footer.pages')}</h4>
          <ul className="footer-links">
            {footerPages.map((item) => (
              <li key={item.to}>
                <Link to={item.to}>{t(item.key)}</Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="footer-col footer-contact">
          <h4>{t('footer.contact')}</h4>
          <span className="footer-label">{t('footer.support')}</span>
          <a className="footer-mail" href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a>
        </div>

        <div className="footer-col">
          <h4>{t('footer.social')}</h4>
          <div className="footer-socials">
            {socials.map(({ label, href, Icon }) => (
              <a key={label} href={href} target="_blank" rel="noreferrer" aria-label={label} title={label} className="footer-social-link">
                <Icon size={17} />
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="footer-wave" aria-hidden="true">
        <svg viewBox="0 0 1200 40" preserveAspectRatio="none">
          <path d="M0 26 C150 4 280 4 420 22 S680 40 840 18 S1080 0 1200 16" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M0 34 C180 14 300 14 460 28 S720 42 900 24 S1100 12 1200 26" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.55" />
        </svg>
      </div>

      <div className="footer-bottom">
        <span>© {year} SystemFlow. {t('footer.rights')}</span>
        <span className="footer-credit">{t('footer.credit')}</span>
      </div>
    </footer>
  );
}

/* ────────────────────────────────────────────── Layout */
const TOUR_KEY = 'sf_tour_done';

function storedTourDone(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) === '1';
  } catch {
    return false;
  }
}

export function Layout() {
  const location = useLocation();
  const { user, settings, updateSettings } = useApp();
  const [tourDone, setTourDone] = useState(storedTourDone);
  const showTour = Boolean(user) && !tourDone && !settings.tourDone;

  const finishTour = useCallback(() => {
    setTourDone(true);
    try {
      localStorage.setItem(TOUR_KEY, '1');
    } catch {
      /* storage unavailable */
    }
    void updateSettings({ tourDone: true }).catch(() => undefined);
  }, [updateSettings]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="app-shell">
      <div className="app-main">
        <Topbar />
        <main className="app-content" id="conteudo" key={location.pathname}>
          <Suspense
            fallback={
              <div className="route-loading" role="status" aria-live="polite">
                <LogoMark size={40} />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </main>
        <Footer />
      </div>
      {showTour && <Tour onFinish={finishTour} />}
    </div>
  );
}
