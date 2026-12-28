import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Coins,
  Download,
  PiggyBank,
  Plus,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import type { Currency } from '../types/finance';
import type { ReserveRecord } from '../types/planning';
import { formatConsumoCompactMoney } from '../utils/consumosView';
import { getCurrentPeriod, shiftPeriod } from '../utils/finance';
import { computeInternalFundsLedgerMinor } from '../utils/planning';
import {
  buildReservesCsv,
  computeReservasKpis,
  computeReservePlanSummary,
  filterReservesForView,
  type ReserveDisplayState,
  type ReserveTimeframeFilter,
} from '../utils/reservasView';
import { ReserveActionModal, type ReserveModalTab } from '../components/ReserveActionModal';
import { ReserveForm } from '../components/ReserveForm';
import { ReserveCalendarCard } from '../components/reservas/ReserveCalendarCard';
import { ReserveListCard } from '../components/reservas/ReserveListCard';
import { ReservePlanCard } from '../components/reservas/ReservePlanCard';

export function ReservesPage() {
  const {
    cards,
    incomes,
    transactions,
    ledgerPayments,
    reserves,
    budgets,
    preferences,
    deleteReserve,
  } = useApp();

  const currentPeriod = getCurrentPeriod();
  const hasDop = reserves.some((r) => r.currency === 'DOP');
  const hasUsd = reserves.some((r) => r.currency === 'USD');
  const showCurrencyToggle = hasDop && hasUsd;

  const [selectedCurrency, setSelectedCurrency] = useState<Currency>(
    preferences.primaryCurrency || 'DOP',
  );
  const [planTimeframe, setPlanTimeframe] = useState<ReserveTimeframeFilter>('all');
  const [listStateFilter, setListStateFilter] = useState<ReserveDisplayState>('all');
  const [listTimeframe, setListTimeframe] = useState<ReserveTimeframeFilter>('all');

  // Calendar defaults to nearest upcoming reserve month (so highlights are visible immediately!)
  const defaultCalendarPeriod = useMemo(() => {
    const dated = [...reserves]
      .filter((r) => r.currency === selectedCurrency && r.status !== 'Cerrada')
      .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
    return dated[0]?.targetDate.slice(0, 7) || shiftPeriod(currentPeriod, 1);
  }, [currentPeriod, reserves, selectedCurrency]);

  const [calendarPeriodOverride, setCalendarPeriodOverride] = useState<string | null>(null);
  const calendarPeriod = calendarPeriodOverride ?? defaultCalendarPeriod;

  // Modals & Dropdown
  const [formOpen, setFormOpen] = useState(false);
  const [editingReserve, setEditingReserve] = useState<ReserveRecord | null>(null);
  const [defaultFormCardId, setDefaultFormCardId] = useState<string | undefined>(undefined);
  const [actionOpen, setActionOpen] = useState(false);
  const [activeReserveId, setActiveReserveId] = useState<string | null>(null);
  const [actionTab, setActionTab] = useState<ReserveModalTab>('contribution');
  const [newMenuOpen, setNewMenuOpen] = useState(false);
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

  const cardMap = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const ledgerByCurrency = useMemo(
    () => ({
      DOP: computeInternalFundsLedgerMinor(
        'DOP',
        currentPeriod,
        incomes,
        transactions,
        ledgerPayments,
        reserves,
        budgets,
      ),
      USD: computeInternalFundsLedgerMinor(
        'USD',
        currentPeriod,
        incomes,
        transactions,
        ledgerPayments,
        reserves,
        budgets,
      ),
    }),
    [budgets, currentPeriod, incomes, ledgerPayments, reserves, transactions],
  );

  const availableByCurrency: Record<Currency, number> = useMemo(
    () => ({
      DOP: ledgerByCurrency.DOP.availableMinor,
      USD: ledgerByCurrency.USD.availableMinor,
    }),
    [ledgerByCurrency],
  );

  const kpis = useMemo(
    () =>
      computeReservasKpis({
        reserves,
        currency: selectedCurrency,
        availableMinor: availableByCurrency[selectedCurrency],
      }),
    [availableByCurrency, reserves, selectedCurrency],
  );

  const planSummary = useMemo(
    () =>
      computeReservePlanSummary({
        reserves,
        currency: selectedCurrency,
        timeframe: planTimeframe,
        currentPeriod,
      }),
    [currentPeriod, planTimeframe, reserves, selectedCurrency],
  );

  const filteredReserves = useMemo(
    () =>
      filterReservesForView({
        reserves,
        currency: showCurrencyToggle ? 'ALL' : selectedCurrency,
        stateFilter: listStateFilter,
        timeframe: listTimeframe,
        currentPeriod,
        search: '',
        cardMap,
      }),
    [cardMap, currentPeriod, listStateFilter, listTimeframe, reserves, selectedCurrency, showCurrencyToggle],
  );

  const activeReserve = useMemo(
    () => reserves.find((r) => r.id === activeReserveId) ?? null,
    [activeReserveId, reserves],
  );

  const openCreate = (cardId?: string) => {
    if (cards.length === 0) {
      toast.error('Registra al menos una tarjeta antes de crear una reserva.');
      return;
    }
    setEditingReserve(null);
    setDefaultFormCardId(cardId);
    setFormOpen(true);
    setNewMenuOpen(false);
  };

  const openEdit = (r: ReserveRecord) => {
    setEditingReserve(r);
    setDefaultFormCardId(r.cardId);
    setFormOpen(true);
  };

  const openAction = (r: ReserveRecord, tab: ReserveModalTab) => {
    setActiveReserveId(r.id);
    setActionTab(tab);
    setActionOpen(true);
  };

  const handleDelete = async (r: ReserveRecord) => {
    if (r.accumulatedAmountMinor > 0) {
      toast.error('Retira o utiliza el saldo acumulado antes de eliminar esta reserva.');
      return;
    }
    try {
      await deleteReserve(r);
      toast.success(`Reserva "${r.name}" eliminada.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar la reserva.');
    }
  };

  const handleExportCsv = () => {
    if (filteredReserves.length === 0) {
      toast.info('No hay reservas para exportar.');
      return;
    }
    const csv = buildReservesCsv(filteredReserves, cardMap);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reservas-${currentPeriod}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success('Listado de reservas exportado en CSV.');
  };

  return (
    <div className="space-y-4">
      {/* Header Row matching reference mockup */}
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-md shadow-blue-600/20">
            <PiggyBank className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-[#0F2749] sm:text-[28px]">
              Reserva de Pagos
            </h1>
            <p className="text-sm text-slate-600">
              Organiza tu dinero para pagar tus compromisos
            </p>
          </div>
        </div>

        {/* + Nueva Reserva ▾ split button */}
        <div ref={newMenuRef} className="relative inline-flex self-start sm:self-auto">
          <button
            type="button"
            onClick={() => openCreate()}
            className="inline-flex h-10 items-center gap-2 rounded-l-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] pl-4.5 pr-3.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-all hover:brightness-105 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Nueva Reserva</span>
          </button>
          <button
            type="button"
            aria-label="Más opciones de reserva"
            aria-expanded={newMenuOpen}
            onClick={() => setNewMenuOpen((o) => !o)}
            className="inline-flex h-10 items-center justify-center rounded-r-xl border-l border-white/25 bg-[#1D4ED8] px-2.5 text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-[#1E40AF] cursor-pointer"
          >
            <ChevronDown className="h-4 w-4" />
          </button>

          {newMenuOpen && (
            <div className="absolute right-0 top-11 z-30 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl">
              {cards.slice(0, 4).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openCreate(c.id)}
                  className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-semibold text-[#0F2749] hover:bg-blue-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0 text-[#1D63DC]" />
                  <span className="truncate">Reserva para {c.name}</span>
                </button>
              ))}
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
        {/* Card 1: Total Reservado */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#092356] via-[#0E3A85] to-[#1A5BC2] p-4 text-white shadow-sm">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Wallet className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-blue-100">Total Reservado</p>
            <p className="mt-0.5 truncate font-mono text-[22px] font-extrabold leading-tight tracking-tight tabular-nums">
              {formatConsumoCompactMoney(kpis.totalReservedMinor, selectedCurrency)}
            </p>
            <p className="mt-1 truncate text-[11.5px] font-semibold">
              <span className="text-emerald-300">{kpis.overallCoveragePercent}%</span>{' '}
              <span className="font-normal text-blue-100/90">de la meta ({selectedCurrency})</span>
            </p>
          </div>
        </div>

        {/* Card 2: Pagos Cubiertos */}
        <div className="flex flex-col justify-center rounded-2xl bg-gradient-to-br from-[#0D6E3B] via-[#118C4A] to-[#16A95A] p-4 text-white shadow-sm">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <CheckCircle2 className="h-6 w-6 text-white" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-emerald-100">Pagos Cubiertos</p>
              <p className="mt-0.5 truncate font-mono text-[22px] font-extrabold leading-tight tracking-tight tabular-nums">
                {kpis.coveredCount} de {kpis.totalCount}
              </p>
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-2.5">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/25">
              <div
                className="h-full rounded-full bg-white transition-all"
                style={{ width: `${Math.min(100, Math.max(0, kpis.overallCoveragePercent))}%` }}
              />
            </div>
            <span className="shrink-0 font-mono text-xs font-bold text-white tabular-nums">
              {kpis.overallCoveragePercent}%
            </span>
          </div>
        </div>

        {/* Card 3: Próximo Pago */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#4E1D96] via-[#6D28D9] to-[#7C3AED] p-4 text-white shadow-sm">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CalendarDays className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-purple-100">Próximo Pago</p>
            <p className="mt-0.5 truncate font-mono text-[22px] font-extrabold leading-tight tracking-tight tabular-nums">
              {kpis.nextPayment ? kpis.nextPayment.formattedDate : 'Sin programar'}
            </p>
            <p className="mt-1 truncate text-[11.5px] font-medium text-purple-100/95">
              {kpis.nextPayment ? kpis.nextPayment.label : 'Crea tu primera reserva'}
            </p>
          </div>
        </div>

        {/* Card 4: Disponible para Reservas */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0C718D] via-[#0891B2] to-[#06B6D4] p-4 text-white shadow-sm">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Coins className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-cyan-100">Disponible para Reservas</p>
            <p className="mt-0.5 truncate font-mono text-[22px] font-extrabold leading-tight tracking-tight tabular-nums">
              {formatConsumoCompactMoney(kpis.availableMinor, selectedCurrency)}
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: Mi Plan de Reservas + Calendario de Reservas */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
        <ReservePlanCard
          summary={planSummary}
          timeframe={planTimeframe}
          onTimeframeChange={setPlanTimeframe}
          showCurrencyToggle={showCurrencyToggle}
          onCurrencyChange={(cur) => {
            setSelectedCurrency(cur);
            setCalendarPeriodOverride(null);
          }}
        />

        <ReserveCalendarCard
          period={calendarPeriod}
          onShiftMonth={(delta) => setCalendarPeriodOverride(shiftPeriod(calendarPeriod, delta))}
          reserves={reserves}
          currency={selectedCurrency}
          onSelectReserve={(r) => openAction(r, 'contribution')}
        />
      </div>

      {/* Row 3: Lista de Reservas */}
      <ReserveListCard
        reserves={filteredReserves}
        cardMap={cardMap}
        stateFilter={listStateFilter}
        onStateFilterChange={setListStateFilter}
        timeframeFilter={listTimeframe}
        onTimeframeFilterChange={setListTimeframe}
        onExportCsv={handleExportCsv}
        onViewHistory={(r) => openAction(r, 'history')}
        onContribute={(r) => openAction(r, 'contribution')}
        onWithdraw={(r) => openAction(r, 'withdrawal')}
        onPayCard={(r) => openAction(r, 'utilization')}
        onEdit={openEdit}
        onDelete={(r) => void handleDelete(r)}
      />

      {/* Restyled Interactive Nueva Reserva Form Modal */}
      <ReserveForm
        open={formOpen}
        onOpenChange={setFormOpen}
        editingReserve={editingReserve}
        availableByCurrency={availableByCurrency}
        defaultCardId={defaultFormCardId}
      />

      {/* Reserve Actions Modal (Aportar, Retirar, Pagar tarjeta, Historial) */}
      <ReserveActionModal
        open={actionOpen}
        onOpenChange={setActionOpen}
        reserve={activeReserve}
        initialTab={actionTab}
        availableFundsMinor={
          activeReserve ? ledgerByCurrency[activeReserve.currency].availableMinor : 0
        }
      />
    </div>
  );
}
