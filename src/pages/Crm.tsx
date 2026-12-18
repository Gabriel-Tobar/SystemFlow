import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight, CalendarDays, Check, Circle, GripVertical, Handshake, Mail, MessageCircle, Pencil, Phone,
  Plus, SlidersHorizontal, Trash2, Trophy, UserRound, X,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { Avatar } from '../components/Avatar';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { Pill } from '../components/Pill';
import { useApp } from '../context/AppContext';
import { fmtDate } from '../lib/dates';
import { PALETTE } from '../lib/format';
import type { TKey } from '../i18n';
import type { CrmActivity, CrmData, CrmDeal, CrmStage } from '../types';

const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
const ACTIVITY_KINDS = ['note', 'call', 'meeting', 'email', 'whatsapp', 'proposal', 'task'] as const;
const ACTIVITY_ICONS = {
  note: Circle, call: Phone, meeting: UserRound, email: Mail,
  whatsapp: MessageCircle, proposal: Handshake, task: Check,
};

interface DealForm {
  title: string;
  clientId: string;
  stageId: string;
  ownerId: string;
  value: string;
  priority: string;
  dueDate: string;
  notes: string;
}

function toDealForm(deal: CrmDeal | null, stageId: number | null): DealForm {
  return {
    title: deal?.title || '',
    clientId: String(deal?.clientId ?? ''),
    stageId: String(deal?.stageId ?? stageId ?? ''),
    ownerId: String(deal?.ownerId ?? ''),
    value: String(deal?.value ?? ''),
    priority: deal?.priority || 'medium',
    dueDate: deal?.dueDate || '',
    notes: deal?.notes || '',
  };
}

function DealModal({
  deal, stages, clients, users, defaultStageId, onClose, onSave,
}: {
  deal: CrmDeal | null;
  stages: CrmStage[];
  clients: { id: number; company: string }[];
  users: { id: number; name: string; avatar: string | null }[];
  defaultStageId: number | null;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const { t } = useApp();
  const [form, setForm] = useState<DealForm>(() => toDealForm(deal, defaultStageId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof DealForm>(key: K, value: DealForm[K]) => setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!form.title.trim()) { setError(t('crm.dealTitle')); return; }
    setSaving(true);
    try {
      await onSave({
        title: form.title.trim(),
        clientId: form.clientId ? Number(form.clientId) : null,
        stageId: form.stageId ? Number(form.stageId) : null,
        ownerId: form.ownerId ? Number(form.ownerId) : null,
        value: Number(form.value) || 0,
        priority: form.priority,
        dueDate: form.dueDate || null,
        notes: form.notes.trim(),
      });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={deal ? t('crm.editDeal') : t('crm.newDeal')}
      subtitle={t('crm.sub')}
      onClose={onClose}
      size="md"
      footer={(
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="deal-form" className="btn btn-primary" disabled={saving}>
            <span>{saving ? t('common.saving') : t('common.save')}</span>
          </button>
        </>
      )}
    >
      <form id="deal-form" className="form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">{t('crm.dealTitle')} *</span>
          <input value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={160} autoFocus required />
        </label>
        <div className="form-grid two">
          <label className="field">
            <span className="field-label">{t('crm.client')}</span>
            <select value={form.clientId} onChange={(e) => set('clientId', e.target.value)}>
              <option value="">{t('crm.noClient')}</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.company}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('crm.stageName')}</span>
            <select value={form.stageId} onChange={(e) => set('stageId', e.target.value)}>
              {stages.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('crm.owner')}</span>
            <select value={form.ownerId} onChange={(e) => set('ownerId', e.target.value)}>
              <option value="">{t('crm.noOwner')}</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('crm.value')} (BRL)</span>
            <input inputMode="decimal" value={form.value} onChange={(e) => set('value', e.target.value)} placeholder="0,00" />
          </label>
          <label className="field">
            <span className="field-label">{t('crm.activityKind')}</span>
            <select value={form.priority} onChange={(e) => set('priority', e.target.value)}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('crm.dueDate')}</span>
            <input type="date" value={form.dueDate} onChange={(e) => set('dueDate', e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span className="field-label">{t('crm.notes')}</span>
          <textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={3} maxLength={2000} />
        </label>
        {error && <div className="form-error" role="alert">{error}</div>}
      </form>
    </Modal>
  );
}

/* ────────────────────────────────────────────── Stage editor */
function StageModal({
  stage, onClose, onSave,
}: {
  stage: CrmStage | null;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const { t } = useApp();
  const [name, setName] = useState(stage?.name || '');
  const [color, setColor] = useState(stage?.color || PALETTE[0]);
  const [type, setType] = useState(stage?.isWon ? 'won' : stage?.isLost ? 'lost' : 'normal');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!name.trim()) { setError(t('crm.stageName')); return; }
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        color,
        isWon: type === 'won',
        isLost: type === 'lost',
      });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={stage ? t('crm.editStage') : t('crm.newStage')}
      subtitle={t('crm.sub')}
      onClose={onClose}
      size="sm"
      footer={(
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="stage-form" className="btn btn-primary" disabled={saving}>
            <span>{saving ? t('common.saving') : t('common.save')}</span>
          </button>
        </>
      )}
    >
      <form id="stage-form" className="form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">{t('crm.stageName')} *</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus required />
        </label>
        <label className="field">
          <span className="field-label">{t('crm.stageType')}</span>
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="normal">{t('crm.normal')}</option>
            <option value="won">{t('crm.won')}</option>
            <option value="lost">{t('crm.lost')}</option>
          </select>
        </label>
        <div>
          <span className="field-label">{t('common.color')}</span>
          <div className="crm-colors">
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                className={`btn swatch ${color === c ? 'is-selected' : ''}`.trim()}
                style={{ backgroundColor: c }}
                onClick={() => setColor(c)}
                aria-label={c}
              />
            ))}
          </div>
        </div>
        {error && <div className="form-error" role="alert">{error}</div>}
      </form>
    </Modal>
  );
}

/* ────────────────────────────────────────────── Activity editor */
function ActivityModal({
  deal, client, onClose, onSave,
}: {
  deal: CrmDeal | null;
  client: number | null;
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const { t } = useApp();
  const [kind, setKind] = useState<string>('note');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [happenedAt, setHappenedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!title.trim()) { setError(t('crm.activityTitle')); return; }
    setSaving(true);
    try {
      await onSave({
        kind, title: title.trim(), note: note.trim(), happenedAt,
        dealId: deal?.id || null, clientId: client,
      });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={t('crm.addActivity')}
      subtitle={deal ? deal.title : t('crm.activities')}
      onClose={onClose}
      size="sm"
      footer={(
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="activity-form" className="btn btn-primary" disabled={saving}>
            <span>{saving ? t('common.saving') : t('common.save')}</span>
          </button>
        </>
      )}
    >
      <form id="activity-form" className="form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">{t('crm.activityKind')}</span>
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            {ACTIVITY_KINDS.map((k) => <option key={k} value={k}>{t(`crm.kind.${k}`)}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="field-label">{t('crm.activityTitle')} *</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} autoFocus required />
        </label>
        <label className="field">
          <span className="field-label">{t('crm.activityNote')}</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1600} />
        </label>
        <label className="field">
          <span className="field-label">{t('crm.dueDate')}</span>
          <input type="date" value={happenedAt} onChange={(e) => setHappenedAt(e.target.value)} />
        </label>
        {error && <div className="form-error" role="alert">{error}</div>}
      </form>
    </Modal>
  );
}

/* ────────────────────────────────────────────── CRM page */
export function Crm() {
  const { t, toast, confirm, money, number, language } = useApp();
  const [data, setData] = useState<CrmData | null>(null);
  const [loading, setLoading] = useState(true);
  const [dealModal, setDealModal] = useState<{ deal: CrmDeal | null; stageId: number | null } | null>(null);
  const [stageModal, setStageModal] = useState<CrmStage | null | 'new'>(null);
  const [activityModal, setActivityModal] = useState<{ deal: CrmDeal | null; client: number | null } | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [overStage, setOverStage] = useState<number | null>(null);
  const [timelineFilter, setTimelineFilter] = useState('all');
  const [reordering, setReordering] = useState(false);

  const load = () => {
    api<CrmData>('/api/crm')
      .then(setData)
      .catch((err) => toast(errorMessage(err), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const stages = data?.stages || [];
  const deals = data?.deals || [];
  const activities = data?.activities || [];

  const stageById = useMemo(() => Object.fromEntries(stages.map((s) => [s.id, s])), [stages]);
  const stats = useMemo(() => {
    const stageOf = (d: CrmDeal) => (d.stageId ? stageById[d.stageId] : undefined);
    const open = deals.filter((d) => { const s = stageOf(d); return s && !s.isWon && !s.isLost; });
    const won = deals.filter((d) => stageOf(d)?.isWon);
    const lost = deals.filter((d) => stageOf(d)?.isLost);
    return {
      open: open.length,
      pipeline: open.reduce((s, d) => s + (d.value || 0), 0),
      won: won.length,
      wonValue: won.reduce((s, d) => s + (d.value || 0), 0),
      conversion: won.length + lost.length > 0 ? Math.round((won.length / (won.length + lost.length)) * 100) : 0,
    };
  }, [deals, stageById]);

  const visibleActivities = useMemo(() => {
    if (timelineFilter === 'all') return activities;
    return activities.filter((a) => a.clientId === Number(timelineFilter));
  }, [activities, timelineFilter]);

  const saveDeal = async (payload: Record<string, unknown>) => {
    if (!dealModal) return;
    const isNew = !dealModal.deal;
    const id = dealModal.deal?.id;
    await api<CrmData>(isNew ? '/api/crm/deals' : `/api/crm/deals/${id}`, {
      method: isNew ? 'POST' : 'PUT',
      body: payload,
    });
    setDealModal(null);
    load();
    toast(isNew ? t('crm.newDeal') : t('common.saved'), 'success');
  };

  const removeDeal = async (deal: CrmDeal) => {
    const ok = await confirm({ title: t('crm.deleteDealConfirm'), message: deal.title, danger: true, confirmLabel: t('common.delete') });
    if (!ok) return;
    try {
      await api(`/api/crm/deals/${deal.id}`, { method: 'DELETE' });
      load();
      toast(t('common.deleted'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const saveStage = async (payload: Record<string, unknown>) => {
    const isNew = stageModal === 'new';
    const id = isNew ? null : (stageModal as CrmStage)?.id;
    await api<CrmData>(isNew ? '/api/crm/stages' : `/api/crm/stages/${id}`, {
      method: isNew ? 'POST' : 'PUT',
      body: payload,
    });
    setStageModal(null);
    load();
    toast(t('common.saved'), 'success');
  };

  const removeStage = async (stage: CrmStage) => {
    const ok = await confirm({ title: t('crm.deleteStageConfirm'), message: stage.name, danger: true, confirmLabel: t('common.delete') });
    if (!ok) return;
    try {
      await api(`/api/crm/stages/${stage.id}`, { method: 'DELETE' });
      load();
      toast(t('common.deleted'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const moveStage = async (stageId: number, direction: -1 | 1) => {
    const index = stages.findIndex((s) => s.id === stageId);
    const next = index + direction;
    if (next < 0 || next >= stages.length || reordering) return;
    const ids = stages.map((s) => s.id);
    [ids[index], ids[next]] = [ids[next], ids[index]];
    setReordering(true);
    setData((prev) => (prev ? { ...prev, stages: prev.stages.map((s) => ({ ...s, position: ids.findIndex((id) => id === s.id) })) } : prev));
    try {
      const res = await api<CrmData>('/api/crm/stages/reorder', { method: 'PUT', body: { ids } });
      setData(res);
    } catch (err) {
      toast(errorMessage(err), 'error');
      load();
    } finally {
      setReordering(false);
    }
  };

  const dropDeal = async (stageId: number) => {
    setOverStage(null);
    if (!dragId) return;
    const deal = deals.find((d) => d.id === dragId);
    setDragId(null);
    if (!deal || deal.stageId === stageId) return;
    try {
      const res = await api<CrmData>(`/api/crm/deals/${deal.id}`, { method: 'PUT', body: { stageId } });
      setData(res);
    } catch (err) {
      toast(errorMessage(err), 'error');
      load();
    }
  };

  const saveActivity = async (payload: Record<string, unknown>) => {
    try {
      await api<CrmData>('/api/crm/activities', { method: 'POST', body: payload });
      setActivityModal(null);
      load();
      toast(t('crm.addActivity'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const removeActivity = async (activity: CrmActivity) => {
    try {
      await api(`/api/crm/activities/${activity.id}`, { method: 'DELETE' });
      load();
      toast(t('common.deleted'), 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const clientById = (id: number | null) => data?.clients.find((c) => c.id === id);

  if (loading || !data) {
    return <div className="page crm-page"><PageHeader title={t('crm.title')} /><div className="panel crm-loading">{t('common.loading')}</div></div>;
  }

  return (
    <div className="page crm-page">
      <PageHeader
        title={t('crm.title')}
        actions={(
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setStageModal('new')}>
              <SlidersHorizontal size={15} /><span>{t('crm.newStage')}</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setDealModal({ deal: null, stageId: stages[0]?.id || null })}>
              <Plus size={16} /><span>{t('crm.newDeal')}</span>
            </button>
          </>
        )}
      />
      <p className="page-sub">{t('crm.sub')}</p>

      <div className="crm-stats">
        <div className="kpi-card"><span className="kpi-icon"><Handshake size={18} /></span><span className="kpi-label">{t('crm.openDeals')}</span><strong className="kpi-value">{number(stats.open)}</strong></div>
        <div className="kpi-card"><span className="kpi-icon"><CoinsIcon /></span><span className="kpi-label">{t('crm.pipeline')}</span><strong className="kpi-value">{money(stats.pipeline, { compact: true })}</strong></div>
        <div className="kpi-card"><span className="kpi-icon"><Trophy size={18} /></span><span className="kpi-label">{t('crm.wonValue')}</span><strong className="kpi-value">{money(stats.wonValue, { compact: true })}</strong></div>
        <div className="kpi-card"><span className="kpi-icon"><Check size={18} /></span><span className="kpi-label">{t('crm.conversion')}</span><strong className="kpi-value">{number(stats.conversion)}%</strong></div>
      </div>

      <div className="crm-board">
        {stages.map((stage) => {
          const stageDeals = deals.filter((d) => d.stageId === stage.id);
          const total = stageDeals.reduce((s, d) => s + (d.value || 0), 0);
          return (
            <section
              key={stage.id}
              className={`crm-column ${overStage === stage.id ? 'is-over' : ''}`.trim()}
              style={{ ['--stage-color' as string]: stage.color || '#a8f06a' }}
              onDragOver={(e) => { e.preventDefault(); setOverStage(stage.id); }}
              onDragLeave={(e) => { if (e.currentTarget === e.target) setOverStage(null); }}
              onDrop={(e) => { e.preventDefault(); void dropDeal(stage.id); }}
            >
              <header className="crm-column-head">
                <div className="crm-column-title">
                  <span className="crm-stage-dot" />
                  <strong>{stage.name}</strong>
                  {stage.isWon && <Trophy size={13} />}
                  {stage.isLost && <X size={13} />}
                  <b>{stageDeals.length}</b>
                </div>
                <div className="crm-column-tools">
                  <button type="button" className="btn btn-icon btn-ghost btn-sm" onClick={() => void moveStage(stage.id, -1)} title="«" aria-label="«">«</button>
                  <button type="button" className="btn btn-icon btn-ghost btn-sm" onClick={() => void moveStage(stage.id, 1)} title="»" aria-label="»">»</button>
                  <button type="button" className="btn btn-icon btn-ghost btn-sm" onClick={() => setStageModal(stage)} title={t('crm.editStage')} aria-label={t('crm.editStage')}><Pencil size={13} /></button>
                  <button type="button" className="btn btn-icon btn-ghost btn-sm row-delete" onClick={() => void removeStage(stage)} title={t('crm.deleteStage')} aria-label={t('crm.deleteStage')}><Trash2 size={13} /></button>
                </div>
              </header>
              <div className="crm-column-total">{money(total, { compact: true })}</div>

              <div className="crm-deal-list">
                {stageDeals.map((deal) => (
                  <article
                    key={deal.id}
                    className={`crm-deal ${dragId === deal.id ? 'is-dragging' : ''}`.trim()}
                    draggable
                    onDragStart={() => setDragId(deal.id)}
                    onDragEnd={() => { setDragId(null); setOverStage(null); }}
                  >
                    <div className="crm-deal-top">
                      <GripVertical size={14} className="crm-grip" />
                      <strong>{deal.title}</strong>
                      <button type="button" className="crm-deal-edit" onClick={() => setDealModal({ deal, stageId: stage.id })} aria-label={t('crm.editDeal')}><Pencil size={13} /></button>
                    </div>
                    <div className="crm-deal-meta">
                      {deal.clientCompany && <span className="crm-deal-client" style={{ color: deal.clientColor || '#a8f06a' }}>{deal.clientCompany}</span>}
                      {deal.ownerName && <span className="crm-deal-owner"><Avatar name={deal.ownerName} src={deal.ownerAvatar} color="#a8f06a" size={20} />{deal.ownerName.split(' ')[0]}</span>}
                    </div>
                    <div className="crm-deal-bottom">
                      <strong className="crm-deal-value">{money(deal.value)}</strong>
                      <Pill color={deal.priority === 'urgent' ? '#ff8a7a' : deal.priority === 'high' ? '#ffc66d' : '#a8f06a'}>
                        {t(`priority.${deal.priority}`)}
                      </Pill>
                    </div>
                    <div className="crm-deal-foot">
                      {deal.dueDate && <span><CalendarDays size={12} /> {fmtDate(deal.dueDate, 'dd MMM', language)}</span>}
                      <span className="flex-spacer" />
                      <button type="button" className="crm-deal-add" onClick={() => setActivityModal({ deal, client: deal.clientId })} title={t('crm.addActivity')}><Plus size={13} /><span>{t('crm.activities')}</span></button>
                      <button type="button" className="crm-deal-del" onClick={() => void removeDeal(deal)} title={t('common.delete')} aria-label={t('common.delete')}><Trash2 size={13} /></button>
                    </div>
                  </article>
                ))}
                {stageDeals.length === 0 && <div className="crm-empty-column">{t('crm.noDeals')}</div>}
              </div>

              <button type="button" className="crm-add-deal" onClick={() => setDealModal({ deal: null, stageId: stage.id })}>
                <Plus size={14} /><span>{t('crm.addDeal')}</span>
              </button>
            </section>
          );
        })}
      </div>

      <section className="panel crm-timeline">
        <header className="panel-head">
          <div>
            <h3>{t('crm.activities')}</h3>
            <p>{t('crm.sub')}</p>
          </div>
          <div className="crm-timeline-actions">
            <select value={timelineFilter} onChange={(e) => setTimelineFilter(e.target.value)} aria-label={t('crm.client')}>
              <option value="all">{t('clients.allStatuses')}</option>
              {(data.clients || []).map((c) => <option key={c.id} value={c.id}>{c.company}</option>)}
            </select>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setActivityModal({ deal: null, client: timelineFilter === 'all' ? null : Number(timelineFilter) })}>
              <Plus size={14} /><span>{t('crm.addActivity')}</span>
            </button>
          </div>
        </header>

        {visibleActivities.length === 0 ? (
          <EmptyState icon={Handshake} title={t('crm.activities')} text={t('crm.noActivities')} compact />
        ) : (
          <div className="crm-timeline-list">
            {visibleActivities.map((activity) => {
              const Icon = ACTIVITY_ICONS[activity.kind as keyof typeof ACTIVITY_ICONS] || Circle;
              const client = clientById(activity.clientId);
              return (
                <div key={activity.id} className="crm-activity">
                  <span className="crm-activity-icon"><Icon size={15} /></span>
                  <div className="crm-activity-body">
                    <div className="crm-activity-top">
                      <strong>{activity.title}</strong>
                      <Pill color="#7cb8ff">{t(`crm.kind.${activity.kind}` as TKey)}</Pill>
                      <time>{fmtDate(activity.happenedAt, 'dd MMM yyyy', language)}</time>
                    </div>
                    <div className="crm-activity-meta">
                      {client && <span style={{ color: client.color || '#a8f06a' }}>{client.company}</span>}
                      {activity.dealTitle && <span><ArrowRight size={12} /> {activity.dealTitle}</span>}
                      {activity.authorName && <span>{activity.authorName}</span>}
                    </div>
                    {activity.note && <p>{activity.note}</p>}
                  </div>
                  <button type="button" className="btn btn-icon btn-ghost btn-sm row-delete" onClick={() => void removeActivity(activity)} aria-label={t('common.delete')}>
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {dealModal && (
        <DealModal
          deal={dealModal.deal}
          stages={stages}
          clients={data.clients || []}
          users={data.users || []}
          defaultStageId={dealModal.stageId}
          onClose={() => setDealModal(null)}
          onSave={saveDeal}
        />
      )}
      {stageModal !== null && (
        <StageModal
          stage={stageModal === 'new' ? null : stageModal}
          onClose={() => setStageModal(null)}
          onSave={saveStage}
        />
      )}
      {activityModal && (
        <ActivityModal
          deal={activityModal.deal}
          client={activityModal.client}
          onClose={() => setActivityModal(null)}
          onSave={saveActivity}
        />
      )}
    </div>
  );
}

function CoinsIcon() {
  return <Handshake size={18} />;
}
