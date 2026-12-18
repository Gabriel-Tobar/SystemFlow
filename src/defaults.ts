import type { Settings } from './types';

export const BASE_SETTINGS: Settings = {
  theme: 'dark',
  accent: 'lime',
  density: 'comfortable',
  motion: 'full',
  backgroundFx: true,
  language: 'pt',
  currency: 'BRL',
  weekStart: 1,
  calendarDefaultView: 'month',
  workStart: 8,
  workEnd: 20,
  defaultFinanceTab: 'overview',
  defaultMarketingTab: 'pipeline',
  agencyName: 'SystemFlow Agency',
  agencyTagline: 'Fluxo criativo, gestão inteligente.',
  supportEmail: 'suporte@systemflow.agency',
  monthlyGoal: 85000,
  tourDone: false,
  modules: { tasks: true, calendar: true, finance: true, marketing: true },
  notifications: { tasks: true, events: true, finance: true, marketing: true },
};
