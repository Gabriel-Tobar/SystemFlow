import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, CalendarDays, Check, CheckCircle2, Clipboard, Copy, Image as ImageIcon, LockKeyhole,
  MessageCircle, Mic, Play, QrCode, Send, ShieldCheck, Smartphone, Sparkles, Video, Zap,
} from 'lucide-react';
import { api, errorMessage } from '../api';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { Switch } from '../components/Switch';
import { useApp } from '../context/AppContext';
import { fmtDate } from '../lib/dates';
import type { AiOverview } from '../types';

const LINK_KEY = 'sf_ai_phone_linked';
const PERMS_KEY = 'sf_ai_permissions';

const PERMISSIONS = [
  { id: 'finance', label: 'aiConnect.permFinance', icon: CalendarDays },
  { id: 'tasks', label: 'aiConnect.permTasks', icon: CheckCircle2 },
  { id: 'clients', label: 'aiConnect.permClients', icon: ShieldCheck },
  { id: 'chat', label: 'aiConnect.permChat', icon: MessageCircle },
];

function readStored<T,>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Deterministic SVG QR-style graphic for the demo link code. */
function qrSvg(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rand = () => {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
    return ((h >>> 0) % 1000) / 1000;
  };
  const cells = 25;
  const size = 250;
  const cell = size / cells;
  const finder = (x: number, y: number) => {
    let out = `<rect x="${x * cell}" y="${y * cell}" width="${cell * 7}" height="${cell * 7}" fill="#071008"/>`;
    out += `<rect x="${(x + 1) * cell}" y="${(y + 1) * cell}" width="${cell * 5}" height="${cell * 5}" fill="#ffffff"/>`;
    out += `<rect x="${(x + 2) * cell}" y="${(y + 2) * cell}" width="${cell * 3}" height="${cell * 3}" fill="#071008"/>`;
    return out;
  };
  let modules = '';
  for (let y = 0; y < cells; y += 1) {
    for (let x = 0; x < cells; x += 1) {
      const inFinder = (x < 8 && y < 8) || (x > cells - 9 && y < 8) || (x < 8 && y > cells - 9);
      if (inFinder || rand() > 0.52) continue;
      modules += `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}" fill="#071008"/>`;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`
    + `<rect width="${size}" height="${size}" fill="#ffffff"/>${modules}`
    + `${finder(0, 0)}${finder(cells - 7, 0)}${finder(0, cells - 7)}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/* ────────────────────────────────────────────── Phone preview */
function PhonePreview({
  linked, code, overview, onSend,
}: {
  linked: boolean;
  code: string;
  overview: AiOverview | null;
  onSend: (text: string) => Promise<void>;
}) {
  const { t, toast } = useApp();
  const [tab, setTab] = useState<'chat' | 'camera'>('chat');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<{ id: number; mine: boolean; text: string; time: string }[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (overview && messages.length === 0) {
      const money = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v || 0);
      setMessages([
        { id: 1, mine: false, text: t('ai.hello', { name: 'Gabriel' }), time: '09:41' },
        {
          id: 2,
          mine: false,
          text: `${t('ai.monthIncome')}: ${money(overview.kpis.monthIncome)} · ${t('ai.receivable')}: ${money(overview.kpis.pendingReceivable)}.\n${t('ai.overdueTasks')}: ${overview.kpis.tasksOverdue}.`,
          time: '09:41',
        },
      ]);
    }
  }, [overview, t, messages.length]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [messages]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy || !linked) return;
    const now = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    setMessages((prev) => [...prev, { id: Date.now(), mine: true, text, time: now }]);
    setDraft('');
    setBusy(true);
    try {
      const res = await api<{ reply: string }>('/api/ai/chat', { method: 'POST', body: { message: text } });
      setMessages((prev) => [...prev, {
        id: Date.now() + 1,
        mine: false,
        text: res.reply,
        time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      }]);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="phone-frame" aria-label={t('aiConnect.preview')}>
      <div className="phone-notch" />
      <div className="phone-screen">
        <header className="phone-head">
          {tab === 'chat' ? <ArrowLeft size={18} /> : <span className="phone-head-spacer" />}
          <span className="phone-avatar"><Sparkles size={17} /></span>
          <div className="phone-head-copy">
            <strong>SystemFlow IA</strong>
            <span>{linked ? t('ai.online') : t('aiConnect.demo')}</span>
          </div>
          <MoreDots />
        </header>

        {tab === 'chat' ? (
          <>
            <div className="phone-wallpaper" aria-hidden="true" />
            <div className="phone-messages">
              <div className="phone-date">HOJE</div>
              {messages.map((msg) => (
                <div key={msg.id} className={`phone-msg ${msg.mine ? 'is-mine' : ''}`.trim()}>
                  <div className="phone-bubble">{msg.text}</div>
                  <time>{msg.time}</time>
                </div>
              ))}
              {busy && <div className="phone-msg"><div className="phone-bubble phone-typing"><i /><i /><i /></div></div>}
              <div ref={endRef} />
            </div>
            <div className="phone-media-bar">
              <button type="button" onClick={() => toast(t('aiConnect.demoMedia'), 'info')} title={t('aiConnect.feature4')}><ImageIcon size={17} /></button>
              <button type="button" onClick={() => toast(t('aiConnect.demoMedia'), 'info')} title={t('aiConnect.feature4')}><Video size={17} /></button>
              <button type="button" onClick={() => toast(t('aiConnect.demoMedia'), 'info')} title={t('aiConnect.feature4')}><Mic size={17} /></button>
              <button type="button" onClick={() => setTab('camera')} title={t('aiConnect.step2')}><QrCode size={17} /></button>
            </div>
            <form className="phone-composer" onSubmit={submit}>
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={linked ? 'Mensagem' : t('aiConnect.demo')} disabled={!linked} />
              <button type="submit" disabled={!linked || busy || !draft.trim()} aria-label={t('ai.send')}><Send size={16} /></button>
            </form>
          </>
        ) : (
          <div className="phone-camera">
            <div className="phone-camera-frame">
              <img src={qrSvg(code)} alt={t('aiConnect.qr')} />
              <span className="phone-camera-corner tl" /><span className="phone-camera-corner tr" />
              <span className="phone-camera-corner bl" /><span className="phone-camera-corner br" />
            </div>
            <p>{t('aiConnect.step2Text')}</p>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setTab('chat')}>{t('common.back')}</button>
          </div>
        )}
      </div>
    </div>
  );
}

function MoreDots() {
  return <span className="phone-more" aria-hidden="true">•••</span>;
}

/* ────────────────────────────────────────────── AI connect page */
export function AiConnect() {
  const { t, toast, language } = useApp();
  const [linked, setLinked] = useState(() => readStored<boolean>(LINK_KEY, false));
  const [perms, setPerms] = useState<Record<string, boolean>>(() => readStored<Record<string, boolean>>(PERMS_KEY, {
    finance: true, tasks: true, clients: true, chat: true,
  }));
  const [code, setCode] = useState(() => 'SF-' + Math.random().toString(36).slice(2, 8).toUpperCase());
  const [overview, setOverview] = useState<AiOverview | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    api<AiOverview>('/api/ai/overview').then(setOverview).catch(() => undefined);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setCode('SF-' + Math.random().toString(36).slice(2, 8).toUpperCase()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const qr = useMemo(() => qrSvg(code), [code]);

  const toggleLink = () => {
    if (linked) {
      setLinked(false);
      localStorage.setItem(LINK_KEY, JSON.stringify(false));
      toast(t('aiConnect.disconnectedToast'), 'info');
    } else {
      setLinked(true);
      localStorage.setItem(LINK_KEY, JSON.stringify(true));
      toast(t('aiConnect.connectedToast'), 'success');
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast(code, 'info');
    }
  };

  const togglePerm = (id: string, value: boolean) => {
    const next = { ...perms, [id]: value };
    setPerms(next);
    localStorage.setItem(PERMS_KEY, JSON.stringify(next));
  };

  const steps = [
    { title: t('aiConnect.step1'), text: t('aiConnect.step1Text'), icon: Smartphone },
    { title: t('aiConnect.step2'), text: t('aiConnect.step2Text'), icon: QrCode },
    { title: t('aiConnect.step3'), text: t('aiConnect.step3Text'), icon: MessageCircle },
  ];

  const features = [
    { title: t('aiConnect.feature1'), text: t('aiConnect.feature1Text'), icon: Sparkles },
    { title: t('aiConnect.feature2'), text: t('aiConnect.feature2Text'), icon: Zap },
    { title: t('aiConnect.feature3'), text: t('aiConnect.feature3Text'), icon: CheckCircle2 },
    { title: t('aiConnect.feature4'), text: t('aiConnect.feature4Text'), icon: ImageIcon },
  ];

  return (
    <div className="page ai-connect-page">
      <PageHeader
        title={t('aiConnect.title')}
        actions={(
          <>
            <Link to="/ia" className="btn btn-ghost"><ArrowLeft size={15} /><span>{t('aiConnect.back')}</span></Link>
            <button type="button" className={`btn ${linked ? 'btn-ghost' : 'btn-primary'}`} onClick={() => (linked ? setConfirmOpen(true) : toggleLink())}>
              {linked ? <LockKeyhole size={15} /> : <Smartphone size={15} />}
              <span>{linked ? t('aiConnect.unlink') : t('aiConnect.link')}</span>
            </button>
          </>
        )}
      />
      <p className="page-sub">{t('aiConnect.sub')}</p>

      <div className="ai-connect-layout">
        <div className="ai-connect-copy">
          <div className="ai-connect-hero panel">
            <span className="ai-connect-hero-icon"><Sparkles size={26} /></span>
            <h2>{t('aiConnect.title')}</h2>
            <p>{t('aiConnect.sub')}</p>
            <div className={`ai-connect-status ${linked ? 'is-on' : ''}`.trim()}>
              <span className="live-dot" />
              <span>{t('aiConnect.status')}:</span>
              <strong>{linked ? t('common.connected') : t('aiConnect.demo')}</strong>
            </div>
          </div>

          <div className="ai-connect-steps">
            {steps.map((step, i) => {
              const Icon = step.icon;
              return (
                <div key={step.title} className="ai-connect-step panel">
                  <span className="ai-connect-step-num">0{i + 1}</span>
                  <span className="ai-connect-step-icon"><Icon size={19} /></span>
                  <div>
                    <strong>{step.title}</strong>
                    <p>{step.text}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="ai-connect-perms panel">
            <header className="panel-head">
              <div><h3>{t('aiConnect.permissions')}</h3><p>{t('aiConnect.demo')}</p></div>
            </header>
            <div className="ai-connect-perm-list">
              {PERMISSIONS.map((perm) => {
                const Icon = perm.icon;
                return (
                  <div key={perm.id} className="ai-connect-perm">
                    <Icon size={16} />
                    <span>{t(perm.label as 'aiConnect.permFinance')}</span>
                    <Switch checked={Boolean(perms[perm.id])} onChange={(v) => togglePerm(perm.id, v)} label={t(perm.label as 'aiConnect.permFinance')} />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="ai-connect-features">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="ai-connect-feature panel">
                  <span className="ai-connect-feature-icon"><Icon size={18} /></span>
                  <strong>{feature.title}</strong>
                  <p>{feature.text}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="ai-connect-side">
          <section className="panel ai-connect-link-card">
            <header className="panel-head">
              <div><h3>{t('aiConnect.qr')}</h3><p>{t('aiConnect.qrHint')}</p></div>
            </header>
            <div className="ai-connect-qr">
              <img src={qr} alt={t('aiConnect.qr')} />
            </div>
            <div className="ai-connect-code">
              <span className="field-label">{t('aiConnect.code')}</span>
              <div>
                <code>{code}</code>
                <button type="button" className="btn btn-icon btn-ghost btn-sm" onClick={() => void copyCode()} title={t('common.copy')} aria-label={t('common.copy')}>
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                </button>
              </div>
            </div>
            <div className="ai-connect-tip">
              <Clipboard size={14} />
              <span>{t('aiConnect.qrHint')}</span>
            </div>
          </section>

          <section className="panel ai-connect-demo-note">
            <ShieldCheck size={18} />
            <div>
              <strong>{t('aiConnect.demo')}</strong>
              <p>{t('aiConnect.demoText')}</p>
            </div>
          </section>

          <PhonePreview linked={linked} code={code} overview={overview} onSend={async () => undefined} />
        </div>
      </div>

      {confirmOpen && (
        <Modal
          title={t('aiConnect.unlink')}
          onClose={() => setConfirmOpen(false)}
          size="sm"
          footer={(
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmOpen(false)}>{t('common.cancel')}</button>
              <button type="button" className="btn btn-danger" onClick={() => { setConfirmOpen(false); toggleLink(); }}>
                <LockKeyhole size={15} /><span>{t('aiConnect.unlink')}</span>
              </button>
            </>
          )}
        >
          <p className="modal-text">{t('aiConnect.demoText')}</p>
        </Modal>
      )}
    </div>
  );
}
