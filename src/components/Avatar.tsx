import type { CSSProperties } from 'react';
import { initialsOf } from '../lib/format';

interface AvatarProps {
  name: string;
  src?: string | null;
  color?: string | null;
  size?: number;
  className?: string;
  square?: boolean;
}

export function Avatar({ name, src, color, size = 36, className = '' }: AvatarProps) {
  const dimension: CSSProperties = {
    width: size,
    height: size,
    fontSize: Math.max(10, Math.round(size * 0.34)),
    backgroundColor: src ? 'var(--surface-3)' : color || 'var(--accent)',
    color: '#071008',
  };

  return (
    <span className={`sf-avatar ${className}`} style={dimension} title={name} aria-label={name}>
      {src ? <img src={src} alt={name} /> : <span>{initialsOf(name)}</span>}
    </span>
  );
}
