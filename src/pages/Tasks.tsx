import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle, ArrowRight, CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, GripVertical, LayoutGrid, ListChecks,
  Pencil, Plus, Tag, Trash2, UserRound, X,
} from 'lucide-react';
import { api, del, errorMessage, post, put } from '../api';
import { Avatar } from '../components/Avatar';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { Pill } from '../components/Pill';
import { Reveal } from '../components/Reveal';
import { useApp } from '../context/AppContext';
import { fmtDate } from '../lib/dates';
import { PALETTE } from '../lib/format';
import type { Board, BoardColumn, ChecklistItem, Employee, FinanceData, Priority, Task } from '../types';

const PRIORITY_COLORS: Record<Priority, string> = {
  low: '#9aa39c',
  medium: '#7cb8ff',
  high: '#ffc66d',
  urgent: '#ff8a7a',
};
const PRIORITIES: Priority[] = ['low', 'medium', 'high', 'urgent'];

function labelColor(label: string): string {
  let hash = 0;
  for (let i = 0; i < label.length; i += 1) hash = (hash * 31 + label.charCodeAt(i)) % 997;
  return PALETTE[hash % 6];
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface TaskPayload {
  title: string;
  description: string;
  columnId: number;
  priority: Priority;
  dueDate: string | null;
  assigneeId: number | null;
  labels: string[];
  checklist: ChecklistItem[];
}

/* ────────────────────────────────────────────── Board modal */
function BoardModal({
  board, onClose, onSave, onDelete,
}: {
  board: Board | null;
  onClose: () => void;
  onSave: (data: { name: string; description: string; color: string }) => Promise<void>;
  onDelete?: () => void;
}) {
  const { t } = useApp();
  const [name, setName] = useState(board?.name || '');
  const [description, setDescription] = useState(board?.description || '');
  const [color, setColor] = useState(board?.color || PALETTE[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) { setError(t('tasks.boardName')); return; }
    setSaving(true);
    setError('');
    try {
      await onSave({ name: name.trim(), description: description.trim(), color });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={board ? t('tasks.editBoardTitle') : t('tasks.newBoardTitle')}
      subtitle={!board ? t('tasks.newBoardDefaultCols') : undefined}
      onClose={onClose}
      size="md"
      footer={
        <>
          {board && onDelete && (
            <button type="button" className="btn btn-danger" onClick={onDelete}>
              <Trash2 size={15} /><span>{t('tasks.deleteBoard')}</span>
            </button>
          )}
          <span className="flex-spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}><span>{t('common.cancel')}</span></button>
          <button type="submit" form="board-form" className="btn btn-primary" disabled={saving}>
            {saving ? <span>{t('common.saving')}</span> : <><Check size={16} /><span>{board ? t('common.saveChanges') : t('common.create')}</span></>}
          </button>
        </>
      }
    >
      <form id="board-form" className="form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">{t('tasks.boardName')}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('tasks.boardNamePlaceholder')} autoFocus maxLength={80} />
        </label>
        <label className="field">
          <span className="field-label">{t('tasks.boardDescription')}</span>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('tasks.boardDescriptionPlaceholder')} maxLength={240} />
        </label>
        <div className="field">
          <span className="field-label">{t('tasks.boardColor')}</span>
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

/* ────────────────────────────────────────────── Column modal */
function ColumnModal({
  column, onClose, onSave, onDelete,
}: {
  column: BoardColumn | null;
  onClose: () => void;
  onSave: (data: { title: string; isDone: boolean }) => Promise<void>;
  onDelete?: () => void;
}) {
  const { t } = useApp();
  const [title, setTitle] = useState(column?.title || '');
  const [isDone, setIsDone] = useState(Boolean(column?.isDone));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) { setError(t('tasks.columnName')); return; }
    setSaving(true);
    setError('');
    try {
      await onSave({ title: title.trim(), isDone });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={column ? t('tasks.editColumnTitle') : t('tasks.newColumnTitle')}
      onClose={onClose}
      size="sm"
      footer={
        <>
          {column && onDelete && (
            <button type="button" className="btn btn-danger" onClick={onDelete}><Trash2 size={15} /><span>{t('common.delete')}</span></button>
          )}
          <span className="flex-spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}><span>{t('common.cancel')}</span></button>
          <button type="submit" form="column-form" className="btn btn-primary" disabled={saving}>
            {saving ? <span>{t('common.saving')}</span> : <><Check size={16} /><span>{column ? t('common.save') : t('common.add')}</span></>}
          </button>
        </>
      }
    >
      <form id="column-form" className="form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">{t('tasks.columnName')}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('tasks.columnNamePlaceholder')} autoFocus maxLength={50} />
        </label>
        <label className="check-row">
          <input type="checkbox" checked={isDone} onChange={(e) => setIsDone(e.target.checked)} />
          <span className="checkbox-ui"><Check size={13} /></span>
          <span className="check-row-copy">
            <strong>{t('tasks.columnDoneLabel')}</strong>
            <small>{t('tasks.columnDoneHint')}</small>
          </span>
        </label>
        {error && <div className="form-error" role="alert"><AlertCircle size={15} /><span>{error}</span></div>}
      </form>
    </Modal>
  );
}

/* ────────────────────────────────────────────── Task modal */
function TaskModal({
  task, presetColumnId, columns, employees, suggestedLabels, onClose, onSave, onDelete,
}: {
  task: Task | null;
  presetColumnId?: number;
  columns: BoardColumn[];
  employees: Employee[];
  suggestedLabels: string[];
  onClose: () => void;
  onSave: (data: TaskPayload) => Promise<void>;
  onDelete?: () => void;
}) {
  const { t } = useApp();
  const [title, setTitle] = useState(task?.title || '');
  const [description, setDescription] = useState(task?.description || '');
  const [columnId, setColumnId] = useState<number>(task?.columnId || presetColumnId || columns[0]?.id || 0);
  const [priority, setPriority] = useState<Priority>(task?.priority || 'medium');
  const [dueDate, setDueDate] = useState(task?.dueDate || '');
  const [assigneeId, setAssigneeId] = useState<string>(task?.assigneeId ? String(task.assigneeId) : '');
  const [labels, setLabels] = useState<string[]>(task?.labels || []);
  const [labelInput, setLabelInput] = useState('');
  const [checklist, setChecklist] = useState<ChecklistItem[]>(task?.checklist || []);
  const [newItem, setNewItem] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const addLabel = (raw?: string) => {
    const value = (raw ?? labelInput).trim().replace(/,$/, '');
    if (!value) return;
    if (!labels.some((l) => l.toLowerCase() === value.toLowerCase()) && labels.length < 8) {
      setLabels((prev) => [...prev, value]);
    }
    if (raw === undefined) setLabelInput('');
  };

  const addChecklistItem = () => {
    const text = newItem.trim();
    if (!text) return;
    setChecklist((prev) => [...prev, { id: `c${Date.now()}`, text, done: false }]);
    setNewItem('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) { setError(t('tasks.taskTitle')); return; }
    if (!columnId) { setError(t('tasks.taskColumn')); return; }
    setSaving(true);
    setError('');
    try {
      await onSave({
        title: title.trim(),
        description: description.trim(),
        columnId,
        priority,
        dueDate: dueDate || null,
        assigneeId: assigneeId ? Number(assigneeId) : null,
        labels,
        checklist: checklist.map((item) => ({ ...item, text: item.text.trim() })).filter((item) => item.text),
      });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  const unusedSuggestions = suggestedLabels.filter((l) => !labels.some((x) => x.toLowerCase() === l.toLowerCase())).slice(0, 8);

  return (
    <Modal
      title={task ? t('tasks.editTaskTitle') : t('tasks.newTaskTitle')}
      onClose={onClose}
      size="lg"
      footer={
        <>
          {task && onDelete && (
            <button type="button" className="btn btn-danger" onClick={onDelete}><Trash2 size={15} /><span>{t('tasks.deleteTask')}</span></button>
          )}
          <span className="flex-spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}><span>{t('common.cancel')}</span></button>
          <button type="submit" form="task-form" className="btn btn-primary" disabled={saving}>
            {saving ? <span>{t('common.saving')}</span> : <><Check size={16} /><span>{task ? t('common.saveChanges') : t('common.create')}</span></>}
          </button>
        </>
      }
    >
      <form id="task-form" className="form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">{t('tasks.taskTitle')}</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('tasks.taskTitlePlaceholder')} autoFocus maxLength={140} />
        </label>

        <label className="field">
          <span className="field-label">{t('tasks.taskDescription')}</span>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('tasks.taskDescriptionPlaceholder')} maxLength={1000} />
        </label>

        <div className="form-grid two">
          <label className="field">
            <span className="field-label">{t('tasks.taskColumn')}</span>
            <select value={columnId} onChange={(e) => setColumnId(Number(e.target.value))}>
              {columns.map((col) => <option key={col.id} value={col.id}>{col.title}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('tasks.taskPriority')}</span>
            <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('tasks.taskDue')}</span>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">{t('tasks.taskAssignee')}</span>
            <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">{t('tasks.unassigned')}</option>
              {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
            </select>
          </label>
        </div>

        <div className="field">
          <span className="field-label">{t('tasks.taskLabels')}</span>
          <div className="tag-editor">
            {labels.map((label) => (
              <Pill key={label} color={labelColor(label)} className="tag-chip">
                {label}
                <button type="button" onClick={() => setLabels((prev) => prev.filter((l) => l !== label))} aria-label={`${t('common.remove')} ${label}`}><X size={12} /></button>
              </Pill>
            ))}
            <span className="tag-input-wrap">
              <Tag size={14} />
              <input
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addLabel(); } }}
                placeholder={t('tasks.labelPlaceholder')}
                maxLength={28}
              />
              <button type="button" className="btn btn-xs btn-ghost" onClick={() => addLabel()}><Plus size={13} /><span>{t('tasks.labelAdd')}</span></button>
            </span>
          </div>
          {unusedSuggestions.length > 0 && (
            <div className="label-suggestions">
              {unusedSuggestions.map((label) => (
                <button key={label} type="button" className="btn btn-xs label-suggestion" onClick={() => addLabel(label)}>
                  <Plus size={12} /><span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="field">
          <span className="field-label">{t('tasks.taskChecklist')}{checklist.length > 0 && <em> · {checklist.filter((i) => i.done).length}/{checklist.length}</em>}</span>
          <div className="checklist-editor">
            {checklist.length === 0 && <p className="checklist-empty">{t('tasks.checklistEmpty')}</p>}
            {checklist.map((item) => (
              <div key={item.id} className={`checklist-row ${item.done ? 'is-done' : ''}`.trim()}>
                <button type="button" className={`check-toggle ${item.done ? 'is-checked' : ''}`.trim()} onClick={() => setChecklist((prev) => prev.map((c) => c.id === item.id ? { ...c, done: !c.done } : c))} aria-label={item.text}>
                  {item.done && <Check size={12} />}
                </button>
                <input
                  value={item.text}
                  onChange={(e) => setChecklist((prev) => prev.map((c) => c.id === item.id ? { ...c, text: e.target.value } : c))}
                  maxLength={160}
                />
                <button type="button" className="btn btn-icon btn-ghost btn-xs" onClick={() => setChecklist((prev) => prev.filter((c) => c.id !== item.id))} aria-label={t('common.remove')}>
                  <X size={14} />
                </button>
              </div>
            ))}
            <div className="checklist-add">
              <input
                value={newItem}
                onChange={(e) => setNewItem(e.target.value)}
                onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') { e.preventDefault(); addChecklistItem(); } }}
                placeholder={t('tasks.checklistAddPlaceholder')}
                maxLength={160}
              />
              <button type="button" className="btn btn-sm" onClick={addChecklistItem}><Plus size={14} /><span>{t('common.add')}</span></button>
            </div>
          </div>
        </div>

        {error && <div className="form-error" role="alert"><AlertCircle size={15} /><span>{error}</span></div>}
      </form>
    </Modal>
  );
}

/* ────────────────────────────────────────────── Page */
function boardStats(board: Board) {
  let total = 0;
  let done = 0;
  let columns = 0;
  for (const column of board.columns) {
    columns += 1;
    total += column.tasks.length;
    if (column.isDone) done += column.tasks.length;
  }
  return { total, done, columns, pct: total > 0 ? done / total : 0 };
}

export function Tasks() {
  const { t, toast, confirm, language } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [boards, setBoards] = useState<Board[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [boardModal, setBoardModal] = useState<{ board: Board | null } | null>(null);
  const [columnModal, setColumnModal] = useState<{ column: BoardColumn | null; boardId: number } | null>(null);
  const [taskModal, setTaskModal] = useState<{ task: Task | null; columnId: number } | null>(null);
  const [drag, setDrag] = useState<{ type: 'task'; id: number; fromColumnId: number } | { type: 'column'; id: number; boardId: number } | null>(null);
  const [dropTarget, setDropTarget] = useState<{ columnId: number; beforeTaskId: number | null } | null>(null);
  const [columnDropTarget, setColumnDropTarget] = useState<number | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  const initialized = useRef(false);

  const loadBoards = async () => {
    try {
      const res = await api<{ boards: Board[] }>('/api/boards');
      setBoards(res.boards);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    let active = true;
    Promise.all([
      api<{ boards: Board[] }>('/api/boards'),
      api<FinanceData>('/api/finance'),
    ])
      .then(([b, f]) => {
        if (!active) return;
        setBoards(b.boards);
        setEmployees(f.employees);
        const requestedBoard = Number(searchParams.get('board'));
        const requested = b.boards.find((x) => x.id === requestedBoard) || null;
        const wantsNew = searchParams.get('new') === '1';
        if (requested) {
          setActiveBoardId(requested.id);
          if (wantsNew && requested.columns[0]) setTaskModal({ task: null, columnId: requested.columns[0].id });
        } else if (wantsNew) {
          const chosen = b.boards.find((x) => x.columns.length > 0) || b.boards[0] || null;
          if (chosen) {
            setActiveBoardId(chosen.id);
            if (chosen.columns[0]) setTaskModal({ task: null, columnId: chosen.columns[0].id });
          }
        }
        if (searchParams.get('board') || searchParams.get('new')) navigate('/tarefas', { replace: true });
      })
      .catch((err) => { if (active) toast(errorMessage(err), 'error'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeBoard = useMemo(
    () => (activeBoardId ? boards.find((b) => b.id === activeBoardId) || null : null),
    [boards, activeBoardId],
  );

  const allLabels = useMemo(() => {
    const set = new Set<string>();
    boards.forEach((b) => b.columns.forEach((c) => c.tasks.forEach((task) => task.labels.forEach((l) => set.add(l)))));
    return Array.from(set);
  }, [boards]);

  const applyBoards = (next: Board[]) => {
    setBoards(next);
    setActiveBoardId((current) => (current && next.some((b) => b.id === current) ? current : null));
  };

  const clearDrag = () => {
    setDrag(null);
    setDropTarget(null);
    setColumnDropTarget(null);
  };

  /* ── Board actions */
  const saveBoard = async (data: { name: string; description: string; color: string }) => {
    if (boardModal?.board) {
      const res = await put<{ boards: Board[] }>(`/api/boards/${boardModal.board.id}`, data);
      applyBoards(res.boards);
      toast(t('tasks.boardUpdated'));
    } else {
      const res = await post<{ boards: Board[] }>('/api/boards', data);
      setBoards(res.boards);
      const newest = res.boards.find((b) => !boards.some((old) => old.id === b.id)) || res.boards[res.boards.length - 1];
      if (newest) setActiveBoardId(newest.id);
      toast(t('tasks.boardCreated'));
    }
    setBoardModal(null);
  };

  const deleteBoard = async (board: Board) => {
    const ok = await confirm({ title: t('tasks.confirmDeleteBoard', { name: board.name }), message: t('tasks.confirmDeleteBoardMsg'), confirmLabel: t('common.delete'), danger: true });
    if (!ok) return;
    try {
      const res = await del<{ boards: Board[] }>(`/api/boards/${board.id}`);
      setBoardModal(null);
      setBoards(res.boards);
      setActiveBoardId((current) => (current === board.id ? null : current));
      toast(t('tasks.boardDeleted'));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  /* ── Column actions */
  const saveColumn = async (data: { title: string; isDone: boolean }) => {
    if (!columnModal) return;
    if (columnModal.column) {
      const res = await put<{ boards: Board[] }>(`/api/columns/${columnModal.column.id}`, data);
      applyBoards(res.boards);
      toast(t('tasks.columnUpdated'));
    } else {
      const res = await post<{ boards: Board[] }>(`/api/boards/${columnModal.boardId}/columns`, data);
      applyBoards(res.boards);
      toast(t('tasks.columnCreated'));
    }
    setColumnModal(null);
  };

  const deleteColumn = async (column: BoardColumn) => {
    const ok = await confirm({ title: t('tasks.confirmDeleteColumn', { name: column.title }), message: t('tasks.confirmDeleteColumnMsg'), confirmLabel: t('common.delete'), danger: true });
    if (!ok) return;
    try {
      const res = await del<{ boards: Board[] }>(`/api/columns/${column.id}`);
      setColumnModal(null);
      applyBoards(res.boards);
      toast(t('tasks.columnDeleted'));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const reorderColumns = async (boardId: number, ids: number[], previousIds: number[]) => {
    if (ids.every((id, i) => id === previousIds[i])) return;
    try {
      const res = await put<{ boards: Board[] }>('/api/columns/reorder', { boardId, ids });
      applyBoards(res.boards);
    } catch (err) {
      toast(errorMessage(err), 'error');
      void loadBoards();
    }
  };

  const moveColumnByOffset = (column: BoardColumn, offset: number) => {
    if (!activeBoard) return;
    const ids = activeBoard.columns.map((c) => c.id);
    const index = ids.indexOf(column.id);
    const target = index + offset;
    if (index < 0 || target < 0 || target >= ids.length) return;
    const next = [...ids];
    [next[index], next[target]] = [next[target], next[index]];
    void reorderColumns(activeBoard.id, next, ids);
  };

  /* ── Task actions */
  const saveTask = async (data: TaskPayload) => {
    if (!taskModal) return;
    if (taskModal.task) {
      const res = await put<{ boards: Board[] }>(`/api/tasks/${taskModal.task.id}`, data);
      applyBoards(res.boards);
      toast(t('tasks.taskUpdated'));
    } else {
      const res = await post<{ boards: Board[] }>('/api/tasks', data);
      applyBoards(res.boards);
      toast(t('tasks.taskCreated'));
    }
    setTaskModal(null);
  };

  const deleteTask = async () => {
    if (!taskModal?.task) return;
    const task = taskModal.task;
    const ok = await confirm({ title: t('tasks.confirmDeleteTask', { name: task.title }), message: t('tasks.confirmDeleteTaskMsg'), confirmLabel: t('common.delete'), danger: true });
    if (!ok) return;
    try {
      const res = await del<{ boards: Board[] }>(`/api/tasks/${task.id}`);
      setTaskModal(null);
      applyBoards(res.boards);
      toast(t('tasks.taskDeleted'));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const moveTask = async (taskId: number, columnId: number, beforeTaskId: number | null) => {
    try {
      const res = await put<{ boards: Board[] }>(`/api/tasks/${taskId}/move`, { columnId, beforeTaskId });
      applyBoards(res.boards);
    } catch (err) {
      toast(errorMessage(err), 'error');
      void loadBoards();
    }
  };

  /* ── Drag & drop */
  const startTaskDrag = (event: DragEvent, task: Task) => {
    event.stopPropagation();
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', `task:${task.id}`);
    const next = { type: 'task' as const, id: task.id, fromColumnId: task.columnId };
    dragRef.current = next;
    setDrag(next);
    setDropTarget(null);
  };

  const startColumnDrag = (event: DragEvent, column: BoardColumn) => {
    if (!activeBoard) return;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', `column:${column.id}`);
    const next = { type: 'column' as const, id: column.id, boardId: activeBoard.id };
    dragRef.current = next;
    setDrag(next);
    setColumnDropTarget(null);
  };

  const handleColumnDragOver = (event: DragEvent, columnId: number) => {
    const current = dragRef.current;
    if (!current) return;
    if (current.type === 'task') {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      setDropTarget((prev) => (prev && prev.columnId === columnId && prev.beforeTaskId === null ? prev : { columnId, beforeTaskId: null }));
    } else if (current.type === 'column' && current.id !== columnId) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      setColumnDropTarget(columnId);
    }
  };

  const handleColumnDrop = (event: DragEvent, columnId: number) => {
    const current = dragRef.current;
    if (!current) return;
    event.preventDefault();
    if (current.type === 'task') {
      const before = dropTarget && dropTarget.columnId === columnId ? dropTarget.beforeTaskId : null;
      if (before !== current.id) void moveTask(current.id, columnId, before);
    } else if (current.type === 'column' && activeBoard && current.id !== columnId) {
      const ids = activeBoard.columns.map((c) => c.id).filter((id) => id !== current.id);
      const targetIndex = ids.indexOf(columnId);
      if (targetIndex >= 0) ids.splice(targetIndex, 0, current.id);
      else ids.push(current.id);
      void reorderColumns(activeBoard.id, ids, activeBoard.columns.map((c) => c.id));
    }
    clearDrag();
  };

  const handleCardDragOver = (event: DragEvent, columnId: number, taskId: number) => {
    const current = dragRef.current;
    if (!current || current.type !== 'task') return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    setDropTarget((prev) => (prev && prev.columnId === columnId && prev.beforeTaskId === taskId ? prev : { columnId, beforeTaskId: taskId }));
  };

  const handleCardDrop = (event: DragEvent, columnId: number, beforeTaskId: number) => {
    const current = dragRef.current;
    if (!current || current.type !== 'task') return;
    event.preventDefault();
    event.stopPropagation();
    if (beforeTaskId !== current.id) void moveTask(current.id, columnId, beforeTaskId);
    clearDrag();
  };

  if (loading) {
    return <div className="page-loading"><span className="spinner" /><span>{t('common.loading')}</span></div>;
  }

  const today = todayStr();
  const hubStats = boards.reduce((acc, board) => {
    const s = boardStats(board);
    acc.tasks += s.total;
    acc.done += s.done;
    return acc;
  }, { tasks: 0, done: 0 });

  return (
    <div className="page tasks-page">
      <PageHeader
        title={t('tasks.title')}
        actions={
          activeBoard ? (
            <>
              <button type="button" className="btn" onClick={() => setActiveBoardId(null)}>
                <ChevronLeft size={16} /><span>{t('tasks.hub.back')}</span>
              </button>
              <button type="button" className="btn" onClick={() => setBoardModal({ board: activeBoard })}>
                <Pencil size={15} /><span>{t('tasks.hub.customize')}</span>
              </button>
              {activeBoard.columns.length > 0 && (
                <button type="button" className="btn btn-primary" onClick={() => setTaskModal({ task: null, columnId: activeBoard.columns[0].id })}>
                  <Plus size={16} /><span>{t('tasks.newTask')}</span>
                </button>
              )}
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => setBoardModal({ board: null })}>
              <Plus size={16} /><span>{t('tasks.newBoard')}</span>
            </button>
          )
        }
      />

      {!activeBoard && (
        <>
          {boards.length === 0 ? (
            <Reveal>
              <div className="panel">
                <EmptyState
                  icon={LayoutGrid}
                  title={t('tasks.noBoardsTitle')}
                  text={t('tasks.noBoardsMsg')}
                  action={<button type="button" className="btn btn-primary" onClick={() => setBoardModal({ board: null })}><Plus size={16} /><span>{t('tasks.newBoard')}</span></button>}
                />
              </div>
            </Reveal>
          ) : (
            <div className="board-hub">
              <Reveal>
                <div className="board-hub-head">
                  <p>{t('tasks.hub.summary', { boards: boards.length, tasks: hubStats.tasks, done: hubStats.done })}</p>
                  <span className="board-hub-hint">{t('tasks.hub.newCardHint')}</span>
                </div>
              </Reveal>
              <div className="board-hub-grid">
                {boards.map((board, index) => {
                  const stats = boardStats(board);
                  return (
                    <Reveal key={board.id} delay={Math.min(index * 50, 250)}>
                      <article className="board-card panel" style={{ ['--board-color' as string]: board.color }}>
                        <button
                          type="button"
                          className="board-card-open"
                          onClick={() => setActiveBoardId(board.id)}
                          aria-label={`${t('tasks.hub.open')}: ${board.name}`}
                        >
                          <span className="board-card-stripe" aria-hidden="true" />
                          <div className="board-card-head">
                            <span className="board-card-mark" aria-hidden="true"><LayoutGrid size={18} /></span>
                            <div className="board-card-tools">
                              <span
                                role="button"
                                tabIndex={0}
                                className="board-card-tool"
                                title={t('tasks.editBoardTitle')}
                                aria-label={t('tasks.editBoardTitle')}
                                onClick={(e) => { e.stopPropagation(); setBoardModal({ board }); }}
                                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setBoardModal({ board }); } }}
                              >
                                <Pencil size={14} />
                              </span>
                            </div>
                          </div>
                          <h3>{board.name}</h3>
                          <p className="board-card-desc">{board.description || t('tasks.hub.enter')}</p>
                          <div className="board-card-meta">
                            <span>{t('tasks.hub.columns', { count: stats.columns })}</span>
                            <span>{t('tasks.taskCount', { count: stats.total })}</span>
                          </div>
                          <div className="board-card-progress">
                            <div className="board-card-progress-head">
                              <span>{t('tasks.hub.progress')}</span>
                              <strong>{stats.total > 0 ? t('tasks.hub.tasksDone', { done: stats.done, total: stats.total }) : t('tasks.hub.emptyProgress')}</strong>
                            </div>
                            <div className="progress progress-thin">
                              <span style={{ width: `${Math.round(stats.pct * 100)}%`, backgroundColor: board.color }} />
                            </div>
                          </div>
                          <span className="board-card-enter">
                            <span>{stats.total > 0 ? t('tasks.hub.enter') : t('tasks.hub.customize')}</span>
                            <ArrowRight size={15} />
                          </span>
                        </button>
                        <div className="board-card-foot">
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => void deleteBoard(board)}>
                            <Trash2 size={14} /><span>{t('tasks.deleteBoard')}</span>
                          </button>
                        </div>
                      </article>
                    </Reveal>
                  );
                })}
                <Reveal delay={Math.min(boards.length * 50, 300)}>
                  <button
                    type="button"
                    className="btn board-card board-card-new"
                    onClick={() => setBoardModal({ board: null })}
                  >
                    <span className="board-card-new-icon"><Plus size={20} /></span>
                    <strong>{t('tasks.newBoard')}</strong>
                    <span>{t('tasks.hub.newCardHint')}</span>
                  </button>
                </Reveal>
              </div>
            </div>
          )}
        </>
      )}

      {activeBoard && (
        <>
          <Reveal>
            <div className="board-detail-bar panel" style={{ ['--board-color' as string]: activeBoard.color }}>
              <span className="board-detail-dot" aria-hidden="true" />
              <div className="board-detail-copy">
                <h3>{activeBoard.name}</h3>
                <p>{activeBoard.description || t('tasks.dragHint')}</p>
              </div>
              <div className="board-detail-stats">
                <span>{t('tasks.hub.columns', { count: activeBoard.columns.length })}</span>
                <span>{t('tasks.hub.tasksDone', { done: boardStats(activeBoard).done, total: boardStats(activeBoard).total })}</span>
              </div>
              <button type="button" className="btn btn-icon board-detail-delete" onClick={() => void deleteBoard(activeBoard)} aria-label={t('tasks.deleteBoard')} title={t('tasks.deleteBoard')}>
                <Trash2 size={16} />
              </button>
            </div>
          </Reveal>

          <div className="board-canvas">
            {activeBoard.columns.length === 0 && (
              <div className="board-empty">
                <EmptyState icon={LayoutGrid} title={t('tasks.noColumns')} text="" action={<button type="button" className="btn btn-primary" onClick={() => setColumnModal({ column: null, boardId: activeBoard.id })}><Plus size={16} /><span>{t('tasks.addColumn')}</span></button>} />
              </div>
            )}

            {activeBoard.columns.map((column, index) => {
              const tasks = column.tasks;
              const isDropTarget = dropTarget?.columnId === column.id && dropTarget.beforeTaskId === null;
              const isColumnOver = columnDropTarget === column.id;
              return (
                <section
                  key={column.id}
                  className={`kanban-col ${isDropTarget ? 'drag-over' : ''} ${isColumnOver ? 'column-drag-over' : ''}`.trim()}
                  style={{ ['--col-color' as string]: activeBoard.color }}
                  onDragOver={(e) => handleColumnDragOver(e, column.id)}
                  onDrop={(e) => handleColumnDrop(e, column.id)}
                  aria-label={column.title}
                >
                  <header className="kanban-col-head">
                    <div className="column-drag-zone" draggable onDragStart={(e) => startColumnDrag(e, column)} title={t('tasks.dragHint')}>
                      <GripVertical size={15} className="column-grip" />
                      <h3>{column.title}</h3>
                      <span className="col-count">{tasks.length}</span>
                      {column.isDone && <span className="col-done" title={t('tasks.columnDoneLabel')}><CheckCircle2 size={15} /></span>}
                    </div>
                    <div className="col-actions">
                      <button type="button" className="btn btn-icon btn-ghost btn-xs" disabled={index === 0} onClick={() => moveColumnByOffset(column, -1)} aria-label={t('tasks.moveColumnLeft')} title={t('tasks.moveColumnLeft')}><ChevronLeft size={15} /></button>
                      <button type="button" className="btn btn-icon btn-ghost btn-xs" disabled={index === activeBoard.columns.length - 1} onClick={() => moveColumnByOffset(column, 1)} aria-label={t('tasks.moveColumnRight')} title={t('tasks.moveColumnRight')}><ChevronRight size={15} /></button>
                      <button type="button" className="btn btn-icon btn-ghost btn-xs" onClick={() => setColumnModal({ column, boardId: activeBoard.id })} aria-label={t('tasks.editColumnTitle')} title={t('tasks.editColumnTitle')}><Pencil size={14} /></button>
                      <button type="button" className="btn btn-icon btn-ghost btn-xs col-delete" onClick={() => void deleteColumn(column)} aria-label={t('tasks.deleteColumn')} title={t('tasks.deleteColumn')}><Trash2 size={14} /></button>
                    </div>
                  </header>

                  <div className="kanban-col-body">
                    {tasks.map((task) => {
                      const overdue = Boolean(task.dueDate && task.dueDate < today && !column.isDone);
                      const dueToday = task.dueDate === today && !column.isDone;
                      const checked = task.checklist.filter((i) => i.done).length;
                      const dragging = drag?.type === 'task' && drag.id === task.id;
                      const dropBefore = dropTarget?.columnId === column.id && dropTarget.beforeTaskId === task.id;
                      return (
                        <article
                          key={task.id}
                          className={`task-card ${dragging ? 'is-dragging' : ''} ${dropBefore ? 'drop-before' : ''} ${column.isDone ? 'is-complete' : ''}`.trim()}
                          draggable
                          onDragStart={(e) => startTaskDrag(e, task)}
                          onDragEnd={clearDrag}
                          onDragOver={(e) => handleCardDragOver(e, column.id, task.id)}
                          onDrop={(e) => handleCardDrop(e, column.id, task.id)}
                          onClick={() => setTaskModal({ task, columnId: column.id })}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTaskModal({ task, columnId: column.id }); } }}
                          role="button"
                          tabIndex={0}
                          aria-label={task.title}
                        >
                          <div className="task-card-top">
                            <div className="task-labels">
                              {task.labels.slice(0, 3).map((label) => <Pill key={label} color={labelColor(label)}>{label}</Pill>)}
                              {task.labels.length > 3 && <span className="label-more">+{task.labels.length - 3}</span>}
                            </div>
                            <Pill color={PRIORITY_COLORS[task.priority]}>{t(`priority.${task.priority}`)}</Pill>
                          </div>
                          <h4>{task.title}</h4>
                          {task.description && <p>{task.description}</p>}
                          {(task.dueDate || task.checklist.length > 0 || task.assigneeName) && (
                            <div className="task-card-foot">
                              <div className="task-card-meta">
                                {task.dueDate && (
                                  <span className={`task-due ${overdue ? 'is-overdue' : dueToday ? 'is-today' : ''}`.trim()}>
                                    <CalendarDays size={13} />
                                    {column.isDone ? t('tasks.doneOn') : overdue ? `${t('tasks.overdue')} · ${fmtDate(task.dueDate, 'dd MMM', language)}` : dueToday ? t('tasks.dueToday') : fmtDate(task.dueDate, 'dd MMM', language)}
                                  </span>
                                )}
                                {task.checklist.length > 0 && (
                                  <span className="task-meta"><ListChecks size={13} /> {t('tasks.checklistCount', { done: checked, total: task.checklist.length })}</span>
                                )}
                                {task.assigneeName && <Avatar name={task.assigneeName} color={task.assigneeColor} size={24} />}
                              </div>
                              {task.checklist.length > 0 && (
                                <div className="progress progress-thin"><span style={{ width: `${Math.round((checked / task.checklist.length) * 100)}%` }} /></div>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}

                    {tasks.length === 0 && (
                      <div className="kanban-empty">
                        <span>{t('tasks.emptyColumn')}</span>
                      </div>
                    )}

                    <button type="button" className="btn btn-ghost kanban-add-task" onClick={() => setTaskModal({ task: null, columnId: column.id })}>
                      <Plus size={15} /><span>{t('tasks.addTask')}</span>
                    </button>
                  </div>
                </section>
              );
            })}

            <button type="button" className="btn kanban-add-column" onClick={() => setColumnModal({ column: null, boardId: activeBoard.id })}>
              <Plus size={16} /><span>{t('tasks.addColumn')}</span>
            </button>
          </div>
        </>
      )}

      {boardModal && (
        <BoardModal
          board={boardModal.board}
          onClose={() => setBoardModal(null)}
          onSave={saveBoard}
          onDelete={boardModal.board ? () => void deleteBoard(boardModal.board!) : undefined}
        />
      )}

      {columnModal && activeBoard && (
        <ColumnModal
          column={columnModal.column}
          onClose={() => setColumnModal(null)}
          onSave={saveColumn}
          onDelete={columnModal.column ? () => void deleteColumn(columnModal.column!) : undefined}
        />
      )}

      {taskModal && activeBoard && (
        <TaskModal
          task={taskModal.task}
          presetColumnId={taskModal.columnId}
          columns={activeBoard.columns}
          employees={employees}
          suggestedLabels={allLabels}
          onClose={() => setTaskModal(null)}
          onSave={saveTask}
          onDelete={taskModal.task ? () => void deleteTask() : undefined}
        />
      )}
    </div>
  );
}
