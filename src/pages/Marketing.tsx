import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  addDays, addMonths, eachDayOfInterval, endOfMonth, endOfWeek, isSameMonth, isToday, startOfMonth, startOfWeek,
} from 'date-fns';
import {
  AlertCircle, CalendarDays, CalendarRange, Check, ChevronLeft, ChevronRight, Columns3, Eye, GripVertical, Heart,
  Megaphone, MousePointerClick, Pencil, Plus, Target, Trash2, TrendingUp, X,
} from 'lucide-react';
import { api, del, errorMessage, post as postApi, put } from '../api';
import { Avatar } from '../components/Avatar';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { Pill } from '../components/Pill';
import { Reveal } from '../components/Reveal';
import { channelIcon } from '../components/icons';
import { useApp } from '../context/AppContext';
import { capitalize, fmtDate, safeDate, toDateInput } from '../lib/dates';
import {
  CHANNEL_COLORS, CHANNELS, currencySymbol, formatMoneyInput, fromDisplayMoney, hexToRgba, PALETTE, parseMoneyInput, POST_FORMATS,
} from '../lib/format';
import type { Campaign, Employee, MarketingData, Post } from '../types';

type MarketingTab = 'pipeline' | 'calendar' | 'campaigns';

const POST_STATUSES: Post['status'][] = ['idea', 'draft', 'scheduled', 'published'];
const CAMPAIGN_STATUSES: Campaign['status'][] = ['planning', 'active', 'paused', 'completed'];
const STATUS_COLORS: Record<Post['status'], string> = {
  idea: '#b9a4ff',
  draft: '#7cb8ff',
  scheduled: '#ffc66d',
  published: '#7bdc9b',
};
const CAMPAIGN_STATUS_COLORS: Record<Campaign['status'], string> = {
  planning: '#b9a4ff',
  active: '#7bdc9b',
  paused: '#ffc66d',
  completed: '#9aa39c',
};
const METRIC_COLORS = ['#a8f06a', '#7cb8ff', '#f7a8d8', '#ffc66d', '#b9a4ff'];

const pad = (n: number) => String(n).padStart(2, '0');
const todayStr = () => toDateInput(new Date());

const parseAmount = parseMoneyInput;

interface PostPayload {
  title: string;
  channel: string;
  format: string;
  status: Post['status'];
  scheduledAt: string;
  campaignId: number | null;
  assigneeId: number | null;
  caption: string;
  likes: number;
  reach: number;
  clicks: number;
}

interface CampaignPayload {
  name: string;
  objective: string;
  channel: string;
  budget: number;
  spent: number;
  startDate: string | null;
  endDate: string | null;
  status: Campaign['status'];
  color: string;
}

/* ────────────────────────────────────────────── Post modal */
function PostModal({
  post, presetStatus, presetDate, campaigns, employees, onClose, onSave, onDelete,
}: {
  post: Post | null;
  presetStatus?: Post['status'];
  presetDate?: string;
  campaigns: Campaign[];
  employees: Employee[];
  onClose: () => void;
  onSave: (payload: PostPayload) => Promise<void>;
  onDelete?: () => void;
}) {
  const { t } = useApp();
  const [title, setTitle] = useState(post?.title || '');
  const [channel, setChannel] = useState(post?.channel || 'Instagram');
  const [format, setFormat] = useState(post?.format || POST_FORMATS[0]);
  const [status, setStatus] = useState<Post['status']>(post?.status || presetStatus || 'idea');
  const [scheduledAt, setScheduledAt] = useState(
    post?.scheduledAt || `${presetDate || todayStr()}T10:00`,
  );
  const [campaignId, setCampaignId] = useState<string>(post?.campaignId ? String(post.campaignId) : '');
  const [assigneeId, setAssigneeId] = useState<string>(post?.assigneeId ? String(post.assigneeId) : '');
  const [caption, setCaption] = useState(post?.caption || '');
  const [likes, setLikes] = useState(post ? String(post.likes) : '');
  const [reach, setReach] = useState(post ? String(post.reach) : '');
  const [clicks, setClicks] = useState(post ? String(post.clicks) : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const formats = useMemo(() => (POST_FORMATS.includes(format) ? POST_FORMATS : [format, ...POST_FORMATS]), [format]);
  const channels = useMemo(() => (CHANNELS.includes(channel) ? CHANNELS : [channel, ...CHANNELS]), [channel]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) { setError(t('marketing.post.title')); return; }
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(scheduledAt)) { setError(t('marketing.post.schedule')); return; }
    const toInt = (v: string) => {
      const n = parseInt(v.replace(/\D/g, ''), 10);
      return Number.isFinite(n) && n > 0 ? n : 0;
    };
    setSaving(true);
    setError('');
    try {
      await onSave({
        title: title.trim(),
        channel,
        format,
        status,
        scheduledAt: scheduledAt.slice(0, 16),
        campaignId: campaignId ? Number(campaignId) : null,
        assigneeId: assigneeId ? Number(assigneeId) : null,
        caption: caption.trim(),
        likes: toInt(likes),
        reach: toInt(reach),
        clicks: toInt(clicks),
      });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={post ? t('marketing.post.editTitle') : t('marketing.post.newTitle')}
      onClose={onClose}
      size="lg"
      footer={
        <>
          {post && onDelete && (
            <button type="button" className="btn btn-danger" onClick={onDelete}><Trash2 size={15} /><span>{t('marketing.post.delete')}</span></button>
          )}
          <span className="flex-spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}><span>{t('common.cancel')}</span></button>
          <button type="submit" form="post-form" className="btn btn-primary" disabled={saving}>
            {saving ? <span>{t('common.saving')}</span> : <><Check size={16} /><span>{post ? t('common.saveChanges') : t('common.create')}</span></>}
          </button>
        </>
      }
    >
      <form id="post-form" className="form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">{t('marketing.post.title')}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('marketing.post.titlePlaceholder')} autoFocus maxLength={180} />
        </label>

        <div className="form-grid two">
          <label className="field">
            <span className="field-label">{t('marketing.post.channel')}</span>
            <select value={channel} onChange={(e) => setChannel(e.target.value)}>
              {channels.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('marketing.post.format')}</span>
            <select value={format} onChange={(e) => setFormat(e.target.value)}>
              {formats.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('marketing.post.status')}</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as Post['status'])}>
              {POST_STATUSES.map((s) => <option key={s} value={s}>{t(`marketing.status.${s}`)}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('marketing.post.schedule')}</span>
            <input type="datetime-local" value={scheduledAt.slice(0, 16)} onChange={(e) => setScheduledAt(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">{t('marketing.post.campaign')}</span>
            <select value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
              <option value="">{t('marketing.post.noCampaign')}</option>
              {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('marketing.post.assignee')}</span>
            <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">{t('tasks.unassigned')}</option>
              {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
            </select>
          </label>
        </div>

        <label className="field">
          <span className="field-label">{t('marketing.post.caption')}</span>
          <textarea rows={3} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder={t('marketing.post.captionPlaceholder')} maxLength={2200} />
        </label>

        <div className="field metrics-field">
          <span className="field-label">{t('marketing.post.metrics')}</span>
          <p className="field-hint">{t('marketing.post.metricsHint')}</p>
          <div className="form-grid three">
            <label className="field">
              <span className="field-label field-sublabel"><Heart size={13} /> {t('marketing.post.likes')}</span>
              <input inputMode="numeric" value={likes} onChange={(e) => setLikes(e.target.value)} placeholder="0" />
            </label>
            <label className="field">
              <span className="field-label field-sublabel"><Eye size={13} /> {t('marketing.post.reach')}</span>
              <input inputMode="numeric" value={reach} onChange={(e) => setReach(e.target.value)} placeholder="0" />
            </label>
            <label className="field">
              <span className="field-label field-sublabel"><MousePointerClick size={13} /> {t('marketing.post.clicks')}</span>
              <input inputMode="numeric" value={clicks} onChange={(e) => setClicks(e.target.value)} placeholder="0" />
            </label>
          </div>
        </div>

        {error && <div className="form-error" role="alert"><AlertCircle size={15} /><span>{error}</span></div>}
      </form>
    </Modal>
  );
}

/* ────────────────────────────────────────────── Campaign modal */
function CampaignModal({
  campaign, onClose, onSave, onDelete,
}: {
  campaign: Campaign | null;
  onClose: () => void;
  onSave: (payload: CampaignPayload) => Promise<void>;
  onDelete?: () => void;
}) {
  const { t, settings, language } = useApp();
  const currency = settings.currency;
  const [name, setName] = useState(campaign?.name || '');
  const [objective, setObjective] = useState(campaign?.objective || '');
  const [channel, setChannel] = useState(campaign?.channel || 'Instagram');
  const [budget, setBudget] = useState(campaign ? formatMoneyInput(campaign.budget, currency) : '');
  const [spent, setSpent] = useState(campaign ? formatMoneyInput(campaign.spent, currency) : '');
  const [startDate, setStartDate] = useState(campaign?.startDate || '');
  const [endDate, setEndDate] = useState(campaign?.endDate || '');
  const [status, setStatus] = useState<Campaign['status']>(campaign?.status || 'planning');
  const [color, setColor] = useState(campaign?.color || PALETTE[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const channels = useMemo(() => (CHANNELS.includes(channel) ? CHANNELS : [channel, ...CHANNELS]), [channel]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) { setError(t('marketing.campaign.name')); return; }
    if (startDate && endDate && endDate < startDate) { setError(t('marketing.campaign.period')); return; }
    const parsedBudget = budget.trim() ? parseAmount(budget) : 0;
    const parsedSpent = spent.trim() ? parseAmount(spent) : 0;
    if (!Number.isFinite(parsedBudget) || parsedBudget < 0 || !Number.isFinite(parsedSpent) || parsedSpent < 0) {
      setError(t('marketing.campaign.budget'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        name: name.trim(),
        objective: objective.trim(),
        channel,
        budget: Math.round(fromDisplayMoney(parsedBudget, currency) * 100) / 100,
        spent: Math.round(fromDisplayMoney(parsedSpent, currency) * 100) / 100,
        startDate: startDate || null,
        endDate: endDate || null,
        status,
        color,
      });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={campaign ? t('marketing.campaign.editTitle') : t('marketing.campaign.newTitle')}
      onClose={onClose}
      size="lg"
      footer={
        <>
          {campaign && onDelete && (
            <button type="button" className="btn btn-danger" onClick={onDelete}><Trash2 size={15} /><span>{t('marketing.campaign.delete')}</span></button>
          )}
          <span className="flex-spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}><span>{t('common.cancel')}</span></button>
          <button type="submit" form="campaign-form" className="btn btn-primary" disabled={saving}>
            {saving ? <span>{t('common.saving')}</span> : <><Check size={16} /><span>{campaign ? t('common.saveChanges') : t('common.create')}</span></>}
          </button>
        </>
      }
    >
      <form id="campaign-form" className="form" onSubmit={submit}>
        <div className="form-grid two">
          <label className="field">
            <span className="field-label">{t('marketing.campaign.name')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('marketing.campaign.namePlaceholder')} autoFocus maxLength={160} />
          </label>
          <label className="field">
            <span className="field-label">{t('marketing.campaign.objective')}</span>
            <input value={objective} onChange={(e) => setObjective(e.target.value)} placeholder={t('marketing.campaign.objectivePlaceholder')} maxLength={400} />
          </label>
          <label className="field">
            <span className="field-label">{t('marketing.campaign.channel')}</span>
            <select value={channel} onChange={(e) => setChannel(e.target.value)}>
              {channels.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('marketing.campaign.status')}</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as Campaign['status'])}>
              {CAMPAIGN_STATUSES.map((s) => <option key={s} value={s}>{t(`marketing.campaign.status.${s}`)}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('marketing.campaign.budget')}</span>
            <span className="input-prefix">
              <i>{currencySymbol(currency, language)}</i>
              <input inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="0,00" />
            </span>
            <small className="field-hint">{t('finance.tx.amountHint', { currency })}</small>
          </label>
          <label className="field">
            <span className="field-label">{t('marketing.campaign.spent')}</span>
            <span className="input-prefix">
              <i>{currencySymbol(currency, language)}</i>
              <input inputMode="decimal" value={spent} onChange={(e) => setSpent(e.target.value)} placeholder="0,00" />
            </span>
          </label>
          <label className="field">
            <span className="field-label">{t('marketing.campaign.start')}</span>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">{t('marketing.campaign.end')}</span>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </label>
        </div>
        <div className="field">
          <span className="field-label">{t('marketing.campaign.color')}</span>
          <div className="swatch-row">
            {PALETTE.map((c) => (
              <button key={c} type="button" className={`btn swatch ${color.toLowerCase() === c ? 'is-selected' : ''}`.trim()} style={{ backgroundColor: c }} onClick={() => setColor(c)} aria-label={c} title={c}>
                {color.toLowerCase() === c && <Check size={14} />}
              </button>
            ))}
          </div>
        </div>
        {error && <div className="form-error" role="alert"><AlertCircle size={15} /><span>{error}</span></div>}
      </form>
    </Modal>
  );
}

/* ────────────────────────────────────────────── Page */
export function Marketing() {
  const { t, settings, language, money, number, percent, toast, confirm } = useApp();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState<MarketingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<MarketingTab>(() => {
    const requested = searchParams.get('tab');
    if (requested === 'pipeline' || requested === 'calendar' || requested === 'campaigns') return requested;
    return settings.defaultMarketingTab;
  });
  const [postModal, setPostModal] = useState<{ post: Post | null; status?: Post['status']; date?: string } | null>(null);
  const [campaignModal, setCampaignModal] = useState<{ campaign: Campaign | null } | null>(null);
  const [cursor, setCursor] = useState<Date>(() => new Date());
  const [dayModal, setDayModal] = useState<Date | null>(null);
  const [dragPostId, setDragPostId] = useState<number | null>(null);
  const [dropStatus, setDropStatus] = useState<Post['status'] | null>(null);
  const [dropDay, setDropDay] = useState<string | null>(null);
  const dragRef = useRef<Post | null>(null);

  useEffect(() => {
    let active = true;
    api<MarketingData>('/api/marketing')
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) toast(errorMessage(err), 'error'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [toast]);

  const posts = data?.posts || [];
  const campaigns = data?.campaigns || [];
  const employees = data?.employees || [];

  const now = new Date();
  const currentKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;

  const stats = useMemo(() => {
    const scheduled = posts.filter((p) => p.status === 'scheduled').length;
    const publishedMonth = posts.filter((p) => p.status === 'published' && p.scheduledAt.slice(0, 7) === currentKey);
    const reachMonth = publishedMonth.reduce((acc, p) => acc + p.reach, 0);
    const withReach = publishedMonth.filter((p) => p.reach > 0);
    const engagement = withReach.length > 0
      ? withReach.reduce((acc, p) => acc + (p.reach > 0 ? (p.likes + p.clicks) / p.reach : 0), 0) / withReach.length
      : 0;
    return { scheduled, publishedMonth: publishedMonth.length, reachMonth, engagement };
  }, [posts, currentKey]);

  const campaignById = useMemo(() => Object.fromEntries(campaigns.map((c) => [c.id, c])) as Record<number, Campaign>, [campaigns]);

  const weekStartsOn = settings.weekStart;
  const monthStart = startOfMonth(cursor);
  const gridStart = startOfWeek(monthStart, { weekStartsOn });
  const gridEnd = endOfWeek(endOfMonth(cursor), { weekStartsOn });
  const calDays = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const weekdayRef = startOfWeek(new Date(2024, 0, 7), { weekStartsOn });
  const weekdayLabels = Array.from({ length: 7 }, (_, i) => fmtDate(addDays(weekdayRef, i), 'EEE', language).replace('.', ''));

  const postsByDay = useMemo(() => {
    const map = new Map<string, Post[]>();
    [...posts].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)).forEach((p) => {
      const key = p.scheduledAt.slice(0, 10);
      const list = map.get(key) || [];
      list.push(p);
      map.set(key, list);
    });
    return map;
  }, [posts]);

  /* ── CRUD */
  const savePost = async (payload: PostPayload) => {
    if (postModal?.post) {
      const res = await put<MarketingData>(`/api/posts/${postModal.post.id}`, payload);
      setData(res);
      toast(t('marketing.post.updated'));
    } else {
      const res = await postApi<MarketingData>('/api/posts', payload);
      setData(res);
      toast(t('marketing.post.created'));
    }
    setPostModal(null);
  };

  const deletePost = async () => {
    if (!postModal?.post) return;
    const target = postModal.post;
    const ok = await confirm({ title: t('marketing.post.confirmDelete', { name: target.title }), message: t('marketing.post.confirmDeleteMsg'), confirmLabel: t('common.delete'), danger: true });
    if (!ok) return;
    try {
      const res = await del<MarketingData>(`/api/posts/${target.id}`);
      setPostModal(null);
      setData(res);
      toast(t('marketing.post.deleted'));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const updatePostFields = async (post: Post, patch: Partial<PostPayload>) => {
    const previous = data;
    setData((prev) => (prev ? { ...prev, posts: prev.posts.map((p) => (p.id === post.id ? { ...p, ...patch } : p)) } : prev));
    try {
      const res = await put<MarketingData>(`/api/posts/${post.id}`, patch);
      setData(res);
      toast(t('marketing.post.updated'));
    } catch (err) {
      if (previous) setData(previous);
      toast(errorMessage(err), 'error');
    }
  };

  const saveCampaign = async (payload: CampaignPayload) => {
    if (campaignModal?.campaign) {
      const res = await put<MarketingData>(`/api/campaigns/${campaignModal.campaign.id}`, payload);
      setData(res);
      toast(t('marketing.campaign.updated'));
    } else {
      const res = await postApi<MarketingData>('/api/campaigns', payload);
      setData(res);
      toast(t('marketing.campaign.created'));
    }
    setCampaignModal(null);
  };

  const removeCampaign = async (campaign: Campaign) => {
    const ok = await confirm({ title: t('marketing.campaign.confirmDelete', { name: campaign.name }), message: t('marketing.campaign.confirmDeleteMsg'), confirmLabel: t('common.delete'), danger: true });
    if (!ok) return;
    try {
      const res = await del<MarketingData>(`/api/campaigns/${campaign.id}`);
      setCampaignModal(null);
      setData(res);
      toast(t('marketing.campaign.deleted'));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const deleteCampaign = async () => {
    if (campaignModal?.campaign) await removeCampaign(campaignModal.campaign);
  };

  /* ── Drag & drop helpers */
  const clearDrag = () => {
    dragRef.current = null;
    setDragPostId(null);
    setDropStatus(null);
    setDropDay(null);
  };

  const startDrag = (event: DragEvent, postItem: Post) => {
    event.stopPropagation();
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', `post:${postItem.id}`);
    dragRef.current = postItem;
    setDragPostId(postItem.id);
  };

  const handlePipelineDragOver = (event: DragEvent, status: Post['status']) => {
    const dragged = dragRef.current;
    if (!dragged || dragged.status === status) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dropStatus !== status) setDropStatus(status);
  };

  const handlePipelineDrop = (event: DragEvent, status: Post['status']) => {
    event.preventDefault();
    const dragged = dragRef.current;
    if (dragged && dragged.status !== status) {
      void updatePostFields(dragged, { status });
    }
    clearDrag();
  };

  const handleDayDragOver = (event: DragEvent, dayStr: string) => {
    if (!dragRef.current) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dropDay !== dayStr) setDropDay(dayStr);
  };

  const handleDayDrop = (event: DragEvent, day: Date) => {
    event.preventDefault();
    const dragged = dragRef.current;
    const dayStr = toDateInput(day);
    if (dragged && dragged.scheduledAt.slice(0, 10) !== dayStr) {
      const time = dragged.scheduledAt.slice(11, 16) || '10:00';
      void updatePostFields(dragged, { scheduledAt: `${dayStr}T${time}` });
    }
    clearDrag();
  };

  if (loading || !data) {
    return <div className="page-loading"><span className="spinner" /><span>{t('common.loading')}</span></div>;
  }

  const dayPosts = dayModal ? (postsByDay.get(toDateInput(dayModal)) || []) : [];

  const openDayPost = (postItem: Post) => {
    setDayModal(null);
    setPostModal({ post: postItem });
  };

  return (
    <div className="page marketing-page">
      <PageHeader
        title={t('marketing.title')}
        actions={
          <>
            <button type="button" className="btn" onClick={() => setCampaignModal({ campaign: null })}>
              <Target size={16} /><span>{t('marketing.newCampaign')}</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setPostModal({ post: null })}>
              <Plus size={16} /><span>{t('marketing.newPost')}</span>
            </button>
          </>
        }
      />

      <div className="mk-stats">
        <Reveal delay={20}>
          <article className="mk-stat lift">
            <span className="mk-stat-icon" style={{ color: '#ffc66d', backgroundColor: hexToRgba('#ffc66d', 0.12) }}><CalendarDays size={18} /></span>
            <div>
              <span className="mk-stat-label">{t('marketing.stat.scheduled')}</span>
              <strong>{number(stats.scheduled)}</strong>
              <small>{t('marketing.stat.scheduledSub')}</small>
            </div>
          </article>
        </Reveal>
        <Reveal delay={60}>
          <article className="mk-stat lift">
            <span className="mk-stat-icon" style={{ color: '#7bdc9b', backgroundColor: hexToRgba('#7bdc9b', 0.12) }}><TrendingUp size={18} /></span>
            <div>
              <span className="mk-stat-label">{t('marketing.stat.published')}</span>
              <strong>{number(stats.publishedMonth)}</strong>
              <small>{t('marketing.stat.publishedSub')}</small>
            </div>
          </article>
        </Reveal>
        <Reveal delay={100}>
          <article className="mk-stat lift">
            <span className="mk-stat-icon" style={{ color: '#7cb8ff', backgroundColor: hexToRgba('#7cb8ff', 0.12) }}><Eye size={18} /></span>
            <div>
              <span className="mk-stat-label">{t('marketing.stat.reach')}</span>
              <strong>{number(stats.reachMonth, true)}</strong>
              <small>{t('marketing.stat.reachSub')}</small>
            </div>
          </article>
        </Reveal>
        <Reveal delay={140}>
          <article className="mk-stat lift">
            <span className="mk-stat-icon" style={{ color: '#f7a8d8', backgroundColor: hexToRgba('#f7a8d8', 0.12) }}><Heart size={18} /></span>
            <div>
              <span className="mk-stat-label">{t('marketing.stat.engagement')}</span>
              <strong>{percent(stats.engagement, 1)}</strong>
              <small>{t('marketing.stat.engagementSub')}</small>
            </div>
          </article>
        </Reveal>
      </div>

      <div className="tabs" role="tablist" aria-label={t('marketing.title')}>
        <button type="button" role="tab" aria-selected={tab === 'pipeline'} className={`tab-btn ${tab === 'pipeline' ? 'is-active' : ''}`.trim()} onClick={() => setTab('pipeline')}>
          <Columns3 size={16} /><span>{t('marketing.tab.pipeline')}</span><em>{posts.length}</em>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'calendar'} className={`tab-btn ${tab === 'calendar' ? 'is-active' : ''}`.trim()} onClick={() => setTab('calendar')}>
          <CalendarRange size={16} /><span>{t('marketing.tab.calendar')}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'campaigns'} className={`tab-btn ${tab === 'campaigns' ? 'is-active' : ''}`.trim()} onClick={() => setTab('campaigns')}>
          <Target size={16} /><span>{t('marketing.tab.campaigns')}</span><em>{campaigns.length}</em>
        </button>
      </div>

      {/* ───────────────────────────── Pipeline */}
      {tab === 'pipeline' && (
        <div className="tab-panel" key="pipeline">
          <div className="mk-hint">
            <GripVertical size={15} />
            <span>{t('marketing.dragHint')}</span>
          </div>
          <div className="mk-pipeline">
            {POST_STATUSES.map((status) => {
              const items = posts.filter((p) => p.status === status);
              const color = STATUS_COLORS[status];
              const isOver = dropStatus === status;
              return (
                <section
                  key={status}
                  className={`mk-col ${isOver ? 'drag-over' : ''}`.trim()}
                  style={{ ['--mk-color' as string]: color }}
                  onDragOver={(e) => handlePipelineDragOver(e, status)}
                  onDrop={(e) => handlePipelineDrop(e, status)}
                  aria-label={t(`marketing.status.${status}`)}
                >
                  <header className="mk-col-head">
                    <span className="mk-col-dot" style={{ backgroundColor: color }} />
                    <div className="mk-col-copy">
                      <h3>{t(`marketing.status.${status}`)}</h3>
                      <span>{t(`marketing.status.${status}Hint`)}</span>
                    </div>
                    <em>{items.length}</em>
                  </header>
                  <div className="mk-col-body">
                    {items.map((postItem) => {
                      const channelColor = CHANNEL_COLORS[postItem.channel] || '#a8f06a';
                      const ChannelIcon = channelIcon(postItem.channel);
                      const campaign = postItem.campaignId ? campaignById[postItem.campaignId] : null;
                      return (
                        <article
                          key={postItem.id}
                          className={`mk-card ${dragPostId === postItem.id ? 'is-dragging' : ''}`.trim()}
                          draggable
                          onDragStart={(e) => startDrag(e, postItem)}
                          onDragEnd={clearDrag}
                          onClick={() => setPostModal({ post: postItem })}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPostModal({ post: postItem }); } }}
                          role="button"
                          tabIndex={0}
                          aria-label={postItem.title}
                        >
                          <div className="mk-card-top">
                            <span className="mk-channel" style={{ color: channelColor }}>
                              <span className="post-channel-icon" style={{ color: channelColor, backgroundColor: hexToRgba(channelColor, 0.13), borderColor: hexToRgba(channelColor, 0.3) }}>
                                <ChannelIcon size={14} />
                              </span>
                              {postItem.channel}
                            </span>
                            <GripVertical size={14} className="mk-grip" />
                          </div>
                          <h4>{postItem.title}</h4>
                          <div className="mk-card-meta">
                            <Pill color={channelColor}>{postItem.format}</Pill>
                            <span className="mk-date"><CalendarDays size={12} /> {fmtDate(postItem.scheduledAt, 'dd MMM · HH:mm', language)}</span>
                          </div>
                          {campaign && (
                            <span className="mk-campaign-tag">
                              <i style={{ backgroundColor: campaign.color }} /> {campaign.name}
                            </span>
                          )}
                          {postItem.status === 'published' && (postItem.reach > 0 || postItem.likes > 0 || postItem.clicks > 0) && (
                            <div className="mk-metrics">
                              <span><Heart size={12} /> {number(postItem.likes, true)}</span>
                              <span><Eye size={12} /> {number(postItem.reach, true)}</span>
                              <span><MousePointerClick size={12} /> {number(postItem.clicks, true)}</span>
                            </div>
                          )}
                          <div className="mk-card-foot">
                            {postItem.assigneeName ? (
                              <span className="mk-assignee"><Avatar name={postItem.assigneeName} color={postItem.assigneeColor} size={22} /> {postItem.assigneeName.split(' ')[0]}</span>
                            ) : <span className="mk-assignee is-empty">{t('tasks.unassigned')}</span>}
                            <span className="mk-card-edit"><Pencil size={12} /> {t('common.edit')}</span>
                          </div>
                        </article>
                      );
                    })}
                    {items.length === 0 && <div className="mk-empty">{t('marketing.pipeline.empty')}</div>}
                    <button type="button" className="btn btn-ghost mk-add" onClick={() => setPostModal({ post: null, status })}>
                      <Plus size={15} /><span>{t('marketing.pipeline.add')}</span>
                    </button>
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* ───────────────────────────── Editorial calendar */}
      {tab === 'calendar' && (
        <div className="tab-panel" key="calendar">
          <Reveal>
            <section className="panel mk-cal-panel">
              <header className="cal-toolbar mk-cal-toolbar">
                <div className="cal-toolbar-left">
                  <button type="button" className="btn btn-sm" onClick={() => setCursor(new Date())}><span>{t('common.today')}</span></button>
                  <div className="cal-nav-btns">
                    <button type="button" className="btn btn-icon btn-sm" onClick={() => setCursor(addMonths(cursor, -1))} aria-label={t('common.prev')} title={t('common.prev')}><ChevronLeft size={17} /></button>
                    <button type="button" className="btn btn-icon btn-sm" onClick={() => setCursor(addMonths(cursor, 1))} aria-label={t('common.next')} title={t('common.next')}><ChevronRight size={17} /></button>
                  </div>
                  <div className="mk-cal-title">
                    <h2 className="cal-title">{capitalize(fmtDate(cursor, language === 'en' || language === 'es' ? 'MMMM yyyy' : "MMMM 'de' yyyy", language))}</h2>
                    <span>{t('marketing.calendar.dragHint')}</span>
                  </div>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setPostModal({ post: null, status: 'scheduled', date: todayStr() })}>
                  <Plus size={15} /><span>{t('marketing.newPost')}</span>
                </button>
              </header>

              <div className="month-view">
                <div className="month-weekdays mk-month-weekdays">
                  {weekdayLabels.map((label, i) => <span key={`${label}-${i}`}>{label}</span>)}
                </div>
                <div className="month-grid mk-month-grid" style={{ gridTemplateRows: `repeat(${Math.ceil(calDays.length / 7)}, minmax(122px, 1fr))` }}>
                  {calDays.map((day) => {
                    const dayStr = toDateInput(day);
                    const list = postsByDay.get(dayStr) || [];
                    const shown = list.slice(0, 3);
                    return (
                      <div
                        key={dayStr}
                        className={`month-cell mk-day-cell ${isSameMonth(day, cursor) ? '' : 'is-outside'} ${isToday(day) ? 'is-today' : ''} ${dropDay === dayStr ? 'is-drop' : ''}`.trim()}
                        onDragOver={(e) => handleDayDragOver(e, dayStr)}
                        onDrop={(e) => handleDayDrop(e, day)}
                        onClick={(e) => {
                          const target = e.target as HTMLElement;
                          if (target.closest('.mk-chip') || target.closest('button')) return;
                          setPostModal({ post: null, status: 'scheduled', date: dayStr });
                        }}
                      >
                        <div className="month-cell-head">
                          <span className="month-day-num">{fmtDate(day, 'd', language)}</span>
                          {list.length > 0 && <span className="mk-day-count">{list.length}</span>}
                        </div>
                        <div className="month-cell-events">
                          {shown.map((postItem) => {
                            const channelColor = CHANNEL_COLORS[postItem.channel] || '#a8f06a';
                            const ChannelIcon = channelIcon(postItem.channel);
                            return (
                              <button
                                key={postItem.id}
                                type="button"
                                className={`mk-chip ${dragPostId === postItem.id ? 'is-dragging' : ''}`.trim()}
                                style={{ backgroundColor: hexToRgba(channelColor, 0.15), borderLeftColor: channelColor }}
                                draggable
                                onDragStart={(e) => startDrag(e, postItem)}
                                onDragEnd={clearDrag}
                                onClick={(e) => { e.stopPropagation(); setPostModal({ post: postItem }); }}
                                title={`${postItem.title} · ${postItem.channel} · ${fmtDate(postItem.scheduledAt, 'HH:mm', language)}`}
                              >
                                <ChannelIcon size={11} style={{ color: channelColor, flex: 'none' }} />
                                <span className="mk-chip-time">{fmtDate(postItem.scheduledAt, 'HH:mm', language)}</span>
                                <span className="mk-chip-title">{postItem.title}</span>
                              </button>
                            );
                          })}
                          {list.length > 3 && (
                            <button type="button" className="cal-more" onClick={(e) => { e.stopPropagation(); setDayModal(day); }}>
                              {t('marketing.calendar.morePosts', { count: list.length - 3 })}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </Reveal>
        </div>
      )}

      {/* ───────────────────────────── Campaigns */}
      {tab === 'campaigns' && (
        <div className="tab-panel" key="campaigns">
          <Reveal>
            <div className="panel-head mk-camp-head">
              <div>
                <h3>{t('marketing.campaign.title')}</h3>
                <p>{t('marketing.campaign.sub')}</p>
              </div>
              <button type="button" className="btn btn-primary" onClick={() => setCampaignModal({ campaign: null })}>
                <Plus size={16} /><span>{t('marketing.newCampaign')}</span>
              </button>
            </div>
          </Reveal>

          {campaigns.length === 0 ? (
            <div className="panel">
              <EmptyState
                icon={Megaphone}
                title={t('marketing.campaign.empty')}
                text={t('marketing.campaign.emptyMsg')}
                action={<button type="button" className="btn btn-primary" onClick={() => setCampaignModal({ campaign: null })}><Plus size={16} /><span>{t('marketing.newCampaign')}</span></button>}
              />
            </div>
          ) : (
            <div className="camp-grid">
              {campaigns.map((campaign, index) => {
                const linked = posts.filter((p) => p.campaignId === campaign.id).length;
                const pct = campaign.budget > 0 ? campaign.spent / campaign.budget : campaign.spent > 0 ? 1 : 0;
                const over = campaign.spent > campaign.budget;
                const remaining = Math.max(0, campaign.budget - campaign.spent);
                const statusColor = CAMPAIGN_STATUS_COLORS[campaign.status];
                const Icon = channelIcon(campaign.channel);
                const period = campaign.startDate || campaign.endDate
                  ? `${campaign.startDate ? fmtDate(campaign.startDate, 'dd MMM yyyy', language) : '…'} · ${campaign.endDate ? fmtDate(campaign.endDate, 'dd MMM yyyy', language) : '…'}`
                  : t('marketing.campaign.noPeriod');
                return (
                  <Reveal key={campaign.id} delay={Math.min(index * 50, 250)}>
                    <article className="camp-card lift" style={{ ['--camp-color' as string]: campaign.color }}>
                      <span className="camp-bar" style={{ backgroundColor: campaign.color }} />
                      <header className="camp-top">
                        <span className="camp-channel">
                          <span className="post-channel-icon" style={{ color: campaign.color, backgroundColor: hexToRgba(campaign.color, 0.13), borderColor: hexToRgba(campaign.color, 0.3) }}>
                            <Icon size={16} />
                          </span>
                          {campaign.channel}
                        </span>
                        <Pill color={statusColor}>{t(`marketing.campaign.status.${campaign.status}`)}</Pill>
                      </header>

                      <h3>{campaign.name}</h3>
                      {campaign.objective && <p className="camp-objective">{campaign.objective}</p>}

                      <div className="camp-progress-block">
                        <div className="camp-progress-head">
                          <span>{t('marketing.campaign.progress', { percent: Math.round(pct * 100) })}</span>
                          {over && <strong className="text-danger">{t('marketing.campaign.overBudget')}</strong>}
                        </div>
                        <div className="progress progress-lg">
                          <span style={{ width: `${Math.min(100, Math.round(pct * 100))}%`, backgroundColor: over ? '#ff8a7a' : campaign.color }} />
                        </div>
                      </div>

                      <div className="camp-figures">
                        <div>
                          <span>{t('marketing.campaign.budget')}</span>
                          <strong>{money(campaign.budget)}</strong>
                        </div>
                        <div>
                          <span>{t('marketing.campaign.spent')}</span>
                          <strong>{money(campaign.spent)}</strong>
                        </div>
                        <div>
                          <span>{t('marketing.campaign.remaining')}</span>
                          <strong className={over ? 'text-danger' : 'text-accent'}>{money(remaining)}</strong>
                        </div>
                      </div>

                      <div className="camp-meta">
                        <span><CalendarDays size={13} /> {period}</span>
                        <span><Megaphone size={13} /> {t('marketing.campaign.postsCount', { count: linked })}</span>
                      </div>

                      <footer className="camp-actions">
                        <button type="button" className="btn btn-sm btn-ghost" onClick={() => { if (campaign.startDate) setCursor(safeDate(campaign.startDate)); setTab('calendar'); }}>
                          <CalendarRange size={14} /><span>{t('marketing.openCalendar')}</span>
                        </button>
                        <span className="flex-spacer" />
                        <button type="button" className="btn btn-icon btn-ghost btn-sm" onClick={() => setCampaignModal({ campaign })} aria-label={t('common.edit')} title={t('common.edit')}><Pencil size={15} /></button>
                        <button type="button" className="btn btn-icon btn-ghost btn-sm row-delete" onClick={() => void removeCampaign(campaign)} aria-label={t('common.delete')} title={t('common.delete')}><Trash2 size={15} /></button>
                      </footer>
                    </article>
                  </Reveal>
                );
              })}
            </div>
          )}
        </div>
      )}

      {postModal && (
        <PostModal
          post={postModal.post}
          presetStatus={postModal.status}
          presetDate={postModal.date}
          campaigns={campaigns}
          employees={employees}
          onClose={() => setPostModal(null)}
          onSave={savePost}
          onDelete={postModal.post ? () => void deletePost() : undefined}
        />
      )}

      {campaignModal && (
        <CampaignModal
          campaign={campaignModal.campaign}
          onClose={() => setCampaignModal(null)}
          onSave={saveCampaign}
          onDelete={campaignModal.campaign ? () => void deleteCampaign() : undefined}
        />
      )}

      {dayModal && (
        <Modal
          title={t('marketing.calendar.postsOn', { date: fmtDate(dayModal, language === 'en' || language === 'es' ? 'EEEE, MMMM d' : "EEEE, d 'de' MMMM", language) })}
          onClose={() => setDayModal(null)}
          size="sm"
        >
          {dayPosts.length === 0 ? (
            <EmptyState icon={Megaphone} title={t('marketing.calendar.noPostsOn')} compact />
          ) : (
            <div className="day-event-list">
              {dayPosts.map((postItem) => {
                const channelColor = CHANNEL_COLORS[postItem.channel] || '#a8f06a';
                const ChannelIcon = channelIcon(postItem.channel);
                return (
                  <button key={postItem.id} type="button" className="day-event-row" onClick={() => openDayPost(postItem)}>
                    <span className="day-event-bar" style={{ backgroundColor: channelColor }} />
                    <span className="day-event-copy">
                      <strong>{postItem.title}</strong>
                      <span><ChannelIcon size={12} /> {postItem.channel} · {fmtDate(postItem.scheduledAt, 'HH:mm', language)} · {postItem.format}</span>
                    </span>
                    <Pill color={STATUS_COLORS[postItem.status]}>{t(`marketing.status.${postItem.status}`)}</Pill>
                  </button>
                );
              })}
            </div>
          )}
          <button
            type="button"
            className="btn btn-primary btn-block day-add-btn"
            onClick={() => { const d = dayModal; setDayModal(null); setPostModal({ post: null, status: 'scheduled', date: toDateInput(d) }); }}
          >
            <Plus size={16} /><span>{t('marketing.calendar.addOnDay')}</span>
          </button>
        </Modal>
      )}
    </div>
  );
}
