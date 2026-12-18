export interface User {
  id: number;
  name: string;
  loginEmail: string;
  recoveryEmail: string;
  role: string;
  bio: string;
  phone: string;
  location: string;
  avatar: string | null;
  statusLabel: string;
  statusIcon: string;
  statusColor: string;
  approved: boolean;
  isAdmin: boolean;
  createdAt: string;
}

export interface ChatMember {
  userId: number;
  name: string;
  avatar: string | null;
  role: string;
  statusColor: string;
  nickname: string;
  label: string;
  joinedAt?: string;
}

export interface ChatLastMessage {
  id: number;
  body: string;
  attachmentType?: string;
  attachmentName?: string;
  createdAt: string;
  userId: number | null;
  senderName: string | null;
}

export interface ChatRoom {
  id: number;
  name: string;
  kind: 'group' | 'direct';
  createdBy: number | null;
  createdAt: string;
  members: ChatMember[];
  lastMessage: ChatLastMessage | null;
  unread: number;
  displayName: string;
  displayColor: string;
  myNickname: string;
  myLabel: string;
}

export interface ChatMessage {
  id: number;
  roomId: number;
  userId: number | null;
  senderName: string;
  senderAvatar: string | null;
  senderColor: string | null;
  body: string;
  attachment: string | null;
  attachmentType: '' | 'image' | 'video';
  attachmentName: string;
  background: string;
  editedAt: string | null;
  createdAt: string;
}

export type ClientStatus = 'active' | 'onboarding' | 'paused' | 'churned';

export interface Client {
  id: number;
  company: string;
  name: string;
  email: string;
  phone: string;
  status: ClientStatus;
  segment: string;
  monthlyFee: number;
  budget: number;
  services: string[];
  tools: string[];
  tags: string[];
  contractStart: string | null;
  contractEnd: string | null;
  notes: string;
  color: string;
  createdAt: string;
}

export interface CrmStage {
  id: number;
  name: string;
  color: string;
  position: number;
  isWon: boolean;
  isLost: boolean;
}

export interface CrmDeal {
  id: number;
  title: string;
  clientId: number | null;
  stageId: number | null;
  ownerId: number | null;
  value: number;
  priority: Priority;
  dueDate: string | null;
  notes: string;
  position: number;
  createdAt: string;
  clientCompany: string | null;
  clientName: string | null;
  clientColor: string | null;
  clientFee: number | null;
  ownerName: string | null;
  ownerAvatar: string | null;
}

export interface CrmActivity {
  id: number;
  dealId: number | null;
  clientId: number | null;
  kind: 'note' | 'call' | 'meeting' | 'email' | 'whatsapp' | 'proposal' | 'task' | string;
  title: string;
  note: string;
  happenedAt: string;
  createdBy: number | null;
  createdAt: string;
  authorName: string | null;
  dealTitle: string | null;
  clientCompany: string | null;
}

export interface CrmData {
  stages: CrmStage[];
  deals: CrmDeal[];
  activities: CrmActivity[];
  clients: Client[];
  users: { id: number; name: string; avatar: string | null; role: string; statusColor: string }[];
}

export interface AiOverview {
  today: string;
  kpis: {
    monthIncome: number;
    monthExpense: number;
    monthProfit: number;
    monthGoal: number;
    pendingReceivable: number;
    pendingPayable: number;
    overduePayable: number;
    overdueReceivable: number;
    totalTasks: number;
    openTasks: number;
    tasksOverdue: number;
    tasksDueWeek: number;
    upcomingEvents: number;
    clients: number;
    activeClients: number;
    mrr: number;
    managedBudget: number;
    openDeals: number;
    pipelineValue: number;
    wonDeals: number;
    wonValue: number;
    unreadChat: number;
    rooms: number;
    activeEmployees: number;
  };
  overdueTasks: { id: number; title: string; dueDate: string; boardName: string; columnTitle: string }[];
  upcomingEvents: { id: number; title: string; startAt: string; location: string }[];
  upcomingNext7: number;
  topClients: { id: number; company: string; monthlyFee: number; budget: number; services: string[] }[];
  openDeals: { id: number; title: string; clientCompany: string | null; value: number; stage: string }[];
  insights: { tone: 'good' | 'warn' | 'info'; text: string }[];
}

export type AccentId = 'lime' | 'mint' | 'ice' | 'amber' | 'rose';
export type Language = 'pt' | 'pt-PT' | 'en' | 'es';
export type Currency = 'BRL' | 'USD' | 'EUR';

export interface Settings {
  theme: 'dark' | 'light' | 'system';
  accent: AccentId;
  density: 'comfortable' | 'compact';
  motion: 'full' | 'reduced';
  backgroundFx: boolean;
  language: Language;
  currency: Currency;
  weekStart: 0 | 1;
  calendarDefaultView: 'month' | 'week';
  workStart: number;
  workEnd: number;
  defaultFinanceTab: 'overview' | 'transactions' | 'employees';
  defaultMarketingTab: 'pipeline' | 'calendar' | 'campaigns';
  agencyName: string;
  agencyTagline: string;
  supportEmail: string;
  monthlyGoal: number;
  tourDone: boolean;
  modules: { tasks: boolean; calendar: boolean; finance: boolean; marketing: boolean };
  notifications: { tasks: boolean; events: boolean; finance: boolean; marketing: boolean };
}

export interface Employee {
  id: number;
  name: string;
  role: string;
  department: string;
  email: string;
  phone: string;
  salary: number;
  status: 'active' | 'vacation' | 'inactive';
  hireDate: string | null;
  color: string;
  createdAt: string;
}

export interface Transaction {
  id: number;
  description: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  status: 'paid' | 'pending' | 'overdue';
  date: string;
  party: string;
  method: string;
  employeeId: number | null;
  createdAt: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export interface Task {
  id: number;
  boardId: number;
  columnId: number;
  title: string;
  description: string;
  priority: Priority;
  dueDate: string | null;
  assigneeId: number | null;
  assigneeName: string | null;
  assigneeColor: string | null;
  labels: string[];
  checklist: ChecklistItem[];
  position: number;
  createdAt: string;
}

export interface BoardColumn {
  id: number;
  boardId: number;
  title: string;
  position: number;
  isDone: boolean;
  createdAt: string;
  tasks: Task[];
}

export interface Board {
  id: number;
  name: string;
  description: string;
  color: string;
  position: number;
  createdAt: string;
  columns: BoardColumn[];
}

export interface EventCategory {
  id: number;
  name: string;
  color: string;
  position: number;
}

export interface CalendarEvent {
  id: number;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  categoryId: number | null;
  location: string;
  createdAt: string;
}

export interface CalendarData {
  categories: EventCategory[];
  events: CalendarEvent[];
}

export interface Post {
  id: number;
  title: string;
  channel: string;
  format: string;
  status: 'idea' | 'draft' | 'scheduled' | 'published';
  scheduledAt: string;
  campaignId: number | null;
  campaignName: string | null;
  assigneeId: number | null;
  assigneeName: string | null;
  assigneeColor: string | null;
  caption: string;
  likes: number;
  reach: number;
  clicks: number;
  createdAt: string;
}

export interface Campaign {
  id: number;
  name: string;
  objective: string;
  channel: string;
  budget: number;
  spent: number;
  startDate: string | null;
  endDate: string | null;
  status: 'planning' | 'active' | 'paused' | 'completed';
  color: string;
  createdAt: string;
}

export interface MarketingData {
  posts: Post[];
  campaigns: Campaign[];
  employees: Employee[];
}

export interface FinanceData {
  employees: Employee[];
  transactions: Transaction[];
}

export interface DashboardData {
  today: string;
  kpis: {
    monthIncome: number;
    monthExpense: number;
    monthProfit: number;
    prevMonthIncome: number;
    monthGoal: number;
    totalTasks: number;
    doneTasks: number;
    tasksDueWeek: number;
    tasksOverdue: number;
    scheduledPosts: number;
    publishedMonth: number;
    reachMonth: number;
    activeEmployees: number;
    payroll: number;
    pendingReceivable: number;
    pendingPayable: number;
    overduePayable: number;
    activeCampaigns: number;
  };
  monthly: { key: string; income: number; expense: number }[];
  upcomingEvents: (CalendarEvent & { categoryName: string; categoryColor: string })[];
  focusTasks: (Task & { columnTitle: string; isDone: boolean; boardName: string; boardColor: string })[];
  recentTransactions: Transaction[];
  upcomingPosts: Post[];
  team: Employee[];
  boardProgress: { id: number; name: string; color: string; total: number; done: number }[];
  expenseByCategory: { name: string; value: number }[];
  campaigns: { id: number; name: string; color: string; status: string; budget: number; spent: number }[];
}

export interface NotificationItem {
  id: string;
  kind: 'task' | 'event' | 'finance' | 'marketing';
  title: string;
  date: string;
  priority?: Priority;
  meta: Record<string, unknown>;
}
