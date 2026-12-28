import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  PieChart as PieChartIcon,
  Plus,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import type { Currency, MonthlyBudget } from '../types/finance';
import { formatConsumoCompactMoney } from '../utils/consumosView';
import {
  formatPeriodLabel,
  generateSafeId,
  getCurrentPeriod,
  shiftPeriod,
} from '../utils/finance';
import {
  buildBudgetsCsv,
  buildBudgetSummary,
  computeBudgetRowItems,
  computePresupuestosKpis,
  filterBudgetsForList,
  type BudgetRowItem,
  type BudgetSummaryTimeframe,
} from '../utils/presupuestosView';
import { BudgetCategoryDonutCard } from '../components/presupuestos/BudgetCategoryDonutCard';
import { BudgetDetailModal } from '../components/presupuestos/BudgetDetailModal';
import { BudgetFormModal } from '../components/presupuestos/BudgetFormModal';
import { BudgetListCard } from '../components/presupuestos/BudgetListCard';
import { BudgetProgressSummaryCard } from '../components/presupuestos/BudgetProgressSummaryCard';

export function BudgetsPage() {
  const { budgets, expenses, preferences, saveBudget, deleteBudget } = useApp();

  const currentPeriod = getCurrentPeriod();
  const hasDop = budgets.some((b) => b.currency === 'DOP');
  const hasUsd = budgets.some((b) => b.currency === 'USD');
  const showCurrencyToggle = hasDop && hasUsd;

  const [selectedCurrency, setSelectedCurrency] = useState<Currency>(
    preferences.primaryCurrency || 'DOP',
  );
  const [summaryTimeframe, setSummaryTimeframe] = useState<BudgetSummaryTimeframe>('this_month');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<MonthlyBudget | null>(null);
  const [detailItem, setDetailItem] = useState<BudgetRowItem | null>(null);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [copying, setCopying] = useState(false);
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

  const allRows = useMemo(
    () => computeBudgetRowItems(budgets, expenses),
    [budgets, expenses],
  );

  const kpis = useMemo(
    () =>
      computePresupuestosKpis({
        rows: allRows,
        currency: selectedCurrency,
        currentPeriod,
      }),
    [allRows, currentPeriod, selectedCurrency],
  );

  const summary = useMemo(
    () =>
      buildBudgetSummary({
        rows: allRows,
        currency: selectedCurrency,
        timeframe: summaryTimeframe,
        currentPeriod,
      }),
    [allRows, currentPeriod, selectedCurrency, summaryTimeframe],
  );

  const availableMonths = useMemo(
    () => Array.from(new Set(allRows.map((r) => r.budget.month))).sort((a, b) => b.localeCompare(a)),
    [allRows],
  );

  const availableCategories = useMemo(
    () => Array.from(new Set(allRows.map((r) => r.budget.category))).sort((a, b) => a.localeCompare(b)),
    [allRows],
  );

  const filteredRows = useMemo(
    () =>
      filterBudgetsForList({
        rows: allRows,
        monthFilter,
        categoryFilter,
      }),
    [allRows, categoryFilter, monthFilter],
  );

  const previousMonthBudgets = useMemo(() => {
    const prev = shiftPeriod(currentPeriod, -1);
    return budgets.filter((b) => b.month === prev && b.currency === selectedCurrency);
  }, [budgets, currentPeriod, selectedCurrency]);

  const openCreate = () => {
    setEditingBudget(null);
    setFormOpen(true);
    setNewMenuOpen(false);
  };

  const openEdit = (budget: MonthlyBudget) => {
    setEditingBudget(budget);
    setFormOpen(true);
  };

  const handleCopyPreviousMonth = async () => {
    setNewMenuOpen(false);
    if (previousMonthBudgets.length === 0) {
      toast.info('No hay presupuestos del mes anterior para copiar.');
      return;
    }
    setCopying(true);
    try {
      let copied = 0;
      for (const prev of previousMonthBudgets) {
        const exists = budgets.some(
          (b) =>
            b.month === currentPeriod &&
            b.currency === prev.currency &&
            b.category === prev.category,
        );
        if (exists) continue;
        await saveBudget(
          {
            id: generateSafeId('bud'),
            category: prev.category,
            month: currentPeriod,
            currency: prev.currency,
            limitAmount: prev.limitAmount,
          },
          false,
        );
        copied += 1;
      }
      if (copied === 0) {
        toast.info('Todas las categorías del mes anterior ya existen en el mes actual.');
      } else {
        toast.success(
          `Se copiaron ${copied} presupuestos desde ${formatPeriodLabel(shiftPeriod(currentPeriod, -1))}.`,
        );
      }
    } catch {
      toast.error('No se pudieron copiar los presupuestos del mes anterior.');
    } finally {
      setCopying(false);
    }
  };

  const handleDelete = async (budget: MonthlyBudget) => {
    try {
      await deleteBudget(budget.id);
      toast.success(`Presupuesto de ${budget.category} eliminado.`);
    } catch {
      toast.error('No se pudo eliminar el presupuesto.');
    }
  };

  const handleExportCsv = () => {
    setNewMenuOpen(false);
    if (filteredRows.length === 0) {
      toast.info('No hay presupuestos para exportar.');
      return;
    }
    const csv = buildBudgetsCsv(filteredRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `presupuestos_${currentPeriod}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('Archivo CSV de presupuestos exportado.');
  };

  const handleSelectDonutCategory = (category: string) => {
    setCategoryFilter((prev) => (prev === category ? 'all' : category));
    const match = allRows.find(
      (r) =>
        r.budget.category === category &&
        r.budget.currency === selectedCurrency &&
        (summaryTimeframe === 'all'
          ? true
          : summaryTimeframe === 'prev_month'
            ? r.budget.month === shiftPeriod(currentPeriod, -1)
            : r.budget.month === currentPeriod),
    );
    if (match) setDetailItem(match);
  };

  const deltaLabel =
    kpis.momDeltaPercent !== null
      ? `${kpis.momDeltaPercent >= 0 ? '↑ +' : '↓ '}${kpis.momDeltaPercent}% vs. mes anterior`
      : `${kpis.budgetCount} ${kpis.budgetCount === 1 ? 'categoría' : 'categorías'} (${selectedCurrency})`;

  const barPct = Math.min(100, Math.max(0, kpis.compliancePercent));

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#0D63F3] text-white shadow-md shadow-blue-500/25">
            <PieChartIcon className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-[#0F2749] sm:text-[26px]">
              Presupuestos
            </h1>
            <p className="text-xs font-medium text-[#0F2749]/75 sm:text-[13px]">
              Planifica y controla tus gastos por categoría
            </p>
          </div>
        </div>

        {/* + Nuevo Presupuesto Split Button */}
        <div ref={newMenuRef} className="relative self-start sm:self-auto">
          <div className="inline-flex overflow-hidden rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] shadow-md shadow-blue-600/20">
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-10 items-center gap-2 px-4 text-sm font-bold text-white transition-colors hover:bg-white/10 cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Nuevo Presupuesto</span>
            </button>
            <button
              type="button"
              aria-label="Más opciones de presupuesto"
              aria-expanded={newMenuOpen}
              onClick={() => setNewMenuOpen((prev) => !prev)}
              className="inline-flex h-10 w-9 items-center justify-center border-l border-white/20 text-white transition-colors hover:bg-white/10 cursor-pointer"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>

          {newMenuOpen && (
            <div className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl">
              <button
                type="button"
                onClick={openCreate}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs font-semibold text-[#0F2749] hover:bg-blue-50 cursor-pointer"
              >
                <Plus className="h-4 w-4 text-[#1D63DC]" />
                Crear presupuesto mensual
              </button>
              <button
                type="button"
                disabled={copying || previousMonthBudgets.length === 0}
                onClick={() => void handleCopyPreviousMonth()}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs font-semibold text-[#0F2749] hover:bg-blue-50 disabled:opacity-40 cursor-pointer"
              >
                <Copy className="h-4 w-4 text-[#1D63DC]" />
                {copying ? 'Copiando...' : 'Copiar mes anterior'}
              </button>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                disabled={filteredRows.length === 0}
                onClick={handleExportCsv}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <Download className="h-4 w-4 text-slate-500" />
                Exportar lista CSV
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4 Gradient KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Total Presupuestado */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0A2B66] via-[#0E3F8D] to-[#1957B8] p-4 text-white shadow-md shadow-blue-950/15">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
            <Wallet className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-100/90">Total Presupuestado</p>
            <p className="mt-0.5 truncate font-mono text-2xl font-extrabold leading-tight tracking-tight tabular-nums">
              {formatConsumoCompactMoney(kpis.totalBudgetedMinor, selectedCurrency)}
            </p>
            <p className="mt-0.5 truncate text-[11px] font-semibold text-emerald-300">
              {deltaLabel}
            </p>
          </div>
        </div>

        {/* Card 2: Gastado */}
        <div className="flex flex-col justify-between gap-2 rounded-2xl bg-gradient-to-br from-[#0C7A3E] via-[#109A4C] to-[#1BB35C] p-4 text-white shadow-md shadow-emerald-950/15">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#109A4C] shadow-xs">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-100">Gastado</p>
              <p className="mt-0.5 truncate font-mono text-2xl font-extrabold leading-tight tracking-tight tabular-nums">
                {formatConsumoCompactMoney(kpis.totalSpentMinor, selectedCurrency)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/30">
              <div
                className="h-full rounded-full bg-white transition-all duration-500"
                style={{ width: `${barPct}%` }}
              />
            </div>
            <span className="shrink-0 font-mono text-xs font-extrabold tabular-nums">
              {kpis.compliancePercent}%
            </span>
          </div>
        </div>

        {/* Card 3: Restante */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#5B2EC4] via-[#6D35D9] to-[#8744EE] p-4 text-white shadow-md shadow-purple-950/15">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
            <CalendarDays className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-purple-100/90">Restante</p>
            <p className="mt-0.5 truncate font-mono text-2xl font-extrabold leading-tight tracking-tight tabular-nums">
              {kpis.totalRemainingMinor < 0 ? '-' : ''}
              {formatConsumoCompactMoney(Math.abs(kpis.totalRemainingMinor), selectedCurrency)}
            </p>
            {kpis.exceededCount > 0 && (
              <p className="mt-0.5 truncate text-[11px] font-semibold text-amber-200">
                {kpis.exceededCount}{' '}
                {kpis.exceededCount === 1 ? 'categoría excedida' : 'categorías excedidas'}
              </p>
            )}
          </div>
        </div>

        {/* Card 4: Cumplimiento */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0C7C98] via-[#0D94B2] to-[#14B1C8] p-4 text-white shadow-md shadow-cyan-950/15">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
            <BarChart3 className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-cyan-100/90">Cumplimiento</p>
            <p className="mt-0.5 truncate font-mono text-2xl font-extrabold leading-tight tracking-tight tabular-nums">
              {kpis.compliancePercent}%
            </p>
          </div>
        </div>
      </div>

      {/* Middle 2-Column Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.08fr_1fr]">
        <BudgetCategoryDonutCard
          summary={summary}
          currency={selectedCurrency}
          showCurrencyToggle={showCurrencyToggle}
          onCurrencyChange={setSelectedCurrency}
          timeframe={summaryTimeframe}
          onTimeframeChange={setSummaryTimeframe}
          onSelectCategory={handleSelectDonutCategory}
        />

        <BudgetProgressSummaryCard
          summary={summary}
          currency={selectedCurrency}
          onCreateBudget={openCreate}
        />
      </div>

      {/* Bottom List Card */}
      <BudgetListCard
        rows={filteredRows}
        availableMonths={availableMonths}
        availableCategories={availableCategories}
        monthFilter={monthFilter}
        onMonthFilterChange={setMonthFilter}
        categoryFilter={categoryFilter}
        onCategoryFilterChange={setCategoryFilter}
        onExportCsv={handleExportCsv}
        onViewDetail={setDetailItem}
        onEdit={openEdit}
        onDelete={(b) => void handleDelete(b)}
      />

      {/* Modals */}
      <BudgetFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        editingBudget={editingBudget}
        defaultCurrency={selectedCurrency}
        defaultMonth={currentPeriod}
        onSwitchToEdit={(existing) => setEditingBudget(existing)}
      />

      <BudgetDetailModal
        item={detailItem}
        expenses={expenses}
        onClose={() => setDetailItem(null)}
        onEdit={openEdit}
        onDelete={(b) => void handleDelete(b)}
      />
    </div>
  );
}
