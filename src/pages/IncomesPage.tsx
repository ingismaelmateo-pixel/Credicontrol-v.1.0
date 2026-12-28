import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Lock,
  Pencil,
  Plus,
  Target,
  Trash2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import type { Currency } from '../types/finance';
import type { IncomeCategory, IncomeRecord } from '../types/planning';
import { fromMinorUnits, parseMoneyInputToMinor } from '../utils/calculations';
import { formatConsumoCompactMoney } from '../utils/consumosView';
import { getCurrentPeriod } from '../utils/finance';
import {
  buildIncomeDistributionByCategory,
  buildIncomesCsv,
  buildMonthlyIncomeSeries,
  computeIngresosKpis,
  filterIncomesForView,
  formatIncomeSlashDate,
  type IncomeTimeframeFilter,
} from '../utils/ingresosView';
import { IncomeForm } from '../components/IncomeForm';
import { IncomeBagIcon, IncomeCategoryBadge } from '../components/ingresos/IncomeCategoryVisuals';
import { IncomeDistributionChart } from '../components/ingresos/IncomeDistributionChart';
import { IncomeEvolutionChart } from '../components/ingresos/IncomeEvolutionChart';
import { IncomeListCard } from '../components/ingresos/IncomeListCard';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';

const GOAL_STORAGE_PREFIX = 'credicontrol_income_goal_minor_';

function loadStoredGoalMinor(currency: Currency): number | null {
  try {
    const raw = localStorage.getItem(`${GOAL_STORAGE_PREFIX}${currency}`);
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? Math.round(num) : null;
  } catch {
    return null;
  }
}

export function IncomesPage() {
  const { incomes, preferences, saveIncome, deleteIncome } = useApp();

  const currentPeriod = getCurrentPeriod();
  const hasDop = incomes.some((i) => i.currency === 'DOP');
  const hasUsd = incomes.some((i) => i.currency === 'USD');
  const showCurrencyToggle = hasDop && hasUsd;

  const [selectedCurrency, setSelectedCurrency] = useState<Currency>(
    preferences.primaryCurrency || 'DOP',
  );
  const [chartMonths, setChartMonths] = useState<3 | 6 | 12>(6);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | IncomeCategory>('ALL');
  const [timeframeFilter, setTimeframeFilter] = useState<IncomeTimeframeFilter>('this_month');

  // Custom monthly income goal persisted locally per currency
  const [goalsByCurrency, setGoalsByCurrency] = useState<Record<Currency, number | null>>(() => ({
    DOP: loadStoredGoalMinor('DOP'),
    USD: loadStoredGoalMinor('USD'),
  }));
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalInputRaw, setGoalInputRaw] = useState('');

  // Form / Detail / Action Menu states
  const [modalOpen, setModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<IncomeRecord | null>(null);
  const [defaultCategory, setDefaultCategory] = useState<IncomeCategory>('Salario');
  const [detailIncome, setDetailIncome] = useState<IncomeRecord | null>(null);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const newMenuRef = useRef<HTMLDivElement>(null);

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

  const kpis = useMemo(
    () =>
      computeIngresosKpis({
        incomes,
        currency: selectedCurrency,
        period: currentPeriod,
        customGoalMinor: goalsByCurrency[selectedCurrency],
      }),
    [currentPeriod, goalsByCurrency, incomes, selectedCurrency],
  );

  const evolutionSeries = useMemo(
    () =>
      buildMonthlyIncomeSeries({
        incomes,
        currency: selectedCurrency,
        endPeriod: currentPeriod,
        monthCount: chartMonths,
      }),
    [chartMonths, currentPeriod, incomes, selectedCurrency],
  );

  const distributionSlices = useMemo(
    () =>
      buildIncomeDistributionByCategory({
        incomes,
        currency: selectedCurrency,
        periodFilter: timeframeFilter,
        currentPeriod,
      }),
    [currentPeriod, incomes, selectedCurrency, timeframeFilter],
  );

  const tableIncomes = useMemo(
    () =>
      filterIncomesForView({
        incomes,
        currency: showCurrencyToggle ? 'ALL' : selectedCurrency,
        category: categoryFilter,
        timeframe: timeframeFilter,
        currentPeriod,
        search: '',
      }),
    [categoryFilter, currentPeriod, incomes, selectedCurrency, showCurrencyToggle, timeframeFilter],
  );

  const openCreate = (cat: IncomeCategory = 'Salario') => {
    setDefaultCategory(cat);
    setEditingIncome(null);
    setModalOpen(true);
    setNewMenuOpen(false);
  };

  const openEdit = (inc: IncomeRecord) => {
    setEditingIncome(inc);
    setDefaultCategory(inc.category);
    setDetailIncome(null);
    setModalOpen(true);
  };

  const openGoalEditor = () => {
    const current = goalsByCurrency[selectedCurrency];
    setGoalInputRaw(current ? fromMinorUnits(current).toFixed(2) : '');
    setGoalModalOpen(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = goalInputRaw.trim();
    if (!trimmed) {
      try {
        localStorage.removeItem(`${GOAL_STORAGE_PREFIX}${selectedCurrency}`);
      } catch {
        // Ignore storage errors
      }
      setGoalsByCurrency((prev) => ({ ...prev, [selectedCurrency]: null }));
      setGoalModalOpen(false);
      toast.success('Objetivo mensual restablecido al cálculo automático.');
      return;
    }

    const parsed = parseMoneyInputToMinor(trimmed);
    if (parsed === null || parsed <= 0) {
      toast.error('Ingresa un monto objetivo válido mayor a 0.');
      return;
    }

    try {
      localStorage.setItem(`${GOAL_STORAGE_PREFIX}${selectedCurrency}`, String(parsed));
    } catch {
      // Ignore storage errors
    }
    setGoalsByCurrency((prev) => ({ ...prev, [selectedCurrency]: parsed }));
    setGoalModalOpen(false);
    toast.success('Objetivo mensual actualizado.');
  };

  const handleExportCsv = () => {
    if (tableIncomes.length === 0) {
      toast.info('No hay registros para exportar.');
      return;
    }
    const csv = buildIncomesCsv(tableIncomes);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ingresos-${currentPeriod}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('Listado de ingresos exportado en CSV.');
  };

  const handleMarkReceived = async (inc: IncomeRecord) => {
    setBusyId(inc.id);
    try {
      await saveIncome(
        {
          name: inc.name,
          category: inc.category,
          amountMinor: inc.amountMinor,
          currency: inc.currency,
          date: inc.date,
          frequency: inc.frequency,
          description: inc.description,
          status: 'Recibido',
          reconciled: inc.reconciled,
          idempotencyKey: inc.idempotencyKey,
        },
        inc,
        'Ingreso confirmado como recibido',
      );
      setDetailIncome(null);
      toast.success(`"${inc.name}" marcado como recibido.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo actualizar el estado.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReconcile = async (inc: IncomeRecord) => {
    setBusyId(inc.id);
    try {
      await saveIncome(
        {
          name: inc.name,
          category: inc.category,
          amountMinor: inc.amountMinor,
          currency: inc.currency,
          date: inc.date,
          frequency: inc.frequency,
          description: inc.description,
          status: 'Recibido',
          reconciled: true,
          idempotencyKey: inc.idempotencyKey,
        },
        inc,
        'Ingreso conciliado y bloqueado contra eliminación',
      );
      setDetailIncome(null);
      toast.success(`"${inc.name}" conciliado correctamente.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo conciliar el ingreso.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (inc: IncomeRecord) => {
    if (inc.reconciled) {
      toast.error('No se puede eliminar un ingreso conciliado.');
      return;
    }
    setBusyId(inc.id);
    try {
      await deleteIncome(inc);
      setDetailIncome(null);
      toast.success(`Ingreso "${inc.name}" eliminado.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar el ingreso.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Row matching reference mockup */}
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-md shadow-blue-600/20">
            <IncomeBagIcon className="h-7 w-7" />
          </span>
          <div>
            <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-[#0F2749] sm:text-[28px]">
              Ingresos
            </h1>
            <p className="text-sm text-slate-600">Registra y controla todos tus ingresos</p>
          </div>
        </div>

        {/* + Nuevo Ingreso ▾ split button */}
        <div ref={newMenuRef} className="relative inline-flex self-start sm:self-auto">
          <button
            type="button"
            onClick={() => openCreate('Salario')}
            className="inline-flex h-10 items-center gap-2 rounded-l-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] pl-4.5 pr-3.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-all hover:brightness-105 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Nuevo Ingreso</span>
          </button>
          <button
            type="button"
            aria-label="Más opciones para nuevo ingreso"
            aria-expanded={newMenuOpen}
            onClick={() => setNewMenuOpen((o) => !o)}
            className="inline-flex h-10 items-center justify-center rounded-r-xl border-l border-white/25 bg-[#1D4ED8] px-2.5 text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-[#1E40AF] cursor-pointer"
          >
            <ChevronDown className="h-4 w-4" />
          </button>

          {newMenuOpen && (
            <div className="absolute right-0 top-11 z-30 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl">
              <button
                type="button"
                onClick={() => openCreate('Salario')}
                className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-semibold text-[#0F2749] hover:bg-blue-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[#1D63DC]" />
                Registrar Salario
              </button>
              <button
                type="button"
                onClick={() => openCreate('Honorarios')}
                className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-semibold text-[#0F2749] hover:bg-emerald-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[#15803D]" />
                Registrar Honorarios
              </button>
              <button
                type="button"
                onClick={() => openCreate('Otros')}
                className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-semibold text-[#0F2749] hover:bg-purple-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[#6D28D9]" />
                Registrar Otro Ingreso
              </button>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                onClick={() => {
                  setNewMenuOpen(false);
                  handleExportCsv();
                }}
                className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-slate-500" />
                Exportar lista CSV
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 1: 4 Gradient KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Ingresos del Mes */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#092356] via-[#0E3A85] to-[#1A5BC2] p-4 text-white shadow-sm">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Wallet className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-blue-100">Ingresos del Mes</p>
            <p className="mt-0.5 truncate font-mono text-[22px] font-extrabold leading-tight tracking-tight tabular-nums">
              {formatConsumoCompactMoney(kpis.receivedThisMonthMinor, selectedCurrency)}
            </p>
            <p className="mt-1 truncate text-[11.5px] font-semibold">
              {kpis.momDeltaPercent === null ? (
                <span className="text-blue-100/90">Recibidos en {selectedCurrency}</span>
              ) : (
                <>
                  <span
                    className={
                      kpis.momDeltaPercent >= 0 ? 'text-emerald-300' : 'text-amber-300'
                    }
                  >
                    {kpis.momDeltaPercent >= 0 ? '↑ +' : '↓ '}
                    {kpis.momDeltaPercent}%
                  </span>{' '}
                  <span className="font-normal text-blue-100/90">vs. mes anterior</span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Card 2: Objetivo Mensual (click to customize!) */}
        <button
          type="button"
          onClick={openGoalEditor}
          title="Haz clic para definir tu objetivo mensual"
          className="flex flex-col justify-center rounded-2xl bg-gradient-to-br from-[#0D6E3B] via-[#118C4A] to-[#16A95A] p-4 text-left text-white shadow-sm transition-all hover:brightness-105 cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <CheckCircle2 className="h-6 w-6 text-white" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-emerald-100">Objetivo Mensual</p>
              <p className="mt-0.5 truncate font-mono text-[22px] font-extrabold leading-tight tracking-tight tabular-nums">
                {formatConsumoCompactMoney(kpis.goalMinor, selectedCurrency)}
              </p>
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-2.5">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/25">
              <div
                className="h-full rounded-full bg-white transition-all"
                style={{ width: `${Math.min(100, Math.max(0, kpis.goalPercent))}%` }}
              />
            </div>
            <span className="shrink-0 font-mono text-xs font-bold text-white tabular-nums">
              {kpis.goalPercent}%
            </span>
          </div>
        </button>

        {/* Card 3: Próximo Ingreso */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#4E1D96] via-[#6D28D9] to-[#7C3AED] p-4 text-white shadow-sm">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CalendarDays className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-purple-100">Próximo Ingreso</p>
            <p className="mt-0.5 truncate font-mono text-[22px] font-extrabold leading-tight tracking-tight tabular-nums">
              {kpis.nextIncome ? kpis.nextIncome.formattedDate : 'Sin programar'}
            </p>
            <p className="mt-1 truncate text-[11.5px] font-medium text-purple-100/95">
              {kpis.nextIncome ? kpis.nextIncome.label : 'Agrega un ingreso futuro'}
            </p>
          </div>
        </div>

        {/* Card 4: Ingresos Pendientes */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0C718D] via-[#0891B2] to-[#06B6D4] p-4 text-white shadow-sm">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <BarChart2 className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-cyan-100">Ingresos Pendientes</p>
            <p className="mt-0.5 truncate font-mono text-[22px] font-extrabold leading-tight tracking-tight tabular-nums">
              {formatConsumoCompactMoney(kpis.pendingTotalMinor, selectedCurrency)}
            </p>
            <p className="mt-1 truncate text-[11.5px] font-medium text-cyan-50/95">
              {kpis.pendingCount === 1
                ? '1 registro'
                : `${kpis.pendingCount} registros`}
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: Two Interactive Charts */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)]">
        <IncomeEvolutionChart
          data={evolutionSeries}
          currency={selectedCurrency}
          monthCount={chartMonths}
          onMonthCountChange={setChartMonths}
          showCurrencyToggle={showCurrencyToggle}
          onCurrencyChange={setSelectedCurrency}
        />

        <IncomeDistributionChart
          slices={distributionSlices}
          currency={selectedCurrency}
          selectedCategory={categoryFilter}
          onSelectCategory={setCategoryFilter}
        />
      </div>

      {/* Row 3: Lista de Ingresos */}
      <IncomeListCard
        incomes={tableIncomes}
        categoryFilter={categoryFilter}
        onCategoryFilterChange={setCategoryFilter}
        timeframeFilter={timeframeFilter}
        onTimeframeFilterChange={setTimeframeFilter}
        onExportCsv={handleExportCsv}
        onView={setDetailIncome}
        onEdit={openEdit}
        onMarkReceived={(inc) => void handleMarkReceived(inc)}
        onReconcile={(inc) => void handleReconcile(inc)}
        onDelete={(inc) => void handleDelete(inc)}
        busyId={busyId}
      />

      {/* Restyled Interactive Nuevo Ingreso Form Modal */}
      <IncomeForm
        open={modalOpen}
        onOpenChange={setModalOpen}
        editingIncome={editingIncome}
        defaultCurrency={selectedCurrency}
        defaultCategory={defaultCategory}
      />

      {/* Income Detail Quick Modal (👁) */}
      <Dialog
        open={Boolean(detailIncome)}
        onOpenChange={(open) => {
          if (!open) setDetailIncome(null);
        }}
      >
        <DialogContent className="max-w-md border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15 [&>button]:hover:text-white">
          <div className="bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 text-white">
            <div className="flex items-center gap-3 pr-8">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
                <TrendingUp className="h-5 w-5" />
              </span>
              <div>
                <DialogTitle className="text-base font-bold text-white">
                  Detalle del ingreso
                </DialogTitle>
                <DialogDescription className="text-xs text-blue-100/90">
                  Consulta la información completa o realiza acciones rápidas.
                </DialogDescription>
              </div>
            </div>
          </div>

          {detailIncome && (
            <div className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <IncomeCategoryBadge category={detailIncome.category} compact />
                  <p className="text-base font-bold text-[#0F2749]">{detailIncome.name}</p>
                  {detailIncome.description && (
                    <p className="text-xs text-slate-600">{detailIncome.description}</p>
                  )}
                </div>
                <p className="shrink-0 font-mono text-lg font-extrabold text-[#0F2749] tabular-nums">
                  {formatConsumoCompactMoney(detailIncome.amountMinor, detailIncome.currency)}
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs">
                <div>
                  <dt className="text-slate-500">Fecha</dt>
                  <dd className="mt-0.5 font-mono font-bold text-[#0F2749]">
                    {formatIncomeSlashDate(detailIncome.date)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Frecuencia</dt>
                  <dd className="mt-0.5 font-bold text-[#0F2749]">{detailIncome.frequency}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Moneda</dt>
                  <dd className="mt-0.5 font-bold text-[#0F2749]">{detailIncome.currency}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Estado</dt>
                  <dd className="mt-0.5">
                    {detailIncome.status === 'Recibido' ? (
                      <span className="inline-flex items-center gap-1 font-bold text-[#15803D]">
                        {detailIncome.reconciled ? <Lock className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                        {detailIncome.reconciled ? 'Conciliado' : 'Recibido'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-bold text-amber-700">
                        <Clock className="h-3 w-3" />
                        Pendiente
                      </span>
                    )}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {detailIncome.status === 'Pendiente' && (
                  <button
                    type="button"
                    disabled={busyId === detailIncome.id}
                    onClick={() => void handleMarkReceived(detailIncome)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 text-xs font-bold text-white hover:bg-[#15803D] cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Marcar recibido
                  </button>
                )}
                {!detailIncome.reconciled && (
                  <button
                    type="button"
                    disabled={busyId === detailIncome.id}
                    onClick={() => void handleDelete(detailIncome)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEdit(detailIncome)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-4 text-xs font-bold text-white shadow-2xs hover:brightness-105 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Editar
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Objetivo Mensual Editor Dialog */}
      <Dialog open={goalModalOpen} onOpenChange={setGoalModalOpen}>
        <DialogContent className="max-w-sm border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15 [&>button]:hover:text-white">
          <div className="bg-gradient-to-r from-[#0D6E3B] via-[#118C4A] to-[#16A95A] px-5 py-4 text-white">
            <div className="flex items-center gap-3 pr-8">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20">
                <Target className="h-5 w-5" />
              </span>
              <div>
                <DialogTitle className="text-base font-bold text-white">
                  Objetivo Mensual ({selectedCurrency})
                </DialogTitle>
                <DialogDescription className="text-xs text-emerald-50/90">
                  Define tu meta mensual de ingresos para medir tu avance.
                </DialogDescription>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveGoal} className="space-y-4 p-5">
            <div className="space-y-1.5">
              <label htmlFor="goal-amount" className="block text-xs font-semibold text-[#0F2749]">
                Monto meta mensual ({selectedCurrency === 'DOP' ? 'RD$' : 'US$'})
              </label>
              <input
                id="goal-amount"
                type="text"
                inputMode="decimal"
                placeholder="Vacío = automático (recibidos + pendientes)"
                value={goalInputRaw}
                onChange={(e) => setGoalInputRaw(e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm font-bold text-[#0F2749] placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                className="h-9.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-[#0F2749] hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="h-9.5 rounded-xl bg-[#16A34A] px-4 text-xs font-bold text-white hover:bg-[#15803D] cursor-pointer"
              >
                Guardar meta
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
