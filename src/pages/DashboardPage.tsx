import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BarChart2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Fuel,
  Handshake,
  Landmark,
  PieChart as PieChartIcon,
  PiggyBank,
  Plus,
  ShoppingCart,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { CURRENCIES, type Currency } from '../types/finance';
import {
  calculateCardMetrics,
  formatCurrency,
  formatPeriodLabel,
  getCurrentPeriod,
  getTodayIso,
  shiftPeriod,
  summarizeByCurrency,
} from '../utils/finance';
import { fromMinorUnits } from '../utils/calculations';
import { computeCardLedgerBalanceMinor } from '../utils/ledger';
import { computeDashboardAnalyticsMinor } from '../utils/analytics';
import {
  buildMonthlyConsumptionsVsPaymentsSeries,
  buildRecentActivityFeed,
  computeDashboardDeltasMinor,
  formatActivityRelativeDate,
  type RecentActivityItem,
} from '../utils/dashboardSummary';
import { CardBrandBadge } from '../components/dashboard/DashboardCardBrandMarks';
import { DashboardCardsShowcase } from '../components/dashboard/DashboardCardsShowcase';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/switch';

const DONUT_COLORS = ['#1668E3', '#F59E0B', '#16A34A', '#7C3AED', '#94A3B8', '#0891B2'];

function formatMoneyDisplay(minor: number, currency: Currency): string {
  const prefix = currency === 'DOP' ? 'RD$' : 'US$';
  const abs = Math.abs(minor) / 100;
  const hasCents = Math.abs(minor) % 100 !== 0;
  const formatted = new Intl.NumberFormat('es-DO', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(abs);
  return minor < 0 ? `-${prefix} ${formatted}` : `${prefix} ${formatted}`;
}

function formatDueDateSpanish(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  const months = [
    'Ene.',
    'Feb.',
    'Mar.',
    'Abr.',
    'May.',
    'Jun.',
    'Jul.',
    'Ago.',
    'Sep.',
    'Oct.',
    'Nov.',
    'Dic.',
  ];
  const monthLabel = months[Number(m) - 1] || m;
  return `${Number(d)} de ${monthLabel} ${y}`;
}

function formatPeriodOptionLabel(period: string): string {
  const raw = formatPeriodLabel(period);
  return raw.replace(/\s+de\s+/i, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

function ActivityCategoryIcon({ item }: { item: RecentActivityItem }) {
  if (item.kind === 'payment') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
        <CheckCircle2 className="h-4 w-4" />
      </span>
    );
  }
  if (item.kind === 'loan_payment') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700">
        <Handshake className="h-4 w-4" />
      </span>
    );
  }
  if (item.kind === 'income') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[#1D63DC]">
        <Landmark className="h-4 w-4" />
      </span>
    );
  }
  if (item.category === 'Combustible') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
        <Fuel className="h-4 w-4" />
      </span>
    );
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-[#1D63DC]">
      <ShoppingCart className="h-4 w-4" />
    </span>
  );
}

function DeltaLabel({
  delta,
  invertGood = false,
  fallback,
}: {
  delta: number | null;
  invertGood?: boolean;
  fallback: string;
}) {
  if (delta === null) {
    return <span className="text-xs font-medium text-white/85">{fallback}</span>;
  }
  const absFormatted = `${Math.abs(delta).toFixed(Math.abs(delta) % 1 === 0 ? 0 : 1)}%`;
  const isUp = delta >= 0;
  const isGood = invertGood ? !isUp : isUp;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-white/95 tabular-nums">
      <span className={isGood ? 'text-emerald-300 font-bold' : 'text-amber-300 font-bold'}>
        {isUp ? '↑' : '↓'} {absFormatted}
      </span>
      <span className="text-white/80">vs mes anterior</span>
    </span>
  );
}

export function DashboardPage() {
  const {
    user,
    cards,
    expenses,
    payments,
    transactions,
    ledgerPayments,
    statementRecords,
    budgets,
    incomes,
    reserves,
    loans,
    loanPayments,
    preferences,
    dataLoading,
  } = useApp();

  const [selectedCurrency, setSelectedCurrency] = useState<Currency>(preferences.primaryCurrency);
  const [selectedPeriod, setSelectedPeriod] = useState<string>(getCurrentPeriod());

  const currentPeriod = getCurrentPeriod();
  const todayIso = getTodayIso();

  const displayName =
    preferences.displayName || user?.displayName || user?.email?.split('@')[0] || 'Usuario';
  const firstName = displayName.trim().split(/\s+/)[0] || 'Usuario';

  const periodOptions = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < 12; i += 1) {
      set.add(shiftPeriod(currentPeriod, -i));
    }
    for (const tx of transactions) {
      if (tx.date?.length >= 7) set.add(tx.date.slice(0, 7));
    }
    for (const inc of incomes) {
      if (inc.date?.length >= 7) set.add(inc.date.slice(0, 7));
    }
    set.add(selectedPeriod);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [currentPeriod, incomes, selectedPeriod, transactions]);

  const summaries = useMemo(
    () => summarizeByCurrency(cards, expenses, payments, selectedPeriod),
    [cards, expenses, payments, selectedPeriod],
  );

  const analytics = useMemo(
    () =>
      computeDashboardAnalyticsMinor({
        cards,
        transactions,
        payments: ledgerPayments,
        incomes,
        reserves,
        budgets,
        statements: statementRecords,
        currency: selectedCurrency,
        period: selectedPeriod,
        selectedCardId: 'ALL',
        monthsWindow: 6,
      }),
    [
      budgets,
      cards,
      incomes,
      ledgerPayments,
      reserves,
      selectedCurrency,
      selectedPeriod,
      statementRecords,
      transactions,
    ],
  );

  const deltas = useMemo(
    () =>
      computeDashboardDeltasMinor({
        selectedPeriod,
        totalDebtMinor: analytics.totalDebtMinor,
        totalLimitMinor: analytics.totalLimitMinor,
        monthlyReceivedIncomesMinor: analytics.monthlyReceivedIncomesMinor,
        balanceEvolutionSeries: analytics.balanceEvolutionSeries,
        incomes,
        currency: selectedCurrency,
      }),
    [analytics, incomes, selectedCurrency, selectedPeriod],
  );

  const monthlyFlowSeries = useMemo(
    () =>
      buildMonthlyConsumptionsVsPaymentsSeries(
        analytics.monthlyConsumptionsSeries,
        analytics.monthlyPaymentsSeries,
      ).slice(-5),
    [analytics.monthlyConsumptionsSeries, analytics.monthlyPaymentsSeries],
  );

  const cardDetails = useMemo(
    () =>
      cards.map((card) => {
        const baseMetrics = calculateCardMetrics(card, expenses, payments);
        const ledger = computeCardLedgerBalanceMinor(card, transactions, ledgerPayments);
        return {
          card,
          ledger,
          metrics: {
            ...baseMetrics,
            usedBalance: fromMinorUnits(ledger.postedBalanceMinor),
            availableCredit: fromMinorUnits(ledger.availableCreditMinor),
            utilizationPercent: ledger.utilizationPercent,
          },
        };
      }),
    [cards, expenses, payments, transactions, ledgerPayments],
  );

  const currencyCardsShowcase = useMemo(
    () =>
      cardDetails
        .filter((d) => d.card.currency === selectedCurrency)
        .sort((a, b) => b.ledger.postedBalanceMinor - a.ledger.postedBalanceMinor)
        .map((d) => ({
          card: d.card,
          usedBalanceMinor: d.ledger.postedBalanceMinor,
          utilizationPercent: d.metrics.utilizationPercent,
        })),
    [cardDetails, selectedCurrency],
  );

  const upcomingDueCards = useMemo(() => {
    const active = cardDetails.filter((d) => d.card.status === 'Activa');
    const inCurrency = active.filter((d) => d.card.currency === selectedCurrency);
    const pool = inCurrency.length > 0 ? inCurrency : active;
    return pool.sort((a, b) => a.metrics.daysToDue - b.metrics.daysToDue).slice(0, 3);
  }, [cardDetails, selectedCurrency]);

  const upcomingDueLoans = useMemo(() => {
    return loans
      .filter((l) => l.currency === selectedCurrency && l.status !== 'Pagado' && l.remainingBalanceMinor > 0)
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
      .slice(0, 2);
  }, [loans, selectedCurrency]);

  const activeLoanDebtMinor = useMemo(
    () =>
      loans
        .filter((l) => l.currency === selectedCurrency && l.status !== 'Pagado')
        .reduce((sum, l) => sum + l.remainingBalanceMinor, 0),
    [loans, selectedCurrency],
  );

  const recentActivity = useMemo(
    () =>
      buildRecentActivityFeed({
        transactions,
        payments: ledgerPayments,
        incomes,
        cards,
        loans,
        loanPayments,
        currency: selectedCurrency,
        limit: 4,
      }),
    [cards, incomes, ledgerPayments, loanPayments, loans, selectedCurrency, transactions],
  );

  const categoryBreakdown = useMemo(() => {
    const top = analytics.categorySpendSeries.slice(0, 4);
    const rest = analytics.categorySpendSeries.slice(4);
    if (rest.length === 0) return top;
    const restMinor = rest.reduce((sum, item) => sum + item.totalMinor, 0);
    const restPct = rest.reduce((sum, item) => sum + item.percentage, 0);
    const restCount = rest.reduce((sum, item) => sum + item.count, 0);
    return [
      ...top,
      {
        category: 'Otros',
        total: fromMinorUnits(restMinor),
        totalMinor: restMinor,
        percentage: Math.round(restPct * 10) / 10,
        count: restCount,
      },
    ];
  }, [analytics.categorySpendSeries]);

  const monthlyNetBalanceMinor =
    analytics.monthlyReceivedIncomesMinor - analytics.monthlyExpensesMinor;

  const currencyPrefix = selectedCurrency === 'DOP' ? 'RD$' : 'US$';

  if (dataLoading) {
    return (
      <div className="space-y-5">
        <div className="h-12 w-72 animate-pulse rounded-xl bg-white/80" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-2xl bg-white/80" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="h-72 animate-pulse rounded-2xl bg-white/80 lg:col-span-5" />
          <div className="h-72 animate-pulse rounded-2xl bg-white/80 lg:col-span-4" />
          <div className="h-72 animate-pulse rounded-2xl bg-white/80 lg:col-span-3" />
        </div>
      </div>
    );
  }

  if (cards.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-[#1D63DC]">
              <TrendingUp className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#0F2749]">
                ¡Hola, {firstName}!
              </h1>
              <p className="text-sm text-slate-500">
                Aquí tienes un resumen de tu situación financiera.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl bg-gradient-to-br from-[#1E40AF] via-[#1D4ED8] to-[#0B2A6B] p-5 text-white shadow-sm">
            <p className="text-xs font-medium text-blue-100">Deuda en Préstamos</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
              {formatMoneyDisplay(activeLoanDebtMinor, selectedCurrency)}
            </p>
            <p className="mt-1 text-xs text-blue-100/80">
              {loans.length > 0 ? `${loans.length} préstamo(s)/deuda(s)` : 'Sin tarjetas registradas'}
            </p>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-[#199254] via-[#15803D] to-[#0B532C] p-5 text-white shadow-sm">
            <p className="text-xs font-medium text-emerald-100">Crédito Disponible</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
              {formatMoneyDisplay(0, selectedCurrency)}
            </p>
            <p className="mt-1 text-xs text-emerald-100/80">Registra tu límite de crédito</p>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-[#2563EB] via-[#1D5AE0] to-[#123996] p-5 text-white shadow-sm">
            <p className="text-xs font-medium text-blue-100">Ingresos del Mes</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
              {formatMoneyDisplay(analytics.monthlyReceivedIncomesMinor, selectedCurrency)}
            </p>
            <p className="mt-1 text-xs text-blue-100/80">Ingresos recibidos</p>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-[#8257E5] via-[#6D28D9] to-[#4C1D95] p-5 text-white shadow-sm">
            <p className="text-xs font-medium text-violet-100">Reservas de Pagos</p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
              {formatMoneyDisplay(analytics.reservedMinor, selectedCurrency)}
            </p>
            <p className="mt-1 text-xs text-violet-100/80">Para tus tarjetas</p>
          </div>
        </div>

        <Card className="mx-auto max-w-2xl rounded-2xl border border-slate-200/90 bg-white p-8 text-center shadow-xs sm:p-10">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-[#1D63DC]">
            <CreditCard className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold tracking-tight text-[#0F2749]">
            Tu cuenta privada está lista
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Aún no hay tarjetas registradas. Agrega tu primera tarjeta de crédito o administra tus préstamos y deudas en DOP o USD.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button asChild variant="primary">
              <Link to="/tarjetas">
                <Plus className="h-4 w-4" />
                Registrar primera tarjeta
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/prestamos">
                <Handshake className="h-4 w-4" />
                Ir a Préstamos y Deudas
              </Link>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Greeting & Controls Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100/80 text-[#1D63DC]">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#0F2749] sm:text-[26px]">
              ¡Hola, {firstName}!
            </h1>
            <p className="text-xs text-slate-500 sm:text-sm">
              Aquí tienes un resumen de tu situación financiera.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Currency Isolation Tabs (DOP / USD) */}
          <div
            role="tablist"
            aria-label="Seleccionar moneda"
            className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-2xs"
          >
            {CURRENCIES.map((cur) => (
              <button
                key={cur}
                type="button"
                role="tab"
                aria-selected={selectedCurrency === cur}
                onClick={() => setSelectedCurrency(cur)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  selectedCurrency === cur
                    ? 'bg-[#0F2749] text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cur} ({summaries[cur].cardCount})
              </button>
            ))}
          </div>

          {/* Month Selector Matching Reference Pill */}
          <div className="relative inline-flex items-center">
            <Calendar className="pointer-events-none absolute left-3 h-4 w-4 text-slate-600" />
            <select
              aria-label="Seleccionar mes analizado"
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="h-10 appearance-none rounded-xl border border-slate-200 bg-white pr-8 pl-9 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:border-slate-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer sm:text-sm"
            >
              {periodOptions.map((period) => (
                <option key={period} value={period}>
                  {formatPeriodOptionLabel(period)}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-slate-500" />
          </div>
        </div>
      </div>

      {/* Row 1: 4 Gradient KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link
          to="/tarjetas"
          className="group flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#1E40AF] via-[#1D4ED8] to-[#0B2A6B] p-4.5 text-white shadow-sm transition-transform hover:-translate-y-0.5"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CreditCard className="h-6 w-6 text-sky-200" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-100">Deuda Total</p>
            <p className="mt-0.5 truncate font-mono text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
              {formatMoneyDisplay(analytics.totalDebtMinor, selectedCurrency)}
            </p>
            <div className="mt-1">
              <DeltaLabel
                delta={deltas.debtPercentDelta}
                invertGood
                fallback={`${analytics.utilizationPercent.toFixed(1)}% utilizado`}
              />
            </div>
          </div>
        </Link>

        <Link
          to="/tarjetas"
          className="group flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#199254] via-[#15803D] to-[#0B532C] p-4.5 text-white shadow-sm transition-transform hover:-translate-y-0.5"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CheckCircle2 className="h-6 w-6 text-emerald-100" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-emerald-100">Crédito Disponible</p>
            <p className="mt-0.5 truncate font-mono text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
              {formatMoneyDisplay(analytics.totalAvailableMinor, selectedCurrency)}
            </p>
            <div className="mt-1">
              <DeltaLabel
                delta={deltas.availablePercentDelta}
                fallback={`Límite ${formatMoneyDisplay(analytics.totalLimitMinor, selectedCurrency)}`}
              />
            </div>
          </div>
        </Link>

        <Link
          to="/ingresos"
          className="group flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#2563EB] via-[#1D5AE0] to-[#123996] p-4.5 text-white shadow-sm transition-transform hover:-translate-y-0.5"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Wallet className="h-6 w-6 text-sky-100" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-100">Ingresos del Mes</p>
            <p className="mt-0.5 truncate font-mono text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
              {formatMoneyDisplay(analytics.monthlyReceivedIncomesMinor, selectedCurrency)}
            </p>
            <div className="mt-1">
              <DeltaLabel
                delta={deltas.incomePercentDelta}
                fallback={
                  analytics.monthlyPendingIncomesMinor > 0
                    ? `Pendiente: ${formatMoneyDisplay(analytics.monthlyPendingIncomesMinor, selectedCurrency)}`
                    : 'Ingresos confirmados'
                }
              />
            </div>
          </div>
        </Link>

        <Link
          to="/reservas"
          className="group flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#8257E5] via-[#6D28D9] to-[#4C1D95] p-4.5 text-white shadow-sm transition-transform hover:-translate-y-0.5"
        >
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <PiggyBank className="h-6 w-6 text-violet-100" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-violet-100">Reservas de Pagos</p>
            <p className="mt-0.5 truncate font-mono text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
              {formatMoneyDisplay(analytics.reservedMinor, selectedCurrency)}
            </p>
            <p className="mt-1 text-xs font-medium text-violet-100/85">
              Para tus tarjetas
            </p>
          </div>
        </Link>
      </div>

      {/* Row 2: Consumos Mensuales + Distribución de Gastos + Próximos Vencimientos */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 xl:grid-cols-[minmax(0,1.22fr)_minmax(0,1.05fr)_minmax(0,1.02fr)]">
        {/* Consumos Mensuales */}
        <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4.5 shadow-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-[#1D63DC]" />
              <h2 className="text-[15px] font-bold tracking-tight text-[#0F2749]">
                Consumos Mensuales
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#1668E3]" />
                Consumos
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
                Pagos
              </span>
            </div>
          </div>

          <div className="h-52 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyFlowSeries}
                margin={{ top: 8, right: 6, left: 0, bottom: 0 }}
                barGap={4}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  tickMargin={4}
                  tickFormatter={(value: number) =>
                    value >= 1000
                      ? `${currencyPrefix}\u00A0${(value / 1000).toFixed(0)}K`
                      : `${currencyPrefix}\u00A0${value}`
                  }
                />
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value ?? 0), selectedCurrency)}
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="consumos"
                  name="Consumos"
                  fill="#1668E3"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  dataKey="pagos"
                  name="Pagos"
                  fill="#16A34A"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Distribución de Gastos */}
        <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4.5 shadow-xs">
          <div className="mb-3 flex items-center gap-2">
            <PieChartIcon className="h-4 w-4 text-[#1D63DC]" />
            <h2 className="text-[15px] font-bold tracking-tight text-[#0F2749]">
              Distribución de Gastos
            </h2>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex h-52 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center">
              <p className="text-xs font-medium text-slate-600">
                Sin gastos en {formatPeriodOptionLabel(selectedPeriod)} ({selectedCurrency}).
              </p>
              <Link
                to="/consumos"
                className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#1D63DC] hover:underline"
              >
                Registrar consumo <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-12">
              <div className="relative h-52 w-full min-w-0 sm:col-span-6">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="total"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={76}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {categoryBreakdown.map((entry, idx) => (
                        <Cell
                          key={entry.category}
                          fill={DONUT_COLORS[idx % DONUT_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => formatCurrency(Number(value ?? 0), selectedCurrency)}
                      contentStyle={{
                        borderRadius: '10px',
                        borderColor: '#E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-xs font-bold text-[#0F2749] tabular-nums sm:text-sm">
                    {formatMoneyDisplay(analytics.monthlyExpensesMinor, selectedCurrency)}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">Total</span>
                </div>
              </div>

              <ul className="space-y-2.5 sm:col-span-6">
                {categoryBreakdown.map((entry, idx) => (
                  <li key={entry.category} className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-slate-700">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                      />
                      <span className="truncate font-medium">{entry.category}</span>
                    </span>
                    <span className="shrink-0 font-mono font-semibold text-slate-800 tabular-nums">
                      {entry.percentage.toFixed(1)}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Próximos Vencimientos */}
        <section className="flex flex-col justify-between rounded-2xl border border-rose-200/90 bg-gradient-to-b from-[#FFF1F2] to-[#FFE4E6]/65 p-4.5 shadow-xs">
          <div>
            <div className="mb-3 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#DC2626]" />
              <h2 className="text-[15px] font-bold tracking-tight text-[#B91C1C]">
                Próximos Vencimientos
              </h2>
            </div>

            {upcomingDueCards.length === 0 && upcomingDueLoans.length === 0 ? (
              <div className="rounded-xl border border-rose-200/70 bg-white/80 p-4 text-center text-xs text-slate-600">
                No tienes tarjetas ni préstamos activos con vencimientos pendientes.
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingDueCards.slice(0, upcomingDueLoans.length > 0 ? 1 : 2).map((item) => (
                  <Link
                    key={item.card.id}
                    to="/pagos"
                    className="flex items-center justify-between gap-2 rounded-xl border border-rose-100 bg-white px-3 py-2.5 shadow-2xs transition-colors hover:border-rose-300"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <CardBrandBadge brand={item.card.brand} variant="tile" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#0F2749]">
                          {item.card.name}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          Vence: {formatDueDateSpanish(item.metrics.nextDueDate)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 whitespace-nowrap rounded-lg bg-rose-50 px-2 py-1 font-mono text-xs font-bold text-[#B91C1C] tabular-nums">
                      {formatMoneyDisplay(item.ledger.postedBalanceMinor, item.card.currency)}
                    </span>
                  </Link>
                ))}
                {upcomingDueLoans.slice(0, 1).map((loan) => (
                  <Link
                    key={loan.id}
                    to="/prestamos"
                    className="flex items-center justify-between gap-2 rounded-xl border border-rose-100 bg-white px-3 py-2.5 shadow-2xs transition-colors hover:border-rose-300"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#1D63DC]">
                        <Handshake className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#0F2749]">
                          {loan.name}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          Cuota: {formatDueDateSpanish(loan.nextDueDate)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 whitespace-nowrap rounded-lg bg-rose-50 px-2 py-1 font-mono text-xs font-bold text-[#B91C1C] tabular-nums">
                      {formatMoneyDisplay(
                        Math.min(loan.installmentAmountMinor, loan.remainingBalanceMinor),
                        loan.currency,
                      )}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <Button
            asChild
            className="mt-3.5 w-full rounded-xl bg-[#DC2626] py-2.5 text-xs font-semibold text-white hover:bg-[#B91C1C]"
          >
            <Link to="/calendario">
              <Calendar className="h-4 w-4" />
              Ver Calendario Completo
            </Link>
          </Button>
        </section>
      </div>

      {/* Row 3: Mis Tarjetas + Actividad Reciente + Resumen Financiero */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 xl:grid-cols-[minmax(0,1.22fr)_minmax(0,1.05fr)_minmax(0,1.02fr)]">
        <div>
          <DashboardCardsShowcase cards={currencyCardsShowcase} currency={selectedCurrency} />
        </div>

        {/* Actividad Reciente */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4.5 shadow-xs">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#1D63DC]" />
              <h2 className="text-[15px] font-bold tracking-tight text-[#0F2749]">
                Actividad Reciente
              </h2>
            </div>
            <Link
              to="/consumos"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D63DC] hover:underline whitespace-nowrap"
            >
              Ver más <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentActivity.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
              <p className="text-xs text-slate-600">
                Aún no hay movimientos registrados en {selectedCurrency}.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentActivity.map((item) => (
                <li key={item.id}>
                  <Link
                    to={item.route}
                    className="flex items-center justify-between gap-3 py-2.5 transition-colors hover:bg-slate-50/80"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <ActivityCategoryIcon item={item} />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#0F2749]">
                          {item.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {formatActivityRelativeDate(item.date, todayIso)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-xs font-bold text-[#0F2749] tabular-nums">
                      {formatMoneyDisplay(item.amountMinor, item.currency)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Resumen Financiero */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4.5 shadow-xs">
          <div>
            <div className="mb-3.5 flex items-center gap-2">
              <BarChart2 className="h-4 w-4 text-[#1D63DC]" />
              <h2 className="text-[15px] font-bold tracking-tight text-[#0F2749]">
                Resumen Financiero
              </h2>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 whitespace-nowrap font-medium text-slate-700">
                  <ArrowUp className="h-4 w-4 text-emerald-600" />
                  Total Ingresos
                </span>
                <span className="whitespace-nowrap font-mono text-sm font-bold text-emerald-700 tabular-nums">
                  {formatMoneyDisplay(analytics.monthlyReceivedIncomesMinor, selectedCurrency)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 whitespace-nowrap font-medium text-slate-700">
                  <ArrowDown className="h-4 w-4 text-rose-600" />
                  Total Gastos
                </span>
                <span className="whitespace-nowrap font-mono text-sm font-bold text-[#0F2749] tabular-nums">
                  {formatMoneyDisplay(analytics.monthlyExpensesMinor, selectedCurrency)}
                </span>
              </div>

              <div
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                  monthlyNetBalanceMinor >= 0
                    ? 'border-emerald-200/80 bg-gradient-to-r from-emerald-50 to-teal-50/70'
                    : 'border-rose-200/80 bg-rose-50/80'
                }`}
              >
                <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs font-semibold text-[#0F2749]">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1D63DC] text-white">
                    <Wallet className="h-3.5 w-3.5" />
                  </span>
                  Saldo del Mes
                </span>
                <span
                  className={`whitespace-nowrap font-mono text-sm font-bold tabular-nums ${
                    monthlyNetBalanceMinor >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {formatMoneyDisplay(monthlyNetBalanceMinor, selectedCurrency)}
                </span>
              </div>
            </div>
          </div>

          <Button
            asChild
            className="mt-3.5 w-full rounded-xl bg-[#1D63DC] py-2.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
          >
            <Link to="/reportes">
              <BarChart2 className="h-4 w-4" />
              Ver Reportes
            </Link>
          </Button>
        </section>
      </div>
    </div>
  );
}
