import { useEffect, useRef, useState } from 'react';
import { LOGO_BANDS, LogoMark } from '../components/Logo';
import { useApp } from '../context/AppContext';

interface LoadingScreenProps {
  onDone: () => void;
}

const DURATION = 1250;

export function LoadingScreen({ onDone }: LoadingScreenProps) {
  const { t } = useApp();
  const [progress, setProgress] = useState(0);
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    let raf = 0;
    let finishTimer = 0;
    const start = performance.now();
    const tick = () => {
      const p = Math.min(1, (performance.now() - start) / DURATION);
      setProgress(p);
      if (p >= 1) {
        if (!doneRef.current) {
          doneRef.current = true;
          finishTimer = window.setTimeout(() => onDoneRef.current(), 180);
        }
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(finishTimer);
    };
  }, []);

  const statusKey =
    progress < 0.32 ? 'loading.tasks' : progress < 0.62 ? 'loading.agenda' : progress < 0.9 ? 'loading.finance' : 'loading.finalizing';
  const pct = Math.round(progress * 100);

  return (
    <div className="loading-root" role="status" aria-live="polite" aria-label="Carregando SystemFlow">
      <div className="loading-bg" aria-hidden="true">
        <span className="loading-glow loading-glow-a" />
        <span className="loading-glow loading-glow-b" />
        <span className="loading-line line-a" />
        <span className="loading-line line-b" />
      </div>

      <div className="loading-stage">
        <div className="loading-logo">
          <span className="loading-logo-halo" aria-hidden="true" />
          <svg viewBox="0 0 600 600" className="loader-svg" aria-hidden="true">
            <circle className="loader-ring" cx="302" cy="300" r="286" />
            <g className="loader-rotate">
              {LOGO_BANDS.map((d, index) => (
                <path key={d.slice(0, 24)} className={`loader-band band-${index + 1}`} d={d} />
              ))}
            </g>
          </svg>
        </div>

        <div className="loading-word" aria-label="SystemFlow">
          {'SystemFlow'.split('').map((letter, index) => (
            <span
              key={`${letter}-${index}`}
              className={index >= 6 ? 'is-flow' : ''}
              style={{ animationDelay: `${0.16 + index * 0.04}s` }}
            >
              {letter}
            </span>
          ))}
        </div>

        <p key={statusKey} className="loading-status">{t(statusKey)}</p>

        <div className="loading-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div className="loading-bar-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="loading-meta">
          <span>{t('loading.preparing')}</span>
          <span className="tabular">{pct}%</span>
        </div>
      </div>

      <div className="loading-credit">Created by Gabriel Tobar</div>
    </div>
  );
}

export function BootSplash() {
  return (
    <div className="boot-screen" aria-hidden="true">
      <LogoMark size={44} />
    </div>
  );
}
