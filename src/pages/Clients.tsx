import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Building2, CalendarDays, Coins, Mail, Pencil, Phone, Plus, Search, Trash2, Wallet, Wrench,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { Pill } from '../components/Pill';
import { useApp } from '../context/AppContext';
import { fmtDate } from '../lib/dates';
import { PALETTE } from '../lib/format';
import type { Client, ClientStatus } from '../types';

const STATUSES: ClientStatus[] = ['active', 'onboarding', 'paused', 'churned'];
const STATUS_COLORS: Record<ClientStatus, string> = {
  active: '#a8f06a',
  onboarding: '#7cb8ff',
  paused: '#ffc66d',
  churned: '#ff8a7a',
};

interface ClientForm {
  company: string;
  name: string;
  email: string;
  phone: string;
  status: ClientStatus;
  segment: string;
  monthlyFee: string;
  budget: string;
  services: string;
  tools: string;
  tags: string;
  contractStart: string;
  contractEnd: string;
  notes: string;
  color: string;
}

const emptyForm = (): ClientForm => ({
  company: '', name: '', email: '', phone: '', status: 'active', segment: '',
  monthlyFee: '', budget: '', services: '', tools: '', tags: '',
  contractStart: '', contractEnd: '', notes: '', color: PALETTE[0],
});

function toForm(client: Client | null): ClientForm {
  if (!client) return emptyForm();
  return {
    company: client.company || '',
    name: client.name || '',
    email: client.email || '',
    phone: client.phone || '',
    status: client.status || 'active',
    segment: client.segment || '',
    monthlyFee: String(client.monthlyFee || ''),
    budget: String(client.budget || ''),
    services: (client.services || []).join(', '),
    tools: (client.tools || []).join(', '),
    tags: (client.tags || []).join(', '),
    contractStart: client.contractStart || '',
    contractEnd: client.contractEnd || '',
    notes: client.notes || '',
    color: client.color || PALETTE[0],
  };
}

function parseMoneyBR(raw: string): number {
  const cleaned = raw.replace(/[^\d,.]/g, '').replace(/\./g, '').replace(',', '.');
  const value = Number(cleaned);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/* ────────────────────────────────────────────── Client editor */
function ClientModal({
  client, onClose, onSave,
}: {
  client: Client | null;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const { t } = useApp();
  const [form, setForm] = useState<ClientForm>(() => toForm(client));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = <K extends keyof ClientForm>(key: K, value: ClientForm[K]) => setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!form.company.trim()) {
      setError(t('clients.company'));
      return;
    }
    setSaving(true);
    try {
      await onSave({
        company: form.company.trim(),
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        status: form.status,
        segment: form.segment.trim(),
        monthlyFee: parseMoneyBR(form.monthlyFee),
        budget: parseMoneyBR(form.budget),
        services: form.services,
        tools: form.tools,
        tags: form.tags,
        contractStart: form.contractStart || null,
        contractEnd: form.contractEnd || null,
        notes: form.notes.trim(),
        color: form.color,
      });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={client ? t('clients.edit') : t('clients.new')}
      subtitle={t('clients.sub')}
      onClose={onClose}
      size="lg"
      footer={(
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="client-form" className="btn btn-primary" disabled={saving}>
            <span>{saving ? t('common.saving') : t('common.save')}</span>
          </button>
        </>
      )}
    >
      <form id="client-form" className="form" onSubmit={submit}>
        <div className="client-color-row">
          <span className="field-label">{t('common.color')}</span>
          <div className="client-colors">
            {PALETTE.map((color) => (
              <button
                key={color}
                type="button"
                className={`btn swatch ${form.color === color ? 'is-selected' : ''}`.trim()}
                style={{ backgroundColor: color }}
                onClick={() => set('color', color)}
                aria-label={color}
              />
            ))}
          </div>
        </div>

        <div className="form-grid two">
          <label className="field">
            <span className="field-label">{t('clients.company')} *</span>
            <input value={form.company} onChange={(e) => set('company', e.target.value)} maxLength={140} autoFocus required />
          </label>
          <label className="field">
            <span className="field-label">{t('clients.contact')}</span>
            <input value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={140} />
          </label>
          <label className="field">
            <span className="field-label">E-mail</span>
            <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} maxLength={160} />
          </label>
          <label className="field">
            <span className="field-label">Telefone</span>
            <input value={form.phone} onChange={(e) => set('phone', e.target.value)} maxLength={60} />
          </label>
          <label className="field">
            <span className="field-label">{t('clients.status')}</span>
            <select value={form.status} onChange={(e) => set('status', e.target.value as ClientStatus)}>
              {STATUSES.map((status) => <option key={status} value={status}>{t(`clients.status.${status}`)}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('clients.segment')}</span>
            <input value={form.segment} onChange={(e) => set('segment', e.target.value)} maxLength={100} />
          </label>
          <label className="field">
            <span className="field-label">{t('clients.monthlyFee')} (BRL)</span>
            <input inputMode="decimal" value={form.monthlyFee} onChange={(e) => set('monthlyFee', e.target.value)} placeholder="0,00" />
          </label>
          <label className="field">
            <span className="field-label">{t('clients.budget')} (BRL)</span>
            <input inputMode="decimal" value={form.budget} onChange={(e) => set('budget', e.target.value)} placeholder="0,00" />
          </label>
          <label className="field">
            <span className="field-label">{t('clients.contractStart')}</span>
            <input type="date" value={form.contractStart} onChange={(e) => set('contractStart', e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">{t('clients.contractEnd')}</span>
            <input type="date" value={form.contractEnd} onChange={(e) => set('contractEnd', e.target.value)} />
          </label>
        </div>

        <label className="field">
          <span className="field-label">{t('clients.services')}</span>
          <input value={form.services} onChange={(e) => set('services', e.target.value)} placeholder={t('clients.servicesHint')} />
          <small className="field-hint">{t('clients.servicesHint')}</small>
        </label>
        <label className="field">
          <span className="field-label">{t('clients.tools')}</span>
          <input value={form.tools} onChange={(e) => set('tools', e.target.value)} placeholder={t('clients.toolsHint')} />
          <small className="field-hint">{t('clients.toolsHint')}</small>
        </label>
        <label className="field">
          <span className="field-label">{t('clients.tags')}</span>
          <input value={form.tags} onChange={(e) => set('tags', e.target.value)} placeholder={t('clients.tagsHint')} />
          <small className="field-hint">{t('clients.tagsHint')}</small>
        </label>
        <label className="field">
          <span className="field-label">{t('clients.notes')}</span>
          <textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={4} maxLength={1600} />
        </label>

        {error && <div className="form-error" role="alert">{error}</div>}
      </form>
    </Modal>
  );
}

/* ────────────────────────────────────────────── Clients page */
export function Clients() {
  const { t, toast, confirm, money, number, language } = useApp();
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ClientStatus | 'all'>('all');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [sort, setSort] = useState<'name' | 'fee' | 'budget'>('name');
  const [editing, setEditing] = useState<Client | 'new' | null>(null);

  const load = () => {
    api<{ clients: Client[] }>('/api/clients')
      .then((data) => setClients(data.clients || []))
      .catch((err) => toast(errorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const allServices = useMemo(() => {
    const set = new Set<string>();
    clients.forEach((c) => (c.services || []).forEach((s) => set.add(s)));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [clients]);

  const stats = useMemo(() => {
    const active = clients.filter((c) => c.status === 'active');
    return {
      total: clients.length,
      active: active.length,
      mrr: active.reduce((s, c) => s + (c.monthlyFee || 0), 0),
      budget: active.reduce((s, c) => s + (c.budget || 0), 0),
    };
  }, [clients]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = clients.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (serviceFilter !== 'all' && !(c.services || []).some((s) => s.toLowerCase() === serviceFilter.toLowerCase())) return false;
      if (!q) return true;
      return [c.company, c.name, c.segment, c.email, c.phone, ...(c.services || []), ...(c.tools || []), ...(c.tags || [])]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
    return filtered.sort((a, b) => {
      if (sort === 'fee') return (b.monthlyFee || 0) - (a.monthlyFee || 0);
      if (sort === 'budget') return (b.budget || 0) - (a.budget || 0);
      return a.company.localeCompare(b.company);
    });
  }, [clients, search, statusFilter, serviceFilter, sort]);

  const save = async (payload: Record<string, unknown>) => {
    const isNew = editing === 'new';
    const id = isNew ? null : (editing as Client)?.id;
    const data = await api<{ clients: Client[] }>(isNew ? '/api/clients' : `/api/clients/${id}`, {
      method: isNew ? 'POST' : 'PUT',
      body: payload,
    });
    setClients(data.clients || []);
    setEditing(null);
    toast(isNew ? t('clients.new') : t('common.saved'), 'success');
  };

  const remove = async (client: Client) => {
    const ok = await confirm({ title: t('clients.deleteConfirm'), message: client.company, danger: true, confirmLabel: t('common.delete') });
    if (!ok) return;
    try {
      const data = await api<{ clients: Client[] }>(`/api/clients/${client.id}`, { method: 'DELETE' });
      setClients(data.clients || []);
      toast(t('common.deleted'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <div className="page clients-page">
      <PageHeader
        title={t('clients.title')}
        actions={(
          <>
            <span className="clients-count">{number(stats.total)} {t('clients.title').toLowerCase()}</span>
            <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
              <Plus size={16} /><span>{t('clients.new')}</span>
            </button>
          </>
        )}
      />
      <p className="page-sub">{t('clients.sub')}</p>

      <div className="clients-stats">
        <div className="kpi-card">
          <span className="kpi-icon"><Building2 size={18} /></span>
          <span className="kpi-label">{t('clients.total')}</span>
          <strong className="kpi-value">{number(stats.total)}</strong>
          <span className="kpi-foot">{number(stats.active)} {t('clients.activeCount').toLowerCase()}</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-icon"><Coins size={18} /></span>
          <span className="kpi-label">{t('clients.mrr')}</span>
          <strong className="kpi-value">{money(stats.mrr, { compact: true })}</strong>
          <span className="kpi-foot">{t('clients.status.active')}</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-icon"><Wallet size={18} /></span>
          <span className="kpi-label">{t('clients.managedBudget')}</span>
          <strong className="kpi-value">{money(stats.budget, { compact: true })}</strong>
          <span className="kpi-foot">{t('clients.budget')}</span>
        </div>
      </div>

      <div className="clients-toolbar panel">
        <div className="search-box grow">
          <Search size={15} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('clients.searchPlaceholder')} />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as ClientStatus | 'all')} aria-label={t('clients.status')}>
          <option value="all">{t('clients.allStatuses')}</option>
          {STATUSES.map((status) => <option key={status} value={status}>{t(`clients.status.${status}`)}</option>)}
        </select>
        <select value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)} aria-label={t('clients.services')}>
          <option value="all">{t('clients.allServices')}</option>
          {allServices.map((service) => <option key={service} value={service}>{service}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label={t('common.sort')}>
          <option value="name">{t('clients.sortName')}</option>
          <option value="fee">{t('clients.sortFee')}</option>
          <option value="budget">{t('clients.sortBudget')}</option>
        </select>
      </div>

      {loading ? (
        <div className="panel clients-loading">{t('common.loading')}</div>
      ) : visible.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={Building2}
            title={t('clients.empty')}
            text={t('clients.emptySub')}
            action={<button type="button" className="btn btn-primary" onClick={() => setEditing('new')}><Plus size={15} /><span>{t('clients.new')}</span></button>}
          />
        </div>
      ) : (
        <div className="clients-grid">
          {visible.map((client) => (
            <article key={client.id} className="client-card panel" style={{ ['--client-color' as string]: client.color || '#a8f06a' }}>
              <header className="client-card-head">
                <span className="client-logo" style={{ color: client.color || '#a8f06a' }}>
                  {client.company.slice(0, 2).toUpperCase()}
                </span>
                <div className="client-card-title">
                  <h3>{client.company}</h3>
                  <span>
                    {client.name || t('clients.contact')}
                    {client.segment && <em> · {client.segment}</em>}
                  </span>
                </div>
                <Pill color={STATUS_COLORS[client.status] || '#a8f06a'}>{t(`clients.status.${client.status}`)}</Pill>
              </header>

              <div className="client-card-money">
                <div>
                  <span>{t('clients.monthlyFee')}</span>
                  <strong>{money(client.monthlyFee)}</strong>
                </div>
                <div>
                  <span>{t('clients.budget')}</span>
                  <strong>{money(client.budget)}</strong>
                </div>
              </div>

              {(client.email || client.phone) && (
                <div className="client-card-contact">
                  {client.email && <span><Mail size={13} /> {client.email}</span>}
                  {client.phone && <span><Phone size={13} /> {client.phone}</span>}
                </div>
              )}

              {(client.contractStart || client.contractEnd) && (
                <div className="client-card-contract">
                  <CalendarDays size={13} />
                  <span>{client.contractStart ? fmtDate(client.contractStart, 'dd MMM yyyy', language) : '…'}</span>
                  <em>→</em>
                  <span>{client.contractEnd ? fmtDate(client.contractEnd, 'dd MMM yyyy', language) : '…'}</span>
                </div>
              )}

              {client.services.length > 0 && (
                <div className="client-card-list">
                  <span className="client-card-list-label">{t('clients.services')}</span>
                  <div className="client-chips">
                    {client.services.map((s, i) => <span key={`${s}-${i}`} className="client-chip">{s}</span>)}
                  </div>
                </div>
              )}
              {client.tools.length > 0 && (
                <div className="client-card-list">
                  <span className="client-card-list-label"><Wrench size={12} /> {t('clients.tools')}</span>
                  <div className="client-chips">
                    {client.tools.map((tool, i) => <span key={`${tool}-${i}`} className="client-chip is-tool">{tool}</span>)}
                  </div>
                </div>
              )}
              {client.tags.length > 0 && (
                <div className="client-chips is-tags">
                  {client.tags.map((tag, i) => <span key={`${tag}-${i}`} className="client-chip is-tag">#{tag}</span>)}
                </div>
              )}
              {client.notes && <p className="client-card-notes">{client.notes}</p>}

              <footer className="client-card-foot">
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEditing(client)}>
                  <Pencil size={14} /><span>{t('common.edit')}</span>
                </button>
                <button type="button" className="btn btn-sm btn-ghost row-delete" onClick={() => void remove(client)}>
                  <Trash2 size={14} /><span>{t('common.delete')}</span>
                </button>
              </footer>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <ClientModal
          client={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={save}
        />
      )}
    </div>
  );
}
