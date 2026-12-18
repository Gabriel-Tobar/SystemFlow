import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Compass, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { TKey } from '../i18n';

interface TourStep {
  route: string;
  target?: string;
  titleKey: TKey;
  bodyKey: TKey;
}

const STEPS: TourStep[] = [
  { route: '/inicio', titleKey: 'tour.step1.title', bodyKey: 'tour.step1.body' },
  { route: '/inicio', target: '.kpi-grid', titleKey: 'tour.step2.title', bodyKey: 'tour.step2.body' },
  { route: '/inicio', target: '.launcher-wrap', titleKey: 'tour.step3.title', bodyKey: 'tour.step3.body' },
  { route: '/inicio', target: '.topbar-bell-wrap', titleKey: 'tour.step4.title', bodyKey: 'tour.step4.body' },
  { route: '/inicio', target: '.topbar-gear', titleKey: 'tour.step5.title', bodyKey: 'tour.step5.body' },
  { route: '/tarefas', target: '.board-hub', titleKey: 'tour.step6.title', bodyKey: 'tour.step6.body' },
  { route: '/agenda', target: '.cal-layout', titleKey: 'tour.step7.title', bodyKey: 'tour.step7.body' },
  { route: '/financeiro', target: '.finance-page .tabs', titleKey: 'tour.step8.title', bodyKey: 'tour.step8.body' },
  { route: '/marketing', target: '.mk-stats', titleKey: 'tour.step9.title', bodyKey: 'tour.step9.body' },
  { route: '/perfil', target: '.profile-hero', titleKey: 'tour.step10.title', bodyKey: 'tour.step10.body' },
  { route: '/configuracoes', target: '.settings-page .tabs', titleKey: 'tour.step11.title', bodyKey: 'tour.step11.body' },
  { route: '/inicio', target: '.site-footer', titleKey: 'tour.step12.title', bodyKey: 'tour.step12.body' },
];

interface Box { top: number; left: number; width: number; height: number }

function boxOf(el: Element): Box {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

export function Tour({ onFinish }: { onFinish: () => void }) {
  const { t } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const [cardH, setCardH] = useState(228);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const step = STEPS[index];
  const isFirst = index === 0;
  const isLast = index === STEPS.length - 1;

  // Move to the section that owns the current step.
  useEffect(() => {
    if (location.pathname !== step.route) navigate(step.route);
  }, [step.route, location.pathname, navigate]);

  // Track the highlighted element until it shows up (pages load their data async).
  useEffect(() => {
    let cancelled = false;
    let scrolled = false;
    setBox(null);
    if (!step.target) return;

    const selector = step.target;
    const update = () => {
      if (cancelled) return;
      const el = document.querySelector(selector);
      if (!el) return;
      if (!scrolled) {
        const rect = el.getBoundingClientRect();
        const inView = rect.top >= 80 && rect.bottom <= window.innerHeight - 16;
        const inTopbar = Boolean(el.closest('.topbar'));
        if (!inView && !inTopbar) {
          el.scrollIntoView({ block: selector === '.site-footer' ? 'end' : 'center', behavior: 'auto' });
        }
        scrolled = true;
      }
      const next = boxOf(el);
      setBox((prev) => (prev && prev.top === next.top && prev.left === next.left && prev.width === next.width && prev.height === next.height ? prev : next));
    };

    update();
    const timer = window.setInterval(update, 140);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [index, step.target, location.pathname]);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onFinish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onFinish]);

  useLayoutEffect(() => {
    const h = cardRef.current?.offsetHeight;
    if (h && Math.abs(h - cardH) > 1) setCardH(h);
  }, [index, box, viewport.w, cardH]);

  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, [index]);

  const goNext = useCallback(() => {
    if (isLast) onFinish();
    else setIndex((v) => v + 1);
  }, [isLast, onFinish]);

  const vw = viewport.w;
  const vh = viewport.h;
  const pad = 6;
  const spot = box
    ? {
        top: Math.max(4, box.top - pad),
        left: Math.max(4, box.left - pad),
        width: Math.min(vw - 8, box.width + pad * 2),
        height: Math.min(vh - 8, box.height + pad * 2),
      }
    : null;

  const cardW = Math.min(390, vw - 28);
  let cardLeft = (vw - cardW) / 2;
  let cardTop = Math.max(84, (vh - cardH) / 2);
  if (box && spot) {
    cardLeft = Math.min(Math.max(14, box.left + box.width / 2 - cardW / 2), vw - cardW - 14);
    const below = vh - (spot.top + spot.height);
    const above = spot.top;
    if (below >= cardH + 18) cardTop = spot.top + spot.height + 16;
    else if (above >= cardH + 18) cardTop = spot.top - cardH - 16;
    else cardTop = Math.max(82, Math.min(vh - cardH - 16, (vh - cardH) / 2));
  }

  return (
    <div className={`tour-root ${spot ? '' : 'is-free'}`.trim()} role="presentation">
      {spot && <span className="tour-spot" style={{ top: spot.top, left: spot.left, width: spot.width, height: spot.height }} aria-hidden="true" />}

      <div
        ref={cardRef}
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        style={{ top: Math.max(10, cardTop), left: Math.max(10, cardLeft), width: cardW }}
      >
        <div className="tour-progress" aria-hidden="true">
          {STEPS.map((_, i) => (
            <span key={i} className={i <= index ? 'is-on' : ''} />
          ))}
        </div>

        <div className="tour-head">
          <span className="tour-badge" aria-hidden="true"><Compass size={18} /></span>
          <span className="tour-count">{t('tour.stepLabel', { current: index + 1, total: STEPS.length })}</span>
          <button type="button" className="tour-skip" onClick={onFinish}>
            <X size={13} /> {t('tour.skip')}
          </button>
        </div>

        <h3 id="tour-title">{t(step.titleKey)}</h3>
        <p className="tour-body">{t(step.bodyKey)}</p>

        <div className="tour-foot">
          {!isFirst ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIndex((v) => v - 1)}>
              <ArrowLeft size={15} /> <span>{t('tour.back')}</span>
            </button>
          ) : (
            <span />
          )}
          <button ref={nextRef} type="button" className="btn btn-primary btn-sm tour-next" onClick={goNext}>
            <span>{isLast ? t('tour.finish') : t('tour.next')}</span>
            {isLast ? <Check size={15} /> : <ArrowRight size={15} />}
          </button>
        </div>
      </div>
    </div>
  );
}
