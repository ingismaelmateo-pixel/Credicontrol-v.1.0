import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calculator,
  CalendarDays,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CreditCard as CreditCardIcon,
  Download,
  Eye,
  Handshake,
  History,
  Home,
  Landmark,
  MoreHorizontal,
  Pencil,
  PieChart as PieChartIcon,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { CURRENCIES, type Currency } from '../types/finance';
import type { LoanCategory, LoanRecord } from '../types/loan';
import { LOANS_MIGRATION_SQL } from '../services/LoanService';
import { evaluateFinancialAlerts } from '../utils/alerts';
import { paginateItems } from '../utils/consumosView';
import { getCurrentPeriod, getTodayIso } from '../utils/finance';
import {
  buildDebtPortfolioDonutSlices,
  buildLoansCsv,
  buildLoanVsDebtMonthlySeries,
  computeLoansKpis,
  filterAndSortLoans,
  formatLoanCardAmount,
  formatLoanSlashDate,
  resolveEffectiveLoanStatus,
  type DebtDonutBucket,
  type LoanFilterScope,
} from '../utils/loansView';
import { LoanDetailModal } from '../components/prestamos/LoanDetailModal';
import { LoanFormModal, type LoanFormPreset } from '../components/prestamos/LoanFormModal';
import { LoanPaymentHistoryModal } from '../components/prestamos/LoanPaymentHistoryModal';
import { LoanPaymentModal } from '../components/prestamos/LoanPaymentModal';
import { LoanSimulatorModal } from '../components/prestamos/LoanSimulatorModal';

// Fallback safe alias if icon import differs
const BagMoneyIcon = Wallet;

const SCOPE_OPTIONS: Array<{ value: LoanFilterScope; label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'Préstamos', label: 'Préstamos' },
  { value: 'Deudas', label: 'Deudas' },
  { value: 'Financiamientos', label: 'Financiamientos' },
  { value: 'Vencidos', label: 'Vencidos' },
  { value: 'Pagados', label: 'Pagados' },
];

function getLoanRowTypeMeta(loan: LoanRecord) {
  const cat: LoanCategory = loan.category;
  if (cat === 'Préstamo bancario' || cat === 'Préstamo personal') {
    return {
      shortType: 'Préstamo',
      Icon: Landmark,
      boxClass: 'bg-blue-50 text-[#0D63F3] dark:bg-blue-950/60 dark:text-blue-400',
    };
  }
  if (cat === 'Financiamiento') {
    return {
      shortType: 'Financ.',
      Icon: Car,
      boxClass: 'bg-sky-50 text-[#0D63F3] dark:bg-sky-950/60 dark:text-sky-400',
    };
  }
  if (cat === 'Compra a cuotas') {
    return {
      shortType: 'Cuotas',
      Icon: ShoppingBag,
      boxClass: 'bg-indigo-50 text-[#1D4ED8] dark:bg-indigo-950/60 dark:text-indigo-400',
    };
  }
  if (cat === 'Deuda institucional') {
    return {
      shortType: 'Deuda',
      Icon: Home,
      boxClass: 'bg-purple-50 text-[#7C3AED] dark:bg-purple-950/60 dark:text-purple-400',
    };
  }
  return {
    shortType: 'Deuda',
    Icon: Users,
    boxClass: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
  };
}

function getStatusPillClass(status: ReturnType<typeof resolveEffectiveLoanStatus>) {
  switch (status) {
    case 'Activo':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60';
    case 'Pendiente':
      return 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60';
    case 'Vencido':
      return 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60';
    case 'Pagado':
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

function getDaysBadgeLabel(daysUntilDue: number): string {
  if (daysUntilDue === 0) return 'Vence hoy';
  if (daysUntilDue === 1) return 'En 1 día';
  if (daysUntilDue > 1) return `En ${daysUntilDue} días`;
  const past = Math.abs(daysUntilDue);
  return past === 1 ? 'Atraso de 1 día' : `Atraso de ${past} días`;
}

export function LoansPage() {
  const {
    user,
    cards,
    transactions,
    ledgerPayments,
    incomes,
    budgets,
    reserves,
    statementRecords,
    preferences,
    loans,
    loanPayments,
    loansMigrationPending,
    deleteLoan,
  } = useApp();

  const todayIso = useMemo(() => getTodayIso(), []);
  const currentPeriod = useMemo(() => getCurrentPeriod(), []);

  const [selectedCurrency, setSelectedCurrency] = useState<Currency>(
    preferences.primaryCurrency || 'DOP',
  );
  const [scope, setScope] = useState<LoanFilterScope>('ALL');
  const [search, setSearch] = useState('');
  const [donutFilter, setDonutFilter] = useState<DebtDonutBucket | null>(null);
  const [page, setPage] = useState(1);

  const [splitMenuOpen, setSplitMenuOpen] = useState(false);
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
  const splitMenuRef = useRef<HTMLDivElement>(null);

  // Modals state
  const [formOpen, setFormOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<LoanRecord | null>(null);
  const [formPreset, setFormPreset] = useState<LoanFormPreset | null>(null);

  const [payOpen, setPayOpen] = useState(false);
  const [payDefaultLoanId, setPayDefaultLoanId] = useState<string | undefined>(undefined);

  const [detailLoan, setDetailLoan] = useState<LoanRecord | null>(null);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (splitMenuRef.current && !splitMenuRef.current.contains(e.target as Node)) {
        setSplitMenuOpen(false);
      }
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-loan-row-menu]')) {
        setRowMenuId(null);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const kpis = useMemo(
    () =>
      computeLoansKpis({
        loans,
        loanPayments,
        cards,
        transactions,
        ledgerPayments,
        incomes,
        currency: selectedCurrency,
        currentPeriod,
        todayIso,
      }),
    [
      cards,
      currentPeriod,
      incomes,
      ledgerPayments,
      loanPayments,
      loans,
      selectedCurrency,
      todayIso,
      transactions,
    ],
  );

  const monthlyBarSeries = useMemo(
    () =>
      buildLoanVsDebtMonthlySeries({
        loans,
        loanPayments,
        currency: selectedCurrency,
        endPeriod: currentPeriod,
        monthCount: 6,
      }),
    [currentPeriod, loanPayments, loans, selectedCurrency],
  );

  const donutData = useMemo(
    () =>
      buildDebtPortfolioDonutSlices({
        loans,
        cards,
        transactions,
        ledgerPayments,
        currency: selectedCurrency,
      }),
    [cards, ledgerPayments, loans, selectedCurrency, transactions],
  );

  const liveAlerts = useMemo(() => {
    const allAlerts = evaluateFinancialAlerts({
      userId: user?.uid || 'local',
      cards,
      transactions,
      payments: ledgerPayments,
      statements: statementRecords,
      budgets,
      reserves,
      loans,
      preferences,
      source: 'client_preview',
    });
    const priorityTypes = new Set([
      'loan_overdue',
      'loan_due_today',
      'loan_due_soon',
      'due_today',
      'due_soon',
      'utilization_80',
      'utilization_50',
    ]);
    return allAlerts
      .filter((a) => (!a.currency || a.currency === selectedCurrency) && priorityTypes.has(a.type))
      .slice(0, 2);
  }, [
    budgets,
    cards,
    ledgerPayments,
    loans,
    preferences,
    reserves,
    selectedCurrency,
    statementRecords,
    transactions,
    user?.uid,
  ]);

  const filteredLoans = useMemo(() => {
    const base = filterAndSortLoans({
      loans,
      currency: selectedCurrency,
      scope,
      search,
      todayIso,
    });
    if (!donutFilter || donutFilter === 'Tarjetas') return base;
    if (donutFilter === 'Préstamos') {
      return base.filter(
        (l) => l.category === 'Préstamo bancario' || l.category === 'Préstamo personal',
      );
    }
    if (donutFilter === 'Personales') {
      return base.filter((l) => l.category === 'Deuda personal');
    }
    return base.filter(
      (l) =>
        l.category === 'Financiamiento' ||
        l.category === 'Compra a cuotas' ||
        l.category === 'Deuda institucional',
    );
  }, [donutFilter, loans, scope, search, selectedCurrency, todayIso]);

  const pagination = useMemo(() => paginateItems(filteredLoans, page, 6), [filteredLoans, page]);

  // Keep detail modal synced with live updates
  const liveDetailLoan = useMemo(() => {
    if (!detailLoan) return null;
    return loans.find((l) => l.id === detailLoan.id) ?? detailLoan;
  }, [detailLoan, loans]);

  const countsByCurrency = useMemo(
    () => ({
      DOP: loans.filter((l) => l.currency === 'DOP').length,
      USD: loans.filter((l) => l.currency === 'USD').length,
    }),
    [loans],
  );

  const openCreateModal = (preset?: LoanFormPreset) => {
    setEditingLoan(null);
    setFormPreset(preset ?? null);
    setSplitMenuOpen(false);
    setFormOpen(true);
  };

  const openEditModal = (loan: LoanRecord) => {
    setEditingLoan(loan);
    setFormPreset(null);
    setRowMenuId(null);
    setFormOpen(true);
  };

  const openPaymentModal = (loanId?: string) => {
    setPayDefaultLoanId(loanId);
    setRowMenuId(null);
    setPayOpen(true);
  };

  const handleDeleteLoan = async (loan: LoanRecord) => {
    setRowMenuId(null);
    try {
      await deleteLoan(loan.id);
      toast.success(`"${loan.name}" eliminado correctamente.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar el registro.');
    }
  };

  const handleExportLoansCsv = () => {
    const csv = buildLoansCsv(filteredLoans, todayIso);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `credicontrol_prestamos_${selectedCurrency}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setSplitMenuOpen(false);
    toast.success('Listado de préstamos exportado en CSV.');
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(LOANS_MIGRATION_SQL);
      toast.success('Script SQL de Supabase copiado al portapapeles.');
    } catch {
      toast.error('No se pudo copiar automáticamente.');
    }
  };

  const progressColorPct = Math.max(0, Math.min(100, kpis.onTimePercent));

  return (
    <div className="space-y-4">
      {/* Header Row matching reference mockup */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3.5">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2B7BF6] to-[#0E56D8] text-white shadow-md shadow-blue-600/20"
            aria-hidden="true"
          >
            <Handshake className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F2749] dark:text-white sm:text-[28px]">
              Préstamos y Deudas
            </h1>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400 sm:text-sm">
              Controla tus préstamos, deudas y sus pagos
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Currency Segmented Switch (DOP / USD strict isolation) */}
          <div
            role="tablist"
            aria-label="Moneda de préstamos y deudas"
            className="inline-flex h-10 items-center rounded-xl border border-slate-200/90 bg-white p-1 shadow-2xs dark:border-slate-700 dark:bg-slate-900"
          >
            {CURRENCIES.map((cur) => {
              const active = selectedCurrency === cur;
              return (
                <button
                  key={cur}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setSelectedCurrency(cur);
                    setDonutFilter(null);
                    setPage(1);
                  }}
                  className={`h-8 rounded-lg px-3 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0F2749] text-white shadow-2xs dark:bg-[#1D63DC]'
                      : 'text-slate-600 hover:text-[#0F2749] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {cur} ({countsByCurrency[cur]})
                </button>
              );
            })}
          </div>

          {/* Primary Split Action Button matching mockup: + Nuevo Préstamo o Deuda ▾ */}
          <div ref={splitMenuRef} className="relative inline-flex">
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex h-10 items-center gap-2 rounded-l-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-4 text-xs font-bold text-white shadow-md shadow-blue-600/20 transition-all hover:brightness-105 sm:text-sm cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Nuevo Préstamo o Deuda</span>
            </button>
            <button
              type="button"
              aria-label="Más opciones de creación"
              aria-expanded={splitMenuOpen}
              onClick={() => setSplitMenuOpen((prev) => !prev)}
              className="inline-flex h-10 items-center justify-center rounded-r-xl border-l border-white/25 bg-[#1D4ED8] px-2.5 text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-[#1E40AF] cursor-pointer"
            >
              <ChevronDown className="h-4 w-4" />
            </button>

            {splitMenuOpen && (
              <div className="absolute right-0 top-11 z-40 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => openCreateModal({ category: 'Préstamo bancario' })}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-[#0F2749] hover:bg-blue-50/70 dark:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Landmark className="h-4 w-4 text-[#0D63F3]" />
                  <span>Nuevo Préstamo Bancario</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateModal({ category: 'Deuda personal' })}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-[#0F2749] hover:bg-blue-50/70 dark:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Users className="h-4 w-4 text-amber-600" />
                  <span>Nueva Deuda Personal</span>
                </button>
                <button
                  type="button"
                  onClick={() => openCreateModal({ category: 'Financiamiento' })}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-[#0F2749] hover:bg-blue-50/70 dark:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Car className="h-4 w-4 text-sky-600" />
                  <span>Financiamiento / Cuotas</span>
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    setSplitMenuOpen(false);
                    setSimulatorOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-[#0F2749] hover:bg-blue-50/70 dark:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Calculator className="h-4 w-4 text-[#1D63DC]" />
                  <span>Simular Préstamo</span>
                </button>
                <button
                  type="button"
                  disabled={filteredLoans.length === 0}
                  onClick={handleExportLoansCsv}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-[#0F2749] hover:bg-blue-50/70 disabled:opacity-45 dark:text-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-4 w-4 text-emerald-600" />
                  <span>Exportar listado (CSV)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Optional Non-Blocking Migration Banner if Supabase table hasn't been created yet */}
      {loansMigrationPending && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Guardando préstamos localmente en este navegador. Ejecuta el SQL de tablas{' '}
              <code className="font-mono font-bold">loans</code> y{' '}
              <code className="font-mono font-bold">loan_payments</code> en Supabase para sincronizar entre dispositivos.
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopySql()}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/60 dark:text-amber-100 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            Copiar SQL de Supabase
          </button>
        </div>
      )}

      {/* Row 1: 4 Gradient KPI Cards matching visual reference */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Total Deudas (Navy/Blue) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0F4CA8] via-[#0B3984] to-[#08265E] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Wallet className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-100/90">Total Deudas</p>
            <p className="mt-0.5 truncate font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {formatLoanCardAmount(kpis.totalLoanDebtMinor, selectedCurrency)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-blue-100/90 tabular-nums">
              {kpis.debtMomDeltaPercent !== null ? (
                <>
                  <span
                    className={`font-bold ${
                      kpis.debtMomDeltaPercent <= 0 ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {kpis.debtMomDeltaPercent <= 0 ? '↓' : '↑'}{' '}
                    {kpis.debtMomDeltaPercent > 0 ? '+' : ''}
                    {kpis.debtMomDeltaPercent}%
                  </span>{' '}
                  vs. mes anterior
                </>
              ) : (
                <span>
                  {kpis.totalPortfolioDebtMinor > kpis.totalLoanDebtMinor
                    ? `Total c/ tarjetas: ${formatLoanCardAmount(
                        kpis.totalPortfolioDebtMinor,
                        selectedCurrency,
                      )}`
                    : `${kpis.activeTrackedCount} compromiso(s) activo(s)`}
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Card 2: Pagos al Día (Emerald Green + Progress Bar) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#16A34A] via-[#107A3A] to-[#0A4E28] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#128946] shadow-2xs">
            <CheckCircle2 className="h-6 w-6 stroke-[2.5]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-emerald-100/90">Pagos al Día</p>
            <p className="mt-0.5 font-mono text-2xl font-extrabold leading-tight tracking-tight tabular-nums">
              {kpis.activeTrackedCount > 0
                ? `${kpis.onTimeCount} de ${kpis.activeTrackedCount}`
                : '0 de 0'}
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full bg-white transition-all"
                  style={{ width: `${progressColorPct}%` }}
                />
              </div>
              <span className="font-mono text-[11px] font-bold text-white tabular-nums">
                {kpis.onTimePercent}%
              </span>
            </div>
          </div>
        </div>

        {/* Card 3: Próximo Vencimiento (Purple) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#8B5CF6] via-[#6D28D9] to-[#4C1D95] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CalendarDays className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-purple-100/90">Próximo Vencimiento</p>
            <p className="mt-0.5 truncate font-mono text-xl font-extrabold tracking-tight tabular-nums sm:text-2xl">
              {kpis.nextDueLoan ? kpis.nextDueLoan.formattedDate : 'Sin vencimientos'}
            </p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-purple-100/90">
              {kpis.nextDueLoan
                ? `${getDaysBadgeLabel(kpis.nextDueLoan.daysUntilDue)} · ${kpis.nextDueLoan.name}`
                : 'Todos tus compromisos al día'}
            </p>
          </div>
        </div>

        {/* Card 4: Cuota Mensual (Teal/Cyan) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0EA5C6] via-[#0E7490] to-[#0C4A6E] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <BagMoneyIcon className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-cyan-100/90">Cuota Mensual</p>
            <p className="mt-0.5 truncate font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {formatLoanCardAmount(kpis.monthlyInstallmentCommitmentMinor, selectedCurrency)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-cyan-100/90 tabular-nums">
              {kpis.debtToIncomePercent !== null
                ? `DTI: ${kpis.debtToIncomePercent}% de tus ingresos`
                : 'Compromiso mensual total'}
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: 3-Column Bento Grid matching mockup (Bar Chart | Donut Chart | Alertas + Acciones Rápidas) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1.12fr)_minmax(290px,0.88fr)] xl:items-stretch">
        {/* Card 1: Resumen Financiero (Grouped Bar Chart: Préstamos vs Deudas) */}
        <section
          aria-label="Resumen Financiero de Préstamos y Deudas"
          className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-[#0D63F3]" />
              <h2 className="text-[16px] font-bold tracking-tight text-[#0F2749] dark:text-white">
                Resumen Financiero
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0D63F3]" />
                Préstamos
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#8B3EE5]" />
                Deudas
              </span>
            </div>
          </div>

          {monthlyBarSeries.every((m) => m.prestamosMinor === 0 && m.deudasMinor === 0) ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center dark:border-slate-800 dark:bg-slate-950/50">
              <BarChart3 className="mb-2 h-8 w-8 text-slate-300 dark:text-slate-700" />
              <p className="text-xs font-semibold text-[#0F2749] dark:text-slate-200">
                Sin saldos históricos en {selectedCurrency}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Registra un préstamo o deuda para visualizar su evolución mensual.
              </p>
            </div>
          ) : (
            <div className="h-60 w-full min-w-0 flex-1">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={monthlyBarSeries}
                  margin={{ top: 20, right: 8, left: 0, bottom: 2 }}
                  barGap={4}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="monthLabel"
                    tick={{ fontSize: 12, fill: '#334155', fontWeight: 600 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B', fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                    tickFormatter={(v: number) =>
                      v >= 1_000_000
                        ? `${(v / 1_000_000).toFixed(1)}M`
                        : v >= 1000
                          ? `${Math.round(v / 1000)}K`
                          : String(v)
                    }
                  />
                  <Tooltip
                    formatter={(val, name) => [
                      formatLoanCardAmount(Math.round(Number(val ?? 0) * 100), selectedCurrency),
                      String(name),
                    ]}
                    contentStyle={{
                      borderRadius: '12px',
                      borderColor: '#E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="prestamosMajor"
                    name="Préstamos"
                    fill="#0D63F3"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={26}
                  >
                    <LabelList
                      dataKey="prestamosLabel"
                      position="top"
                      style={{ fontSize: '10px', fontWeight: 700, fill: '#0F2749' }}
                    />
                  </Bar>
                  <Bar
                    dataKey="deudasMajor"
                    name="Deudas"
                    fill="#8B3EE5"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={26}
                  >
                    <LabelList
                      dataKey="deudasLabel"
                      position="top"
                      style={{ fontSize: '10px', fontWeight: 700, fill: '#0F2749' }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Card 2: Por Tipo (Donut Chart matching mockup) */}
        <section
          aria-label="Distribución de Deuda Por Tipo"
          className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PieChartIcon className="h-5 w-5 text-[#0D63F3]" />
              <h2 className="text-[16px] font-bold tracking-tight text-[#0F2749] dark:text-white">
                Por Tipo
              </h2>
            </div>
            {donutFilter && (
              <button
                type="button"
                onClick={() => {
                  setDonutFilter(null);
                  setPage(1);
                }}
                className="text-[11px] font-bold text-[#1D63DC] hover:underline cursor-pointer"
              >
                Limpiar filtro
              </button>
            )}
          </div>

          {donutData.totalMinor <= 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center dark:border-slate-800 dark:bg-slate-950/50">
              <PieChartIcon className="mb-2 h-8 w-8 text-slate-300 dark:text-slate-700" />
              <p className="text-xs font-semibold text-[#0F2749] dark:text-slate-200">
                Sin saldos activos por distribuir
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Aquí se consolidarán tus préstamos, tarjetas, personales y financiamientos.
              </p>
            </div>
          ) : (
            <div className="grid flex-1 grid-cols-1 items-center gap-3 sm:grid-cols-[1.08fr_0.92fr]">
              <div className="relative h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData.slices}
                      dataKey="amountMajor"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={84}
                      paddingAngle={2}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    >
                      {donutData.slices.map((slice) => (
                        <Cell key={slice.bucket} fill={slice.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) =>
                        formatLoanCardAmount(Math.round(Number(val ?? 0) * 100), selectedCurrency)
                      }
                      contentStyle={{
                        borderRadius: '10px',
                        borderColor: '#E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-sm font-extrabold text-[#0F2749] tabular-nums dark:text-white">
                    {formatLoanCardAmount(donutData.totalMinor, selectedCurrency)}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Total
                  </span>
                </div>
              </div>

              <ul className="space-y-2.5">
                {donutData.slices.map((slice) => {
                  const isActive = donutFilter === slice.bucket;
                  return (
                    <li key={slice.bucket}>
                      <button
                        type="button"
                        onClick={() => {
                          if (slice.bucket === 'Tarjetas') {
                            toast.info('Los saldos de tarjetas se administran en Mis Tarjetas.');
                            return;
                          }
                          setDonutFilter((prev) => (prev === slice.bucket ? null : slice.bucket));
                          setPage(1);
                        }}
                        className={`flex w-full items-start gap-2 rounded-lg p-1 text-left transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-blue-50/90 ring-1 ring-blue-200 dark:bg-blue-950/40 dark:ring-blue-800'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <span
                          className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: slice.color }}
                        />
                        <div className="min-w-0 leading-tight">
                          <p className="text-xs font-bold text-[#0F2749] dark:text-slate-100">
                            {slice.label}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                            {formatLoanCardAmount(slice.amountMinor, selectedCurrency)} ({slice.percent}%)
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>

        {/* Card 3 Stack: Alertas + Acciones Rápidas */}
        <div className="flex flex-col gap-4">
          {/* Alertas Card */}
          <section
            aria-label="Alertas de Préstamos y Tarjetas"
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-rose-50 text-[#E11D48] dark:bg-rose-950/60">
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <h2 className="text-[15px] font-bold text-[#B91C1C] dark:text-rose-400">
                  Alertas
                </h2>
              </div>
              <Link
                to="/notificaciones"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#E11D48] hover:underline whitespace-nowrap"
              >
                <span>Ver todas</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {liveAlerts.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200/70 bg-emerald-50/70 px-3 py-3 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span className="font-medium">
                  Sin atrasos ni alertas críticas pendientes en {selectedCurrency}.
                </span>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {liveAlerts.map((alert) => {
                  const isCrit = alert.severity === 'critical';
                  return (
                    <Link
                      key={alert.id}
                      to={alert.actionRoute}
                      className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0 hover:opacity-90"
                    >
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                          isCrit
                            ? 'bg-rose-100 text-[#E11D48] dark:bg-rose-950/80'
                            : 'bg-amber-100 text-amber-600 dark:bg-amber-950/80'
                        }`}
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`truncate text-xs font-bold ${
                            isCrit
                              ? 'text-[#B91C1C] dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {alert.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-300">
                          {alert.message}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* Acciones Rápidas Card */}
          <section
            aria-label="Acciones Rápidas"
            className="flex flex-1 flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-3 flex items-center gap-2">
              <Zap className="h-4.5 w-4.5 text-[#0D63F3]" />
              <h2 className="text-[15px] font-bold text-[#0F2749] dark:text-white">
                Acciones Rápidas
              </h2>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => openPaymentModal()}
                className="flex w-full items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 text-left text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100/80 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/60 cursor-pointer"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                  <CalendarDays className="h-4 w-4" />
                </span>
                <span>Registrar Pago</span>
              </button>

              <button
                type="button"
                onClick={() => setSimulatorOpen(true)}
                className="flex w-full items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/90 px-3.5 py-2.5 text-left text-xs font-bold text-blue-800 transition-colors hover:bg-blue-100/80 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300 dark:hover:bg-blue-950/60 cursor-pointer"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0D63F3] text-white">
                  <Calculator className="h-4 w-4" />
                </span>
                <span>Simular Nuevo Préstamo</span>
              </button>

              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                className="flex w-full items-center gap-3 rounded-xl border border-purple-200 bg-purple-50/90 px-3.5 py-2.5 text-left text-xs font-bold text-purple-800 transition-colors hover:bg-purple-100/80 dark:border-purple-900/60 dark:bg-purple-950/40 dark:text-purple-300 dark:hover:bg-purple-950/60 cursor-pointer"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#7C3AED] text-white">
                  <History className="h-4 w-4" />
                </span>
                <span>Ver Historial de Pagos</span>
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Row 3: Mis Préstamos y Deudas Data Table */}
      <section
        aria-label="Mis Préstamos y Deudas"
        className="rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-[#0D63F3] dark:bg-blue-950/60">
              <CreditCardIcon className="h-4 w-4" />
            </span>
            <h2 className="text-[16px] font-bold text-[#0F2749] dark:text-white">
              Mis Préstamos y Deudas
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-60 sm:flex-initial">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar préstamo o acreedor..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 pl-8.5 text-xs text-[#0F2749] placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="relative">
              <select
                aria-label="Filtrar por tipo o estado"
                value={scope}
                onChange={(e) => {
                  setScope(e.target.value as LoanFilterScope);
                  setPage(1);
                }}
                className="h-9 appearance-none rounded-xl border border-slate-200 bg-white pr-8 pl-3 text-xs font-bold text-[#0F2749] focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
              >
                {SCOPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            </div>
          </div>
        </div>

        {filteredLoans.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#0D63F3] dark:bg-blue-950/60">
              <Handshake className="h-6 w-6" />
            </div>
            <p className="text-sm font-bold text-[#0F2749] dark:text-white">
              {loans.filter((l) => l.currency === selectedCurrency).length === 0
                ? `Aún no tienes préstamos o deudas en ${selectedCurrency}`
                : 'No hay registros que coincidan con los filtros aplicados'}
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              Registra tus préstamos bancarios, deudas personales o compras a cuotas para ver su amortización, alertas de vencimiento y pagos sincronizados.
            </p>
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="mt-4 inline-flex h-9.5 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-4 text-xs font-bold text-white shadow-sm hover:brightness-105 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Agregar Préstamo o Deuda
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold text-[#0F2749] dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200">
                  <tr>
                    <th className="px-5 py-3">Tipo</th>
                    <th className="px-4 py-3">Descripción</th>
                    <th className="px-4 py-3">Monto Original</th>
                    <th className="px-4 py-3">Saldo Actual</th>
                    <th className="px-4 py-3">Cuota</th>
                    <th className="px-4 py-3">Vencimiento</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-5 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pagination.items.map((loan) => {
                    const meta = getLoanRowTypeMeta(loan);
                    const effStatus = resolveEffectiveLoanStatus(loan, todayIso);
                    const Icon = meta.Icon;
                    return (
                      <tr
                        key={loan.id}
                        className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-5 py-3 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.boxClass}`}
                            >
                              <Icon className="h-4 w-4" />
                            </span>
                            <span className="font-bold text-[#0F2749] dark:text-slate-100">
                              {meta.shortType}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setDetailLoan(loan)}
                            className="text-left hover:underline cursor-pointer"
                          >
                            <p className="font-bold text-[#0F2749] dark:text-white">{loan.name}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {loan.lender} · {loan.installmentsPaid}/{loan.termMonths} cuotas
                            </p>
                          </button>
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-[#0F2749] tabular-nums whitespace-nowrap dark:text-slate-200">
                          {formatLoanCardAmount(loan.principalMinor, loan.currency)}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-[#0F2749] tabular-nums whitespace-nowrap dark:text-white">
                          {formatLoanCardAmount(loan.remainingBalanceMinor, loan.currency)}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-[#0F2749] tabular-nums whitespace-nowrap dark:text-slate-200">
                          {formatLoanCardAmount(loan.installmentAmountMinor, loan.currency)}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600 tabular-nums whitespace-nowrap dark:text-slate-300">
                          {effStatus === 'Pagado' ? 'Saldado' : formatLoanSlashDate(loan.nextDueDate)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getStatusPillClass(
                              effStatus,
                            )}`}
                          >
                            {effStatus}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5" data-loan-row-menu>
                            <button
                              type="button"
                              aria-label={`Ver detalle de ${loan.name}`}
                              title="Ver amortización y detalle"
                              onClick={() => setDetailLoan(loan)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/80 bg-blue-50/50 text-[#1D63DC] hover:bg-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-400 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Editar ${loan.name}`}
                              title="Editar"
                              onClick={() => openEditModal(loan)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/80 bg-blue-50/50 text-[#1D63DC] hover:bg-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-400 cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <div className="relative">
                              <button
                                type="button"
                                aria-label={`Más acciones para ${loan.name}`}
                                onClick={() =>
                                  setRowMenuId((prev) => (prev === loan.id ? null : loan.id))
                                }
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/80 bg-blue-50/50 text-[#1D63DC] hover:bg-blue-100 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-400 cursor-pointer"
                              >
                                <MoreHorizontal className="h-3.5 w-3.5" />
                              </button>
                              {rowMenuId === loan.id && (
                                <div className="absolute right-0 top-9 z-30 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-left shadow-xl dark:border-slate-700 dark:bg-slate-900">
                                  {effStatus !== 'Pagado' && (
                                    <button
                                      type="button"
                                      onClick={() => openPaymentModal(loan.id)}
                                      className="flex w-full items-center gap-2 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40 cursor-pointer"
                                    >
                                      <Wallet className="h-3.5 w-3.5" />
                                      <span>Registrar pago</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRowMenuId(null);
                                      setDetailLoan(loan);
                                    }}
                                    className="flex w-full items-center gap-2 px-3 py-2 text-xs font-semibold text-[#0F2749] hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <Clock className="h-3.5 w-3.5" />
                                    <span>Ver amortización</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteLoan(loan)}
                                    className="flex w-full items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>Eliminar</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
              {pagination.items.map((loan) => {
                const meta = getLoanRowTypeMeta(loan);
                const effStatus = resolveEffectiveLoanStatus(loan, todayIso);
                const Icon = meta.Icon;
                return (
                  <div key={loan.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.boxClass}`}
                        >
                          <Icon className="h-4.5 w-4.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#0F2749] dark:text-white">
                            {loan.name}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {loan.category} · {loan.lender}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getStatusPillClass(
                          effStatus,
                        )}`}
                      >
                        {effStatus}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-800/60">
                      <div>
                        <p className="text-[10.5px] text-slate-500">Saldo Actual</p>
                        <p className="font-mono font-bold text-[#0F2749] dark:text-white">
                          {formatLoanCardAmount(loan.remainingBalanceMinor, loan.currency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10.5px] text-slate-500">Cuota</p>
                        <p className="font-mono font-bold text-[#0F2749] dark:text-slate-200">
                          {formatLoanCardAmount(loan.installmentAmountMinor, loan.currency)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10.5px] text-slate-500">Vencimiento</p>
                        <p className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {effStatus === 'Pagado' ? 'Saldado' : formatLoanSlashDate(loan.nextDueDate)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {effStatus !== 'Pagado' && (
                        <button
                          type="button"
                          onClick={() => openPaymentModal(loan.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white cursor-pointer"
                        >
                          <Wallet className="h-3.5 w-3.5" />
                          Pagar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDetailLoan(loan)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0F2749] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Detalle
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(loan)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0F2749] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer Pagination matching reference mockup */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
              <p className="font-medium">
                Mostrando {(pagination.page - 1) * pagination.pageSize + 1}–
                {Math.min(pagination.page * pagination.pageSize, pagination.totalItems)} de{' '}
                {pagination.totalItems} registros
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  aria-label="Página anterior"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="inline-flex h-8 min-w-[32px] items-center justify-center rounded-lg bg-[#0D63F3] px-2 font-mono text-xs font-bold text-white">
                  {pagination.page}
                </span>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  aria-label="Página siguiente"
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Modals */}
      <LoanFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        editingLoan={editingLoan}
        defaultCurrency={selectedCurrency}
        preset={formPreset}
      />

      <LoanPaymentModal
        open={payOpen}
        onOpenChange={setPayOpen}
        loans={loans.filter((l) => l.currency === selectedCurrency)}
        defaultLoanId={payDefaultLoanId}
      />

      <LoanDetailModal
        loan={liveDetailLoan}
        payments={loanPayments}
        onClose={() => setDetailLoan(null)}
        onEdit={openEditModal}
        onRegisterPayment={(loan) => openPaymentModal(loan.id)}
      />

      <LoanSimulatorModal
        open={simulatorOpen}
        onOpenChange={setSimulatorOpen}
        defaultCurrency={selectedCurrency}
        onCreateFromSimulation={(preset) => openCreateModal(preset)}
      />

      <LoanPaymentHistoryModal
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        loans={loans}
        payments={loanPayments}
        currency={selectedCurrency}
      />
    </div>
  );
}
