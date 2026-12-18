import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, CalendarDays, CheckCircle2, CircleDollarSign, Clock3, Info, MessageCircle,
  Send, Sparkles, Trash2, TrendingUp, UserRound, UsersRound, Wallet,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { Avatar } from '../components/Avatar';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { useApp } from '../context/AppContext';
import { fmtDate } from '../lib/dates';
import type { AiOverview } from '../types';

const HISTORY_KEY = 'sf_ai_chat';

interface ChatItem {
  id: number;
  role: 'assistant' | 'user';
  text: string;
  at: string;
}

function readHistory(): ChatItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x) => x && (x.role === 'user' || x.role === 'assistant') && typeof x.text === 'string').slice(-60) : [];
  } catch {
    return [];
  }
}

/* ────────────────────────────────────────────── AI page */
export function Ai() {
  const { t, user, toast, money, number, language } = useApp();
  const [overview, setOverview] = useState<AiOverview | null>(null);
  const [items, setItems] = useState<ChatItem[]>(readHistory);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<AiOverview>('/api/ai/overview')
      .then(setOverview)
      .catch((err) => toast(errorMessage(err), 'error'));
  }, [toast]);

  useEffect(() => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(-60)));
  }, [items]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [items, busy]);

  const send = async (message: string) => {
    const text = message.trim();
    if (!text || busy) return;
    const now = new Date().toISOString();
    setItems((prev) => [...prev, { id: Date.now(), role: 'user', text, at: now }]);
    setDraft('');
    setBusy(true);
    try {
      const res = await api<{ reply: string }>('/api/ai/chat', { method: 'POST', body: { message: text } });
      setItems((prev) => [...prev, { id: Date.now() + 1, role: 'assistant', text: res.reply, at: new Date().toISOString() }]);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(draft);
  };

  const clear = () => {
    setItems([]);
    localStorage.removeItem(HISTORY_KEY);
    setClearOpen(false);
  };

  const suggestions = useMemo(() => [
    t('ai.suggestion1'), t('ai.suggestion2'), t('ai.suggestion3'), t('ai.suggestion4'),
  ], [t]);

  const kpis = overview?.kpis;
  const statCards = [
    { label: t('ai.monthIncome'), value: kpis ? money(kpis.monthIncome, { compact: true }) : '…', icon: CircleDollarSign, color: '#a8f06a' },
    { label: t('ai.receivable'), value: kpis ? money(kpis.pendingReceivable, { compact: true }) : '…', icon: Wallet, color: '#7cb8ff' },
    { label: t('ai.mrr'), value: kpis ? money(kpis.mrr, { compact: true }) : '…', icon: TrendingUp, color: '#b9a4ff' },
    { label: t('ai.pipeline'), value: kpis ? money(kpis.pipelineValue, { compact: true }) : '…', icon: Sparkles, color: '#f7a8d8' },
    { label: t('ai.overdueTasks'), value: kpis ? number(kpis.tasksOverdue) : '…', icon: Clock3, color: '#ff8a7a' },
    { label: t('ai.clients'), value: kpis ? number(kpis.activeClients) : '…', icon: UsersRound, color: '#6fe3d2' },
    { label: t('ai.chat'), value: kpis ? number(kpis.unreadChat) : '…', icon: MessageCircle, color: '#ffc66d' },
  ];

  return (
    <div className="page ai-page">
      <PageHeader
        title={t('ai.title')}
        actions={(
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setClearOpen(true)}>
              <Trash2 size={15} /><span>{t('ai.clear')}</span>
            </button>
            <Link to="/ia/conectar" className="btn btn-primary">
              <MessageCircle size={15} /><span>{t('ai.connectPhone')}</span>
            </Link>
          </>
        )}
      />
      <p className="page-sub">{t('ai.sub')}</p>

      <div className="ai-layout">
        <div className="ai-side">
          <section className="panel ai-overview-panel">
            <header className="panel-head">
              <div>
                <h3>{t('ai.overview')}</h3>
                <p>{overview ? fmtDate(overview.today, 'EEEE, dd MMM yyyy', language) : t('common.loading')}</p>
              </div>
              <span className="ai-online"><span className="live-dot" /> {t('ai.online')}</span>
            </header>
            <div className="ai-stats">
              {statCards.map((card) => {
                const Icon = card.icon;
                return (
                  <div key={card.label} className="ai-stat" style={{ ['--ai-color' as string]: card.color }}>
                    <span className="ai-stat-icon"><Icon size={16} /></span>
                    <span className="ai-stat-label">{card.label}</span>
                    <strong>{card.value}</strong>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel ai-insights-panel">
            <header className="panel-head">
              <div>
                <h3>{t('ai.insights')}</h3>
                <p>{t('ai.demoNote')}</p>
              </div>
            </header>
            <div className="ai-insights">
              {(overview?.insights || []).map((insight, i) => {
                const Icon = insight.tone === 'warn' ? AlertTriangle : insight.tone === 'good' ? CheckCircle2 : Info;
                return (
                  <div key={i} className={`ai-insight is-${insight.tone}`}>
                    <Icon size={15} />
                    <span>{insight.text}</span>
                  </div>
                );
              })}
            </div>
            {(overview?.upcomingEvents.length || 0) > 0 && (
              <div className="ai-events">
                <span className="field-label"><CalendarDays size={12} /> {t('nav.calendar')}</span>
                {overview?.upcomingEvents.map((event) => (
                  <div key={event.id} className="ai-event">
                    <strong>{event.title}</strong>
                    <span>{fmtDate(event.startAt, 'dd MMM · HH:mm', language)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="panel ai-chat-panel">
          <header className="ai-chat-head">
            <span className="ai-chat-avatar"><Sparkles size={20} /></span>
            <div>
              <strong>SystemFlow IA</strong>
              <span>{t('ai.online')}</span>
            </div>
            <span className="live-dot" />
          </header>

          <div className="ai-chat-messages" ref={scrollRef}>
            {items.length === 0 && (
              <div className="ai-welcome">
                <span className="ai-welcome-icon"><Sparkles size={30} /></span>
                <h3>{t('ai.hello', { name: (user?.name || '').split(' ')[0] })}</h3>
                <p>{t('ai.helloSub')}</p>
                <div className="ai-suggestions">
                  {suggestions.map((s) => (
                    <button key={s} type="button" className="ai-suggestion" onClick={() => void send(s)}>
                      <span>{s}</span><ArrowRight size={13} />
                    </button>
                  ))}
                </div>
              </div>
            )}
            {items.map((item) => (
              <div key={item.id} className={`ai-msg-row ${item.role === 'user' ? 'is-user' : ''}`.trim()}>
                {item.role === 'assistant'
                  ? <span className="ai-msg-avatar"><Sparkles size={16} /></span>
                  : <Avatar name={user?.name || t('ai.you')} src={user?.avatar} color="#a8f06a" size={30} />}
                <div className="ai-msg-bubble">
                  <div className="ai-msg-text">{item.text}</div>
                  <time>{new Date(item.at).toLocaleTimeString(language === 'en' ? 'en-US' : 'pt-BR', { hour: '2-digit', minute: '2-digit' })}</time>
                </div>
              </div>
            ))}
            {busy && (
              <div className="ai-msg-row">
                <span className="ai-msg-avatar"><Sparkles size={16} /></span>
                <div className="ai-msg-bubble is-thinking">
                  <span>{t('ai.thinking')}</span>
                  <i /><i /><i />
                </div>
              </div>
            )}
          </div>

          <form className="ai-composer" onSubmit={submit}>
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={t('ai.askPlaceholder')}
              maxLength={1000}
            />
            <button type="submit" className="btn btn-primary" disabled={busy || !draft.trim()} aria-label={t('ai.send')}>
              <Send size={17} />
            </button>
          </form>
        </section>
      </div>

      {clearOpen && (
        <Modal
          title={t('ai.clear')}
          onClose={() => setClearOpen(false)}
          size="sm"
          footer={(
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setClearOpen(false)}>{t('common.cancel')}</button>
              <button type="button" className="btn btn-danger" onClick={clear}><Trash2 size={15} /><span>{t('ai.clear')}</span></button>
            </>
          )}
        >
          <p className="modal-text">{t('ai.helloSub')}</p>
        </Modal>
      )}
    </div>
  );
}
