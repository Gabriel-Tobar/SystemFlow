import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarDays, CheckCircle2, CircleDollarSign, Clock, MapPin,
  Megaphone, TrendingDown, TrendingUp, Users, Wallet,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { LogoMark } from '../components/Logo';
import { PageHeader } from '../components/PageHeader';
import { Pill } from '../components/Pill';
import { Reveal } from '../components/Reveal';
import { Avatar } from '../components/Avatar';
import { useApp } from '../context/AppContext';
import { api, errorMessage } from '../api';
import { fmtDate, safeDate } from '../lib/dates';
import { CHANNEL_COLORS, hexToRgba } from '../lib/format';
import { channelIcon } from '../components/icons';
import type { DashboardData, Priority } from '../types';

const PRIORITY_COLORS: Record<Priority, string> = {
  low: '#9aa39c',
  medium: '#7cb8ff',
  high: '#ffc66d',
  urgent: '#ff8a7a',
};

export function Dashboard() {
  const { t, user, money, number, percent, language, toast } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api<DashboardData>('/api/dashboard')
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) toast(errorMessage(err), 'error'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [toast]);

  const monthTick = (key: string) => {
    const label = fmtDate(`${key}-01`, 'MMM', language);
    return label.replace('.', '').slice(0, 3);
  };
  const monthLong = (key: string) => fmtDate(`${key}-01`, 'MMMM yyyy', language);

  const chartData = useMemo(
    () => (data?.monthly || []).map((m) => ({ ...m, income: Math.round(m.income), expense: Math.round(m.expense) })),
    [data],
  );

  if (loading || !data) {
    return (
      <div className="page-loading">
        <span className="spinner" />
        <span>{t('common.loading')}</span>
      </div>
    );
  }

  const { kpis } = data;
  const firstName = (user?.name || 'Gabriel').split(' ')[0];
  const revenueDelta = kpis.prevMonthIncome > 0 ? (kpis.monthIncome - kpis.prevMonthIncome) / kpis.prevMonthIncome : 0;
  const margin = kpis.monthIncome > 0 ? kpis.monthProfit / kpis.monthIncome : 0;
  const goalProgress = kpis.monthGoal > 0 ? Math.min(1, kpis.monthIncome / kpis.monthGoal) : 0;
  const taskProgress = kpis.totalTasks > 0 ? kpis.doneTasks / kpis.totalTasks : 0;
  const today = new Date();

  return (
    <div className="page dashboard-page">
      <PageHeader title={t('dash.welcome', { name: firstName })} />

      {/* Hero banner */}
      <Reveal>
        <section className="dash-banner">
          <div className="banner-grid" aria-hidden="true" />
          <div className="banner-copy">
            <h2>{t('dash.bannerTitle')}</h2>
            <p>{t('dash.bannerText')}</p>
            <div className="banner-chips">
              <span><LogoMark size={20} /> SystemFlow</span>
            </div>
          </div>
          <div className="banner-art" aria-hidden="true">
            <svg viewBox="0 0 620 300" preserveAspectRatio="none">
              <defs>
                <linearGradient id="bw1" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#a8f06a" stopOpacity="0" />
                  <stop offset="45%" stopColor="#a8f06a" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#d5dcd6" stopOpacity="0.15" />
                </linearGradient>
                <linearGradient id="bw2" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#d5dcd6" stopOpacity="0" />
                  <stop offset="55%" stopColor="#d5dcd6" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#a8f06a" stopOpacity="0.2" />
                </linearGradient>
              </defs>
              <g fill="none" strokeLinecap="round">
                <path className="banner-wave wave-a" d="M-20 170 C70 60 150 270 250 160 S420 40 650 150" stroke="url(#bw1)" strokeWidth="2.2" />
                <path className="banner-wave wave-b" d="M-20 200 C80 100 170 300 280 190 S460 80 650 180" stroke="url(#bw2)" strokeWidth="1.6" />
                <path className="banner-wave wave-c" d="M-20 230 C90 140 190 320 310 220 S490 120 650 210" stroke="url(#bw1)" strokeWidth="1.2" opacity="0.55" />
                <path className="banner-wave wave-d" d="M-20 140 C60 30 150 230 240 120 S400 10 650 110" stroke="url(#bw2)" strokeWidth="1" opacity="0.5" />
              </g>
            </svg>
            <div className="banner-art-mark">
              <LogoMark size={64} />
            </div>
            <div className="banner-float banner-float-a">
              <span className="banner-float-label">{t('dash.kpi.revenue')}</span>
              <strong>{money(kpis.monthIncome, { compact: true })}</strong>
            </div>
            <div className="banner-float banner-float-b">
              <span className="live-dot" />
              <span>{t('dash.peopleInFlow', { count: kpis.activeEmployees })}</span>
            </div>
          </div>
        </section>
      </Reveal>

      {/* KPI cards */}
      <div className="kpi-grid">
        <Reveal delay={40}>
          <button type="button" className="kpi-card is-accent lift is-clickable" onClick={() => navigate('/financeiro?tab=overview')}>
            <div className="kpi-top">
              <span className="kpi-label">{t('dash.kpi.revenue')}</span>
              <span className="kpi-icon"><CircleDollarSign size={19} /></span>
            </div>
            <strong className="kpi-value">{money(kpis.monthIncome, { compact: true })}</strong>
            <div className="kpi-foot">
              <span className={`kpi-trend ${revenueDelta >= 0 ? 'is-up' : 'is-down'}`}>
                {revenueDelta >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                {percent(Math.abs(revenueDelta), 1)}
              </span>
              <span className="kpi-sub">{t('dash.vsPrev')}</span>
            </div>
            <svg className="kpi-wave" viewBox="0 0 300 70" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 45 C50 10 90 70 150 40 S250 5 300 35" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.5" />
              <path d="M0 58 C60 26 100 80 170 52 S260 26 300 50" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.3" />
            </svg>
          </button>
        </Reveal>

        <Reveal delay={90}>
          <button type="button" className="kpi-card lift is-clickable" onClick={() => navigate('/financeiro?tab=overview')}>
            <div className="kpi-top">
              <span className="kpi-label">{t('dash.kpi.profit')}</span>
              <span className="kpi-icon"><Wallet size={19} /></span>
            </div>
            <strong className="kpi-value">{money(kpis.monthProfit, { compact: true })}</strong>
            <div className="kpi-foot">
              <span className={`kpi-trend ${kpis.monthProfit >= 0 ? 'is-up' : 'is-down'}`}>
                {kpis.monthProfit >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                {percent(margin, 1)}
              </span>
              <span className="kpi-sub">{t('dash.margin', { value: percent(margin, 0) })}</span>
            </div>
          </button>
        </Reveal>

        <Reveal delay={140}>
          <button type="button" className="kpi-card lift is-clickable" onClick={() => navigate('/tarefas')}>
            <div className="kpi-top">
              <span className="kpi-label">{t('dash.kpi.tasks')}</span>
              <span className="kpi-icon"><CheckCircle2 size={19} /></span>
            </div>
            <strong className="kpi-value">
              {kpis.doneTasks}
              <small>/ {kpis.totalTasks}</small>
            </strong>
            <div className="kpi-progress" aria-hidden="true">
              <span style={{ width: `${Math.round(taskProgress * 100)}%` }} />
            </div>
            <div className="kpi-foot">
              <span className="kpi-sub">{t('dash.ofTotal', { total: kpis.totalTasks })}</span>
              <span className="kpi-sub kpi-sub-strong">{t('dash.dueThisWeek', { count: kpis.tasksDueWeek })}</span>
            </div>
          </button>
        </Reveal>

        <Reveal delay={190}>
          <button type="button" className="kpi-card lift is-clickable" onClick={() => navigate('/marketing')}>
            <div className="kpi-top">
              <span className="kpi-label">{t('dash.kpi.posts')}</span>
              <span className="kpi-icon"><Megaphone size={19} /></span>
            </div>
            <strong className="kpi-value">{kpis.scheduledPosts}</strong>
            <div className="kpi-foot">
              <span className="kpi-trend is-neutral">
                <ArrowUpRight size={14} />
                {number(kpis.reachMonth, true)}
              </span>
              <span className="kpi-sub">{t('dash.nextPosts')}</span>
            </div>
          </button>
        </Reveal>
      </div>

      {/* Chart + operations */}
      <div className="dash-grid-main">
        <Reveal delay={60} className="dash-chart-wrap">
          <section className="panel chart-panel">
            <header className="panel-head">
              <div>
                <h3>{t('dash.chart.title')}</h3>
                <p>{t('dash.chart.sub')}</p>
              </div>
              <div className="chart-legend">
                <span><i className="legend-dot is-accent" /> {t('dash.chart.income')}</span>
                <span><i className="legend-dot is-gray" /> {t('dash.chart.expense')}</span>
              </div>
            </header>
            <div className="chart-box" style={{ height: 292 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dashIncomeFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.34} />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dashExpenseFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8f9992" stopOpacity={0.2} />
                      <stop offset="100%" stopColor="#8f9992" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="key" tickFormatter={monthTick} tick={{ fill: 'var(--text-3)', fontSize: 11 }} axisLine={false} tickLine={false} dy={8} />
                  <YAxis tickFormatter={(value) => money(Number(value), { compact: true })} tick={{ fill: 'var(--text-3)', fontSize: 11 }} axisLine={false} tickLine={false} width={64} />
                  <Tooltip
                    cursor={{ stroke: 'var(--border-strong)', strokeWidth: 1 }}
                    contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--border-strong)', borderRadius: 0, color: 'var(--text)', fontSize: 12, boxShadow: '0 18px 40px rgba(0,0,0,.28)' }}
                    labelStyle={{ color: 'var(--text)', fontWeight: 700, marginBottom: 6 }}
                    itemStyle={{ padding: 0 }}
                    labelFormatter={(key) => monthLong(String(key))}
                    formatter={(value, name) => [money(Number(value)), name === 'income' ? t('dash.chart.income') : t('dash.chart.expense')]}
                  />
                  <Area type="monotone" dataKey="income" stroke="var(--accent)" strokeWidth={2.4} fill="url(#dashIncomeFill)" activeDot={{ r: 4, fill: 'var(--accent)', stroke: 'var(--bg)', strokeWidth: 2 }} />
                  <Area type="monotone" dataKey="expense" stroke="#8f9992" strokeWidth={1.8} strokeDasharray="5 4" fill="url(#dashExpenseFill)" activeDot={{ r: 4, fill: '#8f9992', stroke: 'var(--bg)', strokeWidth: 2 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="chart-summary">
              <div>
                <span>{t('dash.chart.result')}</span>
                <strong className={kpis.monthProfit >= 0 ? 'text-accent' : 'text-danger'}>{money(kpis.monthProfit)}</strong>
              </div>
              <div>
                <span>{t('dash.ops.receivable')}</span>
                <strong>{money(kpis.pendingReceivable)}</strong>
              </div>
              <div>
                <span>{t('dash.ops.payable')}</span>
                <strong>{money(kpis.pendingPayable)}</strong>
              </div>
              <div>
                <span>{t('dash.ops.overdue')}</span>
                <strong className={kpis.overduePayable > 0 ? 'text-danger' : ''}>{money(kpis.overduePayable)}</strong>
              </div>
            </div>
          </section>
        </Reveal>

        <Reveal delay={120}>
          <section className="panel ops-panel">
            <header className="panel-head">
              <div>
                <h3>{t('dash.ops.title')}</h3>
                <p>{t('dash.ops.sub')}</p>
              </div>
              <span className="panel-index">01</span>
            </header>

            <div className="ops-goal">
              <div className="ops-goal-head">
                <span>{t('dash.ops.goal')}</span>
                <strong>{percent(goalProgress, 0)}</strong>
              </div>
              <div className="progress progress-lg">
                <span style={{ width: `${Math.round(goalProgress * 100)}%` }} />
              </div>
              <div className="ops-goal-foot">
                <span>{money(kpis.monthIncome)}</span>
                <span>{money(kpis.monthGoal)}</span>
              </div>
            </div>

            <div className="ops-mini-grid">
              <div className="ops-mini">
                <span>{t('dash.ops.dueWeek')}</span>
                <strong>{kpis.tasksDueWeek}</strong>
              </div>
              <div className="ops-mini">
                <span>{t('dash.ops.overdueTasks')}</span>
                <strong className={kpis.tasksOverdue > 0 ? 'text-danger' : ''}>{kpis.tasksOverdue}</strong>
              </div>
              <div className="ops-mini">
                <span>{t('dash.kpi.posts')}</span>
                <strong>{kpis.scheduledPosts}</strong>
              </div>
              <div className="ops-mini">
                <span>{t('dash.ops.overdue')}</span>
                <strong className={kpis.overduePayable > 0 ? 'text-danger' : ''}>{money(kpis.overduePayable, { compact: true })}</strong>
              </div>
            </div>

            <div className="ops-boards">
              <span className="ops-section-label">{t('dash.ops.boards')}</span>
              {data.boardProgress.length === 0 && <p className="mini-empty">{t('dash.ops.noBoards')}</p>}
              {data.boardProgress.map((board) => {
                const pct = board.total > 0 ? board.done / board.total : 0;
                return (
                  <div key={board.id} className="ops-board">
                    <div className="ops-board-row">
                      <span><i className="dot" style={{ backgroundColor: board.color }} /> {board.name}</span>
                      <strong>{board.done}/{board.total}</strong>
                    </div>
                    <div className="progress"><span style={{ width: `${Math.round(pct * 100)}%`, backgroundColor: board.color }} /></div>
                  </div>
                );
              })}
            </div>
          </section>
        </Reveal>
      </div>

      {/* Agenda + focus tasks */}
      <div className="dash-grid-two">
        <Reveal delay={60}>
          <section className="panel dash-list-panel">
            <header className="panel-head">
              <div>
                <h3>{t('dash.schedule.title')}</h3>
                <p>{t('dash.schedule.sub')}</p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/agenda')}>
                <span>{t('dash.viewAgenda')}</span>
                <ArrowRight size={15} />
              </button>
            </header>
            {data.upcomingEvents.length === 0 ? (
              <EmptyState icon={CalendarDays} title={t('dash.noEvents')} compact />
            ) : (
              <div className="agenda-mini-list">
                {data.upcomingEvents.map((event) => {
                  const start = safeDate(event.startAt);
                  return (
                    <button key={event.id} type="button" className="agenda-mini-item" onClick={() => navigate('/agenda')}>
                      <span className="agenda-date" style={{ borderColor: event.categoryColor }}>
                        <strong>{fmtDate(start, 'dd', language)}</strong>
                        <span>{fmtDate(start, 'MMM', language).replace('.', '')}</span>
                      </span>
                      <span className="agenda-mini-copy">
                        <strong>{event.title}</strong>
                        <span>
                          <Clock size={13} />
                          {event.allDay ? t('calendar.allDay') : `${fmtDate(event.startAt, 'HH:mm', language)} · ${fmtDate(event.endAt, 'HH:mm', language)}`}
                          {event.location && <><MapPin size={13} /> {event.location}</>}
                        </span>
                      </span>
                      <Pill color={event.categoryColor}>{event.categoryName || t('calendar.uncategorized')}</Pill>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </Reveal>

        <Reveal delay={120}>
          <section className="panel dash-list-panel">
            <header className="panel-head">
              <div>
                <h3>{t('dash.focus.title')}</h3>
                <p>{t('dash.focus.sub')}</p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/tarefas')}>
                <span>{t('dash.viewTasks')}</span>
                <ArrowRight size={15} />
              </button>
            </header>
            {data.focusTasks.length === 0 ? (
              <EmptyState icon={CheckCircle2} title={t('dash.noTasks')} compact />
            ) : (
              <div className="focus-list">
                {data.focusTasks.map((task) => {
                  const overdue = task.dueDate && task.dueDate < data.today;
                  const dueToday = task.dueDate === data.today;
                  return (
                    <button key={task.id} type="button" className="focus-item" onClick={() => navigate(`/tarefas?board=${task.boardId}`)}>
                      <Pill color={PRIORITY_COLORS[task.priority]}>{t(`priority.${task.priority}`)}</Pill>
                      <span className="focus-copy">
                        <strong>{task.title}</strong>
                        <span><i className="dot" style={{ backgroundColor: task.boardColor }} /> {task.boardName} <em>·</em> {task.columnTitle}</span>
                      </span>
                      <span className="focus-side">
                        {task.assigneeName && <Avatar name={task.assigneeName} color={task.assigneeColor} size={28} />}
                        <span className={`due-chip ${overdue ? 'is-overdue' : dueToday ? 'is-today' : ''}`.trim()}>
                          {task.dueDate ? (overdue ? t('dash.overdue') : dueToday ? t('common.today') : fmtDate(task.dueDate, 'dd MMM', language)) : t('dash.noDue')}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </Reveal>
      </div>

    </div>
  );
}
