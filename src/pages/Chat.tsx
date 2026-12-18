import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Check, Image as ImageIcon, Info, MessageCircle, Paperclip, Pencil, Plus, Search, Send, Smile, Trash2,
  UserPlus, UsersRound, Video, X,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { Avatar } from '../components/Avatar';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { localeOf } from '../lib/format';
import type { ChatMember, ChatMessage, ChatRoom, User } from '../types';

const EMOJIS = [
  '😀', '😁', '😂', '🤣', '😊', '😍', '🥳', '😎', '🤔', '😅', '🙌', '👏',
  '👍', '🤝', '🔥', '🎉', '🚀', '💡', '✨', '📌', '✅', '❌', '❤️', '👀',
  '📈', '📉', '💰', '📅', '📎', '🎯', '☕', '⚡',
];

const MSG_COLORS = ['', '#a8f06a', '#7cb8ff', '#f7a8d8', '#ffc66d', '#b9a4ff', '#6fe3d2', '#ff8a7a', '#d5dcd6', '#2a332c'];

function inkFor(hex: string): string {
  if (!hex) return '';
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#071008' : '#eef2ee';
}

type BasicUser = { id: number; name: string; avatar: string | null; role: string; statusColor: string };

/* ────────────────────────────────────────────── New room modal */
function NewRoomModal({
  kind, users, currentUserId, onClose, onCreate,
}: {
  kind: 'group' | 'direct';
  users: BasicUser[];
  currentUserId: number;
  onClose: () => void;
  onCreate: (payload: { kind: 'group' | 'direct'; name?: string; memberIds: number[] }) => Promise<void>;
}) {
  const { t } = useApp();
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const candidates = users.filter((u) => u.id !== currentUserId && u.name.toLowerCase().includes(query.trim().toLowerCase()));
  const toggle = (id: number) => {
    if (kind === 'direct') setSelected([id]);
    else setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (kind === 'group' && !name.trim()) { setError(t('chat.groupName')); return; }
    if (!selected.length) { setError(t('chat.selectUser')); return; }
    setSaving(true);
    try {
      await onCreate({ kind, name: kind === 'group' ? name.trim() : undefined, memberIds: selected });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={kind === 'group' ? t('chat.newGroup') : t('chat.newDirect')}
      subtitle={kind === 'group' ? t('chat.members') : t('chat.selectUser')}
      onClose={onClose}
      size="md"
      footer={(
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="new-room-form" className="btn btn-primary" disabled={saving}>
            {kind === 'group' ? <UsersRound size={15} /> : <MessageCircle size={15} />}
            <span>{saving ? t('common.saving') : kind === 'group' ? t('chat.createGroup') : t('chat.createDirect')}</span>
          </button>
        </>
      )}
    >
      <form id="new-room-form" className="form" onSubmit={submit}>
        {kind === 'group' && (
          <label className="field">
            <span className="field-label">{t('chat.groupName')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={t('chat.groupName')} autoFocus />
          </label>
        )}
        <div className="search-box">
          <Search size={15} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('common.search')} />
        </div>
        <div className="chat-pick-list">
          {candidates.map((u) => {
            const active = selected.includes(u.id);
            return (
              <button key={u.id} type="button" className={`chat-pick ${active ? 'is-active' : ''}`.trim()} onClick={() => toggle(u.id)}>
                <Avatar name={u.name} src={u.avatar} color={u.statusColor} size={34} />
                <span className="chat-pick-copy">
                  <strong>{u.name}</strong>
                  <span>{u.role || u.statusColor}</span>
                </span>
                <span className={`chat-pick-check ${active ? 'is-on' : ''}`.trim()}>{active && <Check size={13} />}</span>
              </button>
            );
          })}
          {!candidates.length && <p className="mini-empty">{t('users.empty')}</p>}
        </div>
        {error && <div className="form-error" role="alert">{error}</div>}
      </form>
    </Modal>
  );
}

/* ────────────────────────────────────────────── Room info modal */
function RoomInfoModal({
  room, users, currentUserId, isAdmin, onClose, onSave, onAdd, onDelete,
}: {
  room: ChatRoom;
  users: BasicUser[];
  currentUserId: number;
  isAdmin: boolean;
  onClose: () => void;
  onSave: (payload: { name?: string; members: { userId: number; nickname: string; label: string }[] }) => Promise<void>;
  onAdd: (userId: number) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const { t } = useApp();
  const canManage = isAdmin || room.createdBy === currentUserId;
  const [name, setName] = useState(room.name);
  const [drafts, setDrafts] = useState<Record<number, { nickname: string; label: string }>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setName(room.name);
    const next: Record<number, { nickname: string; label: string }> = {};
    room.members.forEach((m) => { next[m.userId] = { nickname: m.nickname || '', label: m.label || '' }; });
    setDrafts(next);
  }, [room]);

  const memberIds = new Set(room.members.map((m) => m.userId));
  const candidates = users.filter((u) => !memberIds.has(u.id));

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await onSave({
        name: room.kind === 'group' ? name.trim() : undefined,
        members: room.members.map((m) => ({
          userId: m.userId,
          nickname: drafts[m.userId]?.nickname || '',
          label: drafts[m.userId]?.label || '',
        })),
      });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  const add = async (userId: number) => {
    setError('');
    try {
      await onAdd(userId);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Modal
      title={room.kind === 'group' ? t('chat.groupInfo') : room.displayName}
      subtitle={`${room.members.length} ${t('chat.members').toLowerCase()}`}
      onClose={onClose}
      size="md"
      footer={(
        <>
          {canManage && (
            <button type="button" className="btn btn-danger row-delete" onClick={() => void onDelete()}>
              <Trash2 size={15} /><span>{t('chat.deleteRoom')}</span>
            </button>
          )}
          <span className="flex-spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving}>
            <Check size={15} /><span>{saving ? t('common.saving') : t('common.saveChanges')}</span>
          </button>
        </>
      )}
    >
      <div className="form">
        {room.kind === 'group' && (
          <label className="field">
            <span className="field-label">{t('chat.groupName')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} disabled={!canManage} maxLength={80} />
          </label>
        )}

        <div>
          <span className="field-label">{t('chat.members')}</span>
          <p className="field-hint">{t('chat.nicknameHint')} {t('chat.labelHint')}</p>
        </div>

        <div className="chat-member-edit-list">
          {room.members.map((m) => {
            const editable = canManage || m.userId === currentUserId;
            const d = drafts[m.userId] || { nickname: '', label: '' };
            return (
              <div key={m.userId} className="chat-member-edit">
                <div className="chat-member-id">
                  <Avatar name={m.name} src={m.avatar} color={m.statusColor} size={34} />
                  <span>
                    <strong>{m.name} {m.userId === currentUserId && <em>({t('common.you')})</em>}</strong>
                    <small>{m.role}</small>
                  </span>
                </div>
                <div className="chat-member-fields">
                  <input
                    value={d.nickname}
                    disabled={!editable}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [m.userId]: { ...d, nickname: e.target.value } }))}
                    placeholder={t('chat.nickname')}
                    maxLength={40}
                    aria-label={t('chat.nickname')}
                  />
                  <input
                    value={d.label}
                    disabled={!editable}
                    onChange={(e) => setDrafts((prev) => ({ ...prev, [m.userId]: { ...d, label: e.target.value } }))}
                    placeholder={t('chat.label')}
                    maxLength={30}
                    aria-label={t('chat.label')}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {room.kind === 'group' && canManage && candidates.length > 0 && (
          <div>
            <span className="field-label">{t('chat.addMembers')}</span>
            <div className="chat-add-list">
              {candidates.map((u) => (
                <button key={u.id} type="button" className="chat-add-member" onClick={() => void add(u.id)}>
                  <Avatar name={u.name} src={u.avatar} color={u.statusColor} size={28} />
                  <span>{u.name}</span>
                  <UserPlus size={14} />
                </button>
              ))}
            </div>
          </div>
        )}
        {error && <div className="form-error" role="alert">{error}</div>}
      </div>
    </Modal>
  );
}

/* ────────────────────────────────────────────── Chat page */
export function Chat() {
  const { t, user, toast, confirm, language } = useApp();
  const locale = localeOf(language);
  const me = user?.id || 0;

  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [users, setUsers] = useState<BasicUser[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [attachment, setAttachment] = useState<{ data: string; type: 'image' | 'video'; name: string } | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [newKind, setNewKind] = useState<null | 'group' | 'direct'>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [editText, setEditText] = useState('');
  const [editBg, setEditBg] = useState('');
  const [bgMenuFor, setBgMenuFor] = useState<number | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastCountRef = useRef(0);

  const active = useMemo(() => rooms.find((r) => r.id === activeId) || null, [rooms, activeId]);
  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter((r) => r.displayName.toLowerCase().includes(q) || r.members.some((m) => m.name.toLowerCase().includes(q)));
  }, [rooms, search]);

  const loadRooms = () => {
    api<{ rooms: ChatRoom[] }>('/api/chat/rooms')
      .then((data) => setRooms(data.rooms || []))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadRooms();
    api<{ users: User[] }>('/api/users')
      .then((data) => setUsers((data.users || []).filter((u) => u.approved)))
      .catch(() => undefined);
    const timer = window.setInterval(loadRooms, 4000);
    return () => window.clearInterval(timer);
  }, []);

  // Messages polling for the active room.
  useEffect(() => {
    if (!activeId) { setMessages([]); return; }
    let alive = true;
    lastCountRef.current = 0;
    setMessagesLoading(true);
    const load = async (showLoader: boolean) => {
      try {
        const res = await api<{ messages: ChatMessage[] }>(`/api/chat/rooms/${activeId}/messages`);
        if (!alive) return;
        setMessages(res.messages || []);
        if ((res.messages || []).length !== lastCountRef.current) {
          lastCountRef.current = (res.messages || []).length;
          if (document.visibilityState === 'visible') {
            api(`/api/chat/rooms/${activeId}/read`, { method: 'POST' })
              .then(() => setRooms((prev) => prev.map((r) => (r.id === activeId ? { ...r, unread: 0 } : r))))
              .catch(() => undefined);
          }
        }
      } catch {
        /* keep previous messages */
      } finally {
        if (alive && showLoader) setMessagesLoading(false);
      }
    };
    void load(true);
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(false); }, 1500);
    return () => { alive = false; window.clearInterval(timer); };
  }, [activeId]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, activeId]);

  const selectRoom = (id: number) => {
    setActiveId(id);
    setEditing(null);
    setBgMenuFor(null);
    setEmojiOpen(false);
    setAttachment(null);
    setDraft('');
    setMobileOpen(true);
    setRooms((prev) => prev.map((r) => (r.id === id ? { ...r, unread: 0 } : r)));
  };

  const createRoom = async (payload: { kind: 'group' | 'direct'; name?: string; memberIds: number[] }) => {
    const res = await api<{ rooms: ChatRoom[]; roomId: number }>('/api/chat/rooms', { method: 'POST', body: payload });
    setRooms(res.rooms || []);
    setNewKind(null);
    if (res.roomId) selectRoom(res.roomId);
  };

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
      toast(t('chat.attach'), 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast(t('chat.attachmentTooBig'), 'error');
      return;
    }
    const type = file.type.startsWith('video/') ? 'video' : 'image';
    const reader = new FileReader();
    reader.onload = () => setAttachment({ data: String(reader.result || ''), type, name: file.name });
    reader.onerror = () => toast(t('common.error'), 'error');
    reader.readAsDataURL(file);
  };

  const insertEmoji = (emoji: string) => {
    setDraft((prev) => `${prev}${emoji}`);
    setEmojiOpen(false);
  };

  const send = async () => {
    if (!activeId || sending) return;
    const body = draft.trim();
    if (!body && !attachment) return;
    setSending(true);
    try {
      const res = await api<{ message: ChatMessage; rooms: ChatRoom[] }>(`/api/chat/rooms/${activeId}/messages`, {
        method: 'POST',
        body: { body, attachment: attachment?.data || null, attachmentType: attachment?.type || '', attachmentName: attachment?.name || '' },
      });
      setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      setDraft('');
      setAttachment(null);
      setEmojiOpen(false);
      if (res.rooms) setRooms(res.rooms);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const startEdit = (msg: ChatMessage) => {
    setEditing(msg);
    setEditText(msg.body);
    setEditBg(msg.background || '');
    setBgMenuFor(null);
    setEmojiOpen(false);
  };

  const saveEdit = async () => {
    if (!editing || sending) return;
    if (!editText.trim() && !editing.attachment) return;
    setSending(true);
    try {
      const res = await api<{ messages: ChatMessage[] }>(`/api/chat/messages/${editing.id}`, {
        method: 'PUT',
        body: { body: editText.trim(), background: editBg },
      });
      setMessages(res.messages || []);
      setEditing(null);
      setEditText('');
      setEditBg('');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const changeBg = async (msg: ChatMessage, color: string) => {
    setBgMenuFor(null);
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, background: color === msg.background ? '' : color } : m)));
    try {
      const res = await api<{ messages: ChatMessage[] }>(`/api/chat/messages/${msg.id}`, {
        method: 'PUT',
        body: { body: msg.body, background: color === msg.background ? '' : color },
      });
      setMessages(res.messages || []);
    } catch (err) {
      toast(errorMessage(err), 'error');
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
    }
  };

  const removeMessage = async (msg: ChatMessage) => {
    const ok = await confirm({ title: t('chat.deleteConfirm'), danger: true, confirmLabel: t('common.delete') });
    if (!ok) return;
    try {
      const res = await api<{ messages: ChatMessage[] }>(`/api/chat/messages/${msg.id}`, { method: 'DELETE' });
      setMessages(res.messages || []);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const saveRoom = async (payload: { name?: string; members: { userId: number; nickname: string; label: string }[] }) => {
    if (!activeId) return;
    const res = await api<{ rooms: ChatRoom[] }>(`/api/chat/rooms/${activeId}`, { method: 'PUT', body: payload });
    setRooms(res.rooms || []);
    toast(t('chat.saved'), 'success');
  };

  const addMember = async (userId: number) => {
    if (!activeId) return;
    const res = await api<{ rooms: ChatRoom[] }>(`/api/chat/rooms/${activeId}`, { method: 'PUT', body: { addMemberIds: [userId] } });
    setRooms(res.rooms || []);
  };

  const deleteRoom = async () => {
    if (!activeId) return;
    const ok = await confirm({ title: t('chat.deleteRoomConfirm'), danger: true, confirmLabel: t('common.delete') });
    if (!ok) return;
    try {
      const res = await api<{ rooms: ChatRoom[] }>(`/api/chat/rooms/${activeId}`, { method: 'DELETE' });
      setRooms(res.rooms || []);
      setInfoOpen(false);
      setActiveId(null);
      setMobileOpen(false);
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const memberOf = (userId: number | null): ChatMember | undefined => active?.members.find((m) => m.userId === userId);
  const displayName = (msg: ChatMessage) => {
    const m = memberOf(msg.userId);
    return m?.nickname || m?.name || msg.senderName;
  };
  const previewOf = (room: ChatRoom) => {
    const last = room.lastMessage;
    if (!last) return t('chat.noMessages');
    const prefix = room.kind === 'group' && last.userId !== me && last.senderName ? `${last.senderName.split(' ')[0]}: ` : '';
    if (!last.body && last.attachmentType) return `${prefix}${last.attachmentType === 'video' ? '🎬' : '🖼'} ${last.attachmentName || ''}`.trim();
    return `${prefix}${last.body}`;
  };
  const timeShort = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    return d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' });
  };
  const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

  const otherMember = active?.kind === 'direct' ? active.members.find((m) => m.userId !== me) : null;
  const canManageActive = Boolean(active && (user?.isAdmin || active.createdBy === me));

  return (
    <div className="page chat-page">
      <PageHeader title={t('chat.title')} actions={<span className="chat-live"><span className="live-dot" /> {t('chat.sub')}</span>} />

      <div className={`chat-shell ${mobileOpen && activeId ? 'is-room-open' : ''}`.trim()}>
        {/* Sidebar */}
        <aside className="chat-side">
          <div className="chat-side-head">
            <div className="search-box">
              <Search size={15} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('chat.search')} />
            </div>
            <div className="chat-side-actions">
              <button type="button" className="btn btn-sm btn-primary" onClick={() => setNewKind('group')} title={t('chat.newGroup')}>
                <Plus size={15} /><span>{t('chat.newGroup')}</span>
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setNewKind('direct')} title={t('chat.newDirect')}>
                <MessageCircle size={15} />
              </button>
            </div>
          </div>

          <div className="chat-room-list">
            {loading && <div className="chat-list-empty">{t('common.loading')}</div>}
            {!loading && filteredRooms.length === 0 && <div className="chat-list-empty">{t('chat.empty')}</div>}
            {filteredRooms.map((room) => {
              const other = room.kind === 'direct' ? room.members.find((m) => m.userId !== me) : null;
              return (
                <button
                  key={room.id}
                  type="button"
                  className={`chat-room ${room.id === activeId ? 'is-active' : ''} ${room.unread > 0 ? 'has-unread' : ''}`.trim()}
                  onClick={() => selectRoom(room.id)}
                >
                  {room.kind === 'direct'
                    ? <Avatar name={other?.name || room.displayName} src={other?.avatar} color={other?.statusColor || '#a8f06a'} size={44} />
                    : <span className="chat-group-avatar"><UsersRound size={19} /></span>}
                  <span className="chat-room-copy">
                    <span className="chat-room-top">
                      <strong>{room.displayName}</strong>
                      {room.lastMessage && <time>{timeShort(room.lastMessage.createdAt)}</time>}
                    </span>
                    <span className="chat-room-bottom">
                      <span className="chat-room-preview">{previewOf(room)}</span>
                      {room.unread > 0 && <b className="chat-unread">{room.unread > 99 ? '99+' : room.unread}</b>}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Conversation */}
        <section className="chat-main">
          {!active ? (
            <div className="chat-empty">
              <EmptyState icon={MessageCircle} title={t('chat.selectRoom')} text={t('chat.selectRoomSub')} />
              <div className="chat-empty-actions">
                <button type="button" className="btn btn-primary" onClick={() => setNewKind('group')}><Plus size={15} /><span>{t('chat.newGroup')}</span></button>
                <button type="button" className="btn btn-ghost" onClick={() => setNewKind('direct')}><MessageCircle size={15} /><span>{t('chat.newDirect')}</span></button>
              </div>
            </div>
          ) : (
            <>
              <header className="chat-head">
                <button type="button" className="btn btn-icon btn-ghost chat-back" onClick={() => { setMobileOpen(false); setActiveId(null); }} aria-label={t('common.back')}>
                  <X size={18} />
                </button>
                {active.kind === 'direct'
                  ? <Avatar name={otherMember?.name || active.displayName} src={otherMember?.avatar} color={otherMember?.statusColor || '#a8f06a'} size={40} />
                  : <span className="chat-group-avatar is-large"><UsersRound size={19} /></span>}
                <div className="chat-head-copy">
                  <strong>{active.displayName}</strong>
                  <span>
                    {active.kind === 'direct'
                      ? otherMember?.role || t('chat.direct')
                      : `${active.members.length} ${t('chat.members').toLowerCase()}`}
                  </span>
                </div>
                <button type="button" className="btn btn-icon btn-ghost" onClick={() => setInfoOpen(true)} title={t('chat.groupInfo')} aria-label={t('chat.groupInfo')}>
                  <Info size={18} />
                </button>
              </header>

              <div className="chat-messages" ref={scrollRef}>
                {messagesLoading && <div className="chat-messages-loading">{t('common.loading')}</div>}
                {!messagesLoading && messages.length === 0 && (
                  <div className="chat-no-messages">{t('chat.noMessages')}</div>
                )}
                {messages.map((msg) => {
                  const mine = msg.userId === me;
                  const member = memberOf(msg.userId);
                  const sender = (!mine || active.kind === 'group') ? (member?.nickname || member?.name || msg.senderName) : t('chat.you');
                  const label = member?.label || '';
                  return (
                    <div key={msg.id} className={`chat-msg-row ${mine ? 'is-mine' : ''}`.trim()}>
                      {!mine && <Avatar name={member?.name || msg.senderName} src={member?.avatar || msg.senderAvatar} color={member?.statusColor || msg.senderColor || '#a8f06a'} size={30} />}
                      <div className="chat-msg-col">
                        {(active.kind === 'group' || label) && (
                          <div className="chat-msg-meta">
                            {active.kind === 'group' && <strong>{sender}</strong>}
                            {label && <span className="chat-msg-label">{label}</span>}
                          </div>
                        )}
                        <div
                          className={`chat-bubble ${mine ? 'is-mine' : 'is-theirs'} ${msg.background ? 'has-bg' : ''}`.trim()}
                          style={msg.background ? { backgroundColor: msg.background, color: inkFor(msg.background) } : undefined}
                        >
                          {msg.attachment && msg.attachmentType === 'image' && (
                            <a className="chat-attachment" href={msg.attachment} target="_blank" rel="noreferrer">
                              <img src={msg.attachment} alt={msg.attachmentName || t('chat.photo')} loading="lazy" />
                            </a>
                          )}
                          {msg.attachment && msg.attachmentType === 'video' && (
                            <video className="chat-attachment" src={msg.attachment} controls preload="metadata" />
                          )}
                          {msg.body && <span className="chat-bubble-text">{msg.body}</span>}
                          <span className="chat-bubble-foot">
                            {msg.editedAt && <em>{t('chat.edited')}</em>}
                            <time>{timeOf(msg.createdAt)}</time>
                          </span>

                          <div className="chat-msg-actions">
                            {mine && (
                              <button type="button" onClick={() => startEdit(msg)} title={t('chat.editMessage')} aria-label={t('chat.editMessage')}>
                                <Pencil size={12} />
                              </button>
                            )}
                            {mine && (
                              <button type="button" onClick={() => setBgMenuFor((prev) => (prev === msg.id ? null : msg.id))} title={t('chat.background')} aria-label={t('chat.background')}>
                                <span className="chat-palette-dot" />
                              </button>
                            )}
                            {(mine || user?.isAdmin) && (
                              <button type="button" onClick={() => void removeMessage(msg)} title={t('chat.delete')} aria-label={t('chat.delete')}>
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>

                          {bgMenuFor === msg.id && (
                            <div className="chat-bg-pop" role="menu" aria-label={t('chat.background')}>
                              {MSG_COLORS.map((color) => (
                                <button
                                  key={color || 'default'}
                                  type="button"
                                  className={`chat-bg-swatch ${(!msg.background && !color) || msg.background === color ? 'is-active' : ''} ${!color ? 'is-default' : ''}`.trim()}
                                  style={color ? { backgroundColor: color } : undefined}
                                  onClick={() => void changeBg(msg, color)}
                                  aria-label={color || 'default'}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {editing ? (
                <div className="chat-edit-bar">
                  <div className="chat-edit-head">
                    <Pencil size={13} /><span>{t('chat.editing')}</span>
                  </div>
                  <div className="chat-edit-row">
                    <input
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void saveEdit(); } if (e.key === 'Escape') setEditing(null); }}
                      autoFocus
                      placeholder={t('chat.typeMessage')}
                    />
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void saveEdit()} disabled={sending}>
                      <Check size={15} /><span>{t('chat.saveEdit')}</span>
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>
                      <X size={15} /><span>{t('chat.cancelEdit')}</span>
                    </button>
                  </div>
                  <div className="chat-edit-colors">
                    <span>{t('chat.background')}</span>
                    {MSG_COLORS.map((color) => (
                      <button
                        key={color || 'default'}
                        type="button"
                        className={`chat-bg-swatch ${(!editBg && !color) || editBg === color ? 'is-active' : ''} ${!color ? 'is-default' : ''}`.trim()}
                        style={color ? { backgroundColor: color } : undefined}
                        onClick={() => setEditBg(color)}
                        aria-label={color || 'default'}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="chat-composer">
                  {attachment && (
                    <div className="chat-attach-preview">
                      {attachment.type === 'image'
                        ? <img src={attachment.data} alt={attachment.name} />
                        : <span className="chat-attach-video"><Video size={18} /> {attachment.name}</span>}
                      <span className="chat-attach-name">{attachment.name}</span>
                      <button type="button" onClick={() => setAttachment(null)} aria-label={t('chat.removeAttachment')}><X size={14} /></button>
                    </div>
                  )}
                  {emojiOpen && (
                    <div className="chat-emoji-pop">
                      {EMOJIS.map((emoji) => (
                        <button key={emoji} type="button" onClick={() => insertEmoji(emoji)}>{emoji}</button>
                      ))}
                    </div>
                  )}
                  <div className="chat-composer-row">
                    <button type="button" className="btn btn-icon btn-ghost chat-tool" onClick={() => setEmojiOpen((v) => !v)} title={t('chat.emoji')} aria-label={t('chat.emoji')}>
                      <Smile size={19} />
                    </button>
                    <button type="button" className="btn btn-icon btn-ghost chat-tool" onClick={() => fileRef.current?.click()} title={t('chat.attach')} aria-label={t('chat.attach')}>
                      <Paperclip size={18} />
                    </button>
                    <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={handleFile} />
                    <textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); }
                      }}
                      placeholder={t('chat.typeMessage')}
                      rows={1}
                      maxLength={4000}
                    />
                    <button type="button" className="btn btn-primary chat-send" onClick={() => void send()} disabled={sending || (!draft.trim() && !attachment)}>
                      <Send size={17} /><span>{t('chat.send')}</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {newKind && (
        <NewRoomModal
          kind={newKind}
          users={users}
          currentUserId={me}
          onClose={() => setNewKind(null)}
          onCreate={createRoom}
        />
      )}

      {infoOpen && active && (
        <RoomInfoModal
          room={active}
          users={users}
          currentUserId={me}
          isAdmin={Boolean(user?.isAdmin)}
          onClose={() => setInfoOpen(false)}
          onSave={saveRoom}
          onAdd={addMember}
          onDelete={deleteRoom}
        />
      )}
    </div>
  );
}
