import type { Currency, Language } from '../types';

// Fixed reference rates used only to display the workspace currency.
// Every amount is stored in BRL so switching the display currency never rewrites data.
export const FX_RATES: Record<Currency, number> = {
  BRL: 1,
  USD: 0.185,
  EUR: 0.17,
};

const LOCALES: Record<Language, string> = { pt: 'pt-BR', 'pt-PT': 'pt-PT', en: 'en-US', es: 'es-ES' };
export const localeOf = (language: Language) => LOCALES[language] || 'pt-BR';

export function toDisplayMoney(valueInBRL: number, currency: Currency): number {
  return valueInBRL * FX_RATES[currency];
}

export function fromDisplayMoney(displayValue: number, currency: Currency): number {
  return displayValue / FX_RATES[currency];
}

interface MoneyOptions {
  cents?: boolean;
  compact?: boolean;
}

export function formatMoney(valueInBRL: number, currency: Currency, language: Language, options: MoneyOptions = {}): string {
  const value = toDisplayMoney(Number.isFinite(valueInBRL) ? valueInBRL : 0, currency);
  const formatter = new Intl.NumberFormat(localeOf(language), {
    style: 'currency',
    currency,
    notation: options.compact ? 'compact' : 'standard',
    maximumFractionDigits: options.compact ? 1 : options.cents ? 2 : 0,
    minimumFractionDigits: options.compact ? 0 : options.cents ? 2 : 0,
  });
  return formatter.format(value);
}

export function formatMoneyInput(valueInBRL: number, currency: Currency): string {
  return toDisplayMoney(valueInBRL, currency).toFixed(2);
}

/** Parses a money input typed in either "1.234,56" or "1234.56" format. */
export function parseMoneyInput(raw: string): number {
  let s = String(raw ?? '').trim().replace(/[^\d.,-]/g, '');
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (lastDot > lastComma) {
    s = s.replace(/,/g, '');
  }
  return Number(s);
}

export function formatNumber(value: number, language: Language, compact = false): string {
  return new Intl.NumberFormat(localeOf(language), {
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 1 : 0,
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatPercent(value: number, language: Language, digits = 0): string {
  return new Intl.NumberFormat(localeOf(language), {
    style: 'percent',
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(Number.isFinite(value) ? value : 0);
}

export function currencySymbol(currency: Currency, language: Language): string {
  const parts = new Intl.NumberFormat(localeOf(language), { style: 'currency', currency }).formatToParts(1);
  return parts.find((p) => p.type === 'currency')?.value || currency;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function clampNumber(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '').replace('#', '');
  if (clean.length !== 6) return `rgba(168,240,106,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export const PALETTE = ['#a8f06a', '#7cb8ff', '#f7a8d8', '#ffc66d', '#b9a4ff', '#6fe3d2', '#ff8a7a', '#d5dcd6'];

export const CHANNEL_COLORS: Record<string, string> = {
  Instagram: '#f7a8d8',
  LinkedIn: '#7cb8ff',
  TikTok: '#b9a4ff',
  YouTube: '#ff8a7a',
  Email: '#ffc66d',
  Blog: '#a8f06a',
  'Meta Ads': '#6fe3d2',
};

export const CHANNELS = ['Instagram', 'LinkedIn', 'TikTok', 'YouTube', 'Email', 'Blog', 'Meta Ads'];
export const POST_FORMATS = ['Carrossel', 'Reels', 'Story', 'Post estático', 'Vídeo', 'Newsletter', 'Artigo'];
export const TRANSACTION_CATEGORIES = {
  income: ['Retainer', 'Projetos', 'Campanhas', 'Consultoria', 'Outros'],
  expense: ['Folha', 'Ferramentas', 'Infraestrutura', 'Terceiros', 'Marketing', 'Impostos', 'Outros'],
};
export const DEPARTMENTS = ['Diretoria', 'Conteúdo', 'Design', 'Social Media', 'Performance', 'Financeiro', 'Comercial', 'Pessoas'];
