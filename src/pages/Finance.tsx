import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Area, Bar, CartesianGrid, Cell, ComposedChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  AlertCircle, ArrowDownLeft, ArrowLeftRight, ArrowRight, ArrowUpRight, Briefcase, Check, LayoutDashboard, Mail, Pencil, Phone,
  Plus, Search, Trash2, TrendingDown, TrendingUp, Users, Wallet, X,
} from 'lucide-react';
import { api, del, errorMessage, post, put } from '../api';
import { Avatar } from '../components/Avatar';
import { EmptyState } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/PageHeader';
import { Pill } from '../components/Pill';
import { Reveal } from '../components/Reveal';
import { useApp } from '../context/AppContext';
import { fmtDate, toDateInput } from '../lib/dates';
import {
  currencySymbol, DEPARTMENTS, formatMoneyInput, fromDisplayMoney, PALETTE, parseMoneyInput, TRANSACTION_CATEGORIES,
} from '../lib/format';
import type { Employee, FinanceData, Transaction } from '../types';

type FinanceTab = 'overview' | 'transactions' | 'employees';

const STATUS_COLORS: Record<Transaction['status'], string> = {
  paid: '#7bdc9b',
  pending: '#ffc66d',
  overdue: '#ff8a7a',
};
const EMP_STATUS_COLORS: Record<Employee['status'], string> = {
  active: '#7bdc9b',
  vacation: '#7cb8ff',
  inactive: '#9aa39c',
};
const METHODS: { value: string; key: 'finance.method.pix' | 'finance.method.transfer' | 'finance.method.card' | 'finance.method.boleto' | 'finance.method.cash' }[] = [
  { value: 'Pix', key: 'finance.method.pix' },
  { value: 'Transferência', key: 'finance.method.transfer' },
  { value: 'Cartão corporativo', key: 'finance.method.card' },
  { value: 'Boleto', key: 'finance.method.boleto' },
  { value: 'Dinheiro', key: 'finance.method.cash' },
];
const DONUT_COLORS = ['#a8f06a', '#7cb8ff', '#f7a8d8', '#ffc66d', '#b9a4ff', '#6fe3d2', '#ff8a7a', '#d5dcd6'];

const pad = (n: number) => String(n).padStart(2, '0');
const monthKeyOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
const parseAmount = parseMoneyInput;

interface TxPayload {
  description: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  status: Transaction['status'];
  date: string;
  party: string;
  method: string;
  employeeId: number | null;
}

interface EmployeePayload {
  name: string;
  role: string;
  department: string;
  email: string;
  phone: string;
  salary: number;
  status: Employee['status'];
  hireDate: string | null;
  color: string;
}

/* ────────────────────────────────────────────── Transaction modal */
function TransactionModal({
  tx, employees, categories, onClose, onSave, onDelete,
}: {
  tx: Transaction | null;
  employees: Employee[];
  categories: Record<'income' | 'expense', string[]>;
  onClose: () => void;
  onSave: (payload: TxPayload) => Promise<void>;
  onDelete?: () => void;
}) {
  const { t, settings, language } = useApp();
  const currency = settings.currency;
  const [type, setType] = useState<'income' | 'expense'>(tx?.type || 'expense');
  const [description, setDescription] = useState(tx?.description || '');
  const [amount, setAmount] = useState(tx ? formatMoneyInput(tx.amount, currency) : '');
  const [status, setStatus] = useState<Transaction['status']>(tx?.status || 'pending');
  const [date, setDate] = useState(tx?.date || toDateInput(new Date()));
  const [category, setCategory] = useState(tx?.category || TRANSACTION_CATEGORIES[tx?.type || 'expense'][0]);
  const [party, setParty] = useState(tx?.party || '');
  const [method, setMethod] = useState(tx?.method || 'Pix');
  const [employeeId, setEmployeeId] = useState<string>(tx?.employeeId ? String(tx.employeeId) : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const catOptions = useMemo(() => {
    const base = [...TRANSACTION_CATEGORIES[type], ...categories[type]];
    if (tx && tx.type === type) base.unshift(tx.category);
    return Array.from(new Set(base));
  }, [type, categories, tx]);

  const methodOptions = useMemo(() => {
    const base = METHODS.map((m) => m.value);
    if (tx?.method && !base.includes(tx.method)) base.push(tx.method);
    if (method && !base.includes(method)) base.push(method);
    return base;
  }, [tx, method]);

  const changeType = (next: 'income' | 'expense') => {
    setType(next);
    const nextOptions = [...TRANSACTION_CATEGORIES[next], ...categories[next]];
    if (!nextOptions.includes(category)) setCategory(TRANSACTION_CATEGORIES[next][0]);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!description.trim()) { setError(t('finance.tx.description')); return; }
    const parsed = parseAmount(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) { setError(t('finance.tx.amountLabel')); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { setError(t('finance.tx.date')); return; }
    setSaving(true);
    setError('');
    try {
      await onSave({
        description: description.trim(),
        amount: Math.round(fromDisplayMoney(parsed, currency) * 100) / 100,
        type,
        category,
        status,
        date,
        party: party.trim(),
        method,
        employeeId: employeeId ? Number(employeeId) : null,
      });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={tx ? t('finance.tx.editTitle') : t('finance.tx.newTitle')}
      onClose={onClose}
      size="lg"
      footer={
        <>
          {tx && onDelete && (
            <button type="button" className="btn btn-danger" onClick={onDelete}><Trash2 size={15} /><span>{t('common.delete')}</span></button>
          )}
          <span className="flex-spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}><span>{t('common.cancel')}</span></button>
          <button type="submit" form="tx-form" className="btn btn-primary" disabled={saving}>
            {saving ? <span>{t('common.saving')}</span> : <><Check size={16} /><span>{tx ? t('common.saveChanges') : t('common.create')}</span></>}
          </button>
        </>
      }
    >
      <form id="tx-form" className="form" onSubmit={submit}>
        <div className="field">
          <span className="field-label">{t('finance.tx.typeLabel')}</span>
          <div className="type-toggle">
            <button type="button" className={`btn type-option ${type === 'income' ? 'is-active is-income' : ''}`.trim()} onClick={() => changeType('income')}>
              <ArrowDownLeft size={15} /><span>{t('finance.tx.incomeBadge')}</span>
            </button>
            <button type="button" className={`btn type-option ${type === 'expense' ? 'is-active is-expense' : ''}`.trim()} onClick={() => changeType('expense')}>
              <ArrowUpRight size={15} /><span>{t('finance.tx.expenseBadge')}</span>
            </button>
          </div>
        </div>

        <label className="field">
          <span className="field-label">{t('finance.tx.description')}</span>
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('finance.tx.descriptionPlaceholder')} autoFocus maxLength={180} />
        </label>

        <div className="form-grid two">
          <label className="field">
            <span className="field-label">{t('finance.tx.amountLabel')}</span>
            <span className="input-prefix">
              <i>{currencySymbol(currency, language)}</i>
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />
            </span>
            <small className="field-hint">{t('finance.tx.amountHint', { currency })}</small>
          </label>
          <label className="field">
            <span className="field-label">{t('finance.tx.date')}</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">{t('finance.tx.status')}</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as Transaction['status'])}>
              {(['paid', 'pending', 'overdue'] as const).map((s) => <option key={s} value={s}>{t(`finance.status.${s}`)}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('finance.tx.category')}</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {catOptions.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('finance.tx.party')}</span>
            <input value={party} onChange={(e) => setParty(e.target.value)} placeholder={t('finance.tx.partyPlaceholder')} maxLength={140} />
          </label>
          <label className="field">
            <span className="field-label">{t('finance.tx.method')}</span>
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              {methodOptions.map((m) => {
                const known = METHODS.find((x) => x.value === m);
                return <option key={m} value={m}>{known ? t(known.key) : m}</option>;
              })}
            </select>
          </label>
        </div>

        <label className="field">
          <span className="field-label">{t('finance.tx.employeeLink')} <em>· {t('common.optional')}</em></span>
          <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
            <option value="">{t('finance.tx.noEmployee')}</option>
            {employees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
          </select>
        </label>

        {error && <div className="form-error" role="alert"><AlertCircle size={15} /><span>{error}</span></div>}
      </form>
    </Modal>
  );
}

/* ────────────────────────────────────────────── Employee modal */
function EmployeeModal({
  employee, onClose, onSave, onDelete,
}: {
  employee: Employee | null;
  onClose: () => void;
  onSave: (payload: EmployeePayload) => Promise<void>;
  onDelete?: () => void;
}) {
  const { t, settings, language } = useApp();
  const currency = settings.currency;
  const [name, setName] = useState(employee?.name || '');
  const [role, setRole] = useState(employee?.role || '');
  const [department, setDepartment] = useState(employee?.department || DEPARTMENTS[1]);
  const [email, setEmail] = useState(employee?.email || '');
  const [phone, setPhone] = useState(employee?.phone || '');
  const [salary, setSalary] = useState(employee ? formatMoneyInput(employee.salary, currency) : '');
  const [status, setStatus] = useState<Employee['status']>(employee?.status || 'active');
  const [hireDate, setHireDate] = useState(employee?.hireDate || toDateInput(new Date()));
  const [color, setColor] = useState(employee?.color || PALETTE[1]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) { setError(t('finance.employees.name')); return; }
    const parsed = salary.trim() ? parseAmount(salary) : 0;
    if (!Number.isFinite(parsed) || parsed < 0) { setError(t('finance.employees.salary')); return; }
    setSaving(true);
    setError('');
    try {
      await onSave({
        name: name.trim(),
        role: role.trim(),
        department,
        email: email.trim(),
        phone: phone.trim(),
        salary: Math.round(fromDisplayMoney(parsed, currency) * 100) / 100,
        status,
        hireDate: hireDate || null,
        color,
      });
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      title={employee ? t('finance.employees.editTitle') : t('finance.employees.newTitle')}
      onClose={onClose}
      size="lg"
      footer={
        <>
          {employee && onDelete && (
            <button type="button" className="btn btn-danger" onClick={onDelete}><Trash2 size={15} /><span>{t('common.delete')}</span></button>
          )}
          <span className="flex-spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}><span>{t('common.cancel')}</span></button>
          <button type="submit" form="employee-form" className="btn btn-primary" disabled={saving}>
            {saving ? <span>{t('common.saving')}</span> : <><Check size={16} /><span>{employee ? t('common.saveChanges') : t('common.create')}</span></>}
          </button>
        </>
      }
    >
      <form id="employee-form" className="form" onSubmit={submit}>
        <div className="employee-form-top">
          <Avatar name={name || 'SF'} color={color} size={56} />
          <div className="field grow">
            <span className="field-label">{t('finance.employees.color')}</span>
            <div className="swatch-row">
              {PALETTE.map((c) => (
                <button key={c} type="button" className={`btn swatch ${color.toLowerCase() === c ? 'is-selected' : ''}`.trim()} style={{ backgroundColor: c }} onClick={() => setColor(c)} aria-label={c} title={c}>
                  {color.toLowerCase() === c && <Check size={14} />}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="form-grid two">
          <label className="field">
            <span className="field-label">{t('finance.employees.name')}</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={120} />
          </label>
          <label className="field">
            <span className="field-label">{t('finance.employees.role')}</span>
            <input value={role} onChange={(e) => setRole(e.target.value)} placeholder={t('finance.employees.rolePlaceholder')} maxLength={120} />
          </label>
          <label className="field">
            <span className="field-label">{t('finance.employees.department')}</span>
            <select value={department} onChange={(e) => setDepartment(e.target.value)}>
              {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('finance.employees.status')}</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as Employee['status'])}>
              {(['active', 'vacation', 'inactive'] as const).map((s) => <option key={s} value={s}>{t(`finance.employees.status.${s}`)}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{t('finance.employees.email')}</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} />
          </label>
          <label className="field">
            <span className="field-label">{t('finance.employees.phone')}</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={60} />
          </label>
          <label className="field">
            <span className="field-label">{t('finance.employees.salary')}</span>
            <span className="input-prefix">
              <i>{currencySymbol(currency, language)}</i>
              <input inputMode="decimal" value={salary} onChange={(e) => setSalary(e.target.value)} placeholder="0,00" />
            </span>
            <small className="field-hint">{t('finance.tx.amountHint', { currency })}</small>
          </label>
          <label className="field">
            <span className="field-label">{t('finance.employees.hireDate')}</span>
            <input type="date" value={hireDate} onChange={(e) => setHireDate(e.target.value)} />
          </label>
        </div>

        {error && <div className="form-error" role="alert"><AlertCircle size={15} /><span>{error}</span></div>}
      </form>
    </Modal>
  );
}

/* ────────────────────────────────────────────── Page */
export function Finance() {
  const { t, settings, language, money, number, percent, toast, confirm } = useApp();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState<FinanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<FinanceTab>(() => {
    const requested = searchParams.get('tab');
    if (requested === 'overview' || requested === 'transactions' || requested === 'employees') return requested;
    return settings.defaultFinanceTab;
  });

  // Transactions filters
  const [txSearch, setTxSearch] = useState('');
  const [txType, setTxType] = useState<'all' | 'income' | 'expense'>('all');
  const [txStatus, setTxStatus] = useState<'all' | Transaction['status']>('all');
  const [txMonth, setTxMonth] = useState<string>('all');

  // Employees
  const [empSearch, setEmpSearch] = useState('');
  const [empDept, setEmpDept] = useState('all');
  const [empStatus, setEmpStatus] = useState<'all' | Employee['status']>('all');

  const [txModal, setTxModal] = useState<{ tx: Transaction | null } | null>(null);
  const [empModal, setEmpModal] = useState<{ employee: Employee | null } | null>(null);

  useEffect(() => {
    let active = true;
    api<FinanceData>('/api/finance')
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) toast(errorMessage(err), 'error'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [toast]);

  const transactions = data?.transactions || [];
  const employees = data?.employees || [];

  const now = new Date();
  const currentKey = monthKeyOf(now);
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevKey = monthKeyOf(prevDate);

  const metrics = useMemo(() => {
    const monthRows = transactions.filter((tx) => tx.date.slice(0, 7) === currentKey);
    const prevRows = transactions.filter((tx) => tx.date.slice(0, 7) === prevKey);
    const sum = (rows: Transaction[], type: Transaction['type']) => rows.filter((tx) => tx.type === type).reduce((acc, tx) => acc + tx.amount, 0);
    const monthIncome = sum(monthRows, 'income');
    const monthExpense = sum(monthRows, 'expense');
    const prevIncome = sum(prevRows, 'income');
    const prevExpense = sum(prevRows, 'expense');
    const active = employees.filter((e) => e.status === 'active');
    const payroll = active.reduce((acc, e) => acc + e.salary, 0);
    const receivable = transactions.filter((tx) => tx.type === 'income' && tx.status !== 'paid');
    const payable = transactions.filter((tx) => tx.type === 'expense' && tx.status !== 'paid');

    const months: { key: string; income: number; expense: number }[] = [];
    for (let m = -5; m <= 0; m += 1) {
      const d = new Date(now.getFullYear(), now.getMonth() + m, 1);
      const key = monthKeyOf(d);
      const rows = transactions.filter((tx) => tx.date.slice(0, 7) === key);
      months.push({ key, income: sum(rows, 'income'), expense: sum(rows, 'expense') });
    }

    const donutMap = new Map<string, number>();
    monthRows.filter((tx) => tx.type === 'expense').forEach((tx) => {
      donutMap.set(tx.category || 'Outros', (donutMap.get(tx.category || 'Outros') || 0) + tx.amount);
    });
    const donut = Array.from(donutMap.entries()).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);

    const deptMap = new Map<string, { count: number; payroll: number }>();
    employees.forEach((emp) => {
      const key = emp.department || t('finance.employees.departmentOther');
      const entry = deptMap.get(key) || { count: 0, payroll: 0 };
      entry.count += 1;
      entry.payroll += emp.salary;
      deptMap.set(key, entry);
    });
    const departments = Array.from(deptMap.entries()).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.count - a.count);

    return {
      monthIncome, monthExpense, monthProfit: monthIncome - monthExpense, prevIncome, prevExpense,
      receivable: receivable.reduce((acc, tx) => acc + tx.amount, 0), receivableCount: receivable.length,
      payable: payable.reduce((acc, tx) => acc + tx.amount, 0), payableCount: payable.length,
      activeCount: active.length, payroll, avgSalary: active.length ? payroll / active.length : 0,
      months, donut, departments,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, employees, currentKey, prevKey, t]);

  const monthsList = useMemo(
    () => Array.from(new Set(transactions.map((tx) => tx.date.slice(0, 7)))).sort().reverse(),
    [transactions],
  );

  const filteredTx = useMemo(() => {
    const query = txSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (txType !== 'all' && tx.type !== txType) return false;
      if (txStatus !== 'all' && tx.status !== txStatus) return false;
      if (txMonth === 'current' && tx.date.slice(0, 7) !== currentKey) return false;
      if (txMonth !== 'all' && txMonth !== 'current' && tx.date.slice(0, 7) !== txMonth) return false;
      if (query) {
        const haystack = `${tx.description} ${tx.party} ${tx.category} ${tx.method}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [transactions, txSearch, txType, txStatus, txMonth, currentKey]);

  const filteredTotals = useMemo(() => {
    const income = filteredTx.filter((tx) => tx.type === 'income').reduce((acc, tx) => acc + tx.amount, 0);
    const expense = filteredTx.filter((tx) => tx.type === 'expense').reduce((acc, tx) => acc + tx.amount, 0);
    return { income, expense, result: income - expense };
  }, [filteredTx]);

  const txFilterActive = txSearch.trim() !== '' || txType !== 'all' || txStatus !== 'all' || txMonth !== 'all';

  const departmentsList = useMemo(() => Array.from(new Set(employees.map((e) => e.department).filter(Boolean))), [employees]);

  const filteredEmployees = useMemo(() => {
    const query = empSearch.trim().toLowerCase();
    return employees.filter((emp) => {
      if (empDept !== 'all' && emp.department !== empDept) return false;
      if (empStatus !== 'all' && emp.status !== empStatus) return false;
      if (query) {
        const haystack = `${emp.name} ${emp.role} ${emp.email} ${emp.department}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [employees, empSearch, empDept, empStatus]);

  const categoriesByType = useMemo<Record<'income' | 'expense', string[]>>(() => ({
    income: Array.from(new Set(transactions.filter((tx) => tx.type === 'income').map((tx) => tx.category))),
    expense: Array.from(new Set(transactions.filter((tx) => tx.type === 'expense').map((tx) => tx.category))),
  }), [transactions]);

  /* ── Actions */
  const saveTx = async (payload: TxPayload) => {
    if (txModal?.tx) {
      const res = await put<FinanceData>(`/api/transactions/${txModal.tx.id}`, payload);
      setData(res);
      toast(t('finance.tx.updated'));
    } else {
      const res = await post<FinanceData>('/api/transactions', payload);
      setData(res);
      toast(t('finance.tx.created'));
    }
    setTxModal(null);
  };

  const removeTx = async (tx: Transaction) => {
    const ok = await confirm({ title: t('finance.tx.confirmDelete', { name: tx.description }), message: t('finance.tx.confirmDeleteMsg'), confirmLabel: t('common.delete'), danger: true });
    if (!ok) return;
    try {
      const res = await del<FinanceData>(`/api/transactions/${tx.id}`);
      setTxModal(null);
      setData(res);
      toast(t('finance.tx.deleted'));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const deleteTx = async () => {
    if (txModal?.tx) await removeTx(txModal.tx);
  };

  const quickStatus = async (tx: Transaction, status: Transaction['status']) => {
    try {
      const res = await put<FinanceData>(`/api/transactions/${tx.id}`, { status });
      setData(res);
      toast(t('finance.tx.updated'));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const saveEmployee = async (payload: EmployeePayload) => {
    if (empModal?.employee) {
      const res = await put<FinanceData>(`/api/employees/${empModal.employee.id}`, payload);
      setData(res);
      toast(t('finance.employees.updated'));
    } else {
      const res = await post<FinanceData>('/api/employees', payload);
      setData(res);
      toast(t('finance.employees.created'));
    }
    setEmpModal(null);
  };

  const deleteEmployee = async (emp: Employee) => {
    if (!emp) return;
    const ok = await confirm({ title: t('finance.employees.confirmDelete', { name: emp.name }), message: t('finance.employees.confirmDeleteMsg'), confirmLabel: t('common.remove'), danger: true });
    if (!ok) return;
    try {
      const res = await del<FinanceData>(`/api/employees/${emp.id}`);
      setEmpModal(null);
      setData(res);
      toast(t('finance.employees.deleted'));
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  if (loading || !data) {
    return <div className="page-loading"><span className="spinner" /><span>{t('common.loading')}</span></div>;
  }

  const incomeDelta = metrics.prevIncome > 0 ? (metrics.monthIncome - metrics.prevIncome) / metrics.prevIncome : 0;
  const expenseDelta = metrics.prevExpense > 0 ? (metrics.monthExpense - metrics.prevExpense) / metrics.prevExpense : 0;
  const margin = metrics.monthIncome > 0 ? metrics.monthProfit / metrics.monthIncome : 0;
  const donutTotal = metrics.donut.reduce((acc, d) => acc + d.value, 0);
  const activePayroll = metrics.payroll;
  const monthTick = (key: string) => fmtDate(`${key}-01`, 'MMM', language).replace('.', '').slice(0, 3);
  const monthLong = (key: string) => fmtDate(`${key}-01`, 'MMMM yyyy', language);
  const chartData = metrics.months.map((m) => ({ ...m, income: Math.round(m.income), expense: Math.round(m.expense) }));
  const methodLabel = (value: string) => {
    const known = METHODS.find((m) => m.value === value);
    return known ? t(known.key) : value;
  };

  const openNewTx = () => setTxModal({ tx: null });

  return (
    <div className="page finance-page">
      <PageHeader
        title={t('finance.title')}
        actions={
          <>
            <button type="button" className="btn" onClick={() => setEmpModal({ employee: null })}>
              <Users size={16} /><span>{t('finance.newEmployee')}</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={openNewTx}>
              <Plus size={16} /><span>{t('finance.newTransaction')}</span>
            </button>
          </>
        }
      />

      <div className="tabs" role="tablist" aria-label={t('finance.title')}>
        <button type="button" role="tab" aria-selected={tab === 'overview'} className={`tab-btn ${tab === 'overview' ? 'is-active' : ''}`.trim()} onClick={() => setTab('overview')}>
          <LayoutDashboard size={16} /><span>{t('finance.tab.overview')}</span>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'transactions'} className={`tab-btn ${tab === 'transactions' ? 'is-active' : ''}`.trim()} onClick={() => setTab('transactions')}>
          <ArrowLeftRight size={16} /><span>{t('finance.tab.transactions')}</span><em>{transactions.length}</em>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'employees'} className={`tab-btn ${tab === 'employees' ? 'is-active' : ''}`.trim()} onClick={() => setTab('employees')}>
          <Users size={16} /><span>{t('finance.tab.employees')}</span><em>{employees.length}</em>
        </button>
      </div>

      {/* ───────────────────────────── Overview */}
      {tab === 'overview' && (
        <div className="tab-panel" key="overview">
          <div className="kpi-grid">
            <Reveal delay={30}>
              <article className="kpi-card is-accent lift">
                <div className="kpi-top">
                  <span className="kpi-label">{t('finance.kpi.revenue')}</span>
                  <span className="kpi-icon"><ArrowDownLeft size={19} /></span>
                </div>
                <strong className="kpi-value">{money(metrics.monthIncome, { compact: true })}</strong>
                <div className="kpi-foot">
                  <span className={`kpi-trend ${incomeDelta >= 0 ? 'is-up' : 'is-down'}`}>
                    {incomeDelta >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                    {percent(Math.abs(incomeDelta), 1)}
                  </span>
                  <span className="kpi-sub">{t('finance.vsPrev')}</span>
                </div>
                <svg className="kpi-wave" viewBox="0 0 300 70" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M0 45 C50 10 90 70 150 40 S250 5 300 35" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.5" />
                  <path d="M0 58 C60 26 100 80 170 52 S260 26 300 50" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.3" />
                </svg>
              </article>
            </Reveal>

            <Reveal delay={70}>
              <article className="kpi-card lift">
                <div className="kpi-top">
                  <span className="kpi-label">{t('finance.kpi.expenses')}</span>
                  <span className="kpi-icon"><ArrowUpRight size={19} /></span>
                </div>
                <strong className="kpi-value">{money(metrics.monthExpense, { compact: true })}</strong>
                <div className="kpi-foot">
                  <span className={`kpi-trend ${expenseDelta <= 0 ? 'is-up' : 'is-down'}`}>
                    {expenseDelta <= 0 ? <TrendingDown size={14} /> : <TrendingUp size={14} />}
                    {percent(Math.abs(expenseDelta), 1)}
                  </span>
                  <span className="kpi-sub">{t('finance.vsPrev')}</span>
                </div>
              </article>
            </Reveal>

            <Reveal delay={110}>
              <article className="kpi-card lift">
                <div className="kpi-top">
                  <span className="kpi-label">{t('finance.kpi.profit')}</span>
                  <span className="kpi-icon"><Wallet size={19} /></span>
                </div>
                <strong className={`kpi-value ${metrics.monthProfit < 0 ? 'text-danger' : ''}`.trim()}>{money(metrics.monthProfit, { compact: true })}</strong>
                <div className="kpi-foot">
                  <span className={`kpi-trend ${metrics.monthProfit >= 0 ? 'is-up' : 'is-down'}`}>
                    {metrics.monthProfit >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                    {percent(Math.abs(margin), 1)}
                  </span>
                  <span className="kpi-sub">{t('finance.margin', { value: percent(margin, 0) })}</span>
                </div>
              </article>
            </Reveal>

            <Reveal delay={150}>
              <article className="kpi-card lift">
                <div className="kpi-top">
                  <span className="kpi-label">{t('finance.kpi.payroll')}</span>
                  <span className="kpi-icon"><Users size={19} /></span>
                </div>
                <strong className="kpi-value">{money(activePayroll, { compact: true })}<small>{t('finance.employees.perMonth')}</small></strong>
                <div className="kpi-foot">
                  <span className="kpi-trend is-neutral"><Users size={14} />{metrics.activeCount}</span>
                  <span className="kpi-sub">{t('finance.kpi.activeEmployees', { count: metrics.activeCount })}</span>
                </div>
              </article>
            </Reveal>
          </div>

          <div className="fin-mini-grid">
            <Reveal delay={40}>
              <article className="fin-mini-card">
                <span className="fin-mini-icon is-in"><ArrowDownLeft size={17} /></span>
                <div>
                  <span className="fin-mini-label">{t('finance.kpi.receivable')}</span>
                  <strong>{money(metrics.receivable)}</strong>
                </div>
                <span className="fin-mini-count">{t('finance.kpi.pendingCount', { count: metrics.receivableCount })}</span>
              </article>
            </Reveal>
            <Reveal delay={80}>
              <article className="fin-mini-card">
                <span className="fin-mini-icon is-out"><ArrowUpRight size={17} /></span>
                <div>
                  <span className="fin-mini-label">{t('finance.kpi.payable')}</span>
                  <strong>{money(metrics.payable)}</strong>
                </div>
                <span className="fin-mini-count">{t('finance.kpi.pendingCount', { count: metrics.payableCount })}</span>
              </article>
            </Reveal>
          </div>

          <div className="fin-charts-grid">
            <Reveal delay={60}>
              <section className="panel chart-panel">
                <header className="panel-head">
                  <div>
                    <h3>{t('finance.chart.title')}</h3>
                    <p>{t('finance.chart.sub')}</p>
                  </div>
                  <div className="chart-legend">
                    <span><i className="legend-dot is-accent" /> {t('finance.chart.income')}</span>
                    <span><i className="legend-dot is-gray" /> {t('finance.chart.expense')}</span>
                  </div>
                </header>
                <div className="chart-box" style={{ height: 300 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={chartData} margin={{ top: 12, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                      <XAxis dataKey="key" tickFormatter={monthTick} tick={{ fill: 'var(--text-3)', fontSize: 11 }} axisLine={false} tickLine={false} dy={8} />
                      <YAxis tickFormatter={(value) => money(Number(value), { compact: true })} tick={{ fill: 'var(--text-3)', fontSize: 11 }} axisLine={false} tickLine={false} width={62} />
                      <Tooltip
                        cursor={{ fill: 'var(--surface-3)', fillOpacity: 0.5 }}
                        contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--border-strong)', borderRadius: 0, color: 'var(--text)', fontSize: 12, boxShadow: '0 18px 40px rgba(0,0,0,.28)' }}
                        labelStyle={{ color: 'var(--text)', fontWeight: 700, marginBottom: 6 }}
                        labelFormatter={(key) => monthLong(String(key))}
                        formatter={(value, name) => [money(Number(value)), name === 'income' ? t('finance.chart.income') : t('finance.chart.expense')]}
                      />
                      <Bar dataKey="income" fill="var(--accent)" barSize={18} />
                      <Bar dataKey="expense" fill="#8f9992" barSize={18} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </Reveal>

            <Reveal delay={120}>
              <section className="panel donut-panel">
                <header className="panel-head">
                  <div>
                    <h3>{t('finance.donut.title')}</h3>
                    <p>{t('finance.donut.sub')}</p>
                  </div>
                </header>
                {metrics.donut.length === 0 ? (
                  <EmptyState icon={Wallet} title={t('finance.donut.empty')} compact />
                ) : (
                  <>
                    <div className="donut-wrap">
                      <div className="donut-chart" style={{ height: 208 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={metrics.donut} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={1} stroke="none" startAngle={90} endAngle={-270}>
                              {metrics.donut.map((entry, index) => <Cell key={entry.name} fill={DONUT_COLORS[index % DONUT_COLORS.length]} />)}
                            </Pie>
                            <Tooltip
                              contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--border-strong)', borderRadius: 0, color: 'var(--text)', fontSize: 12 }}
                              formatter={(value, name) => [money(Number(value)), String(name)]}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="donut-center">
                          <span>{t('finance.kpi.expenses')}</span>
                          <strong>{money(donutTotal, { compact: true })}</strong>
                        </div>
                      </div>
                      <ul className="donut-legend">
                        {metrics.donut.map((entry, index) => (
                          <li key={entry.name}>
                            <span className="donut-dot" style={{ backgroundColor: DONUT_COLORS[index % DONUT_COLORS.length] }} />
                            <span className="donut-name">{entry.name}</span>
                            <span className="donut-pct">{percent(donutTotal > 0 ? entry.value / donutTotal : 0, 0)}</span>
                            <strong>{money(entry.value, { compact: true })}</strong>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                )}
              </section>
            </Reveal>
          </div>

          <div className="fin-bottom-grid">
            <Reveal delay={60}>
              <section className="panel">
                <header className="panel-head">
                  <div>
                    <h3>{t('finance.payroll.title')}</h3>
                    <p>{t('finance.payroll.sub')}</p>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTab('employees')}>
                    <span>{t('finance.tab.employees')}</span><ArrowRight size={15} />
                  </button>
                </header>
                <div className="payroll-stats">
                  <div>
                    <span>{t('finance.payroll.headcount')}</span>
                    <strong>{number(employees.length)}</strong>
                  </div>
                  <div>
                    <span>{t('finance.payroll.active')}</span>
                    <strong>{number(metrics.activeCount)}</strong>
                  </div>
                  <div>
                    <span>{t('finance.payroll.avg')}</span>
                    <strong>{money(metrics.avgSalary, { compact: true })}</strong>
                  </div>
                </div>
                <span className="ops-section-label">{t('finance.payroll.departments')}</span>
                <div className="dept-list">
                  {metrics.departments.length === 0 && <p className="mini-empty">{t('finance.employees.empty')}</p>}
                  {metrics.departments.map((dept, index) => {
                    const pct = employees.length > 0 ? dept.count / employees.length : 0;
                    return (
                      <div key={dept.name} className="dept-row">
                        <div className="ops-board-row">
                          <span><i className="dot" style={{ backgroundColor: DONUT_COLORS[index % DONUT_COLORS.length] }} /> {dept.name}</span>
                          <span className="dept-row-value"><strong>{dept.count}</strong> · {money(dept.payroll, { compact: true })}</span>
                        </div>
                        <div className="progress"><span style={{ width: `${Math.round(pct * 100)}%`, backgroundColor: DONUT_COLORS[index % DONUT_COLORS.length] }} /></div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </Reveal>

            <Reveal delay={120}>
              <section className="panel">
                <header className="panel-head">
                  <div>
                    <h3>{t('finance.recent.title')}</h3>
                    <p>{t('finance.recent.sub')}</p>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTab('transactions')}>
                    <span>{t('finance.recent.seeAll')}</span><ArrowRight size={15} />
                  </button>
                </header>
                <div className="tx-mini-list">
                  {transactions.slice(0, 6).map((tx) => {
                    const income = tx.type === 'income';
                    return (
                      <button key={tx.id} type="button" className="tx-mini-item is-clickable" onClick={() => setTxModal({ tx })}>
                        <span className={`tx-arrow ${income ? 'is-in' : 'is-out'}`}>
                          {income ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                        </span>
                        <span className="tx-mini-copy">
                          <strong>{tx.description}</strong>
                          <span>{tx.party || tx.category} · {fmtDate(tx.date, 'dd MMM', language)}</span>
                        </span>
                        <span className={`tx-mini-value ${income ? 'is-in' : 'is-out'}`}>
                          {income ? '+' : '−'} {money(tx.amount)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </Reveal>
          </div>
        </div>
      )}

      {/* ───────────────────────────── Transactions */}
      {tab === 'transactions' && (
        <div className="tab-panel" key="transactions">
          <Reveal>
            <section className="panel">
              <header className="panel-head">
                <div>
                  <h3>{t('finance.tx.title')}</h3>
                  <p>{t('finance.tx.sub')}</p>
                </div>
                <button type="button" className="btn btn-primary" onClick={openNewTx}>
                  <Plus size={16} /><span>{t('finance.newTransaction')}</span>
                </button>
              </header>

              <div className="filter-bar">
                <label className="search-box grow">
                  <Search size={15} />
                  <input value={txSearch} onChange={(e) => setTxSearch(e.target.value)} placeholder={t('finance.tx.searchPlaceholder')} aria-label={t('common.search')} />
                  {txSearch && <button type="button" className="search-clear" onClick={() => setTxSearch('')} aria-label={t('common.remove')}><X size={13} /></button>}
                </label>
                <label className="select-mini">
                  <span className="sr-only">{t('finance.tx.type')}</span>
                  <select value={txType} onChange={(e) => setTxType(e.target.value as 'all' | 'income' | 'expense')}>
                    <option value="all">{t('finance.tx.allTypes')}</option>
                    <option value="income">{t('finance.tx.income')}</option>
                    <option value="expense">{t('finance.tx.expense')}</option>
                  </select>
                </label>
                <label className="select-mini">
                  <span className="sr-only">{t('finance.tx.status')}</span>
                  <select value={txStatus} onChange={(e) => setTxStatus(e.target.value as 'all' | Transaction['status'])}>
                    <option value="all">{t('finance.tx.allStatuses')}</option>
                    {(['paid', 'pending', 'overdue'] as const).map((s) => <option key={s} value={s}>{t(`finance.status.${s}`)}</option>)}
                  </select>
                </label>
                <label className="select-mini">
                  <span className="sr-only">{t('common.month')}</span>
                  <select value={txMonth} onChange={(e) => setTxMonth(e.target.value)}>
                    <option value="all">{t('finance.tx.allMonths')}</option>
                    <option value="current">{t('finance.tx.currentMonth')}</option>
                    {monthsList.map((key) => <option key={key} value={key}>{monthLong(key)}</option>)}
                  </select>
                </label>
                {txFilterActive && (
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setTxSearch(''); setTxType('all'); setTxStatus('all'); setTxMonth('all'); }}>
                    <X size={14} /><span>{t('tasks.clearFilters')}</span>
                  </button>
                )}
              </div>

              <div className="table-summary">
                <span className="table-count">{t('finance.tx.count', { count: filteredTx.length })}</span>
                <div className="table-summary-totals">
                  <span className="is-in">{t('finance.tx.income')}: <strong>{money(filteredTotals.income)}</strong></span>
                  <span className="is-out">{t('finance.tx.expense')}: <strong>{money(filteredTotals.expense)}</strong></span>
                  <span>{t('dash.chart.result')}: <strong className={filteredTotals.result >= 0 ? 'text-accent' : 'text-danger'}>{money(filteredTotals.result)}</strong></span>
                </div>
              </div>

              {filteredTx.length === 0 ? (
                <EmptyState
                  icon={ArrowLeftRight}
                  title={t('finance.tx.empty')}
                  text={t('finance.tx.emptyMsg')}
                  action={<button type="button" className="btn btn-primary" onClick={openNewTx}><Plus size={16} /><span>{t('finance.newTransaction')}</span></button>}
                />
              ) : (
                <div className="table-wrap">
                  <table className="data-table tx-table">
                    <thead>
                      <tr>
                        <th>{t('finance.tx.date')}</th>
                        <th>{t('finance.tx.description')}</th>
                        <th>{t('finance.tx.category')}</th>
                        <th>{t('finance.tx.method')}</th>
                        <th>{t('finance.tx.status')}</th>
                        <th className="align-right">{t('finance.tx.value')}</th>
                        <th className="align-right">{t('common.actions')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTx.map((tx) => {
                        const income = tx.type === 'income';
                        return (
                          <tr key={tx.id} className="tx-row" onClick={() => setTxModal({ tx })}>
                            <td className="tabular nowrap">{fmtDate(tx.date, 'dd MMM yyyy', language)}</td>
                            <td>
                              <div className="table-main">
                                <strong>{tx.description}</strong>
                                <span>{tx.party || '·'}</span>
                              </div>
                            </td>
                            <td><Pill color={income ? '#7bdc9b' : '#ffc66d'}>{tx.category}</Pill></td>
                            <td className="nowrap">{methodLabel(tx.method)}</td>
                            <td>
                              {tx.status === 'pending' ? (
                                <button type="button" className="status-quick" onClick={(e) => { e.stopPropagation(); void quickStatus(tx, 'paid'); }} title={t('finance.status.paid')}>
                                  <Pill color={STATUS_COLORS[tx.status]}>{t(`finance.status.${tx.status}`)}</Pill>
                                  <Check size={12} />
                                </button>
                              ) : (
                                <Pill color={STATUS_COLORS[tx.status]}>{t(`finance.status.${tx.status}`)}</Pill>
                              )}
                            </td>
                            <td className={`align-right tabular nowrap tx-amount ${income ? 'is-in' : 'is-out'}`}>
                              {income ? '+' : '−'} {money(tx.amount, { cents: true })}
                            </td>
                            <td className="align-right nowrap">
                              <div className="row-actions">
                                <button type="button" className="btn btn-icon btn-ghost btn-xs" onClick={(e) => { e.stopPropagation(); setTxModal({ tx }); }} aria-label={t('common.edit')} title={t('common.edit')}><Pencil size={14} /></button>
                                <button type="button" className="btn btn-icon btn-ghost btn-xs row-delete" onClick={(e) => { e.stopPropagation(); void removeTx(tx); }} aria-label={t('common.delete')} title={t('common.delete')}><Trash2 size={14} /></button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </Reveal>
        </div>
      )}

      {/* ───────────────────────────── Employees */}
      {tab === 'employees' && (
        <div className="tab-panel" key="employees">
          <Reveal>
            <section className="panel emp-head-panel">
              <div className="emp-head-copy">
                <h3>{t('finance.employees.title')}</h3>
                <p>{t('finance.employees.sub')}</p>
              </div>
              <div className="emp-head-stats">
                <div>
                  <span>{t('finance.payroll.headcount')}</span>
                  <strong>{employees.length}</strong>
                </div>
                <div>
                  <span>{t('finance.payroll.active')}</span>
                  <strong>{metrics.activeCount}</strong>
                </div>
                <div>
                  <span>{t('finance.employees.payrollTotal')}</span>
                  <strong>{money(activePayroll)}{t('finance.employees.perMonth')}</strong>
                </div>
              </div>
              <button type="button" className="btn btn-primary" onClick={() => setEmpModal({ employee: null })}>
                <Plus size={16} /><span>{t('finance.newEmployee')}</span>
              </button>
            </section>
          </Reveal>

          <div className="filter-bar">
            <label className="search-box grow">
              <Search size={15} />
              <input value={empSearch} onChange={(e) => setEmpSearch(e.target.value)} placeholder={t('finance.employees.searchPlaceholder')} aria-label={t('common.search')} />
              {empSearch && <button type="button" className="search-clear" onClick={() => setEmpSearch('')} aria-label={t('common.remove')}><X size={13} /></button>}
            </label>
            <label className="select-mini">
              <span className="sr-only">{t('finance.employees.department')}</span>
              <select value={empDept} onChange={(e) => setEmpDept(e.target.value)}>
                <option value="all">{t('common.all')}</option>
                {departmentsList.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label className="select-mini">
              <span className="sr-only">{t('finance.employees.status')}</span>
              <select value={empStatus} onChange={(e) => setEmpStatus(e.target.value as 'all' | Employee['status'])}>
                <option value="all">{t('finance.tx.allStatuses')}</option>
                {(['active', 'vacation', 'inactive'] as const).map((s) => <option key={s} value={s}>{t(`finance.employees.status.${s}`)}</option>)}
              </select>
            </label>
          </div>

          {filteredEmployees.length === 0 ? (
            <div className="panel">
              <EmptyState
                icon={Users}
                title={t('finance.employees.empty')}
                text={t('finance.employees.emptyMsg')}
                action={<button type="button" className="btn btn-primary" onClick={() => setEmpModal({ employee: null })}><Plus size={16} /><span>{t('finance.employees.add')}</span></button>}
              />
            </div>
          ) : (
            <div className="emp-grid">
              {filteredEmployees.map((emp, index) => (
                <Reveal key={emp.id} delay={Math.min(index * 35, 210)}>
                  <article className="emp-card lift" style={{ ['--emp-color' as string]: emp.color }}>
                    <div className="emp-card-top">
                      <Avatar name={emp.name} color={emp.color} size={52} />
                      <span className={`emp-status emp-status-${emp.status}`} style={{ color: EMP_STATUS_COLORS[emp.status] }}>
                        <i style={{ backgroundColor: EMP_STATUS_COLORS[emp.status] }} />
                        {t(`finance.employees.status.${emp.status}`)}
                      </span>
                    </div>
                    <h3>{emp.name}</h3>
                    <p className="emp-role">{emp.role || t('finance.employees.noRole')}</p>
                    <span className="emp-dept"><Briefcase size={13} /> {emp.department || t('finance.employees.departmentOther')}</span>

                    <div className="emp-contact">
                      {emp.email && <span><Mail size={13} /> {emp.email}</span>}
                      {emp.phone && <span><Phone size={13} /> {emp.phone}</span>}
                    </div>

                    <div className="emp-foot">
                      <div>
                        <span>{t('finance.employees.salary')}</span>
                        <strong>{money(emp.salary)}{t('finance.employees.perMonth')}</strong>
                      </div>
                      {emp.hireDate && (
                        <div className="emp-since">
                          <span>{t('finance.employees.hireDate')}</span>
                          <strong>{t('finance.employees.since', { date: fmtDate(emp.hireDate, 'MMM yyyy', language) })}</strong>
                        </div>
                      )}
                    </div>

                    <div className="emp-actions">
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEmpModal({ employee: emp })}>
                        <Pencil size={14} /><span>{t('common.edit')}</span>
                      </button>
                      <button type="button" className="btn btn-icon btn-ghost btn-sm row-delete" onClick={() => void deleteEmployee(emp)} aria-label={t('common.delete')} title={t('common.delete')}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </article>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      )}

      {txModal && (
        <TransactionModal
          tx={txModal.tx}
          employees={employees}
          categories={categoriesByType}
          onClose={() => setTxModal(null)}
          onSave={saveTx}
          onDelete={txModal.tx ? () => void deleteTx() : undefined}
        />
      )}

      {empModal && (
        <EmployeeModal
          employee={empModal.employee}
          onClose={() => setEmpModal(null)}
          onSave={saveEmployee}
          onDelete={empModal.employee ? () => void deleteEmployee(empModal.employee as Employee) : undefined}
        />
      )}
    </div>
  );
}
