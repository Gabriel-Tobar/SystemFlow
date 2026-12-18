import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle, Camera, Check, ChevronDown, ImageOff, LoaderCircle, Mail, MapPin, Phone, ShieldCheck, X,
} from 'lucide-react';
import { errorMessage } from '../api';
import { Avatar } from '../components/Avatar';
import { PageHeader } from '../components/PageHeader';
import { Reveal } from '../components/Reveal';
import { STATUS_ICON_NAMES, STATUS_ICONS } from '../components/icons';
import { useApp } from '../context/AppContext';
import type { TKey } from '../i18n';
import { fmtDate } from '../lib/dates';

const PRESETS: { key: 'available' | 'busy' | 'meeting' | 'focus' | 'away' | 'vacation'; icon: string }[] = [
  { key: 'available', icon: 'Circle' },
  { key: 'busy', icon: 'Clock' },
  { key: 'meeting', icon: 'Users' },
  { key: 'focus', icon: 'Focus' },
  { key: 'away', icon: 'Coffee' },
  { key: 'vacation', icon: 'Plane' },
];

const STATUS_EMOJIS = [
  '🚀', '🔥', '💚', '✨', '🎯', '💡', '🎨', '🎧', '💻', '📞', '📝', '📅',
  '☕', '🍕', '🌙', '😴', '🏖️', '✈️', '🏠', '🧠', '⚡', '🙌', '👀', '🤝',
];

const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

function StatusGlyph({ value, size = 14 }: { value: string; size?: number }) {
  const Icon = STATUS_ICONS[value as keyof typeof STATUS_ICONS];
  if (Icon) return <Icon size={size} />;
  return <span className="status-emoji-glyph" aria-hidden="true">{value || '💬'}</span>;
}

async function fileToAvatar(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('read-failed'));
    reader.readAsDataURL(file);
  });
  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const size = 512;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(dataUrl); return; }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.fillStyle = '#0e120f';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.87));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function Profile() {
  const { user, t, language, updateProfile, toast } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);

  const [name, setName] = useState(user?.name || '');
  const [loginEmail, setLoginEmail] = useState(user?.loginEmail || '');
  const [role, setRole] = useState(user?.role || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [location, setLocation] = useState(user?.location || '');
  const [avatar, setAvatar] = useState<string | null>(user?.avatar || null);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState('');

  const [statusOpen, setStatusOpen] = useState(false);
  const [draftLabel, setDraftLabel] = useState(user?.statusLabel || '');
  const [draftIcon, setDraftIcon] = useState(user?.statusIcon || 'Circle');
  const [statusSaving, setStatusSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setLoginEmail(user.loginEmail);
    setRole(user.role);
    setBio(user.bio);
    setPhone(user.phone);
    setLocation(user.location);
    setAvatar(user.avatar || null);
    setStatusOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (!statusOpen) return;
    const onDown = (event: MouseEvent) => {
      if (statusRef.current && !statusRef.current.contains(event.target as Node)) setStatusOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setStatusOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [statusOpen]);

  if (!user) return null;

  const savedLabel = user.statusLabel || t('profile.statusEmpty');
  const savedIcon = user.statusIcon || 'Circle';
  const currentPresetLabel = (key: (typeof PRESETS)[number]['key']) => t(`profile.statusPreset.${key}`);

  const openStatusEditor = () => {
    if (!statusOpen) {
      setDraftLabel(user.statusLabel || '');
      setDraftIcon(user.statusIcon || 'Circle');
    }
    setStatusOpen((v) => !v);
  };

  const savedPayload = (overrides: Partial<Parameters<typeof updateProfile>[0]>) => ({
    name: user.name,
    loginEmail: user.loginEmail,
    role: user.role,
    bio: user.bio,
    phone: user.phone,
    location: user.location,
    avatar: user.avatar,
    statusLabel: user.statusLabel,
    statusIcon: user.statusIcon,
    ...overrides,
  });

  const saveStatus = async () => {
    if (statusSaving) return;
    setStatusSaving(true);
    try {
      const label = draftLabel.trim() || currentPresetLabel('available');
      const updated = await updateProfile(savedPayload({ statusLabel: label, statusIcon: draftIcon || 'Circle' }));
      setDraftLabel(updated.statusLabel);
      setDraftIcon(updated.statusIcon);
      setStatusOpen(false);
      toast(t('profile.statusSaved'));
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setStatusSaving(false);
    }
  };

  const applyPhoto = async (nextAvatar: string | null, message: string) => {
    if (photoBusy) return;
    setPhotoBusy(true);
    try {
      await updateProfile(savedPayload({ avatar: nextAvatar }));
      setAvatar(nextAvatar);
      toast(message, 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  const onPickPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast(t('profile.photoInvalid'), 'error'); return; }
    if (file.size > MAX_PHOTO_BYTES) { toast(t('profile.photoTooLarge'), 'error'); return; }
    try {
      const result = await fileToAvatar(file);
      await applyPhoto(result, t('profile.photoUpdated'));
    } catch {
      toast(t('profile.photoInvalid'), 'error');
    }
  };

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!name.trim()) { setError(t('profile.name')); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail.trim())) { setError(t('profile.accountEmail')); return; }
    setSaving(true);
    setError('');
    try {
      const updated = await updateProfile(savedPayload({
        name: name.trim(),
        loginEmail: loginEmail.trim(),
        role: role.trim(),
        bio: bio.trim(),
        phone: phone.trim(),
        location: location.trim(),
        avatar,
      }));
      setLoginEmail(updated.loginEmail);
      toast(t('profile.saved'));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page profile-page">
      <PageHeader title={t('profile.title')} />

      <Reveal className="profile-hero-reveal">
        <section className="panel profile-hero">
          <div className="profile-hero-top">
            <div className="profile-avatar-wrap">
              <button
                type="button"
                className="profile-avatar-btn"
                onClick={() => fileRef.current?.click()}
                aria-label={t('profile.changePhoto')}
                title={t('profile.changePhoto')}
                disabled={photoBusy}
              >
                <span className="profile-avatar-ring">
                  {avatar
                    ? <img src={avatar} alt={user.name} className="profile-avatar-img" />
                    : <Avatar name={name || user.name} color="var(--accent)" size={104} />}
                  <span className="profile-avatar-overlay" aria-hidden="true">
                    {photoBusy ? <LoaderCircle size={22} className="spin" /> : <Camera size={22} />}
                  </span>
                </span>
                <span className="profile-avatar-cam" aria-hidden="true"><Camera size={15} /></span>
              </button>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void onPickPhoto(e)} />

              <div className="profile-photo-actions">
                <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()} disabled={photoBusy}>
                  <Camera size={14} /><span>{t('profile.changePhoto')}</span>
                </button>
                {avatar && (
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => void applyPhoto(null, t('profile.photoRemoved'))} disabled={photoBusy}>
                    <ImageOff size={14} /><span>{t('profile.removePhoto')}</span>
                  </button>
                )}
              </div>
              <span className="profile-photo-hint">{t('profile.photoEasyHint')}</span>
            </div>

            <div className="profile-hero-copy">
              <h2>{name || user.name}</h2>
              <p className="profile-role">{role || t('profile.blank')}</p>

              <div className="status-editor-wrap" ref={statusRef}>
                <button
                  type="button"
                  className={`status-trigger ${statusOpen ? 'is-open' : ''}`.trim()}
                  onClick={openStatusEditor}
                  aria-expanded={statusOpen}
                  aria-haspopup="dialog"
                  title={t('profile.statusHint')}
                >
                  <span className="status-trigger-icon"><StatusGlyph value={savedIcon} size={14} /></span>
                  <span className="status-trigger-label">{savedLabel}</span>
                  <ChevronDown size={14} className="status-trigger-chevron" />
                </button>

                {statusOpen && (
                  <div className="status-popover" role="dialog" aria-label={t('profile.editStatus')}>
                    <header className="status-popover-head">
                      <div>
                        <h4>{t('profile.editStatus')}</h4>
                        <p>{t('profile.statusSub')}</p>
                      </div>
                      <button type="button" className="btn btn-icon btn-ghost btn-xs" onClick={() => setStatusOpen(false)} aria-label={t('common.close')}>
                        <X size={15} />
                      </button>
                    </header>

                    <label className="field">
                      <span className="field-label">{t('profile.statusLabel')}</span>
                      <span className="input-with-icon status-input-icon">
                        <StatusGlyph value={draftIcon} size={15} />
                        <input
                          value={draftLabel}
                          onChange={(e) => setDraftLabel(e.target.value)}
                          placeholder={t('profile.statusPlaceholder')}
                          maxLength={48}
                          autoFocus
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void saveStatus(); } }}
                        />
                      </span>
                    </label>

                    <div className="field">
                      <span className="field-label">{t('profile.statusEmojis')}</span>
                      <div className="status-emoji-grid">
                        {STATUS_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            className={`btn status-emoji ${draftIcon === emoji ? 'is-active' : ''}`.trim()}
                            onClick={() => setDraftIcon(emoji)}
                            aria-pressed={draftIcon === emoji}
                            aria-label={emoji}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="field">
                      <span className="field-label">{t('profile.statusIcons')}</span>
                      <div className="icon-picker">
                        {STATUS_ICON_NAMES.map((iconName) => {
                          const Icon = STATUS_ICONS[iconName];
                          const active = draftIcon === iconName;
                          return (
                            <button
                              key={iconName}
                              type="button"
                              className={`btn icon-choice ${active ? 'is-active' : ''}`.trim()}
                              onClick={() => setDraftIcon(iconName)}
                              title={t(`icon.${iconName}` as TKey)}
                              aria-label={t(`icon.${iconName}` as TKey)}
                              aria-pressed={active}
                            >
                              <Icon size={17} />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="field">
                      <span className="field-label">{t('profile.statusTitle')}</span>
                      <div className="status-presets">
                        {PRESETS.map((preset) => {
                          const Icon = STATUS_ICONS[preset.icon];
                          const label = currentPresetLabel(preset.key);
                          const active = draftIcon === preset.icon && draftLabel === label;
                          return (
                            <button
                              key={preset.key}
                              type="button"
                              className={`btn status-preset ${active ? 'is-active' : ''}`.trim()}
                              onClick={() => { setDraftLabel(label); setDraftIcon(preset.icon); }}
                            >
                              <Icon size={14} />
                              <span>{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <footer className="status-popover-foot">
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setStatusOpen(false)}>
                        <span>{t('common.cancel')}</span>
                      </button>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => void saveStatus()} disabled={statusSaving}>
                        {statusSaving ? <LoaderCircle size={14} className="spin" /> : <Check size={14} />}
                        <span>{statusSaving ? t('common.saving') : t('profile.statusSave')}</span>
                      </button>
                    </footer>
                  </div>
                )}
              </div>

              {bio && <p className="profile-bio">{bio}</p>}
            </div>
          </div>

          <div className="profile-meta">
            <div className="profile-meta-row"><Mail size={15} /><div><span>{t('profile.accountEmail')}</span><strong>{loginEmail || user.loginEmail}</strong></div></div>
            {user.recoveryEmail && user.recoveryEmail.toLowerCase() !== (loginEmail || '').toLowerCase() && (
              <div className="profile-meta-row"><ShieldCheck size={15} /><div><span>{t('profile.recoveryEmail')}</span><strong>{user.recoveryEmail}</strong></div></div>
            )}
            <div className="profile-meta-row"><Phone size={15} /><div><span>{t('profile.phone')}</span><strong>{phone || t('profile.blank')}</strong></div></div>
            <div className="profile-meta-row"><MapPin size={15} /><div><span>{t('profile.location')}</span><strong>{location || t('profile.blank')}</strong></div></div>
            <div className="profile-since">{t('profile.memberSince', { date: fmtDate(user.createdAt, language === 'en' || language === 'es' ? 'MMMM yyyy' : "MMMM 'de' yyyy", language) })}</div>
          </div>
        </section>
      </Reveal>

      <Reveal delay={60}>
        <section className="panel">
          <header className="panel-head">
            <div>
              <h3>{t('profile.editTitle')}</h3>
              <p>{t('profile.editSub')}</p>
            </div>
          </header>

          <form className="form" onSubmit={saveProfile}>
            <div className="form-grid two">
              <label className="field">
                <span className="field-label">{t('profile.name')}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={90} required />
              </label>
              <label className="field">
                <span className="field-label">{t('profile.role')}</span>
                <input value={role} onChange={(e) => setRole(e.target.value)} maxLength={120} />
              </label>
              <label className="field">
                <span className="field-label">{t('profile.accountEmail')}</span>
                <input type="email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} maxLength={160} required />
                <small className="field-hint">{t('profile.accountEmailHint')}</small>
              </label>
              <label className="field">
                <span className="field-label">{t('profile.recoveryEmail')}</span>
                <input value={user.recoveryEmail} readOnly disabled className="is-readonly" />
                <small className="field-hint">{t('profile.recoveryHint')}</small>
              </label>
              <label className="field">
                <span className="field-label">{t('profile.phone')}</span>
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+55 (11) 99999-0000" maxLength={60} />
              </label>
              <label className="field">
                <span className="field-label">{t('profile.location')}</span>
                <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="São Paulo, Brasil" maxLength={120} />
              </label>
            </div>
            <label className="field">
              <span className="field-label">{t('profile.bio')}</span>
              <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder={t('profile.bioPlaceholder')} maxLength={600} />
            </label>

            {error && <div className="form-error" role="alert"><AlertCircle size={15} /><span>{error}</span></div>}

            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}
                <span>{saving ? t('common.saving') : t('profile.save')}</span>
              </button>
            </div>
          </form>
        </section>
      </Reveal>
    </div>
  );
}
