import { useEffect, useRef } from 'react';

interface WaveCanvasProps {
  boost?: boolean;
}

interface WaveLayer {
  amp: number;
  freq: number;
  speed: number;
  base: number;
  phase: number;
  tone: 'accent' | 'neutral';
  alphaFill: number;
  alphaStroke: number;
  line: number;
}

const LAYERS: WaveLayer[] = [
  { amp: 0.105, freq: 0.0024, speed: 0.42, base: 0.57, phase: 0.0, tone: 'accent', alphaFill: 0.11, alphaStroke: 0.34, line: 1.5 },
  { amp: 0.075, freq: 0.0032, speed: -0.52, base: 0.66, phase: 1.7, tone: 'neutral', alphaFill: 0.055, alphaStroke: 0.22, line: 1.1 },
  { amp: 0.135, freq: 0.0017, speed: 0.30, base: 0.76, phase: 3.1, tone: 'accent', alphaFill: 0.075, alphaStroke: 0.16, line: 1.2 },
  { amp: 0.06, freq: 0.0044, speed: -0.62, base: 0.46, phase: 4.4, tone: 'accent', alphaFill: 0.045, alphaStroke: 0.14, line: 1.0 },
  { amp: 0.09, freq: 0.0028, speed: 0.36, base: 0.87, phase: 5.2, tone: 'neutral', alphaFill: 0.05, alphaStroke: 0.14, line: 1.0 },
];

type Rgb = [number, number, number];

function parseColor(value: string, fallback: Rgb): Rgb {
  const raw = value.trim();
  if (!raw) return fallback;
  const hex = raw.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1];
    if (h.length === 3) {
      return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
    }
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const rgb = raw.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return fallback;
}

function readPalette(): { accent: Rgb; neutral: Rgb } {
  const styles = getComputedStyle(document.documentElement);
  const accent = parseColor(styles.getPropertyValue('--accent'), [168, 240, 106]);
  const neutral = parseColor(styles.getPropertyValue('--gray-soft'), [213, 220, 214]);
  return { accent, neutral };
}

/** Animated flowing wave field with reactive intensity used behind the login screen. */
export function WaveCanvas({ boost = false }: WaveCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boostRef = useRef(boost);
  boostRef.current = boost;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let raf = 0;
    let intensity = 0;
    const palette = readPalette();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const started = performance.now();

    const draw = (now: number) => {
      const time = (now - started) / 1000;
      const target = boostRef.current ? 1 : 0;
      intensity += (target - intensity) * 0.045;

      ctx.clearRect(0, 0, width, height);

      for (const layer of LAYERS) {
        const amplitude = height * layer.amp * (1 + intensity * 0.13);
        const baseY = height * layer.base;
        const yAt = (x: number) =>
          baseY +
          Math.sin(x * layer.freq + time * layer.speed + layer.phase) * amplitude +
          Math.sin(x * layer.freq * 0.47 - time * layer.speed * 0.8 + layer.phase * 1.7) * amplitude * 0.36;

        // Filled ribbon below the wave
        ctx.beginPath();
        ctx.moveTo(-24, yAt(-24));
        for (let x = -16; x <= width + 24; x += 8) ctx.lineTo(x, yAt(x));
        ctx.lineTo(width + 24, height + 24);
        ctx.lineTo(-24, height + 24);
        ctx.closePath();
        const [r, g, b] = layer.tone === 'accent' ? palette.accent : palette.neutral;
        const grad = ctx.createLinearGradient(0, baseY - amplitude, 0, height);
        grad.addColorStop(0, `rgba(${r},${g},${b},${(layer.alphaFill * (1 + intensity * 1.25)).toFixed(4)})`);
        grad.addColorStop(0.65, `rgba(${r},${g},${b},${(layer.alphaFill * 0.25).toFixed(4)})`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.fillStyle = grad;
        ctx.fill();

        // Luminous outline
        ctx.beginPath();
        ctx.moveTo(-24, yAt(-24));
        for (let x = -16; x <= width + 24; x += 8) ctx.lineTo(x, yAt(x));
        ctx.strokeStyle = `rgba(${r},${g},${b},${(layer.alphaStroke * (1 + intensity * 1.05)).toFixed(4)})`;
        ctx.lineWidth = layer.line + intensity * 0.65;
        ctx.stroke();
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="wave-canvas" aria-hidden="true" />;
}
