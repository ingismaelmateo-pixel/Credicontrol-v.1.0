import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  CalendarDays,
  ChevronDown,
  DollarSign,
  Play,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Currency } from '../types/finance';
import { formatConsumoCompactMoney } from '../utils/consumosView';
import { getCurrentPeriod } from '../utils/finance';
import {
  buildAvailableReportPeriods,
  computeReportesDashboardSummary,
  formatReportPeriodLabel,
  type ReportPresetKey,
} from '../utils/reportesView';
import { ReportAvailableListCard } from '../components/reportes/ReportAvailableListCard';
import { ReportCategoryDonutCard } from '../components/reportes/ReportCategoryDonutCard';
import { ReportEvolutionChartCard } from '../components/reportes/ReportEvolutionChartCard';
import { ReportFinancialSummaryCard } from '../components/reportes/ReportFinancialSummaryCard';
import {
  ReportGeneratorModal,
  type DetailedReportType,
  type ReportModalLaunchConfig,
} from '../components/reportes/ReportGeneratorModal';

export function ReportsPage() {
  const {
    cards,
    transactions,
    ledgerPayments,
    incomes,
    reserves,
    localReserveMovements,
    budgets,
    statementRecords,
    loans,
    preferences,
  } = useApp();

  const currentPeriod = getCurrentPeriod();

  const hasDop =
    cards.some((c) => c.currency === 'DOP') ||
    transactions.some((t) => t.currency === 'DOP') ||
    incomes.some((i) => i.currency === 'DOP') ||
    loans.some((l) => l.currency === 'DOP');
  const hasUsd =
    cards.some((c) => c.currency === 'USD') ||
    transactions.some((t) => t.currency === 'USD') ||
    incomes.some((i) => i.currency === 'USD') ||
    loans.some((l) => l.currency === 'USD');
  const showCurrencyToggle = hasDop && hasUsd;

  const [selectedCurrency, setSelectedCurrency] = useState<Currency>(
    preferences.primaryCurrency || 'DOP',
  );
  const [selectedPeriod, setSelectedPeriod] = useState<string>(currentPeriod);

  const [modalLaunch, setModalLaunch] = useState<ReportModalLaunchConfig>({
    open: false,
    reportType: 'movimientos',
    currency: preferences.primaryCurrency || 'DOP',
    month: currentPeriod,
    category: 'ALL',
  });

  const availablePeriods = useMemo(
    () =>
      buildAvailableReportPeriods({
        transactions,
        payments: ledgerPayments,
        incomes,
        currentPeriod,
      }),
    [currentPeriod, incomes, ledgerPayments, transactions],
  );

  const flatReserveMovements = useMemo(
    () => Object.values(localReserveMovements).flat(),
    [localReserveMovements],
  );

  const summary = useMemo(
    () =>
      computeReportesDashboardSummary({
        cards,
        transactions,
        payments: ledgerPayments,
        incomes,
        reserves,
        reserveMovements: flatReserveMovements,
        budgets,
        statements: statementRecords,
        currency: selectedCurrency,
        period: selectedPeriod,
      }),
    [
      budgets,
      cards,
      flatReserveMovements,
      incomes,
      ledgerPayments,
      reserves,
      selectedCurrency,
      selectedPeriod,
      statementRecords,
      transactions,
    ],
  );

  const openReportModal = (reportType: DetailedReportType, category = 'ALL') => {
    setModalLaunch({
      open: true,
      reportType,
      currency: selectedCurrency,
      month: selectedPeriod,
      category,
    });
  };

  const handleSelectPreset = (preset: ReportPresetKey) => {
    if (preset === 'general') openReportModal('movimientos');
    else if (preset === 'categoria') openReportModal('categoria');
    else if (preset === 'ingresos_gastos') openReportModal('ingresos');
    else if (preset === 'endeudamiento') openReportModal('endeudamiento');
    else openReportModal('calendario');
  };

  const handleSelectDonutCategory = (category: string) => {
    openReportModal('categoria', category === 'Otros' ? 'ALL' : category);
  };

  return (
    <div className="space-y-4">
      {/* Header matching visual reference */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2B7BF6] to-[#1150C4] text-white shadow-md shadow-blue-600/20">
            <BarChart3 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#0F2749] sm:text-[26px]">
              Reportes
            </h1>
            <p className="text-xs font-medium text-[#475569] sm:text-sm">
              Analiza tus finanzas con reportes detallados
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {showCurrencyToggle && (
            <div
              role="group"
              aria-label="Moneda de reportes"
              className="inline-flex h-10 items-center rounded-xl border border-slate-200/90 bg-white p-1 shadow-2xs"
            >
              {(['DOP', 'USD'] as Currency[]).map((cur) => {
                const active = selectedCurrency === cur;
                return (
                  <button
                    key={cur}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedCurrency(cur)}
                    className={`h-8 rounded-lg px-2.5 text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1465F1] text-white shadow-2xs'
                        : 'text-[#475569] hover:text-[#0F2749]'
                    }`}
                  >
                    {cur}
                  </button>
                );
              })}
            </div>
          )}

          {/* Period Dropdown [📅 Dic. 2026 ▾] */}
          <div className="relative flex items-center">
            <CalendarDays className="pointer-events-none absolute left-3 h-4 w-4 text-[#0F2749]" />
            <select
              aria-label="Período del reporte"
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="h-10 appearance-none rounded-xl border border-slate-200/90 bg-white pr-8 pl-9 text-sm font-semibold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              {availablePeriods.map((period) => (
                <option key={period} value={period}>
                  {formatReportPeriodLabel(period)}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-slate-500" />
          </div>

          <button
            type="button"
            onClick={() => openReportModal('movimientos')}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#1A73F8] to-[#0E56D8] px-4 text-sm font-bold text-white shadow-md shadow-blue-600/25 transition-all hover:brightness-105 active:scale-[0.99] cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-white text-white" />
            Generar Reporte
          </button>
        </div>
      </div>

      {/* Row 1: 4 Gradient KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {/* Total Gastado */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0A2C6E] via-[#13449A] to-[#1A58BC] px-4 py-4 text-white shadow-md shadow-blue-950/15">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
            <Wallet className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-100/90">Total Gastado</p>
            <p className="mt-0.5 truncate font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {formatConsumoCompactMoney(summary.totalSpentMinor, selectedCurrency)}
            </p>
            {summary.spentDeltaPercent !== null ? (
              <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                {summary.spentDeltaPercent >= 0 ? (
                  <ArrowUp className="h-3 w-3 shrink-0" />
                ) : (
                  <ArrowDown className="h-3 w-3 shrink-0" />
                )}
                <span>
                  {summary.spentDeltaPercent >= 0 ? '+' : ''}
                  {summary.spentDeltaPercent}% vs. mes anterior
                </span>
              </p>
            ) : (
              <p className="mt-0.5 text-[11px] font-medium text-blue-100/80">
                {summary.spentCount} {summary.spentCount === 1 ? 'consumo' : 'consumos'}
              </p>
            )}
          </div>
        </div>

        {/* Total Ingresos */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0B773C] via-[#13964E] to-[#1CB65F] px-4 py-4 text-white shadow-md shadow-emerald-950/15">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[#128946] shadow-2xs">
            <DollarSign className="h-6 w-6 stroke-[2.5]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-emerald-50/90">Total Ingresos</p>
            <p className="mt-0.5 truncate font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {formatConsumoCompactMoney(summary.totalIncomeMinor, selectedCurrency)}
            </p>
            {summary.incomeDeltaPercent !== null ? (
              <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-100">
                {summary.incomeDeltaPercent >= 0 ? (
                  <ArrowUp className="h-3 w-3 shrink-0" />
                ) : (
                  <ArrowDown className="h-3 w-3 shrink-0" />
                )}
                <span>
                  {summary.incomeDeltaPercent >= 0 ? '+' : ''}
                  {summary.incomeDeltaPercent}% vs. mes anterior
                </span>
              </p>
            ) : (
              <p className="mt-0.5 text-[11px] font-medium text-emerald-50/85">
                {summary.incomeCount}{' '}
                {summary.incomeCount === 1 ? 'ingreso recibido' : 'ingresos recibidos'}
              </p>
            )}
          </div>
        </div>

        {/* Balance del Mes */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#5629BD] via-[#6D37D8] to-[#8743EE] px-4 py-4 text-white shadow-md shadow-purple-950/15">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
            <CalendarDays className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-purple-100/90">Balance del Mes</p>
            <p className="mt-0.5 truncate font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {summary.balanceMinor < 0 ? '-' : ''}
              {formatConsumoCompactMoney(Math.abs(summary.balanceMinor), selectedCurrency)}
            </p>
            {summary.balanceMinor < 0 && (
              <p className="mt-0.5 text-[11px] font-medium text-rose-200">
                Déficit en este período
              </p>
            )}
          </div>
        </div>

        {/* Ahorro */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0A7B96] via-[#1096B2] to-[#17B3C8] px-4 py-4 text-white shadow-md shadow-cyan-950/15">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
            <TrendingUp className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-cyan-50/90">Ahorro</p>
            <p className="mt-0.5 truncate font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {formatConsumoCompactMoney(summary.savingsMinor, selectedCurrency)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-cyan-50/90">
              {summary.savingsRatePercent}% de tus ingresos
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: Category Donut + Financial Evolution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.15fr]">
        <ReportCategoryDonutCard
          slices={summary.categorySlices}
          totalSpentMinor={summary.totalSpentMinor}
          currency={selectedCurrency}
          onSelectCategory={handleSelectDonutCategory}
        />

        <ReportEvolutionChartCard
          data={summary.evolutionSeries}
          currency={selectedCurrency}
          selectedPeriod={selectedPeriod}
          onSelectPeriod={setSelectedPeriod}
        />
      </div>

      {/* Row 3: Available Reports List + Financial Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.15fr]">
        <ReportAvailableListCard onSelectPreset={handleSelectPreset} />

        <ReportFinancialSummaryCard
          currency={selectedCurrency}
          totalIncomeMinor={summary.totalIncomeMinor}
          totalSpentMinor={summary.totalSpentMinor}
          balanceMinor={summary.balanceMinor}
          savingsRatePercent={summary.savingsRatePercent}
          healthStatus={summary.healthStatus}
          onOpenGeneralReport={() => openReportModal('movimientos')}
        />
      </div>

      {/* Detailed Report Generator & Exporter Modal */}
      <ReportGeneratorModal
        launch={modalLaunch}
        onOpenChange={(open) => setModalLaunch((prev) => ({ ...prev, open }))}
      />
    </div>
  );
}
