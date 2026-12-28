import { useMemo, useState } from 'react';
import {
  Calendar,
  CreditCard as CreditCardIcon,
  PieChart as PieChartIcon,
  Plus,
  ShoppingCart,
  Utensils,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { CURRENCIES, type Currency } from '../types/finance';
import type { UnifiedLedgerEntry } from '../types/transaction';
import { buildUnifiedLedgerEntries, computeCardLedgerBalanceMinor } from '../utils/ledger';
import { formatPeriodLabel, getCurrentPeriod, shiftPeriod } from '../utils/finance';
import {
  buildCategoryDistribution,
  computeConsumosKpisMinor,
  filterConsumosHistory,
  formatConsumoCompactMoney,
  getShortCategoryLabel,
  paginateItems,
} from '../utils/consumosView';
import { QuickConsumoForm } from '../components/consumos/QuickConsumoForm';
import { CategoryDonutCard } from '../components/consumos/CategoryDonutCard';
import { ConsumosHistoryTable } from '../components/consumos/ConsumosHistoryTable';
import { TransactionForm } from '../components/TransactionForm';
import { PaymentForm } from '../components/PaymentForm';
import { LedgerDetailsModal } from '../components/LedgerDetailsModal';
import { getCategoryIconMeta } from '../components/consumos/CategoryVisuals';

export function ExpensesPage() {
  const { cards, transactions, ledgerPayments, saveTransaction, saveLedgerPayment } = useApp();

  const currentPeriod = useMemo(() => getCurrentPeriod(), []);
  const [selectedCurrency, setSelectedCurrency] = useState<Currency>('DOP');
  const [selectedPeriod, setSelectedPeriod] = useState<string>(currentPeriod);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [tab, setTab] = useState<'all' | 'installments' | 'pending'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCard, setFilterCard] = useState('ALL');
  const [filterCategory, setFilterCategory] = useState('ALL');
  const [filterType, setFilterType] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [includePayments, setIncludePayments] = useState(false);
  const [page, setPage] = useState(1);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<UnifiedLedgerEntry | null>(null);
  const [modalInitialMode, setModalInitialMode] = useState<'view' | 'correct' | 'reverse'>('view');

  const cardMap = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const cardCountsByCurrency = useMemo(
    () => ({
      DOP: cards.filter((c) => c.currency === 'DOP').length,
      USD: cards.filter((c) => c.currency === 'USD').length,
    }),
    [cards],
  );

  const periodOptions = useMemo(() => {
    const base = Array.from({ length: 12 }, (_, idx) => shiftPeriod(currentPeriod, -idx));
    const unique = new Set(base);
    for (const tx of transactions) {
      if (/^\d{4}-\d{2}/.test(tx.date)) unique.add(tx.date.slice(0, 7));
    }
    return Array.from(unique).sort((a, b) => b.localeCompare(a));
  }, [currentPeriod, transactions]);

  const cardBalancesMinor = useMemo(() => {
    const map = new Map<string, number>();
    for (const card of cards) {
      const summary = computeCardLedgerBalanceMinor(card, transactions, ledgerPayments);
      map.set(card.id, summary.postedBalanceMinor);
    }
    return map;
  }, [cards, transactions, ledgerPayments]);

  const kpis = useMemo(
    () =>
      computeConsumosKpisMinor({
        transactions,
        cards,
        currency: selectedCurrency,
        period: selectedPeriod,
      }),
    [cards, selectedCurrency, selectedPeriod, transactions],
  );

  const categoryDistribution = useMemo(
    () =>
      buildCategoryDistribution({
        transactions,
        currency: selectedCurrency,
        period: selectedPeriod,
        maxSlices: 6,
      }),
    [selectedCurrency, selectedPeriod, transactions],
  );

  const unifiedEntries = useMemo(
    () => buildUnifiedLedgerEntries(transactions, ledgerPayments),
    [transactions, ledgerPayments],
  );

  const filteredEntries = useMemo(
    () =>
      filterConsumosHistory(unifiedEntries, {
        tab,
        search: searchTerm,
        cardId: filterCard,
        category: filterCategory,
        type: filterType,
        status: filterStatus,
        currency: selectedCurrency,
        period: selectedPeriod,
        includePayments,
      }),
    [
      filterCard,
      filterCategory,
      filterStatus,
      filterType,
      includePayments,
      searchTerm,
      selectedCurrency,
      selectedPeriod,
      tab,
      unifiedEntries,
    ],
  );

  const pagination = useMemo(() => paginateItems(filteredEntries, page, 5), [filteredEntries, page]);

  const hasActiveFilters =
    tab !== 'all' ||
    searchTerm.trim() !== '' ||
    filterCard !== 'ALL' ||
    filterCategory !== 'ALL' ||
    filterType !== 'ALL' ||
    filterStatus !== 'ALL' ||
    includePayments;

  const resetFilters = () => {
    setTab('all');
    setSearchTerm('');
    setFilterCard('ALL');
    setFilterCategory('ALL');
    setFilterType('ALL');
    setFilterStatus('ALL');
    setIncludePayments(false);
    setPage(1);
  };

  const handleOpenNewTransaction = () => {
    if (cards.length === 0) {
      toast.error('Primero debes registrar al menos una tarjeta.');
      return;
    }
    setTxModalOpen(true);
  };

  const handleOpenNewPayment = () => {
    if (cards.length === 0) {
      toast.error('Primero debes registrar al menos una tarjeta.');
      return;
    }
    setPayModalOpen(true);
  };

  const handleInspectEntry = (
    entry: UnifiedLedgerEntry,
    mode: 'view' | 'correct' | 'reverse',
  ) => {
    setModalInitialMode(mode);
    setSelectedEntry(entry);
  };

  const liveSelectedEntry = useMemo(() => {
    if (!selectedEntry) return null;
    return unifiedEntries.find((e) => e.key === selectedEntry.key) ?? selectedEntry;
  }, [selectedEntry, unifiedEntries]);

  const TopCategoryIcon = kpis.topCategory
    ? getCategoryIconMeta(kpis.topCategory.category).Icon
    : Utensils;

  const momPositive = kpis.momDeltaPercent !== null && kpis.momDeltaPercent > 0;
  const momNegative = kpis.momDeltaPercent !== null && kpis.momDeltaPercent < 0;

  return (
    <div className="space-y-4">
      {/* Header Row matching reference mockup */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3.5">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-sm"
            aria-hidden="true"
          >
            <ShoppingCart className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F2749] sm:text-[28px]">
              Consumos
            </h1>
            <p className="text-sm text-slate-600">
              Registra y controla tus compras y gastos con tus tarjetas.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Currency Segmented Switch (DOP / USD strict isolation) */}
          <div
            role="tablist"
            aria-label="Seleccionar moneda"
            className="inline-flex rounded-xl bg-[#0F2749] p-1 text-xs font-semibold shadow-2xs"
          >
            {CURRENCIES.map((cur) => (
              <button
                key={cur}
                type="button"
                role="tab"
                aria-selected={selectedCurrency === cur}
                onClick={() => {
                  setSelectedCurrency(cur);
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  selectedCurrency === cur
                    ? 'bg-white text-[#0F2749] shadow-2xs'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                {cur} ({cardCountsByCurrency[cur]})
              </button>
            ))}
          </div>

          {/* Month Selector */}
          <div className="relative">
            <Calendar className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#0F2749]/75" />
            <select
              aria-label="Seleccionar mes"
              value={selectedPeriod}
              onChange={(e) => {
                setSelectedPeriod(e.target.value);
                setPage(1);
              }}
              className="h-9 appearance-none rounded-xl border border-slate-200/90 bg-white pr-7 pl-8 text-xs font-semibold text-[#0F2749] shadow-2xs focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              {periodOptions.map((period) => (
                <option key={period} value={period}>
                  {formatPeriodLabel(period)}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[10px] text-slate-400">
              ▾
            </span>
          </div>

          {/* Secondary Action: Registrar Pago modal */}
          <button
            type="button"
            onClick={handleOpenNewPayment}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-[#ECFDF5] px-4 text-xs sm:text-sm font-semibold text-[#065F46] shadow-2xs transition-colors hover:bg-emerald-100 cursor-pointer whitespace-nowrap"
          >
            <Wallet className="h-4 w-4" />
            <span>Registrar Pago</span>
          </button>

          {/* Primary Action matching mockup: + Registrar Consumo (Nuevo Movimiento modal) */}
          <button
            type="button"
            onClick={handleOpenNewTransaction}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-4.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Registrar Consumo</span>
          </button>
        </div>
      </div>

      {/* Row 1: 4 Gradient KPI Cards matching reference mockup */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Total del Mes (Navy/Blue) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0F4CA8] via-[#0B3984] to-[#08265E] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <ShoppingCart className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-100/90">Total del Mes</p>
            <p className="mt-0.5 whitespace-nowrap font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {formatConsumoCompactMoney(kpis.totalCurrentMinor, selectedCurrency)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-blue-100/90 tabular-nums">
              {kpis.momDeltaPercent === null ? (
                <span>{kpis.chargeCount} movimiento(s)</span>
              ) : (
                <>
                  <span
                    className={`font-bold ${
                      momPositive ? 'text-emerald-300' : momNegative ? 'text-amber-300' : 'text-white'
                    }`}
                  >
                    {momPositive ? '↑' : momNegative ? '↓' : ''}{' '}
                    {Math.abs(kpis.momDeltaPercent).toFixed(0)}%
                  </span>{' '}
                  vs mes anterior
                </>
              )}
            </p>
          </div>
        </div>

        {/* Card 2: Categoría Principal (Emerald Green) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#16A34A] via-[#107A3A] to-[#0A4E28] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <TopCategoryIcon className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-emerald-100/90">Categoría Principal</p>
            <p className="mt-0.5 truncate text-xl font-extrabold tracking-tight">
              {kpis.topCategory ? getShortCategoryLabel(kpis.topCategory.category) : 'Sin datos'}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-emerald-100/90 tabular-nums">
              {kpis.topCategory ? `${kpis.topCategory.sharePercent.toFixed(0)}% del total` : '—'}
            </p>
          </div>
        </div>

        {/* Card 3: Tarjeta Principal (Purple) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#8B5CF6] via-[#6D28D9] to-[#4C1D95] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CreditCardIcon className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-purple-100/90">
              {kpis.topCard ? `Tarjeta: ${kpis.topCard.cardName}` : 'Tarjeta Principal'}
            </p>
            <p className="mt-0.5 whitespace-nowrap font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {formatConsumoCompactMoney(kpis.topCard?.amountMinor ?? 0, selectedCurrency)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-purple-100/90 tabular-nums">
              {kpis.topCard ? `${kpis.topCard.sharePercent.toFixed(0)}% del total` : 'Sin consumos'}
            </p>
          </div>
        </div>

        {/* Card 4: Promedio Diario (Teal/Cyan) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0EA5C6] via-[#0E7490] to-[#0C4A6E] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <PieChartIcon className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-cyan-100/90">Promedio Diario</p>
            <p className="mt-0.5 whitespace-nowrap font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {formatConsumoCompactMoney(kpis.dailyAverageMinor, selectedCurrency)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-cyan-100/90 tabular-nums">
              Base: {kpis.daysInMonth} días del mes
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: Left Inline Registrar Consumo | Right Donut + Paginated History */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(360px,0.78fr)_minmax(0,1.38fr)] xl:items-stretch">
        <QuickConsumoForm
          cards={cards}
          activeCurrency={selectedCurrency}
          cardBalancesMinor={cardBalancesMinor}
          onSubmitTransaction={saveTransaction}
          onSelectCurrency={(cur) => {
            setSelectedCurrency(cur);
            setPage(1);
          }}
        />

        <div className="flex flex-col gap-4">
          <CategoryDonutCard
            items={categoryDistribution.items}
            totalMinor={categoryDistribution.totalMinor}
            currency={selectedCurrency}
            selectedCategory={filterCategory}
            onSelectCategory={(cat) => {
              setFilterCategory(cat);
              setPage(1);
            }}
          />

          <ConsumosHistoryTable
            pagination={pagination}
            cards={cards}
            cardMap={cardMap}
            filtersOpen={filtersOpen}
            onToggleFilters={() => setFiltersOpen((prev) => !prev)}
            tab={tab}
            onTabChange={(next) => {
              setTab(next);
              setPage(1);
            }}
            search={searchTerm}
            onSearchChange={(val) => {
              setSearchTerm(val);
              setPage(1);
            }}
            filterCard={filterCard}
            onFilterCardChange={(val) => {
              setFilterCard(val);
              setPage(1);
            }}
            filterCategory={filterCategory}
            onFilterCategoryChange={(val) => {
              setFilterCategory(val);
              setPage(1);
            }}
            filterType={filterType}
            onFilterTypeChange={(val) => {
              setFilterType(val);
              setPage(1);
            }}
            filterStatus={filterStatus}
            onFilterStatusChange={(val) => {
              setFilterStatus(val);
              setPage(1);
            }}
            includePayments={includePayments}
            onIncludePaymentsChange={(val) => {
              setIncludePayments(val);
              setPage(1);
            }}
            hasActiveFilters={hasActiveFilters}
            onResetFilters={resetFilters}
            onPageChange={setPage}
            onInspectEntry={handleInspectEntry}
            activeCurrency={selectedCurrency}
          />
        </div>
      </div>

      {/* Redesigned Nuevo Movimiento Modal */}
      <TransactionForm
        open={txModalOpen}
        onOpenChange={setTxModalOpen}
        cards={cards}
        cardBalancesMinor={cardBalancesMinor}
        onSubmitTransaction={saveTransaction}
      />

      {/* Redesigned Registrar Pago Modal */}
      <PaymentForm
        open={payModalOpen}
        onOpenChange={setPayModalOpen}
        cards={cards}
        cardBalancesMinor={cardBalancesMinor}
        onSubmitPayment={saveLedgerPayment}
      />

      {/* View / Edit (Audited Correction) / Reverse Modal */}
      <LedgerDetailsModal
        entry={liveSelectedEntry}
        card={liveSelectedEntry ? cardMap.get(liveSelectedEntry.cardId) : undefined}
        initialMode={modalInitialMode}
        onClose={() => setSelectedEntry(null)}
      />
    </div>
  );
}
