import { format as fnsFormat, parseISO, isValid } from 'date-fns';
import { enUS, es, pt, ptBR } from 'date-fns/locale';
import type { Language } from '../types';

const DATE_LOCALES = { pt: ptBR, 'pt-PT': pt, en: enUS, es } as const;
export const dateLocale = (language: Language) => DATE_LOCALES[language] || ptBR;

const pad = (n: number) => String(n).padStart(2, '0');

export function toDateInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function toTimeInput(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function toLocalDT(date: Date): string {
  return `${toDateInput(date)}T${toTimeInput(date)}`;
}

export function parseLocal(value: string | null | undefined): Date {
  if (!value) return new Date(NaN);
  // Local naive ISO strings ("YYYY-MM-DDTHH:mm") are parsed as local time by the Date constructor.
  const normalized = value.length > 16 ? value.slice(0, 16) : value;
  const date = new Date(normalized.replace(' ', 'T'));
  return date;
}

export function safeDate(value: string | Date | null | undefined): Date {
  if (value instanceof Date) return value;
  if (!value) return new Date(NaN);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0, 0);
  }
  if (value.includes('T')) {
    const parsed = new Date(value.slice(0, 16));
    if (isValid(parsed)) return parsed;
  }
  return parseISO(value);
}

export function fmtDate(value: string | Date | null | undefined, pattern: string, language: Language): string {
  const d = safeDate(value);
  if (!isValid(d)) return '';
  return fnsFormat(d, pattern, { locale: dateLocale(language) });
}

export function capitalize(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function addDaysToLocalDT(value: string, days: number): string {
  const d = new Date(value.slice(0, 16));
  d.setDate(d.getDate() + days);
  return toLocalDT(d);
}

export function combineDateAndTime(dateStr: string, timeStr: string): string {
  return `${dateStr}T${(timeStr || '00:00').slice(0, 5)}`;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(totalMinutes)));
  return `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`;
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function daysBetweenDates(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.round((b - a) / 86400000);
}

export function relativeDayLabel(dateStr: string, today: Date, language: Language): string {
  const target = safeDate(dateStr);
  const base = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  const diff = daysBetweenDates(base, new Date(target.getFullYear(), target.getMonth(), target.getDate(), 12));
  const words: Record<Language, [string, string, string]> = {
    pt: ['Hoje', 'Amanhã', 'Ontem'],
    'pt-PT': ['Hoje', 'Amanhã', 'Ontem'],
    en: ['Today', 'Tomorrow', 'Yesterday'],
    es: ['Hoy', 'Mañana', 'Ayer'],
  };
  const [todayLabel, tomorrowLabel, yesterdayLabel] = words[language] || words.pt;
  if (diff === 0) return todayLabel;
  if (diff === 1) return tomorrowLabel;
  if (diff === -1) return yesterdayLabel;
  return fmtDate(target, 'dd MMM', language);
}
