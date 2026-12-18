import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle, ArrowRight, Bell, Building2, Check, CheckSquare, Database, Download, Languages, LayoutGrid, LoaderCircle,
  Megaphone, Palette, Wallet, CalendarDays, ShieldCheck, SlidersHorizontal,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { Avatar } from '../components/Avatar';
import { LogoMark, Wordmark } from '../components/Logo';
import { PageHeader } from '../components/PageHeader';
import { Reveal } from '../components/Reveal';
import { Switch } from '../components/Switch';
import { useApp } from '../context/AppContext';
import { toDateInput } from '../lib/dates';
import {
  currencySymbol, formatMoneyInput, fromDisplayMoney, parseMoneyInput, toDisplayMoney,
} from '../lib/format';
import type { Currency, Language, Settings as SettingsType } from '../types';

type SettingsTab = 'appearance' | 'language' | 'modules' | 'notifications' | 'account';

const LANGUAGE_OPTIONS: { id: Language; badge: string; locale: string; label: 'settings.language.ptBR' | 'settings.language.ptPT' | 'settings.language.en' | 'settings.language.es' }[] = [
  { id: 'pt', badge: 'BR', locale: 'pt-BR', label: 'settings.language.ptBR' },
  { id: 'pt-PT', badge: 'PT', locale: 'pt-PT', label: 'settings.language.ptPT' },
  { id: 'en', badge: 'US', locale: 'en-US', label: 'settings.language.en' },
  { id: 'es', badge: 'ES', locale: 'es-ES', label: 'settings.language.es' },
];

const THEMES: { id: SettingsType['theme']; icon: 'dark' | 'light' | 'system' }[] = [
  { id: 'dark', icon: 'dark' },
  { id: 'light', icon: 'light' },
  { id: 'system', icon: 'system' },
];

const MODULES: { key: keyof SettingsType['modules']; icon: typeof CheckSquare }[] = [
  { key: 'tasks', icon: CheckSquare },
  { key: 'calendar', icon: CalendarDays },
  { key: 'finance', icon: Wallet },
  { key: 'marketing', icon: Megaphone },
];

const NOTIFICATIONS: { key: keyof SettingsType['notifications']; icon: typeof Bell }[] = [
  { key: 'tasks', icon: CheckSquare },
  { key: 'events', icon: CalendarDays },
  { key: 'finance', icon: Wallet },
  { key: 'marketing', icon: Megaphone },
];

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const goalDisplay = (valueInBRL: number, currency: Currency) => {
  const display = Math.round(toDisplayMoney(valueInBRL, currency) * 100) / 100;
  return Number.isInteger(display) ? String(display) : display.toFixed(2);
};

function RowToggle({
  icon: Icon, title, hint, checked, onChange,
}: {
  icon: typeof Bell;
  title: string;
  hint: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className={`toggle-row ${checked ? 'is-on' : ''}`.trim()}>
      <span className="toggle-row-icon"><Icon size={18} /></span>
      <div className="toggle-row-copy">
        <strong>{title}</strong>
        <span>{hint}</span>
      </div>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

export function Settings() {
  const { settings, updateSettings, t, language, user, toast } = useApp();
  const navigate = useNavigate();
  const [tab, setTab] = useState<SettingsTab>('appearance');

  // Account
  const [exporting, setExporting] = useState(false);
  const [notifTotal, setNotifTotal] = useState<number | null>(null);

  useEffect(() => {
    if (tab !== 'notifications') return;
    let active = true;
    api<{ items: unknown[]; total: number }>('/api/notifications')
      .then((res) => { if (active) setNotifTotal(res.total ?? res.items.length); })
      .catch(() => { if (active) setNotifTotal(null); });
    return () => { active = false; };
  }, [tab, settings.notifications]);

  const patchSettings = async (patch: Parameters<typeof updateSettings>[0]) => {
    try {
      await updateSettings(patch);
    } catch {
      /* error already surfaced by the context */
    }
  };

  const changeCurrency = async (currency: Currency) => {
    if (currency === settings.currency) return;
    await patchSettings({ currency });
    toast(t('common.saved'), 'success');
  };

  const exportData = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const response = await fetch('/api/export', { credentials: 'include' });
      if (!response.ok) throw new Error('export-failed');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `systemflow-backup-${toDateInput(new Date())}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast(t('settings.account.exported'));
    } catch {
      toast(t('common.error'), 'error');
    } finally {
      setExporting(false);
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: typeof Palette }[] = [
    { id: 'appearance', label: t('settings.tab.appearance'), icon: Palette },
    { id: 'language', label: t('settings.tab.language'), icon: Languages },
    { id: 'modules', label: t('settings.tab.modules'), icon: LayoutGrid },
    { id: 'notifications', label: t('settings.tab.notifications'), icon: Bell },
    { id: 'account', label: t('settings.tab.account'), icon: Database },
  ];

  const themeLabel = (id: SettingsType['theme']) => t(`settings.theme.${id}`);
  const weekStartOptions: { value: 0 | 1; label: string }[] = [
    { value: 1, label: t('settings.weekStart.monday') },
    { value: 0, label: t('settings.weekStart.sunday') },
  ];

  return (
    <div className="page settings-page">
      <PageHeader title={t('settings.title')} />

      <div className="tabs tabs-scroll" role="tablist" aria-label={t('settings.title')}>
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={`tab-btn ${tab === id ? 'is-active' : ''}`.trim()} onClick={() => setTab(id)}>
            <Icon size={15} /><span>{label}</span>
          </button>
        ))}
      </div>

      <div className="tab-panel" key={tab}>
        {/* ───────────────────────────── Appearance */}
        {tab === 'appearance' && (
          <div className="settings-stack">
            <Reveal>
              <section className="panel">
                <header className="panel-head">
                  <div>
                    <h3>{t('settings.appearance.title')}</h3>
                    <p>{t('settings.appearance.sub')}</p>
                  </div>
                  <span className="panel-index">01</span>
                </header>

                <div className="setting-block">
                  <span className="field-label">{t('settings.theme')}</span>
                  <div className="theme-grid">
                    {THEMES.map(({ id, icon }) => {
                      const active = settings.theme === id;
                      return (
                        <button key={id} type="button" className={`btn theme-card ${active ? 'is-active' : ''}`.trim()} onClick={() => void patchSettings({ theme: id })} aria-pressed={active}>
                          <span className={`theme-prev theme-prev-${icon}`} aria-hidden="true">
                            <i className="tp-side" />
                            <i className="tp-top" />
                            <i className="tp-line tp-line-a" />
                            <i className="tp-line tp-line-b" />
                            <i className="tp-card tp-card-a" />
                            <i className="tp-card tp-card-b" />
                          </span>
                          <span className="theme-card-copy">
                            <strong>{themeLabel(id)} <em>{active && <Check size={13} />}</em></strong>
                            <span>{t(`settings.theme.${id}Hint`)}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="setting-grid">
                  <div className="setting-block">
                    <span className="field-label">{t('settings.density')}</span>
                    <div className="segmented">
                      {(['comfortable', 'compact'] as const).map((d) => (
                        <button key={d} type="button" className={`btn btn-sm ${settings.density === d ? 'is-active' : ''}`.trim()} onClick={() => void patchSettings({ density: d })}>
                          <span>{t(`settings.density.${d}`)}</span>
                        </button>
                      ))}
                    </div>
                    <p className="field-hint">{t('settings.densityHint')}</p>
                  </div>

                  <div className="setting-block">
                    <span className="field-label">{t('settings.motion')}</span>
                    <div className="segmented">
                      {(['full', 'reduced'] as const).map((m) => (
                        <button key={m} type="button" className={`btn btn-sm ${settings.motion === m ? 'is-active' : ''}`.trim()} onClick={() => void patchSettings({ motion: m })}>
                          <span>{t(`settings.motion.${m}`)}</span>
                        </button>
                      ))}
                    </div>
                    <p className="field-hint">{t('settings.motionHint')}</p>
                  </div>
                </div>

                <div className="setting-block">
                  <div className="toggle-row">
                    <span className="toggle-row-icon"><SlidersHorizontal size={18} /></span>
                    <div className="toggle-row-copy">
                      <strong>{t('settings.fx')}</strong>
                      <span>{t('settings.fxHint')}</span>
                    </div>
                    <Switch checked={settings.backgroundFx} onChange={(v) => void patchSettings({ backgroundFx: v })} label={t('settings.fx')} />
                  </div>
                </div>
              </section>
            </Reveal>

          </div>
        )}

        {/* ───────────────────────────── Language */}
        {tab === 'language' && (
          <div className="settings-stack">
            <Reveal>
              <section className="panel">
                <header className="panel-head">
                  <div>
                    <h3>{t('settings.language.title')}</h3>
                    <p>{t('settings.language.sub')}</p>
                  </div>
                  <span className="panel-index">01</span>
                </header>

                <div className="setting-block">
                  <span className="field-label">{t('settings.language.label')}</span>
                  <div className="theme-grid theme-grid-two">
                    {LANGUAGE_OPTIONS.map((opt) => {
                      const active = settings.language === opt.id;
                      return (
                        <button key={opt.id} type="button" className={`btn lang-card ${active ? 'is-active' : ''}`.trim()} onClick={() => void patchSettings({ language: opt.id })} aria-pressed={active}>
                          <span className="lang-badge">{opt.badge}</span>
                          <span className="theme-card-copy">
                            <strong>{t(opt.label)} <em>{active && <Check size={13} />}</em></strong>
                            <span>{opt.locale}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="field-hint">{t('settings.language.hint')}</p>
                </div>

                <div className="form-grid two">
                  <div className="field">
                    <span className="field-label">{t('settings.currency.label')}</span>
                    <div className="segmented">
                      {(['BRL', 'USD', 'EUR'] as Currency[]).map((c) => (
                        <button key={c} type="button" className={`btn btn-sm ${settings.currency === c ? 'is-active' : ''}`.trim()} onClick={() => void changeCurrency(c)}>
                          <span>{c} · {currencySymbol(c, language)}</span>
                        </button>
                      ))}
                    </div>
                    <p className="field-hint">{t('settings.currency.hint')}</p>
                  </div>

                  <div className="field">
                    <span className="field-label">{t('settings.weekStart.label')}</span>
                    <div className="segmented">
                      {weekStartOptions.map((opt) => (
                        <button key={opt.value} type="button" className={`btn btn-sm ${settings.weekStart === opt.value ? 'is-active' : ''}`.trim()} onClick={() => void patchSettings({ weekStart: opt.value })}>
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                    <p className="field-hint">{t('settings.weekStart.hint')}</p>
                  </div>
                </div>
              </section>
            </Reveal>

          </div>
        )}

        {/* ───────────────────────────── Modules & defaults */}
        {tab === 'modules' && (
          <div className="settings-stack">
            <Reveal>
              <section className="panel">
                <header className="panel-head">
                  <div>
                    <h3>{t('settings.modules.title')}</h3>
                    <p>{t('settings.modules.sub')}</p>
                  </div>
                  <span className="panel-index">01</span>
                </header>
                <div className="toggle-list">
                  {MODULES.map(({ key, icon }) => (
                    <RowToggle
                      key={key}
                      icon={icon}
                      title={t(`settings.modules.${key}`)}
                      hint={t(`settings.modules.${key}Hint`)}
                      checked={settings.modules[key]}
                      onChange={(value) => void patchSettings({ modules: { ...settings.modules, [key]: value } })}
                    />
                  ))}
                </div>
              </section>
            </Reveal>

            <Reveal delay={80}>
              <section className="panel">
                <header className="panel-head">
                  <div>
                    <h3>{t('settings.defaults.title')}</h3>
                    <p>{t('settings.defaults.sub')}</p>
                  </div>
                  <span className="panel-index">02</span>
                </header>

                <div className="defaults-grid">
                  <div className="field">
                    <span className="field-label">{t('settings.defaults.calendarView')}</span>
                    <div className="segmented">
                      {(['month', 'week'] as const).map((v) => (
                        <button key={v} type="button" className={`btn btn-sm ${settings.calendarDefaultView === v ? 'is-active' : ''}`.trim()} onClick={() => void patchSettings({ calendarDefaultView: v })}>
                          <span>{t(`calendar.${v}`)}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="field">
                    <span className="field-label">{t('settings.defaults.financeTab')}</span>
                    <select value={settings.defaultFinanceTab} onChange={(e) => void patchSettings({ defaultFinanceTab: e.target.value as SettingsType['defaultFinanceTab'] })}>
                      <option value="overview">{t('settings.defaults.overview')}</option>
                      <option value="transactions">{t('settings.defaults.transactions')}</option>
                      <option value="employees">{t('settings.defaults.employees')}</option>
                    </select>
                  </label>

                  <label className="field">
                    <span className="field-label">{t('settings.defaults.marketingTab')}</span>
                    <select value={settings.defaultMarketingTab} onChange={(e) => void patchSettings({ defaultMarketingTab: e.target.value as SettingsType['defaultMarketingTab'] })}>
                      <option value="pipeline">{t('settings.defaults.pipeline')}</option>
                      <option value="calendar">{t('settings.defaults.calendarEditorial')}</option>
                      <option value="campaigns">{t('settings.defaults.campaigns')}</option>
                    </select>
                  </label>

                  <div className="field">
                    <span className="field-label">{t('settings.defaults.workHours')}</span>
                    <div className="work-hours">
                      <label>
                        <span>{t('common.start')}</span>
                        <select
                          value={settings.workStart}
                          onChange={(e) => {
                            const start = Number(e.target.value);
                            const end = Math.max(settings.workEnd, start + 1);
                            void patchSettings({ workStart: start, workEnd: Math.min(24, end) });
                          }}
                        >
                          {HOURS.slice(0, 23).map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
                        </select>
                      </label>
                      <label>
                        <span>{t('common.end')}</span>
                        <select
                          value={settings.workEnd}
                          onChange={(e) => void patchSettings({ workEnd: Number(e.target.value) })}
                        >
                          {HOURS.filter((h) => h > settings.workStart).map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
                        </select>
                      </label>
                    </div>
                    <small className="field-hint">{t('settings.defaults.workHoursHint', { start: settings.workStart, end: settings.workEnd })}</small>
                  </div>
                </div>
              </section>
            </Reveal>
          </div>
        )}

        {/* ───────────────────────────── Notifications */}
        {tab === 'notifications' && (
          <Reveal>
            <section className="panel">
              <header className="panel-head">
                <div>
                  <h3>{t('settings.notifications.title')}</h3>
                  <p>{t('settings.notifications.sub')}</p>
                </div>
                <span className="panel-index">01</span>
              </header>
              <div className="toggle-list">
                {NOTIFICATIONS.map(({ key, icon }) => (
                  <RowToggle
                    key={key}
                    icon={icon}
                    title={t(`settings.notifications.${key}`)}
                    hint={t(`settings.notifications.${key}Hint`)}
                    checked={settings.notifications[key]}
                    onChange={(value) => void patchSettings({ notifications: { ...settings.notifications, [key]: value } })}
                  />
                ))}
              </div>
              <div className="notif-note">
                <Bell size={15} />
                <span>{t('settings.notifications.note')}</span>
                {notifTotal !== null && <strong>{notifTotal}</strong>}
              </div>
            </section>
          </Reveal>
        )}

        {/* ───────────────────────────── Account & data */}
        {tab === 'account' && (
          <div className="settings-stack">
            <Reveal>
              <section className="panel">
                <header className="panel-head">
                  <div>
                    <h3>{t('settings.account.title')}</h3>
                    <p>{t('settings.account.sub')}</p>
                  </div>
                  <span className="panel-index">01</span>
                </header>

                {user && (
                  <div className="account-card">
                    <Avatar name={user.name} src={user.avatar} color={user.statusColor} size={56} />
                    <div className="account-card-copy">
                      <strong>{user.name}</strong>
                      <span>{user.role || t('profile.blank')}</span>
                    </div>
                    <button type="button" className="btn" onClick={() => navigate('/perfil')}>
                      <span>{t('settings.account.profileBtn')}</span><ArrowRight size={15} />
                    </button>
                  </div>
                )}

                <div className="account-emails">
                  <div>
                    <span className="field-label">{t('settings.account.email')}</span>
                    <strong>{user?.loginEmail}</strong>
                  </div>
                  <div>
                    <span className="field-label">{t('settings.account.recovery')}</span>
                    <strong><ShieldCheck size={15} /> {user?.recoveryEmail}</strong>
                    <small>{t('settings.account.recoveryHint')}</small>
                  </div>
                </div>
              </section>
            </Reveal>

            <div className="settings-two">
              <Reveal delay={60}>
                <section className="panel export-panel">
                  <span className="export-icon"><Download size={22} /></span>
                  <h3>{t('settings.account.exportTitle')}</h3>
                  <p>{t('settings.account.exportHint')}</p>
                  <button type="button" className="btn btn-primary" onClick={() => void exportData()} disabled={exporting}>
                    {exporting ? <LoaderCircle size={16} className="spin" /> : <Download size={16} />}
                    <span>{t('settings.account.exportBtn')}</span>
                  </button>
                </section>
              </Reveal>

              <Reveal delay={120}>
                <section className="panel about-panel">
                  <span className="about-brand"><LogoMark size={40} /><Wordmark /></span>
                  <p>{t('settings.account.aboutText')}</p>
                  <div className="about-meta">
                    <span>{t('settings.account.version')}</span>
                    <strong>{t('settings.account.credit')}</strong>
                  </div>
                </section>
              </Reveal>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
