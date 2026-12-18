import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check, Clock3, Mail, Pencil, Plus, Search, ShieldCheck, Trash2, UserRoundCog, UserRoundX, UsersRound,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { Avatar } from '../components/Avatar';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { Pill } from '../components/Pill';
import { Switch } from '../components/Switch';
import { useApp } from '../context/AppContext';
import { fmtDate } from '../lib/dates';
import type { User } from '../types';

type UserView = User & { createdAt?: string };

interface UserForm {
  name: string;
  loginEmail: string;
  recoveryEmail: string;
  role: string;
  bio: string;
  phone: string;
  location: string;
  statusLabel: string;
  password: string;
  isAdmin: boolean;
  approved: boolean;
}

const emptyForm = (): UserForm => ({
  name: '', loginEmail: '', recoveryEmail: '', role: '', bio: '', phone: '', location: '',
  statusLabel: 'Disponível', password: '', isAdmin: false, approved: true,
});

function toForm(user: UserView | null): UserForm {
  if (!user) return emptyForm();
  return {
    name: user.name || '',
    loginEmail: user.loginEmail || '',
    recoveryEmail: user.recoveryEmail || '',
    role: user.role || '',
    bio: user.bio || '',
    phone: user.phone || '',
    location: user.location || '',
    statusLabel: user.statusLabel || 'Disponível',
    password: '',
    isAdmin: Boolean(user.isAdmin),
    approved: Boolean(user.approved),
  };
}

/* ────────────────────────────────────────────── User editor */
function UserModal({
  user, onClose, onSave,
}: {
  user: UserView | null;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const { t } = useApp();
  const [form, setForm] = useState<UserForm>(() => toForm(user));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof UserForm>(key: K, value: UserForm[K]) => setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (form.name.trim().length < 2 || !form.loginEmail.trim() || (!user && form.password.length < 6)) {
      setError(t('pending.required'));
      return;
    }
    setSaving(true);
    try {
      await onSave({
        name: form.name.trim(),
        loginEmail: form.loginEmail.trim(),
        recoveryEmail: form.recoveryEmail.trim() || form.loginEmail.trim(),
        role: form.role.trim(),
        bio: form.bio.trim(),
        phone: form.phone.trim(),
        location: form.location.trim(),
        statusLabel: form.statusLabel.trim() || 'Disponível',
        password: form.password,
        isAdmin: form.isAdmin,
        approved: form.approved,
      });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={user ? t('users.edit') : t('users.new')}
      subtitle={t('users.sub')}
      onClose={onClose}
      size="lg"
      footer={(
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="user-form" className="btn btn-primary" disabled={saving}>
            <span>{saving ? t('common.saving') : t('common.save')}</span>
          </button>
        </>
      )}
    >
      <form id="user-form" className="form" onSubmit={submit}>
        <div className="users-editor-head">
          <Avatar name={form.name || '?'} color="#a8f06a" size={48} />
          <div>
            <strong>{form.name || t('users.new')}</strong>
            <span>{form.loginEmail || '—'}</span>
          </div>
        </div>

        <div className="form-grid two">
          <label className="field">
            <span className="field-label">{t('pending.name')} *</span>
            <input value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={120} autoFocus required />
          </label>
          <label className="field">
            <span className="field-label">{t('users.role')}</span>
            <input value={form.role} onChange={(e) => set('role', e.target.value)} maxLength={120} />
          </label>
          <label className="field">
            <span className="field-label">E-mail de acesso *</span>
            <input type="email" value={form.loginEmail} onChange={(e) => set('loginEmail', e.target.value)} maxLength={160} required />
          </label>
          <label className="field">
            <span className="field-label">E-mail de recuperação</span>
            <input type="email" value={form.recoveryEmail} onChange={(e) => set('recoveryEmail', e.target.value)} maxLength={160} />
          </label>
          <label className="field">
            <span className="field-label">Telefone</span>
            <input value={form.phone} onChange={(e) => set('phone', e.target.value)} maxLength={60} />
          </label>
          <label className="field">
            <span className="field-label">Localização</span>
            <input value={form.location} onChange={(e) => set('location', e.target.value)} maxLength={120} />
          </label>
          <label className="field">
            <span className="field-label">{t('users.statusLabel')}</span>
            <input value={form.statusLabel} onChange={(e) => set('statusLabel', e.target.value)} maxLength={48} />
          </label>
          <label className="field">
            <span className="field-label">{t('users.password')}{!user ? ' *' : ''}</span>
            <input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} autoComplete="new-password" placeholder={user ? t('users.passwordOptional') : ''} />
            <small className="field-hint">{t('users.passwordHint')}</small>
          </label>
        </div>

        <label className="field">
          <span className="field-label">Bio</span>
          <textarea value={form.bio} onChange={(e) => set('bio', e.target.value)} rows={3} maxLength={600} />
        </label>

        <div className="users-switches">
          <div className="users-switch-row">
            <Switch checked={form.isAdmin} onChange={(v) => set('isAdmin', v)} label={t('users.isAdmin')} />
            <div>
              <strong>{t('users.isAdmin')}</strong>
              <small>{t('users.isAdminHint')}</small>
            </div>
          </div>
          <div className="users-switch-row">
            <Switch checked={form.approved} onChange={(v) => set('approved', v)} label={t('users.requiresApproval')} />
            <div>
              <strong>{t('users.requiresApproval')}</strong>
              <small>{t('users.requiresApprovalHint')}</small>
            </div>
          </div>
        </div>

        {error && <div className="form-error" role="alert">{error}</div>}
      </form>
    </Modal>
  );
}

/* ────────────────────────────────────────────── Users page */
export function UsersPage() {
  const { t, user: me, toast, confirm, language } = useApp();
  const [users, setUsers] = useState<UserView[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [canManage, setCanManage] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pending' | 'active' | 'admins'>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<UserView | 'new' | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = () => {
    api<{ users: UserView[]; pending: number; canManage: boolean; currentUserId: number }>('/api/users')
      .then((data) => {
        setUsers(data.users || []);
        setPendingCount(Number(data.pending) || 0);
        setCanManage(Boolean(data.canManage));
      })
      .catch((err) => toast(errorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'pending' && u.approved) return false;
      if (filter === 'active' && !u.approved) return false;
      if (filter === 'admins' && !u.isAdmin) return false;
      if (!q) return true;
      return [u.name, u.loginEmail, u.role, u.location].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [users, filter, search]);

  const approve = async (target: UserView) => {
    if (busyId) return;
    setBusyId(target.id);
    try {
      const res = await api<{ users: UserView[] }>(`/api/users/${target.id}/approve`, { method: 'POST' });
      setUsers(res.users || []);
      setPendingCount((c) => Math.max(0, c - 1));
      toast(t('users.approveDone'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const kick = async (target: UserView) => {
    const ok = await confirm({ title: t('users.kickConfirm', { name: target.name }), danger: true, confirmLabel: t('users.kick') });
    if (!ok) return;
    try {
      const res = await api<{ users: UserView[] }>(`/api/users/${target.id}/kick`, { method: 'POST' });
      setUsers(res.users || []);
      load();
      toast(t('users.waiting'), 'info');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const remove = async (target: UserView) => {
    const ok = await confirm({ title: t('users.deleteConfirm', { name: target.name }), danger: true, confirmLabel: t('common.delete') });
    if (!ok) return;
    try {
      const res = await api<{ users: UserView[] }>(`/api/users/${target.id}`, { method: 'DELETE' });
      setUsers(res.users || []);
      toast(t('common.deleted'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const save = async (payload: Record<string, unknown>) => {
    const isNew = editing === 'new';
    const id = isNew ? null : (editing as UserView)?.id;
    await api<{ users: UserView[] }>(isNew ? '/api/users' : `/api/users/${id}`, {
      method: isNew ? 'POST' : 'PUT',
      body: payload,
    });
    setEditing(null);
    load();
    toast(isNew ? t('users.created') : t('common.saved'), 'success');
  };

  if (!canManage) {
    return (
      <div className="page users-page">
        <PageHeader title={t('users.title')} />
        <div className="panel"><EmptyState icon={ShieldCheck} title={t('users.readOnly')} text={t('users.sub')} /></div>
      </div>
    );
  }

  const pendingUsers = users.filter((u) => !u.approved);

  return (
    <div className="page users-page">
      <PageHeader
        title={t('users.title')}
        actions={(
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            <Plus size={16} /><span>{t('users.new')}</span>
          </button>
        )}
      />
      <p className="page-sub">{t('users.sub')}</p>

      {pendingUsers.length > 0 && (
        <section className="users-pending panel">
          <header className="panel-head">
            <div>
              <h3><Clock3 size={16} /> {t('users.pending')}</h3>
              <p>{t('pending.text', { name: '' }).trim()}</p>
            </div>
            <Pill color="#ffc66d">{pendingCount}</Pill>
          </header>
          <div className="users-pending-list">
            {pendingUsers.map((target) => (
              <div key={target.id} className="users-pending-item">
                <Avatar name={target.name} src={target.avatar} color="#ffc66d" size={40} />
                <div className="users-pending-copy">
                  <strong>{target.name}</strong>
                  <span><Mail size={12} /> {target.loginEmail}</span>
                  {target.createdAt && <small>{fmtDate(target.createdAt, 'dd MMM yyyy · HH:mm', language)}</small>}
                </div>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => void approve(target)} disabled={busyId === target.id}>
                  <Check size={14} /><span>{t('users.approve')}</span>
                </button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEditing(target)} title={t('users.edit')} aria-label={t('users.edit')}>
                  <Pencil size={14} />
                </button>
                <button type="button" className="btn btn-sm btn-ghost row-delete" onClick={() => void remove(target)} title={t('common.delete')} aria-label={t('common.delete')}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="users-toolbar panel">
        <div className="tabs no-border">
          <button type="button" className={`tab-btn ${filter === 'all' ? 'is-active' : ''}`.trim()} onClick={() => setFilter('all')}>{t('users.all')}</button>
          <button type="button" className={`tab-btn ${filter === 'active' ? 'is-active' : ''}`.trim()} onClick={() => setFilter('active')}>{t('users.active')}</button>
          <button type="button" className={`tab-btn ${filter === 'pending' ? 'is-active' : ''}`.trim()} onClick={() => setFilter('pending')}>{t('users.pending')} {pendingCount > 0 && <b>{pendingCount}</b>}</button>
          <button type="button" className={`tab-btn ${filter === 'admins' ? 'is-active' : ''}`.trim()} onClick={() => setFilter('admins')}>{t('users.admins')}</button>
        </div>
        <div className="search-box">
          <Search size={15} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('common.search')} />
        </div>
      </div>

      {loading ? (
        <div className="panel users-loading">{t('common.loading')}</div>
      ) : visible.length === 0 ? (
        <div className="panel"><EmptyState icon={UsersRound} title={t('users.empty')} text={t('users.sub')} compact /></div>
      ) : (
        <div className="users-grid">
          {visible.map((target) => {
            const isSelf = target.id === me?.id;
            return (
              <article key={target.id} className={`user-card panel ${target.approved ? '' : 'is-pending'}`.trim()}>
                <header className="user-card-head">
                  <Avatar name={target.name} src={target.avatar} color={target.statusColor || '#a8f06a'} size={46} />
                  <div className="user-card-copy">
                    <strong>{target.name} {isSelf && <em>({t('chat.you')})</em>}</strong>
                    <span>{target.role || target.statusLabel}</span>
                  </div>
                  <div className="user-card-badges">
                    {target.isAdmin && <Pill color="#a8f06a"><ShieldCheck size={11} /> {t('users.adminBadge')}</Pill>}
                    <Pill color={target.approved ? '#7bdc9b' : '#ffc66d'}>
                      {target.approved ? t('users.approved') : t('users.waiting')}
                    </Pill>
                  </div>
                </header>

                <div className="user-card-info">
                  <span><Mail size={13} /> {target.loginEmail}</span>
                  {target.recoveryEmail && target.recoveryEmail !== target.loginEmail && <span><Mail size={13} /> {target.recoveryEmail}</span>}
                  {target.phone && <span>{target.phone}</span>}
                  {target.location && <span>{target.location}</span>}
                </div>
                {target.bio && <p className="user-card-bio">{target.bio}</p>}
                {target.createdAt && <small className="user-card-date">{fmtDate(target.createdAt, 'dd MMM yyyy', language)}</small>}

                <footer className="user-card-actions">
                  {!target.approved && (
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => void approve(target)} disabled={busyId === target.id}>
                      <Check size={14} /><span>{t('users.approve')}</span>
                    </button>
                  )}
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEditing(target)}>
                    <Pencil size={14} /><span>{t('users.edit')}</span>
                  </button>
                  {!isSelf && target.approved && (
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => void kick(target)}>
                      <UserRoundX size={14} /><span>{t('users.kick')}</span>
                    </button>
                  )}
                  {!isSelf && (
                    <button type="button" className="btn btn-sm btn-ghost row-delete" onClick={() => void remove(target)}>
                      <Trash2 size={14} /><span>{t('common.delete')}</span>
                    </button>
                  )}
                  {target.isAdmin && <span className="user-card-shield"><UserRoundCog size={14} /></span>}
                </footer>
              </article>
            );
          })}
        </div>
      )}

      {editing && (
        <UserModal
          user={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      )}
    </div>
  );
}
