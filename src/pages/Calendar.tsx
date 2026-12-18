import { Fragment, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  addDays, addMonths, addWeeks, eachDayOfInterval, endOfMonth, endOfWeek, isSameDay, isSameMonth, isToday, startOfMonth, startOfWeek,
} from 'date-fns';
import {
  AlertCircle, CalendarDays, Check, ChevronLeft, ChevronRight, Clock, MapPin, MousePointer2, Plus, Tag, Trash2, X,
} from 'lucide-react';
import { api, del, errorMessage, post, put } from '../api';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { Reveal } from '../components/Reveal';
import { useApp } from '../context/AppContext';
import {
  addDaysToLocalDT, capitalize, combineDateAndTime, daysBetweenDates, fmtDate, minutesToTime, safeDate, timeToMinutes, toDateInput,
} from '../lib/dates';
import { hexToRgba, PALETTE } from '../lib/format';
import type { CalendarData, CalendarEvent, EventCategory } from '../types';

const HOUR_HEIGHT = 64;
const PX_PER_MIN = HOUR_HEIGHT / 60;
const FALLBACK_COLOR = '#9aa39c';
const CATEGORY_COLORS = ['#a8f06a', '#7cb8ff', '#f7a8d8', '#ffc66d', '#b9a4ff', '#6fe3d2', '#ff8a7a', '#d5dcd6'];

interface EventPayload {
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  categoryId: number | null;
  location: string;
}

function dateOnly(value: string): string {
  return value.slice(0, 10);
}

function spansDay(event: CalendarEvent, dayStr: string): boolean {
  return dayStr >= dateOnly(event.startAt) && dayStr <= dateOnly(event.endAt);
}

function layoutOverlaps(items: { id: number; start: number; end: number }[]): Map<number, { col: number; cols: number }> {
  const result = new Map<number, { col: number; cols: number }>();
  const sorted = [...items].sort((a, b) => a.start - b.start || a.end - b.end);
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    let groupEnd = sorted[i].end;
    while (j + 1 < sorted.length && sorted[j + 1].start < groupEnd) {
      j += 1;
      groupEnd = Math.max(groupEnd, sorted[j].end);
    }
    const group = sorted.slice(i, j + 1);
    const colEnds: number[] = [];
    const assigned = group.map((item) => {
      let col = colEnds.findIndex((end) => end <= item.start);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(item.end);
      } else {
        colEnds[col] = item.end;
      }
      return { id: item.id, col };
    });
    const cols = colEnds.length;
    assigned.forEach(({ id, col }) => result.set(id, { col, cols }));
    i = j + 1;
  }
  return result;
}

/* ────────────────────────────────────────────── Event modal */
function EventModal({
  event, categories, initialStartAt, initialEndAt, onClose, onSave, onDelete,
}: {
  event: CalendarEvent | null;
  categories: EventCategory[];
  initialStartAt?: string;
  initialEndAt?: string;
  onClose: () => void;
  onSave: (data: EventPayload) => Promise<void>;
  onDelete?: () => void;
}) {
  const { t } = useApp();
  const defaultStart = initialStartAt || `${toDateInput(new Date())}T09:00`;
  const defaultEnd = initialEndAt || `${toDateInput(new Date())}T10:00`;
  const [title, setTitle] = useState(event?.title || '');
  const [categoryId, setCategoryId] = useState<string>(event?.categoryId ? String(event.categoryId) : categories[0] ? String(categories[0].id) : '');
  const [allDay, setAllDay] = useState(Boolean(event?.allDay));
  const [startAt, setStartAt] = useState(event?.startAt || defaultStart);
  const [endAt, setEndAt] = useState(event?.endAt || defaultEnd);
  const [location, setLocation] = useState(event?.location || '');
  const [description, setDescription] = useState(event?.description || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const toggleAllDay = (checked: boolean) => {
    setAllDay(checked);
    if (checked) {
      const sd = dateOnly(startAt) || toDateInput(new Date());
      const edRaw = dateOnly(endAt) || sd;
      const ed = edRaw >= sd ? edRaw : sd;
      setStartAt(`${sd}T00:00`);
      setEndAt(`${ed}T23:59`);
    } else {
      const sd = dateOnly(startAt) || toDateInput(new Date());
      const edRaw = dateOnly(endAt) || sd;
      const ed = edRaw >= sd ? edRaw : sd;
      setStartAt(`${sd}T09:00`);
      setEndAt(`${ed}T10:00`);
    }
    setError('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError(t('calendar.titleRequired')); return; }
    let s = startAt;
    let en = endAt;
    if (allDay) {
      s = `${dateOnly(startAt)}T00:00`;
      en = `${dateOnly(endAt)}T23:59`;
      if (dateOnly(endAt) < dateOnly(startAt)) { setError(t('calendar.rangeError')); return; }
    } else {
      s = startAt.slice(0, 16);
      en = endAt.slice(0, 16);
      if (!s || !en || en <= s) { setError(t('calendar.rangeError')); return; }
    }
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(en)) {
      setError(t('calendar.rangeError'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        startAt: s,
        endAt: en,
        allDay,
        categoryId: categoryId ? Number(categoryId) : null,
        location: location.trim(),
      });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={event ? t('calendar.editEventTitle') : t('calendar.newEventTitle')}
      onClose={onClose}
      size="lg"
      footer={
        <>
          {event && onDelete && (
            <button type="button" className="btn btn-danger" onClick={onDelete}><Trash2 size={15} /><span>{t('calendar.deleteEvent')}</span></button>
          )}
          <span className="flex-spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}><span>{t('common.cancel')}</span></button>
          <button type="submit" form="event-form" className="btn btn-primary" disabled={saving}>
            {saving ? <span>{t('common.saving')}</span> : <><Check size={16} /><span>{event ? t('common.saveChanges') : t('common.create')}</span></>}
          </button>
        </>
      }
    >
      <form id="event-form" className="form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">{t('calendar.eventTitle')}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('calendar.eventTitlePlaceholder')} autoFocus maxLength={160} />
        </label>

        <div className="form-grid two">
          <label className="field">
            <span className="field-label">{t('calendar.eventCategory')}</span>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">{t('calendar.uncategorized')}</option>
              {categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('calendar.eventLocation')}</span>
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder={t('calendar.eventLocationPlaceholder')} maxLength={160} />
          </label>
          <label className="field">
            <span className="field-label">{allDay ? t('common.start') : t('calendar.eventStart')}</span>
            {allDay ? (
              <input type="date" value={dateOnly(startAt)} onChange={(e) => { if (e.target.value) setStartAt(`${e.target.value}T00:00`); }} />
            ) : (
              <input type="datetime-local" value={startAt.slice(0, 16)} onChange={(e) => setStartAt(e.target.value)} />
            )}
          </label>
          <label className="field">
            <span className="field-label">{allDay ? t('common.end') : t('calendar.eventEnd')}</span>
            {allDay ? (
              <input type="date" value={dateOnly(endAt)} onChange={(e) => { if (e.target.value) setEndAt(`${e.target.value}T23:59`); }} />
            ) : (
              <input type="datetime-local" value={endAt.slice(0, 16)} onChange={(e) => setEndAt(e.target.value)} />
            )}
          </label>
        </div>

        <label className="check-row">
          <input type="checkbox" checked={allDay} onChange={(e) => toggleAllDay(e.target.checked)} />
          <span className="checkbox-ui"><Check size={13} /></span>
          <span className="check-row-copy">
            <strong>{t('calendar.eventAllDay')}</strong>
            <small>{t('calendar.allDayHint')}</small>
          </span>
        </label>

        <label className="field">
          <span className="field-label">{t('calendar.eventDescription')}</span>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('calendar.eventDescriptionPlaceholder')} maxLength={1200} />
        </label>

        {error && <div className="form-error" role="alert"><AlertCircle size={15} /><span>{error}</span></div>}
      </form>
    </Modal>
  );
}

/* ────────────────────────────────────────────── Category modal */
function CategoryModal({ onClose, onSave }: { onClose: () => void; onSave: (data: { name: string; color: string }) => Promise<void> }) {
  const { t } = useApp();
  const [name, setName] = useState('');
  const [color, setColor] = useState(CATEGORY_COLORS[5]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError(t('calendar.categoryName')); return; }
    setSaving(true);
    setError('');
    try {
      await onSave({ name: name.trim(), color });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={t('calendar.newCategory')}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}><span>{t('common.cancel')}</span></button>
          <button type="submit" form="category-form" className="btn btn-primary" disabled={saving}>
            {saving ? <span>{t('common.saving')}</span> : <><Check size={16} /><span>{t('common.create')}</span></>}
          </button>
        </>
      }
    >
      <form id="category-form" className="form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">{t('calendar.categoryName')}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('calendar.categoryNamePlaceholder')} autoFocus maxLength={40} />
        </label>
        <div className="field">
          <span className="field-label">{t('calendar.categoryColor')}</span>
          <div className="swatch-row">
            {CATEGORY_COLORS.map((c) => (
              <button key={c} type="button" className={`btn swatch ${color === c ? 'is-selected' : ''}`.trim()} style={{ backgroundColor: c }} onClick={() => setColor(c)} aria-label={c}>
                {color === c && <Check size={14} />}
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
export function CalendarPage() {
  const { t, settings, language, toast, confirm } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState<CalendarData>({ categories: [], events: [] });
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'month' | 'week'>(settings.calendarDefaultView);
  const [cursor, setCursor] = useState<Date>(() => new Date());
  const [hiddenCats, setHiddenCats] = useState<number[]>([]);
  const [eventModal, setEventModal] = useState<{ event: CalendarEvent | null; startAt?: string; endAt?: string } | null>(null);
  const [dayModal, setDayModal] = useState<Date | null>(null);
  const [categoryModal, setCategoryModal] = useState(false);
  const [dragEventId, setDragEventId] = useState<number | null>(null);
  const [dropDay, setDropDay] = useState<string | null>(null);
  const [resizeDraft, setResizeDraft] = useState<{ id: number; endMin: number } | null>(null);
  const [now, setNow] = useState(new Date());
  const dragRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const initializedRef = useRef(false);
  const weekStartsOn = settings.weekStart;

  useEffect(() => {
    let active = true;
    api<CalendarData>('/api/calendar')
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) toast(errorMessage(err), 'error'); })
      .finally(() => { if (active) setLoading(false); });
    const timer = window.setInterval(() => setNow(new Date()), 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, [toast]);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const dateParam = searchParams.get('date');
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      const d = safeDate(dateParam);
      if (!Number.isNaN(d.getTime())) setCursor(d);
    }
    if (searchParams.get('new') === '1') {
      const base = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : toDateInput(new Date());
      setEventModal({ event: null, startAt: `${base}T09:00`, endAt: `${base}T10:00` });
    }
    if (searchParams.get('new') || searchParams.get('date')) navigate('/agenda', { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const catById = useMemo(() => Object.fromEntries(data.categories.map((c) => [c.id, c])) as Record<number, EventCategory>, [data.categories]);
  const colorOf = (event: CalendarEvent) => (event.categoryId && catById[event.categoryId]?.color) || FALLBACK_COLOR;
  const nameOf = (event: CalendarEvent) => (event.categoryId && catById[event.categoryId]?.name) || t('calendar.uncategorized');

  const visibleEvents = useMemo(
    () => data.events.filter((event) => !event.categoryId || !hiddenCats.includes(event.categoryId)),
    [data.events, hiddenCats],
  );

  const clearDrag = () => {
    dragRef.current = null;
    setDragEventId(null);
    setDropDay(null);
  };

  /* ── CRUD */
  const saveEvent = async (payload: EventPayload) => {
    if (eventModal?.event) {
      const res = await put<CalendarData>(`/api/events/${eventModal.event.id}`, payload);
      setData(res);
      toast(t('calendar.eventUpdated'));
    } else {
      const res = await post<CalendarData>('/api/events', payload);
      setData(res);
      toast(t('calendar.eventCreated'));
    }
    setEventModal(null);
  };

  const deleteEvent = async () => {
    if (!eventModal?.event) return;
    const ev = eventModal.event;
    const ok = await confirm({ title: t('calendar.confirmDeleteEvent', { name: ev.title }), message: t('calendar.confirmDeleteEventMsg'), confirmLabel: t('common.delete'), danger: true });
    if (!ok) return;
    try {
      const res = await del<CalendarData>(`/api/events/${ev.id}`);
      setData(res);
      setEventModal(null);
      toast(t('calendar.eventDeleted'));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const updateEventFields = async (id: number, patch: Partial<EventPayload>) => {
    const previous = data;
    setData((prev) => ({ ...prev, events: prev.events.map((ev) => (ev.id === id ? { ...ev, ...patch } : ev)) }));
    try {
      const res = await put<CalendarData>(`/api/events/${id}`, patch);
      setData(res);
    } catch (err) {
      setData(previous);
      toast(errorMessage(err), 'error');
    }
  };

  const saveCategory = async (payload: { name: string; color: string }) => {
    const res = await post<CalendarData>('/api/event-categories', payload);
    setData(res);
    setCategoryModal(false);
    toast(t('calendar.categoryCreated'));
  };

  const deleteCategory = async (category: EventCategory) => {
    const ok = await confirm({ title: t('calendar.confirmDeleteCategory', { name: category.name }), message: t('calendar.confirmDeleteCategoryMsg'), confirmLabel: t('common.remove'), danger: true });
    if (!ok) return;
    try {
      const res = await del<CalendarData>(`/api/event-categories/${category.id}`);
      setData(res);
      setHiddenCats((prev) => prev.filter((id) => id !== category.id));
      toast(t('calendar.categoryDeleted'));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  /* ── Openers */
  const openNewOnDay = (day: Date, startMinutes?: number) => {
    const dayStr = toDateInput(day);
    const rangeStart = settings.workStart * 60;
    const rangeEnd = settings.workEnd * 60;
    const startMin = startMinutes ?? 9 * 60;
    const maxStart = Math.max(rangeStart, rangeEnd - 60);
    const clamped = Math.min(Math.max(startMin, rangeStart), maxStart);
    const endMin = Math.min(rangeEnd, clamped + 60);
    setEventModal({
      event: null,
      startAt: `${dayStr}T${minutesToTime(clamped)}`,
      endAt: `${dayStr}T${endMin >= 24 * 60 ? '23:59' : minutesToTime(endMin)}`,
    });
  };

  /* ── Drag helpers */
  const startEventDrag = (e: DragEvent, event: CalendarEvent) => {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `event:${event.id}`);
    dragRef.current = event.id;
    setDragEventId(event.id);
  };

  const draggedEvent = (e: DragEvent): CalendarEvent | null => {
    const raw = e.dataTransfer.getData('text/plain') || '';
    const match = /^event:(\d+)$/.exec(raw);
    const id = match ? Number(match[1]) : dragRef.current;
    if (!id) return null;
    return data.events.find((ev) => ev.id === id) || null;
  };

  const shiftEventByDays = (event: CalendarEvent, delta: number) => {
    if (delta === 0) return;
    void updateEventFields(event.id, {
      startAt: addDaysToLocalDT(event.startAt, delta),
      endAt: addDaysToLocalDT(event.endAt, delta),
    });
  };

  /* ── Month drop ── */
  const handleMonthDragOver = (e: DragEvent, dayStr: string) => {
    if (!dragRef.current) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropDay !== dayStr) setDropDay(dayStr);
  };

  const handleMonthDrop = (e: DragEvent, day: Date) => {
    e.preventDefault();
    const ev = draggedEvent(e);
    const target = toDateInput(day);
    if (ev) {
      const delta = daysBetweenDates(safeDate(dateOnly(ev.startAt)), safeDate(target));
      shiftEventByDays(ev, delta);
    }
    clearDrag();
  };

  /* ── Week all-day drop ── */
  const handleAllDayDrop = (e: DragEvent, day: Date) => {
    e.preventDefault();
    e.stopPropagation();
    const ev = draggedEvent(e);
    if (ev) {
      const dayStr = toDateInput(day);
      if (ev.allDay) {
        const delta = daysBetweenDates(safeDate(dateOnly(ev.startAt)), safeDate(dayStr));
        shiftEventByDays(ev, delta);
      } else {
        void updateEventFields(ev.id, { startAt: `${dayStr}T00:00`, endAt: `${dayStr}T23:59`, allDay: true });
      }
    }
    clearDrag();
  };

  /* ── Week timed drag/drop ── */
  const handleWeekColumnDragOver = (e: DragEvent, dayStr: string) => {
    if (!dragRef.current) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropDay !== dayStr) setDropDay(dayStr);
  };

  const handleWeekColumnDrop = (e: DragEvent, day: Date) => {
    e.preventDefault();
    const ev = draggedEvent(e);
    if (!ev) { clearDrag(); return; }
    const rect = e.currentTarget.getBoundingClientRect();
    const rangeStart = settings.workStart * 60;
    const rangeEnd = settings.workEnd * 60;
    const rawMinutes = rangeStart + ((e.clientY - rect.top) / HOUR_HEIGHT) * 60;
    const snappedRaw = Math.round(rawMinutes / 15) * 15;
    const dayStr = toDateInput(day);

    if (ev.allDay || dateOnly(ev.startAt) !== dateOnly(ev.endAt)) {
      const startMin = Math.min(Math.max(snappedRaw, rangeStart), Math.max(rangeStart, rangeEnd - 60));
      const endMin = Math.min(rangeEnd, startMin + 60);
      void updateEventFields(ev.id, {
        startAt: `${dayStr}T${minutesToTime(startMin)}`,
        endAt: `${dayStr}T${endMin >= 24 * 60 ? '23:59' : minutesToTime(endMin)}`,
        allDay: false,
      });
    } else {
      const oldStart = timeToMinutes(ev.startAt.slice(11, 16));
      let oldEnd = timeToMinutes(ev.endAt.slice(11, 16));
      if (oldEnd <= oldStart) oldEnd = oldStart + 60;
      const duration = Math.max(15, oldEnd - oldStart);
      const maxStart = Math.max(rangeStart, rangeEnd - Math.min(duration, rangeEnd - rangeStart));
      const startMin = Math.min(Math.max(snappedRaw, rangeStart), maxStart);
      const endMin = Math.min(rangeEnd, startMin + duration);
      void updateEventFields(ev.id, {
        startAt: `${dayStr}T${minutesToTime(startMin)}`,
        endAt: `${dayStr}T${endMin >= 24 * 60 ? '23:59' : minutesToTime(endMin)}`,
      });
    }
    clearDrag();
  };

  const handleSlotClick = (e: React.MouseEvent<HTMLDivElement>, day: Date) => {
    const target = e.target as HTMLElement;
    if (target.closest('.week-event') || target.closest('.week-now')) return;
    if (suppressClickRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rangeStart = settings.workStart * 60;
    const rangeEnd = settings.workEnd * 60;
    const raw = rangeStart + ((e.clientY - rect.top) / HOUR_HEIGHT) * 60;
    const snapped = Math.floor(raw / 30) * 30;
    openNewOnDay(day, Math.min(Math.max(snapped, rangeStart), Math.max(rangeStart, rangeEnd - 30)));
  };

  /* ── Resize handle for week events ── */
  const startResize = (e: ReactPointerEvent, event: CalendarEvent, startMin: number, endMin: number) => {
    e.preventDefault();
    e.stopPropagation();
    const rangeEnd = settings.workEnd * 60;
    const datePart = dateOnly(event.startAt);
    const startY = e.clientY;
    let latestEnd = endMin;
    setResizeDraft({ id: event.id, endMin });

    const onMove = (moveEvent: PointerEvent) => {
      const deltaMin = Math.round((moveEvent.clientY - startY) / PX_PER_MIN / 15) * 15;
      latestEnd = Math.min(rangeEnd, Math.max(startMin + 15, endMin + deltaMin));
      setResizeDraft({ id: event.id, endMin: latestEnd });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setResizeDraft(null);
      suppressClickRef.current = true;
      window.setTimeout(() => { suppressClickRef.current = false; }, 80);
      if (latestEnd !== endMin) {
        void updateEventFields(event.id, {
          endAt: `${datePart}T${latestEnd >= 24 * 60 ? '23:59' : minutesToTime(latestEnd)}`,
        });
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  /* ── Derived calendar grids ── */
  const monthStart = startOfMonth(cursor);
  const gridStart = startOfWeek(monthStart, { weekStartsOn });
  const gridEnd = endOfWeek(endOfMonth(cursor), { weekStartsOn });
  const monthDays = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const weekStartDate = startOfWeek(cursor, { weekStartsOn });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStartDate, i));
  const weekEndDate = weekDays[6];

  const eventsForDay = (day: Date) => {
    const dayStr = toDateInput(day);
    return visibleEvents
      .filter((ev) => spansDay(ev, dayStr))
      .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.startAt.localeCompare(b.startAt));
  };

  const weekdayLabels = weekDays.map((day) => fmtDate(day, 'EEE', language).replace('.', ''));

  const miniMonthStart = startOfMonth(cursor);
  const miniStart = startOfWeek(miniMonthStart, { weekStartsOn });
  const miniEnd = endOfWeek(endOfMonth(cursor), { weekStartsOn });
  const miniDays = eachDayOfInterval({ start: miniStart, end: miniEnd });
  const miniWeekdayRef = startOfWeek(new Date(2024, 0, 7), { weekStartsOn });
  const miniWeekdays = Array.from({ length: 7 }, (_, i) => fmtDate(addDays(miniWeekdayRef, i), 'EEEEE', language));

  const navigatePeriod = (direction: number) => {
    setCursor((prev) => (view === 'month' ? addMonths(prev, direction) : addWeeks(prev, direction)));
  };

  const title = view === 'month'
    ? capitalize(fmtDate(cursor, language === 'en' || language === 'es' ? 'MMMM yyyy' : "MMMM 'de' yyyy", language))
    : `${capitalize(fmtDate(weekStartDate, language === 'en' || language === 'es' ? 'MMM d' : "d 'de' MMM", language))} · ${fmtDate(weekEndDate, language === 'en' || language === 'es' ? 'MMM d, yyyy' : "d 'de' MMM 'de' yyyy", language)}`;

  // Week timed events grouped by day
  const rangeStart = settings.workStart * 60;
  const rangeEnd = settings.workEnd * 60;
  const hours = Array.from({ length: settings.workEnd - settings.workStart + 1 }, (_, i) => settings.workStart + i);
  const totalGridHeight = (settings.workEnd - settings.workStart) * HOUR_HEIGHT;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todaysString = toDateInput(now);

  const weekAllDayEvents = visibleEvents.filter((ev) => ev.allDay || dateOnly(ev.startAt) !== dateOnly(ev.endAt));

  if (loading) {
    return <div className="page-loading"><span className="spinner" /><span>{t('common.loading')}</span></div>;
  }

  const dayModalEvents = dayModal ? eventsForDay(dayModal) : [];

  return (
    <div className="page calendar-page">
      <PageHeader
        title={t('calendar.title')}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => openNewOnDay(new Date(), 9 * 60)}>
            <Plus size={16} /><span>{t('calendar.newEvent')}</span>
          </button>
        }
      />

      <div className="cal-layout">
        {/* Sidebar */}
        <Reveal className="cal-side-wrap">
          <aside className="cal-side">
            <button type="button" className="btn btn-primary cal-create-btn" onClick={() => openNewOnDay(cursor, 9 * 60)}>
              <Plus size={17} /><span>{t('calendar.newEvent')}</span>
            </button>

            <div className="mini-cal panel">
              <div className="mini-cal-head">
                <strong>{capitalize(fmtDate(cursor, 'MMMM yyyy', language))}</strong>
                <div>
                  <button type="button" className="btn btn-icon btn-ghost btn-xs" onClick={() => setCursor(addMonths(cursor, -1))} aria-label={t('common.prev')}><ChevronLeft size={15} /></button>
                  <button type="button" className="btn btn-icon btn-ghost btn-xs" onClick={() => setCursor(addMonths(cursor, 1))} aria-label={t('common.next')}><ChevronRight size={15} /></button>
                </div>
              </div>
              <div className="mini-cal-grid">
                {miniWeekdays.map((label, i) => <span key={`${label}-${i}`} className="mini-weekday">{label}</span>)}
                {miniDays.map((day) => {
                  const dayStr = toDateInput(day);
                  const hasEvents = visibleEvents.some((ev) => spansDay(ev, dayStr));
                  return (
                    <button
                      key={dayStr}
                      type="button"
                      className={`btn mini-day ${isSameDay(day, cursor) ? 'is-selected' : ''} ${!isSameMonth(day, cursor) ? 'is-outside' : ''} ${isToday(day) ? 'is-today' : ''}`.trim()}
                      onClick={() => setCursor(day)}
                      aria-label={fmtDate(day, 'dd MMMM yyyy', language)}
                    >
                      <span>{fmtDate(day, 'd', language)}</span>
                      {hasEvents && <i />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="cal-cats panel">
              <div className="cal-side-title">
                <span>{t('calendar.categories')}</span>
                <button type="button" className="btn btn-icon btn-ghost btn-xs" onClick={() => setCategoryModal(true)} aria-label={t('calendar.newCategory')} title={t('calendar.newCategory')}><Plus size={15} /></button>
              </div>
              <div className="cal-cat-list">
                {data.categories.length === 0 && <p className="mini-empty">{t('calendar.noCategories')}</p>}
                {data.categories.map((cat) => {
                  const visible = !hiddenCats.includes(cat.id);
                  return (
                    <div key={cat.id} className={`cal-cat-row ${visible ? '' : 'is-hidden'}`.trim()}>
                      <button
                        type="button"
                        className="cal-cat-toggle"
                        onClick={() => setHiddenCats((prev) => (prev.includes(cat.id) ? prev.filter((id) => id !== cat.id) : [...prev, cat.id]))}
                        title={t('calendar.toggleCategory')}
                        aria-pressed={visible}
                      >
                        <span className="cal-cat-check" style={{ backgroundColor: visible ? cat.color : 'transparent', borderColor: cat.color }}>
                          {visible && <Check size={11} />}
                        </span>
                        <span>{cat.name}</span>
                      </button>
                      <button type="button" className="btn btn-icon btn-ghost btn-xs cal-cat-delete" onClick={() => void deleteCategory(cat)} aria-label={t('calendar.confirmDeleteCategory', { name: cat.name })} title={t('common.remove')}>
                        <X size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
              <button type="button" className="btn btn-ghost btn-sm cal-add-cat" onClick={() => setCategoryModal(true)}>
                <Plus size={14} /><span>{t('calendar.newCategory')}</span>
              </button>
            </div>

            <div className="cal-tip">
              <MousePointer2 size={16} />
              <span>{t('calendar.dragHint')}</span>
            </div>
          </aside>
        </Reveal>

        {/* Main calendar */}
        <Reveal delay={80} className="cal-main-wrap">
          <section className="cal-main panel">
            <header className="cal-toolbar">
              <div className="cal-toolbar-left">
                <button type="button" className="btn btn-sm" onClick={() => setCursor(new Date())}><span>{t('common.today')}</span></button>
                <div className="cal-nav-btns">
                  <button type="button" className="btn btn-icon btn-sm" onClick={() => navigatePeriod(-1)} aria-label={t('common.prev')} title={t('common.prev')}><ChevronLeft size={17} /></button>
                  <button type="button" className="btn btn-icon btn-sm" onClick={() => navigatePeriod(1)} aria-label={t('common.next')} title={t('common.next')}><ChevronRight size={17} /></button>
                </div>
                <h2 className="cal-title">{title}</h2>
              </div>
              <div className="segmented cal-view-switch" role="tablist" aria-label={t('calendar.title')}>
                <button type="button" role="tab" aria-selected={view === 'month'} className={`btn btn-sm ${view === 'month' ? 'is-active' : ''}`.trim()} onClick={() => setView('month')}><span>{t('calendar.month')}</span></button>
                <button type="button" role="tab" aria-selected={view === 'week'} className={`btn btn-sm ${view === 'week' ? 'is-active' : ''}`.trim()} onClick={() => setView('week')}><span>{t('calendar.week')}</span></button>
              </div>
            </header>

            {view === 'month' ? (
              <div className="month-view">
                <div className="month-weekdays">
                  {weekDays.map((day, i) => (
                    <span key={i} className={isToday(day) ? 'is-today' : ''}>{weekdayLabels[i]}</span>
                  ))}
                </div>
                <div className="month-grid" style={{ gridTemplateRows: `repeat(${Math.ceil(monthDays.length / 7)}, minmax(118px, 1fr))` }}>
                  {monthDays.map((day) => {
                    const dayStr = toDateInput(day);
                    const events = eventsForDay(day);
                    const shown = events.slice(0, 3);
                    const isCurrentMonth = isSameMonth(day, cursor);
                    return (
                      <div
                        key={dayStr}
                        className={`month-cell ${isCurrentMonth ? '' : 'is-outside'} ${isToday(day) ? 'is-today' : ''} ${dropDay === dayStr ? 'is-drop' : ''}`.trim()}
                        onDragOver={(e) => handleMonthDragOver(e, dayStr)}
                        onDrop={(e) => handleMonthDrop(e, day)}
                        onClick={(e) => {
                          const target = e.target as HTMLElement;
                          if (target.closest('.cal-event') || target.closest('button')) return;
                          openNewOnDay(day, 9 * 60);
                        }}
                      >
                        <div className="month-cell-head">
                          <span className="month-day-num">{fmtDate(day, 'd', language)}</span>
                          {isToday(day) && <span className="month-today-tag">{t('common.today')}</span>}
                        </div>
                        <div className="month-cell-events">
                          {shown.map((ev) => {
                            const color = colorOf(ev);
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                className={`cal-event ${dragEventId === ev.id ? 'is-dragging' : ''}`.trim()}
                                style={{ backgroundColor: hexToRgba(color, 0.16), borderLeftColor: color, color: 'var(--text)' }}
                                draggable
                                onDragStart={(e) => startEventDrag(e, ev)}
                                onDragEnd={clearDrag}
                                onClick={(e) => { e.stopPropagation(); setEventModal({ event: ev }); }}
                                title={`${ev.allDay ? t('calendar.allDay') + ' · ' : fmtDate(ev.startAt, 'HH:mm', language) + ' · '}${ev.title}`}
                              >
                                {!ev.allDay && <span className="cal-event-time">{fmtDate(ev.startAt, 'HH:mm', language)}</span>}
                                <span className="cal-event-title">{ev.title}</span>
                              </button>
                            );
                          })}
                          {events.length > 3 && (
                            <button type="button" className="cal-more" onClick={(e) => { e.stopPropagation(); setDayModal(day); }}>
                              {t('calendar.moreEvents', { count: events.length - 3 })}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="week-view">
                <div className="week-head-row">
                  <div className="week-gutter-head">
                    <span>{capitalize(fmtDate(cursor, 'MMM', language).replace('.', ''))}</span>
                  </div>
                  {weekDays.map((day, i) => (
                    <div key={toDateInput(day)} className={`week-day-head ${isToday(day) ? 'is-today' : ''}`.trim()}>
                      <span>{weekdayLabels[i]}</span>
                      <strong>{fmtDate(day, 'd', language)}</strong>
                    </div>
                  ))}
                </div>

                <div className="week-allday-row">
                  <div className="week-gutter week-allday-label"><span>{t('calendar.allDayShort')}</span></div>
                  {weekDays.map((day) => {
                    const dayStr = toDateInput(day);
                    const allDayEvents = weekAllDayEvents.filter((ev) => spansDay(ev, dayStr));
                    return (
                      <div
                        key={dayStr}
                        className={`week-allday-cell ${dropDay === dayStr ? 'is-drop' : ''}`.trim()}
                        onDragOver={(e) => { if (dragRef.current) { e.preventDefault(); if (dropDay !== dayStr) setDropDay(dayStr); } }}
                        onDrop={(e) => handleAllDayDrop(e, day)}
                        onClick={(e) => { if (!(e.target as HTMLElement).closest('.week-allday-chip')) openNewOnDay(day, 9 * 60); }}
                      >
                        {allDayEvents.slice(0, 3).map((ev) => {
                          const color = colorOf(ev);
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              className={`week-allday-chip cal-event ${dragEventId === ev.id ? 'is-dragging' : ''}`.trim()}
                              style={{ backgroundColor: hexToRgba(color, 0.2), borderLeftColor: color, color: 'var(--text)' }}
                              draggable
                              onDragStart={(e) => startEventDrag(e, ev)}
                              onDragEnd={clearDrag}
                              onClick={(e) => { e.stopPropagation(); setEventModal({ event: ev }); }}
                              title={ev.title}
                            >
                              {ev.title}
                            </button>
                          );
                        })}
                        {allDayEvents.length > 3 && (
                          <button type="button" className="cal-more" onClick={(e) => { e.stopPropagation(); setDayModal(day); }}>
                            {t('calendar.moreEvents', { count: allDayEvents.length - 3 })}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="week-scroll">
                  <div className="week-grid" style={{ height: totalGridHeight }}>
                    <div className="week-time-gutter">
                      {hours.map((h, i) => (
                        <span key={h} className="week-time-label" style={{ top: i * HOUR_HEIGHT - 7 }}>{String(h).padStart(2, '0')}:00</span>
                      ))}
                    </div>

                    {weekDays.map((day) => {
                      const dayStr = toDateInput(day);
                      const timed = visibleEvents
                        .filter((ev) => !ev.allDay && dateOnly(ev.startAt) === dateOnly(ev.endAt) && dateOnly(ev.startAt) === dayStr)
                        .map((ev) => {
                          const sm = timeToMinutes(ev.startAt.slice(11, 16));
                          let em = timeToMinutes(ev.endAt.slice(11, 16));
                          if (em <= sm) em = sm + 30;
                          return { event: ev, startMin: sm, endMin: em };
                        });
                      const clipped = timed
                        .filter((item) => item.endMin > rangeStart && item.startMin < rangeEnd)
                        .map((item) => ({ id: item.event.id, start: Math.max(item.startMin, rangeStart), end: Math.min(item.endMin, rangeEnd) }));
                      const layout = layoutOverlaps(clipped);

                      return (
                        <div
                          key={dayStr}
                          className={`week-day-col ${isToday(day) ? 'is-today' : ''} ${dropDay === dayStr ? 'is-drop' : ''}`.trim()}
                          onDragOver={(e) => handleWeekColumnDragOver(e, dayStr)}
                          onDrop={(e) => handleWeekColumnDrop(e, day)}
                          onClick={(e) => handleSlotClick(e, day)}
                        >
                          {hours.slice(0, -1).map((h, i) => (
                            <Fragment key={h}>
                              <span className="hour-line" style={{ top: i * HOUR_HEIGHT }} />
                              <span className="hour-line half" style={{ top: i * HOUR_HEIGHT + HOUR_HEIGHT / 2 }} />
                            </Fragment>
                          ))}
                          <span className="hour-line" style={{ top: totalGridHeight }} />

                          {isToday(day) && nowMin >= rangeStart && nowMin <= rangeEnd && (
                            <span className="week-now" style={{ top: (nowMin - rangeStart) * PX_PER_MIN }} aria-hidden="true"><i /></span>
                          )}

                          {timed.map(({ event, startMin, endMin }) => {
                            if (endMin <= rangeStart || startMin >= rangeEnd) return null;
                            const effectiveEnd = resizeDraft?.id === event.id ? resizeDraft.endMin : endMin;
                            const top = (Math.max(startMin, rangeStart) - rangeStart) * PX_PER_MIN;
                            const height = Math.max(22, (Math.min(effectiveEnd, rangeEnd) - Math.max(startMin, rangeStart)) * PX_PER_MIN);
                            const lay = layout.get(event.id) || { col: 0, cols: 1 };
                            const color = colorOf(event);
                            const timeLabel = `${fmtDate(event.startAt, 'HH:mm', language)} · ${effectiveEnd >= 24 * 60 ? '23:59' : minutesToTime(effectiveEnd)}`;
                            const resizing = resizeDraft?.id === event.id;
                            return (
                              <div
                                key={event.id}
                                className={`week-event ${dragEventId === event.id ? 'is-dragging' : ''} ${resizing ? 'is-resizing' : ''}`.trim()}
                                style={{
                                  top,
                                  height,
                                  left: `calc(${(lay.col / lay.cols) * 100}% + 3px)`,
                                  width: `calc(${100 / lay.cols}% - 6px)`,
                                  backgroundColor: hexToRgba(color, 0.22),
                                  borderLeftColor: color,
                                  ['--ev-color' as string]: color,
                                }}
                                draggable={!resizing}
                                onDragStart={(e) => startEventDrag(e, event)}
                                onDragEnd={clearDrag}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (suppressClickRef.current) return;
                                  setEventModal({ event });
                                }}
                                title={`${event.title} · ${timeLabel}`}
                              >
                                <span className="week-event-title">{event.title}</span>
                                {height >= 42 && <span className="week-event-time">{timeLabel}</span>}
                                {height >= 64 && event.location && <span className="week-event-loc">{event.location}</span>}
                                <span className="week-event-resize" onPointerDown={(e) => startResize(e, event, startMin, endMin)} title={t('calendar.dragHint')} />
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </section>
        </Reveal>
      </div>

      {eventModal && (
        <EventModal
          event={eventModal.event}
          categories={data.categories}
          initialStartAt={eventModal.startAt}
          initialEndAt={eventModal.endAt}
          onClose={() => setEventModal(null)}
          onSave={saveEvent}
          onDelete={eventModal.event ? () => void deleteEvent() : undefined}
        />
      )}

      {categoryModal && <CategoryModal onClose={() => setCategoryModal(false)} onSave={saveCategory} />}

      {dayModal && (
        <Modal title={t('calendar.eventsOn', { date: fmtDate(dayModal, "EEEE, d 'de' MMMM", language) })} onClose={() => setDayModal(null)} size="sm">
          {dayModalEvents.length === 0 ? (
            <EmptyState icon={CalendarDays} title={t('calendar.noEventsOn')} compact />
          ) : (
            <div className="day-event-list">
              {dayModalEvents.map((ev) => (
                <button key={ev.id} type="button" className="day-event-row" onClick={() => { setDayModal(null); setEventModal({ event: ev }); }}>
                  <span className="day-event-bar" style={{ backgroundColor: colorOf(ev) }} />
                  <span className="day-event-copy">
                    <strong>{ev.title}</strong>
                    <span><Clock size={12} /> {ev.allDay ? t('calendar.allDay') : `${fmtDate(ev.startAt, 'HH:mm', language)} · ${fmtDate(ev.endAt, 'HH:mm', language)}`}{ev.location ? ` · ${ev.location}` : ''}</span>
                  </span>
                  <span className="day-event-cat">{nameOf(ev)}</span>
                </button>
              ))}
            </div>
          )}
          <button type="button" className="btn btn-primary btn-block day-add-btn" onClick={() => { const d = dayModal; setDayModal(null); openNewOnDay(d, 9 * 60); }}>
            <Plus size={16} /><span>{t('calendar.addEventOnDay')}</span>
          </button>
        </Modal>
      )}
    </div>
  );
}
