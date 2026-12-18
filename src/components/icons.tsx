import type { ComponentType, CSSProperties, ReactNode } from 'react';
import {
  Circle, Clock, Coffee, Phone, Plane, Focus, Zap, Moon, Monitor, Users, Heart, Star,
  Camera, Briefcase, Play, Mail, Globe, Megaphone, Music2,
} from 'lucide-react';

export interface IconProps {
  size?: number | string;
  className?: string;
  style?: CSSProperties;
  strokeWidth?: number | string;
}

export type IconComponent = ComponentType<IconProps>;

function BrandIcon({ children, size = 24, className, style, strokeWidth = 1.8 }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/** Line-style social brand marks (lucide-react no longer ships brand icons). */
export function Instagram(props: IconProps) {
  return (
    <BrandIcon {...props}>
      <rect x="3" y="3" width="18" height="18" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.4" cy="6.6" r="0.9" fill="currentColor" stroke="none" />
    </BrandIcon>
  );
}

export function Linkedin(props: IconProps) {
  return (
    <BrandIcon {...props}>
      <path d="M4 9v11" />
      <circle cx="4" cy="5" r="1.3" fill="currentColor" stroke="none" />
      <path d="M10 20V9" />
      <path d="M10 13.5c0-2.6 1.8-4.5 4.2-4.5 2.4 0 3.8 1.6 3.8 4.4V20" />
    </BrandIcon>
  );
}

export function Youtube(props: IconProps) {
  return (
    <BrandIcon {...props}>
      <rect x="2.5" y="5.5" width="19" height="13" />
      <path d="M10 9.2l5 2.8-5 2.8z" fill="currentColor" stroke="none" />
    </BrandIcon>
  );
}

export function Dribbble(props: IconProps) {
  return (
    <BrandIcon {...props}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M5.2 6.6c4.2 3.7 7.3 8.6 9.2 14.2" />
      <path d="M2.7 12.6c5.2-.3 9.3-1.6 12.6-4.2 1.5-1.2 2.8-2.8 3.9-4.8" />
      <path d="M7.8 2.9c3.5 3.1 7.1 4.9 13.2 5.2" />
    </BrandIcon>
  );
}

export const STATUS_ICONS: Record<string, IconComponent> = {
  Circle, Clock, Coffee, Phone, Plane, Focus, Zap, Moon, Monitor, Users, Heart, Star,
};

export const STATUS_ICON_NAMES = Object.keys(STATUS_ICONS) as (keyof typeof STATUS_ICONS)[];

export const CHANNEL_ICONS: Record<string, IconComponent> = {
  Instagram: Camera,
  LinkedIn: Briefcase,
  TikTok: Music2,
  YouTube: Play,
  Email: Mail,
  Blog: Globe,
  'Meta Ads': Megaphone,
};

export function channelIcon(channel: string): IconComponent {
  return CHANNEL_ICONS[channel] || Globe;
}
