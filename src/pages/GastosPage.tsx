import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  List,
  MoreHorizontal,
  Pencil,
  PieChart as PieChartIcon,
  Plus,
  ReceiptText,
  Trash2,
  Trophy,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Cell } from 'recharts';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { EXPENSE_CATEGORIES, type Currency } from '../types/finance';
import {
  GENERAL_PAYMENT_METHODS,
  type ExpenseRecurrence,
  type GeneralExpenseRecord,
  type GeneralPaymentMethod,
} from '../types/workspace';
import { formatConsumoCompactMoney } from '../utils/consumosView';
import { getCurrentPeriod } from '../utils/finance';
import {
  buildExpenseCategorySlices,
  buildExpenseEvolutionSeries,
  buildGeneralExpensesCsv,
  computeExpenseAxisScale,
  computeGastosKpis,
  filterGeneralExpenses,
  formatExpenseAxisTick,
  formatExpenseSlashDate,
  type GastoTimeframeFilter,
} from '../utils/gastosView';
import { ExpenseFormModal } from '../components/gastos/ExpenseFormModal';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';

function PiggyChecklistIllustration() {
  return (
    <svg
      viewBox="0 0 180 135"
      className="h-[112px] w-[150px] shrink-0 select-none"
      aria-hidden="true"
    >
      {/* Clipboard checklist */}
      <g transform="translate(86, 12)">
        <rect x="6" y="10" width="76" height="94" rx="10" fill="#1D63DC" />
        <rect x="13" y="18" width="62" height="78" rx="6" fill="#FFFFFF" />
        <rect x="28" y="4" width="32" height="12" rx="4" fill="#93C5FD" />
        <circle cx="44" cy="9" r="2.5" fill="#1E3A8A" />
        {/* Check rows */}
        <path
          d="M21 35 l4 4 l8 -8"
          fill="none"
          stroke="#0EA5E9"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="38" y="32" width="28" height="4" rx="2" fill="#CBD5E1" />
        <path
          d="M21 53 l4 4 l8 -8"
          fill="none"
          stroke="#10B981"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="38" y="50" width="24" height="4" rx="2" fill="#CBD5E1" />
        <path
          d="M21 71 l4 4 l8 -8"
          fill="none"
          stroke="#0EA5E9"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="38" y="68" width="26" height="4" rx="2" fill="#CBD5E1" />
      </g>

      {/* Gold coin falling into slot */}
      <circle cx="62" cy="24" r="9" fill="#FBBF24" stroke="#D97706" strokeWidth="1.5" />
      <text
        x="62"
        y="27.5"
        textAnchor="middle"
        fontSize="10"
        fontWeight="800"
        fill="#92400E"
      >
        $
      </text>

      {/* Pink Piggy Bank */}
      <g transform="translate(14, 34)">
        {/* Ears */}
        <ellipse cx="34" cy="20" rx="8" ry="11" fill="#F472B6" transform="rotate(-18 34 20)" />
        {/* Legs */}
        <rect x="28" y="67" width="12" height="14" rx="4" fill="#EC4899" />
        <rect x="64" y="67" width="12" height="14" rx="4" fill="#EC4899" />
        {/* Body */}
        <ellipse cx="52" cy="48" rx="36" ry="28" fill="#F9A8D4" />
        <ellipse cx="54" cy="44" rx="30" ry="22" fill="#FBCFE8" opacity="0.55" />
        {/* Snout */}
        <ellipse cx="18" cy="49" rx="10" ry="12" fill="#F472B6" />
        <circle cx="15" cy="46" r="2" fill="#9D174D" />
        <circle cx="20" cy="46" r="2" fill="#9D174D" />
        {/* Eye */}
        <circle cx="32" cy="39" r="3" fill="#831843" />
        {/* Coin slot */}
        <rect x="44" y="21" width="16" height="3.5" rx="1.75" fill="#9D174D" />
        {/* Tail */}
        <path
          d="M87 43 q9 -6 6 2 q-3 7 5 3"
          fill="none"
          stroke="#EC4899"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>

      {/* Left Gold Coin Stack */}
      <g transform="translate(4, 92)">
        <ellipse cx="14" cy="24" rx="13" ry="4.5" fill="#D97706" />
        <rect x="1" y="18" width="26" height="6" fill="#F59E0B" />
        <ellipse cx="14" cy="18" rx="13" ry="4.5" fill="#FBBF24" />
        <rect x="1" y="11" width="26" height="7" fill="#F59E0B" />
        <ellipse cx="14" cy="11" rx="13" ry="4.5" fill="#FCD34D" />
        <rect x="1" y="4" width="26" height="7" fill="#F59E0B" />
        <ellipse cx="14" cy="4" rx="13" ry="4.5" fill="#FDE68A" />
      </g>

      {/* Right Gold Coin Stack */}
      <g transform="translate(106, 100)">
        <ellipse cx="13" cy="18" rx="12" ry="4" fill="#D97706" />
        <rect x="1" y="12" width="24" height="6" fill="#F59E0B" />
        <ellipse cx="13" cy="12" rx="12" ry="4" fill="#FBBF24" />
        <rect x="1" y="6" width="24" height="6" fill="#F59E0B" />
        <ellipse cx="13" cy="6" rx="12" ry="4" fill="#FDE68A" />
      </g>
    </svg>
  );
}

export function GastosPage() {
  const {
    generalExpenses,
    budgets,
    cards,
    preferences,
    saveGeneralExpense,
    deleteGeneralExpense,
  } = useApp();

  const currentPeriod = getCurrentPeriod();
  const hasDop = generalExpenses.some((g) => g.currency === 'DOP');
  const hasUsd = generalExpenses.some((g) => g.currency === 'USD');
  const showCurrencyToggle = hasDop && hasUsd;

  const [selectedCurrency, setSelectedCurrency] = useState<Currency>(
    preferences.primaryCurrency || 'DOP',
  );
  const [chartMonths, setChartMonths] = useState<3 | 6 | 12>(6);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [timeframeFilter, setTimeframeFilter] = useState<GastoTimeframeFilter>('this_month');
  const [showAllExpanded, setShowAllExpanded] = useState(false);
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<GeneralExpenseRecord | null>(null);
  const [defaultMethod, setDefaultMethod] = useState<GeneralPaymentMethod>('Efectivo');
  const [defaultRecurrence, setDefaultRecurrence] = useState<ExpenseRecurrence>('Único');
  const [detailExpense, setDetailExpense] = useState<GeneralExpenseRecord | null>(null);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const newMenuRef = useRef<HTMLDivElement>(null);
  const rowMenuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!newMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (newMenuRef.current && !newMenuRef.current.contains(e.target as Node)) {
        setNewMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [newMenuOpen]);

  useEffect(() => {
    if (!openRowMenuId) return;
    function handleOutside(e: MouseEvent) {
      if (rowMenuContainerRef.current && !rowMenuContainerRef.current.contains(e.target as Node)) {
        setOpenRowMenuId(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openRowMenuId]);

  const kpis = useMemo(
    () =>
      computeGastosKpis({
        expenses: generalExpenses,
        budgets,
        currency: selectedCurrency,
        period: currentPeriod,
      }),
    [budgets, currentPeriod, generalExpenses, selectedCurrency],
  );

  const categorySlices = useMemo(
    () =>
      buildExpenseCategorySlices({
        expenses: generalExpenses,
        currency: selectedCurrency,
        period: currentPeriod,
      }),
    [currentPeriod, generalExpenses, selectedCurrency],
  );

  const evolutionSeries = useMemo(
    () =>
      buildExpenseEvolutionSeries({
        expenses: generalExpenses,
        currency: selectedCurrency,
        endPeriod: currentPeriod,
        monthCount: chartMonths,
      }),
    [chartMonths, currentPeriod, generalExpenses, selectedCurrency],
  );

  const maxEvolutionMajor = evolutionSeries.reduce(
    (max, item) => Math.max(max, item.amountMajor),
    0,
  );
  const { domainMax, ticks } = computeExpenseAxisScale(maxEvolutionMajor);

  const filteredExpenses = useMemo(
    () =>
      filterGeneralExpenses({
        expenses: generalExpenses,
        currency: selectedCurrency,
        category: selectedCategory,
        timeframe: showAllExpanded ? timeframeFilter : 'this_month',
        currentPeriod,
      }),
    [currentPeriod, generalExpenses, selectedCategory, selectedCurrency, showAllExpanded, timeframeFilter],
  );

  const pageSize = showAllExpanded ? 8 : 4;
  const totalPages = Math.max(1, Math.ceil(filteredExpenses.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageItems = filteredExpenses.slice(startIdx, startIdx + pageSize);

  useEffect(() => {
    setPage(1);
  }, [selectedCategory, selectedCurrency, showAllExpanded, timeframeFilter, generalExpenses.length]);

  const openCreateModal = (
    method: GeneralPaymentMethod = 'Efectivo',
    recurrence: ExpenseRecurrence = 'Único',
  ) => {
    setEditingExpense(null);
    setDefaultMethod(method);
    setDefaultRecurrence(recurrence);
    setNewMenuOpen(false);
    setModalOpen(true);
  };

  const openEditModal = (exp: GeneralExpenseRecord) => {
    setEditingExpense(exp);
    setDetailExpense(null);
    setOpenRowMenuId(null);
    setModalOpen(true);
  };

  const handleToggleStatus = async (exp: GeneralExpenseRecord) => {
    const nextStatus = exp.status === 'Pagado' ? 'Pendiente' : 'Pagado';
    setBusyId(exp.id);
    setOpenRowMenuId(null);
    try {
      await saveGeneralExpense(
        {
          id: exp.id,
          date: exp.date,
          description: exp.description,
          merchant: exp.merchant,
          category: exp.category,
          amountMinor: exp.amountMinor,
          currency: exp.currency,
          paymentMethod: exp.paymentMethod,
          cardId: exp.cardId,
          recurrence: exp.recurrence,
          status: nextStatus,
          notes: exp.notes,
          attachmentName: exp.attachmentName,
          idempotencyKey: exp.idempotencyKey,
        },
        exp,
      );
      if (detailExpense?.id === exp.id) {
        setDetailExpense({ ...exp, status: nextStatus });
      }
      toast.success(`Gasto marcado como ${nextStatus.toLowerCase()}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo actualizar el estado.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (exp: GeneralExpenseRecord) => {
    setBusyId(exp.id);
    setOpenRowMenuId(null);
    try {
      await deleteGeneralExpense(exp.id);
      setDetailExpense(null);
      toast.success('Gasto eliminado.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar el gasto.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    if (filteredExpenses.length === 0) {
      toast.info('No hay gastos filtrados para exportar.');
      return;
    }
    const csv = buildGeneralExpensesCsv(filteredExpenses);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gastos-${currentPeriod}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('Gastos exportados en CSV.');
  };

  const momSign =
    kpis.momDeltaPercent === null
      ? null
      : kpis.momDeltaPercent > 0
        ? `+${kpis.momDeltaPercent}%`
        : `${kpis.momDeltaPercent}%`;
  const dailySign =
    kpis.dailyDeltaPercent === null
      ? null
      : kpis.dailyDeltaPercent > 0
        ? `+${kpis.dailyDeltaPercent}%`
        : `${kpis.dailyDeltaPercent}%`;

  const cardLookup = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2B7FFF] to-[#0D5CE6] text-white shadow-md shadow-blue-600/25">
            <ReceiptText className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-[#0B2247] dark:text-white">
              Gastos
            </h1>
            <p className="text-sm font-medium text-[#1E3A6D]/80 dark:text-slate-300">
              Controla y analiza tus gastos
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {showCurrencyToggle && (
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-bold shadow-2xs dark:border-slate-700 dark:bg-slate-800">
              {(['DOP', 'USD'] as Currency[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setSelectedCurrency(cur)}
                  className={`rounded-lg px-2.5 py-1 transition-colors cursor-pointer ${
                    selectedCurrency === cur
                      ? 'bg-[#1D63DC] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-[#0F2749] dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          )}

          {/* Primary + Nuevo Gasto ▾ CTA */}
          <div ref={newMenuRef} className="relative inline-flex rounded-xl shadow-md shadow-blue-600/25">
            <button
              type="button"
              onClick={() => openCreateModal('Efectivo', 'Único')}
              className="inline-flex h-10 items-center gap-2 rounded-l-xl bg-gradient-to-r from-[#1D6FF2] to-[#0F5CE0] pr-3 pl-4 text-sm font-bold text-white transition-all hover:from-[#1660DC] hover:to-[#0C4CC4] cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.75]" />
              <span>Nuevo Gasto</span>
            </button>
            <button
              type="button"
              aria-label="Opciones rápidas de nuevo gasto"
              aria-expanded={newMenuOpen}
              onClick={() => setNewMenuOpen((prev) => !prev)}
              className="inline-flex h-10 items-center justify-center rounded-r-xl border-l border-white/20 bg-gradient-to-r from-[#0F5CE0] to-[#0C4CC4] px-2.5 text-white hover:brightness-110 cursor-pointer"
            >
              <ChevronDown className="h-4 w-4" />
            </button>

            {newMenuOpen && (
              <div className="absolute top-11 right-0 z-30 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => openCreateModal('Efectivo', 'Único')}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-[#1D63DC]" />
                  Gasto general (Efectivo / Débito)
                </button>
                <button
                  type="button"
                  onClick={() => openCreateModal('Tarjeta de Crédito', 'Único')}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Wallet className="h-3.5 w-3.5 text-purple-600" />
                  Gasto con Tarjeta de Crédito
                </button>
                <button
                  type="button"
                  onClick={() => openCreateModal('Transferencia bancaria', 'Mensual')}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <CalendarDays className="h-3.5 w-3.5 text-emerald-600" />
                  Gasto recurrente mensual
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    setNewMenuOpen(false);
                    handleExportCsv();
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-slate-500" />
                  Exportar gastos en CSV
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4 Gradient KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Total Gastado (Blue) */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0C50AC] to-[#0D6AE7] p-4 text-white shadow-md shadow-blue-900/15">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15">
              <Wallet className="h-7 w-7 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-blue-100">Total Gastado</p>
              <p className="mt-0.5 truncate font-mono text-2xl font-extrabold tracking-tight tabular-nums">
                {formatConsumoCompactMoney(kpis.totalSpentMinor, selectedCurrency)}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-blue-100/95">
                {momSign !== null
                  ? `${kpis.momDeltaPercent! <= 0 ? '↓' : '↑'} ${momSign} vs. mes anterior`
                  : 'Total registrado este mes'}
              </p>
            </div>
          </div>
        </div>

        {/* Card 2: Promedio Diario (Green) */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#009451] to-[#00BA5E] p-4 text-white shadow-md shadow-emerald-900/15">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[#00A457] shadow-xs">
              <CheckCircle2 className="h-7 w-7 stroke-[2.5]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-50">Promedio Diario</p>
              <p className="mt-0.5 truncate font-mono text-2xl font-extrabold tracking-tight tabular-nums">
                {formatConsumoCompactMoney(kpis.dailyAverageMinor, selectedCurrency)}
              </p>
              <p className="mt-1 text-[11px] font-semibold text-emerald-50/95">
                {dailySign !== null
                  ? `${kpis.dailyDeltaPercent! <= 0 ? '↓' : '↑'} ${dailySign}`
                  : 'Promedio del mes actual'}
              </p>
            </div>
          </div>
        </div>

        {/* Card 3: Mayor Gasto (Purple) */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#6B2FD9] to-[#8743F6] p-4 text-white shadow-md shadow-purple-900/15">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15">
              <CalendarDays className="h-7 w-7 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-purple-100">Mayor Gasto</p>
              <p className="mt-0.5 truncate font-mono text-2xl font-extrabold tracking-tight tabular-nums">
                {formatConsumoCompactMoney(kpis.highestExpenseMinor, selectedCurrency)}
              </p>
              <p className="mt-1 truncate text-[11px] font-semibold text-purple-100/95">
                {kpis.highestExpenseCategory || 'Sin movimientos'}
              </p>
            </div>
          </div>
        </div>

        {/* Card 4: Gasto del Mes (Cyan) */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#06A4C6] to-[#0DC2E2] p-4 text-white shadow-md shadow-cyan-900/15">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15">
              <PieChartIcon className="h-7 w-7 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-cyan-50">Gasto del Mes</p>
              <p className="mt-0.5 truncate font-mono text-2xl font-extrabold tracking-tight tabular-nums">
                {formatConsumoCompactMoney(kpis.totalSpentMinor, selectedCurrency)}
              </p>
              <p className="mt-1 truncate text-[11px] font-semibold text-cyan-50/95">
                {kpis.budgetUtilizationPercent !== null
                  ? `${kpis.budgetUtilizationPercent}% del presupuesto`
                  : 'Sin presupuesto definido'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Row: Donut Summary & Evolution Area Chart */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[0.95fr_1.15fr]">
        {/* Resumen de Gastos (Donut) */}
        <section
          aria-label="Resumen de Gastos"
          className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-[#1D63DC]" />
              <h2 className="text-[17px] font-bold tracking-tight text-[#0B2247] dark:text-white">
                Resumen de Gastos
              </h2>
            </div>

            {selectedCategory !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className="rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#1D63DC] hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer"
              >
                Ver todos
              </button>
            )}
          </div>

          {categorySlices.length === 0 ? (
            <div className="flex flex-1 min-h-[220px] flex-col items-center justify-center rounded-xl bg-slate-50/80 px-4 text-center dark:bg-slate-800/60">
              <PieChartIcon className="h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Sin gastos registrados este mes ({selectedCurrency})
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Haz clic en "+ Nuevo Gasto" para visualizar la distribución por categoría.
              </p>
            </div>
          ) : (
            <div className="grid flex-1 grid-cols-1 items-center gap-4 sm:grid-cols-[1.05fr_1fr]">
              <div className="relative mx-auto h-[215px] w-full max-w-[230px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categorySlices}
                      dataKey="amountMajor"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={90}
                      startAngle={90}
                      endAngle={-270}
                      stroke="#FFFFFF"
                      strokeWidth={2.5}
                      isAnimationActive={false}
                      onClick={(_data, idx) => {
                        const slice = categorySlices[idx];
                        if (!slice) return;
                        setSelectedCategory((prev) =>
                          prev === slice.category ? 'ALL' : slice.category,
                        );
                      }}
                    >
                      {categorySlices.map((slice) => (
                        <Cell
                          key={slice.category}
                          fill={slice.color}
                          fillOpacity={
                            selectedCategory === 'ALL' || selectedCategory === slice.category
                              ? 1
                              : 0.35
                          }
                          style={{ cursor: 'pointer' }}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #DBEAFE',
                        boxShadow: '0 8px 24px rgba(15, 39, 73, 0.12)',
                        fontSize: '12px',
                        fontWeight: 600,
                      }}
                      formatter={(_value, _name, item) => {
                        const payload = item?.payload as
                          | (typeof categorySlices)[number]
                          | undefined;
                        return [
                          `${formatConsumoCompactMoney(payload?.amountMinor ?? 0, selectedCurrency)} (${payload?.percent ?? 0}%)`,
                          payload?.category ?? '',
                        ];
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>

                {/* Donut Center Total Label */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-[15px] font-extrabold tracking-tight text-[#0B2247] dark:text-white tabular-nums">
                    {formatConsumoCompactMoney(kpis.totalSpentMinor, selectedCurrency)}
                  </span>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Total
                  </span>
                </div>
              </div>

              <ul className="space-y-3">
                {categorySlices.map((slice) => {
                  const active = selectedCategory === slice.category;
                  return (
                    <li key={slice.category}>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedCategory((prev) =>
                            prev === slice.category ? 'ALL' : slice.category,
                          )
                        }
                        className={`flex w-full items-start gap-2.5 rounded-xl px-2 py-1 text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-blue-50/90 ring-1 ring-blue-200 dark:bg-blue-950/50 dark:ring-blue-800'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span
                          className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: slice.color }}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-semibold text-slate-700 dark:text-slate-200">
                            {slice.category}
                          </p>
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-mono text-[13px] font-extrabold text-[#0B2247] dark:text-white tabular-nums">
                              {formatConsumoCompactMoney(slice.amountMinor, selectedCurrency)}
                            </span>
                            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                              ({slice.percent}%)
                            </span>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>

        {/* Evolución de Gastos (Area Chart) */}
        <section
          aria-label="Evolución de Gastos"
          className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <PieChartIcon className="h-5 w-5 text-[#1D63DC]" />
              <h2 className="text-[17px] font-bold tracking-tight text-[#0B2247] dark:text-white">
                Evolución de Gastos
              </h2>
            </div>

            <div className="relative">
              <select
                aria-label="Rango de meses en evolución de gastos"
                value={chartMonths}
                onChange={(e) => setChartMonths(Number(e.target.value) as 3 | 6 | 12)}
                className="h-9 appearance-none rounded-xl border border-slate-200 bg-white pr-7 pl-3 text-xs font-semibold text-[#0B2247] shadow-2xs hover:border-blue-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <option value={3}>Últimos 3 meses</option>
                <option value={6}>Últimos 6 meses</option>
                <option value={12}>Últimos 12 meses</option>
              </select>
              <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-slate-500">
                ▾
              </span>
            </div>
          </div>

          {!evolutionSeries.some((pt) => pt.amountMinor > 0) ? (
            <div className="flex flex-1 min-h-[220px] flex-col items-center justify-center rounded-xl bg-slate-50/80 px-4 text-center dark:bg-slate-800/60">
              <BarChart3 className="h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Sin historial en {selectedCurrency} para mostrar
              </p>
            </div>
          ) : (
            <div className="h-[225px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={evolutionSeries} margin={{ top: 26, right: 20, left: 0, bottom: 2 }}>
                  <defs>
                    <linearGradient id="gastosEvolutionFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1D6FF2" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#1D6FF2" stopOpacity={0.03} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="monthLabel"
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                    tick={{ fill: '#334155', fontSize: 12, fontWeight: 600 }}
                  />
                  <YAxis
                    domain={[0, domainMax]}
                    ticks={ticks}
                    width={46}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={formatExpenseAxisTick}
                    tick={{ fill: '#334155', fontSize: 11.5, fontWeight: 600 }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #DBEAFE',
                      boxShadow: '0 8px 24px rgba(15, 39, 73, 0.12)',
                      fontSize: '12px',
                      fontWeight: 600,
                    }}
                    formatter={(_val, _name, item) => {
                      const payload = item?.payload as
                        | (typeof evolutionSeries)[number]
                        | undefined;
                      return [
                        formatConsumoCompactMoney(payload?.amountMinor ?? 0, selectedCurrency),
                        'Gastado',
                      ];
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="amountMajor"
                    stroke="#1668E8"
                    strokeWidth={2.75}
                    fill="url(#gastosEvolutionFill)"
                    dot={{ r: 4.5, fill: '#1668E8', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                    activeDot={{ r: 6, fill: '#0D54B5', stroke: '#FFFFFF', strokeWidth: 2 }}
                    isAnimationActive={false}
                  >
                    <LabelList
                      dataKey="compactLabel"
                      position="top"
                      content={(props) => {
                        const x = Number(props.x ?? 0);
                        const y = Number(props.y ?? 0);
                        const val = String(props.value ?? '');
                        if (!val || val === '0') return null;
                        return (
                          <text
                            x={x}
                            y={y - 10}
                            textAnchor="middle"
                            fill="#0B2247"
                            fontSize={12}
                            fontWeight={800}
                          >
                            {val}
                          </text>
                        );
                      }}
                    />
                  </Area>
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Row: Últimos Gastos & Mint Insight Card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.45fr_1fr]">
        {/* Últimos Gastos Card */}
        <section
          ref={rowMenuContainerRef}
          aria-label="Últimos Gastos"
          className="flex flex-col rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2">
              <List className="h-5 w-5 text-[#1D63DC]" />
              <h2 className="text-[17px] font-bold tracking-tight text-[#0B2247] dark:text-white">
                {showAllExpanded ? 'Todos los Gastos' : 'Últimos Gastos'}
              </h2>
              {selectedCategory !== 'ALL' && (
                <span className="rounded-lg bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#1D63DC] dark:bg-blue-950/60 dark:text-blue-300">
                  {selectedCategory}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {showAllExpanded && (
                <>
                  <select
                    aria-label="Filtrar gastos por período"
                    value={timeframeFilter}
                    onChange={(e) => setTimeframeFilter(e.target.value as GastoTimeframeFilter)}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0B2247] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="this_month">Este mes</option>
                    <option value="prev_month">Mes anterior</option>
                    <option value="last_3_months">Últimos 3 meses</option>
                    <option value="this_year">Este año</option>
                    <option value="all">Todos</option>
                  </select>
                  <select
                    aria-label="Filtrar gastos por categoría"
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0B2247] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="ALL">Todas</option>
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </>
              )}

              <button
                type="button"
                onClick={() => setShowAllExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63DC] hover:text-[#0C4CC4] dark:text-blue-400 cursor-pointer"
              >
                <span>{showAllExpanded ? 'Ver resumen' : 'Ver todos'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {pageItems.length === 0 ? (
            <div className="border-t border-slate-100 px-5 py-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              No hay gastos que coincidan con el filtro actual.
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#E6EFFC] text-left text-xs font-bold text-[#0B2247] dark:bg-slate-800/90 dark:text-slate-200">
                      <th className="px-5 py-2.5">Fecha</th>
                      <th className="px-3 py-2.5">Descripción</th>
                      <th className="px-3 py-2.5">Categoría</th>
                      <th className="px-3 py-2.5 text-right">Monto</th>
                      <th className="px-5 py-2.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {pageItems.map((exp) => {
                      const menuOpen = openRowMenuId === exp.id;
                      return (
                        <tr
                          key={exp.id}
                          className="transition-colors hover:bg-blue-50/40 dark:hover:bg-slate-800/50"
                        >
                          <td className="px-5 py-3 font-mono text-xs font-semibold text-[#0B2247] dark:text-slate-200 tabular-nums whitespace-nowrap">
                            {formatExpenseSlashDate(exp.date)}
                          </td>
                          <td className="max-w-[240px] px-3 py-3">
                            <p
                              className="truncate text-[13px] font-semibold text-[#0B2247] dark:text-slate-100"
                              title={exp.description}
                            >
                              {exp.description}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-[13px] font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {exp.category}
                          </td>
                          <td className="px-3 py-3 text-right font-mono text-[13px] font-extrabold text-[#0B2247] dark:text-white tabular-nums whitespace-nowrap">
                            {formatConsumoCompactMoney(exp.amountMinor, exp.currency)}
                          </td>
                          <td className="px-5 py-2.5 text-right whitespace-nowrap">
                            <div className="relative inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                aria-label={`Ver detalle de ${exp.description}`}
                                onClick={() => setDetailExpense(exp)}
                                className="inline-flex h-7 w-8 items-center justify-center rounded-lg bg-[#EBF3FF] text-[#1D63DC] transition-colors hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Acciones de ${exp.description}`}
                                aria-expanded={menuOpen}
                                onClick={() =>
                                  setOpenRowMenuId((prev) => (prev === exp.id ? null : exp.id))
                                }
                                className="inline-flex h-7 w-8 items-center justify-center rounded-lg bg-[#EBF3FF] text-[#1D63DC] transition-colors hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer"
                              >
                                <MoreHorizontal className="h-3.5 w-3.5" />
                              </button>

                              {menuOpen && (
                                <div className="absolute top-8 right-0 z-30 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-left shadow-xl dark:border-slate-700 dark:bg-slate-900">
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(exp)}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5 text-[#1D63DC]" />
                                    Editar gasto
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === exp.id}
                                    onClick={() => void handleToggleStatus(exp)}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-blue-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                    {exp.status === 'Pagado'
                                      ? 'Marcar pendiente'
                                      : 'Marcar pagado'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyId === exp.id}
                                    onClick={() => void handleDelete(exp)}
                                    className="flex w-full items-center gap-2 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    Eliminar
                                  </button>
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List */}
              <div className="divide-y divide-slate-100 border-t border-slate-100 md:hidden dark:divide-slate-800 dark:border-slate-800">
                {pageItems.map((exp) => (
                  <div key={exp.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#0B2247] dark:text-white">
                        {exp.description}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {formatExpenseSlashDate(exp.date)} · {exp.category}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-[#0B2247] dark:text-white tabular-nums">
                        {formatConsumoCompactMoney(exp.amountMinor, exp.currency)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Ver detalle de ${exp.description}`}
                        onClick={() => setDetailExpense(exp)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#EBF3FF] text-[#1D63DC] dark:bg-blue-950/60 dark:text-blue-300 cursor-pointer"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Pagination Footer */}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400 sm:px-5">
            <span>
              Mostrando {filteredExpenses.length === 0 ? 0 : startIdx + 1}–
              {Math.min(filteredExpenses.length, startIdx + pageItems.length)} de{' '}
              {filteredExpenses.length} registros
            </span>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label="Página anterior"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-lg bg-[#1D63DC] px-2 text-xs font-bold text-white">
                {safePage}
              </span>
              <button
                type="button"
                aria-label="Página siguiente"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* Bottom-Right Dynamic Control / Insight Card */}
        <section
          aria-label="Control de Gastos"
          className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border p-5 shadow-xs ${
            kpis.insightState === 'over_budget'
              ? 'border-rose-200 bg-gradient-to-br from-[#FFF1F2] via-[#FFE4E6] to-[#FECDD3]/60 dark:border-rose-800/60 dark:from-rose-950/60 dark:to-slate-900'
              : 'border-[#BBEBD1] bg-gradient-to-br from-[#F1FCF6] via-[#E6FAEE] to-[#D6F4E3] dark:border-emerald-800/60 dark:from-emerald-950/65 dark:via-emerald-950/40 dark:to-slate-900'
          }`}
        >
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-500 shadow-2xs dark:bg-amber-900/50">
                {kpis.insightState === 'over_budget' ? (
                  <AlertTriangle className="h-6 w-6 text-rose-600" />
                ) : (
                  <Trophy className="h-6 w-6 text-amber-500" />
                )}
              </div>
              <div>
                <h2 className="text-[19px] font-extrabold tracking-tight text-[#0B2247] dark:text-white">
                  {kpis.insightHeadline}
                </h2>
                <p className="text-sm font-medium text-[#1E3A6D]/90 dark:text-slate-200">
                  {kpis.insightSubheadline}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white shadow-2xs ${
                  kpis.insightState === 'over_budget' ? 'bg-rose-600' : 'bg-[#03B55C]'
                }`}
              >
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold leading-snug text-[#0B2247] dark:text-slate-100">
                {kpis.insightDetail}
              </p>
            </div>
          </div>

          <div className="mt-4 flex items-end justify-between gap-2">
            <Link
              to="/presupuestos"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-4 text-xs font-bold text-[#1D63DC] shadow-xs transition-all hover:border-blue-300 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-300"
            >
              <span>Ver Detalles</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>

            <PiggyChecklistIllustration />
          </div>
        </section>
      </div>

      {/* Create / Edit Expense Modal */}
      <ExpenseFormModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        editingExpense={editingExpense}
        defaultCurrency={selectedCurrency}
        defaultPaymentMethod={defaultMethod}
        defaultRecurrence={defaultRecurrence}
      />

      {/* Expense Detail Inspection Modal */}
      <Dialog
        open={Boolean(detailExpense)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDetailExpense(null);
        }}
      >
        <DialogContent className="max-w-md overflow-hidden border-slate-200/90 p-0 dark:border-slate-700">
          {detailExpense && (
            <>
              <div className="bg-gradient-to-r from-[#0A2558] via-[#1346A8] to-[#1D63DC] px-6 py-4 text-white">
                <DialogTitle className="text-base font-extrabold text-white">
                  Detalle del Gasto
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-blue-100">
                  {formatExpenseSlashDate(detailExpense.date)} · {detailExpense.category}
                </DialogDescription>
              </div>
              <div className="space-y-4 p-6">
                <div className="flex items-start justify-between gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/80">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0B2247] dark:text-white">
                      {detailExpense.description}
                    </p>
                    {detailExpense.merchant && (
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Comercio: {detailExpense.merchant}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-lg font-extrabold text-[#0B2247] dark:text-white tabular-nums">
                    {formatConsumoCompactMoney(detailExpense.amountMinor, detailExpense.currency)}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-slate-200/80 p-3 dark:border-slate-700">
                    <dt className="text-slate-500 dark:text-slate-400">Método de pago</dt>
                    <dd className="mt-1 font-bold text-[#0B2247] dark:text-white">
                      {detailExpense.paymentMethod}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-200/80 p-3 dark:border-slate-700">
                    <dt className="text-slate-500 dark:text-slate-400">Estado / Frecuencia</dt>
                    <dd className="mt-1 font-bold text-[#0B2247] dark:text-white">
                      {detailExpense.status} · {detailExpense.recurrence}
                    </dd>
                  </div>
                  {detailExpense.cardId && cardLookup.get(detailExpense.cardId) && (
                    <div className="col-span-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-800 dark:bg-blue-950/40">
                      <dt className="text-blue-700 dark:text-blue-300">Tarjeta vinculada</dt>
                      <dd className="mt-0.5 font-bold text-[#0B2247] dark:text-white">
                        {cardLookup.get(detailExpense.cardId)!.name} (••••{' '}
                        {cardLookup.get(detailExpense.cardId)!.lastFour})
                      </dd>
                    </div>
                  )}
                  {detailExpense.notes && (
                    <div className="col-span-2 rounded-xl border border-slate-200/80 p-3 dark:border-slate-700">
                      <dt className="text-slate-500 dark:text-slate-400">Notas</dt>
                      <dd className="mt-1 font-medium text-slate-700 dark:text-slate-200">
                        {detailExpense.notes}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={busyId === detailExpense.id}
                    onClick={() => void handleDelete(detailExpense)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === detailExpense.id}
                      onClick={() => void handleToggleStatus(detailExpense)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                    >
                      {detailExpense.status === 'Pagado' ? 'Marcar Pendiente' : 'Marcar Pagado'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(detailExpense)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1D63DC] px-4 text-xs font-bold text-white hover:bg-[#1552BE] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
