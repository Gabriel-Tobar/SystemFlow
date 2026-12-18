import type { CSSProperties, ReactNode } from 'react';
import { hexToRgba } from '../lib/format';

interface PillProps {
  color?: string;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function Pill({ color = '#a8f06a', children, className = '', style }: PillProps) {
  return (
    <span
      className={`pill ${className}`.trim()}
      style={{
        ['--pill-color' as string]: color,
        ['--pill-bg' as string]: hexToRgba(color, 0.12),
        ['--pill-border' as string]: hexToRgba(color, 0.28),
        ...style,
      }}
    >
      {children}
    </span>
  );
}
