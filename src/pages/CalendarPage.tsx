import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar as CalendarIcon,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CreditCard as CreditCardIcon,
  Lightbulb,
  Scissors,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatConsumoCompactMoney } from '../utils/consumosView';
import { computeCardLedgerBalanceMinor } from '../utils/ledger';
import { getCurrentPeriod, getTodayIso, shiftPeriod } from '../utils/finance';
import {
  buildCalendarEventsForPeriod,
  buildMonthCalendarGrid,
  buildSelectablePeriods,
  buildUpcomingCalendarEvents,
  buildYearCalendarOverview,
  computeCalendarKpis,
  formatCountdownLabel,
  formatMonthTitle,
  formatSpanishShortMonthBadge,
  getContextualCalendarTip,
  type CalendarEventItem,
  type CalendarEventType,
} from '../utils/calendarioView';
import { CalendarMonthGrid } from '../components/calendario/CalendarMonthGrid';
import { CalendarYearGrid } from '../components/calendario/CalendarYearGrid';
import { CalendarEventModal } from '../components/calendario/CalendarEventModal';
import { PaymentForm } from '../components/PaymentForm';

const LEGEND_ITEMS: { type: CalendarEventType; label: string; dotClass: string }[] = [
  { type: 'cutoff', label: 'Fecha de corte', dotClass: 'bg-[#2563EB]' },
  { type: 'due', label: 'Fecha de pago', dotClass: 'bg-[#EF4444]' },
  { type: 'paid', label: 'Pago realizado', dotClass: 'bg-[#16A34A]' },
  { type: 'other', label: 'Otro evento', dotClass: 'bg-[#F59E0B]' },
];

function getEventBadgeStyle(type: CalendarEventType) {
  switch (type) {
    case 'cutoff':
      return 'bg-[#1D63DC] text-white';
    case 'due':
      return 'bg-[#F43F5E] text-white';
    case 'paid':
      return 'bg-[#16A34A] text-white';
    case 'other':
      return 'bg-[#F59E0B] text-white';
  }
}

function getCountdownPillStyle(ev: CalendarEventItem) {
  if (ev.isSettled && ev.type === 'due') {
    return 'bg-emerald-50 text-emerald-700';
  }
  if (ev.isOverdue || ev.type === 'due') {
    return 'bg-[#FDE4E4] text-[#E11D48]';
  }
  if (ev.type === 'cutoff') {
    return 'bg-[#DCE8FD] text-[#1D4ED8]';
  }
  if (ev.type === 'paid') {
    return 'bg-[#DCFCE7] text-[#15803D]';
  }
  return 'bg-[#FEF3C7] text-[#B45309]';
}

export function CalendarPage() {
  const { cards, transactions, ledgerPayments, incomes, loans, loanPayments, saveLedgerPayment } = useApp();

  const todayIso = useMemo(() => getTodayIso(), []);
  const currentPeriod = useMemo(() => getCurrentPeriod(), []);

  const [selectedPeriod, setSelectedPeriod] = useState(currentPeriod);
  const [viewMode, setViewMode] = useState<'month' | 'year'>('month');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [enabledTypes, setEnabledTypes] = useState<Set<CalendarEventType>>(
    () => new Set<CalendarEventType>(['cutoff', 'due', 'paid', 'other']),
  );

  // Event/Day detail modal state
  const [detailModal, setDetailModal] = useState<{
    open: boolean;
    title: string;
    subtitle?: string;
    events: CalendarEventItem[];
  }>({ open: false, title: '', events: [] });

  // Quick pay modal state
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payCardId, setPayCardId] = useState<string | undefined>(undefined);

  const selectedYear = Number(selectedPeriod.slice(0, 4));
  const selectablePeriods = useMemo(
    () => buildSelectablePeriods(currentPeriod, 12, 12),
    [currentPeriod],
  );

  const cardBalancesMinor = useMemo(() => {
    const map = new Map<string, number>();
    for (const card of cards) {
      map.set(
        card.id,
        computeCardLedgerBalanceMinor(card, transactions, ledgerPayments).postedBalanceMinor,
      );
    }
    return map;
  }, [cards, transactions, ledgerPayments]);

  const monthEvents = useMemo(
    () =>
      buildCalendarEventsForPeriod({
        period: selectedPeriod,
        cards,
        transactions,
        ledgerPayments,
        incomes,
        loans,
        loanPayments,
        todayIso,
      }),
    [cards, incomes, ledgerPayments, loanPayments, loans, selectedPeriod, todayIso, transactions],
  );

  // Visible events for the grid (filtered by interactive legend toggles)
  const visibleEventsByIso = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    const periodsInGrid = [
      shiftPeriod(selectedPeriod, -1),
      selectedPeriod,
      shiftPeriod(selectedPeriod, 1),
    ];

    for (const p of periodsInGrid) {
      const evs =
        p === selectedPeriod
          ? monthEvents
          : buildCalendarEventsForPeriod({
              period: p,
              cards,
              transactions,
              ledgerPayments,
              incomes,
              loans,
              loanPayments,
              todayIso,
            });

      for (const ev of evs) {
        if (!enabledTypes.has(ev.type)) continue;
        const list = map.get(ev.date) ?? [];
        list.push(ev);
        map.set(ev.date, list);
      }
    }
    return map;
  }, [
    cards,
    enabledTypes,
    incomes,
    ledgerPayments,
    loanPayments,
    loans,
    monthEvents,
    selectedPeriod,
    todayIso,
    transactions,
  ]);

  const monthGridCells = useMemo(() => buildMonthCalendarGrid(selectedPeriod), [selectedPeriod]);

  const yearOverview = useMemo(
    () =>
      buildYearCalendarOverview({
        year: selectedYear,
        cards,
        transactions,
        ledgerPayments,
        incomes,
        loans,
        loanPayments,
        todayIso,
      }),
    [cards, incomes, ledgerPayments, loanPayments, loans, selectedYear, todayIso, transactions],
  );

  const kpis = useMemo(
    () =>
      computeCalendarKpis({
        period: selectedPeriod,
        cards,
        monthEvents,
        ledgerPayments,
      }),
    [cards, ledgerPayments, monthEvents, selectedPeriod],
  );

  const upcomingEventsAll = useMemo(
    () =>
      buildUpcomingCalendarEvents({
        cards,
        transactions,
        ledgerPayments,
        incomes,
        loans,
        loanPayments,
        todayIso,
        limit: 12,
        basePeriod: selectedPeriod >= currentPeriod ? selectedPeriod : currentPeriod,
      }),
    [
      cards,
      currentPeriod,
      incomes,
      ledgerPayments,
      loanPayments,
      loans,
      selectedPeriod,
      todayIso,
      transactions,
    ],
  );

  const upcomingEventsPreview = upcomingEventsAll.slice(0, 5);

  const pendingDueThisMonthEvents = useMemo(
    () => monthEvents.filter((e) => e.type === 'due' && !e.isSettled),
    [monthEvents],
  );

  const tipMessage = useMemo(
    () =>
      getContextualCalendarTip({
        upcomingEvents: upcomingEventsAll,
        pendingDueThisMonthCount: kpis.pendingDueThisMonthCount,
      }),
    [kpis.pendingDueThisMonthCount, upcomingEventsAll],
  );

  const toggleLegendType = (type: CalendarEventType) => {
    setEnabledTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        if (next.size === 1) {
          // Clicking the sole active filter restores all filters for effortless UX
          return new Set<CalendarEventType>(['cutoff', 'due', 'paid', 'other']);
        }
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  };

  const handleGoToday = () => {
    setSelectedPeriod(currentPeriod);
    setSelectedDate(todayIso);
    setViewMode('month');
  };

  const handleSelectDay = (iso: string) => {
    setSelectedDate(iso);
    const evs = visibleEventsByIso.get(iso) ?? [];
    const [y, m, d] = iso.split('-').map(Number);
    const formatted = `${d} de ${formatMonthTitle(`${y}-${String(m).padStart(2, '0')}`)}`;
    setDetailModal({
      open: true,
      title: formatted,
      subtitle:
        evs.length > 0
          ? `${evs.length} evento(s) registrado(s) en esta fecha`
          : 'No hay eventos programados para este día',
      events: evs,
    });
  };

  const handleSelectEvent = (ev: CalendarEventItem) => {
    setSelectedDate(ev.date);
    setDetailModal({
      open: true,
      title: ev.title,
      subtitle: ev.subtitle,
      events: [ev],
    });
  };

  const handleOpenPendingDetails = () => {
    setDetailModal({
      open: true,
      title: `Pagos pendientes — ${formatMonthTitle(selectedPeriod)}`,
      subtitle:
        pendingDueThisMonthEvents.length > 0
          ? `Tienes ${pendingDueThisMonthEvents.length} vencimiento(s) con saldo pendiente.`
          : 'Todas tus tarjetas están al día en este período.',
      events:
        pendingDueThisMonthEvents.length > 0
          ? pendingDueThisMonthEvents
          : monthEvents.filter((e) => e.type === 'due'),
    });
  };

  const handleOpenAllUpcoming = () => {
    setDetailModal({
      open: true,
      title: 'Próximos Eventos',
      subtitle: 'Agenda cronológica de vencimientos, cortes y pagos en tránsito.',
      events: upcomingEventsAll,
    });
  };

  const handleQuickPayCard = (cardId: string) => {
    setPayCardId(cardId);
    setPayModalOpen(true);
  };

  const showDopPrimary = kpis.monthlyPaidDopMinor > 0 || kpis.monthlyPaidUsdMinor === 0;
  const paidDisplayMinor = showDopPrimary ? kpis.monthlyPaidDopMinor : kpis.monthlyPaidUsdMinor;
  const paidDisplayCurrency = showDopPrimary ? 'DOP' : 'USD';
  const hasSecondaryUsd = showDopPrimary && kpis.monthlyPaidUsdMinor > 0;

  return (
    <div className="space-y-4">
      {/* Header Row matching reference mockup */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3.5">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-sm"
            aria-hidden="true"
          >
            <CalendarDays className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F2749] sm:text-[28px]">
              Calendario Financiero
            </h1>
            <p className="text-sm text-slate-600">
              Consulta tus fechas de corte, vencimiento y pagos.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Month Selector Dropdown */}
          <div className="relative">
            <select
              aria-label="Seleccionar mes del calendario"
              value={selectedPeriod}
              onChange={(e) => {
                setSelectedPeriod(e.target.value);
                setViewMode('month');
              }}
              className="h-10 appearance-none rounded-xl border border-slate-200/90 bg-white pr-9 pl-4 text-sm font-bold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              {!selectablePeriods.includes(selectedPeriod) && (
                <option value={selectedPeriod}>{formatMonthTitle(selectedPeriod)}</option>
              )}
              {selectablePeriods.map((p) => (
                <option key={p} value={p}>
                  {formatMonthTitle(p)}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0F2749]" />
          </div>

          {/* Segmented Toggle: Mes / Año */}
          <div
            role="tablist"
            aria-label="Vista del calendario"
            className="inline-flex h-10 overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'month'}
              onClick={() => setViewMode('month')}
              className={`px-4 text-sm font-bold transition-colors cursor-pointer ${
                viewMode === 'month'
                  ? 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-white'
                  : 'bg-white text-[#0F2749] hover:bg-slate-50'
              }`}
            >
              Mes
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'year'}
              onClick={() => setViewMode('year')}
              className={`border-l border-slate-200/80 px-4 text-sm font-bold transition-colors cursor-pointer ${
                viewMode === 'year'
                  ? 'bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] text-white'
                  : 'bg-white text-[#0F2749] hover:bg-slate-50'
              }`}
            >
              Año
            </button>
          </div>
        </div>
      </div>

      {/* Row 1: 4 Gradient KPI Cards matching reference mockup */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Tarjetas Activas (Navy Blue) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0F4CA8] via-[#0B3984] to-[#08265E] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CreditCardIcon className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-100/90">Tarjetas Activas</p>
            <p className="mt-0.5 font-mono text-[28px] font-extrabold leading-tight tracking-tight tabular-nums">
              {kpis.activeCardsCount}
            </p>
          </div>
        </div>

        {/* Card 2: Próximos Vencimientos (Emerald Green) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#16A34A] via-[#107A3A] to-[#0A4E28] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CalendarCheck className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-emerald-100/90">Próximos Vencimientos</p>
            <p className="mt-0.5 font-mono text-[28px] font-extrabold leading-tight tracking-tight tabular-nums">
              {kpis.upcomingDueCount}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-emerald-100/90">Este mes</p>
          </div>
        </div>

        {/* Card 3: Próximos Cortes (Purple) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#8B5CF6] via-[#6D28D9] to-[#4C1D95] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Scissors className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-purple-100/90">Próximos Cortes</p>
            <p className="mt-0.5 font-mono text-[28px] font-extrabold leading-tight tracking-tight tabular-nums">
              {kpis.upcomingCutoffCount}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-purple-100/90">Este mes</p>
          </div>
        </div>

        {/* Card 4: Pagos del Mes (Teal/Cyan) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0EA5C6] via-[#0E7490] to-[#0C4A6E] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CheckCircle2 className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-cyan-100/90">Pagos del Mes</p>
            <p className="mt-0.5 whitespace-nowrap font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {formatConsumoCompactMoney(paidDisplayMinor, paidDisplayCurrency)}
            </p>
            {hasSecondaryUsd && (
              <p className="mt-0.5 font-mono text-[11px] font-semibold text-cyan-100/95 tabular-nums">
                + {formatConsumoCompactMoney(kpis.monthlyPaidUsdMinor, 'USD')}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Row 2: Main 2-Column Content */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.42fr)_minmax(340px,0.98fr)] xl:items-stretch">
        {/* Left: Month or Year Calendar */}
        <div className="min-w-0">
          {viewMode === 'month' ? (
            <CalendarMonthGrid
              period={selectedPeriod}
              todayIso={todayIso}
              selectedDate={selectedDate}
              cells={monthGridCells}
              eventsByIso={visibleEventsByIso}
              onPrevMonth={() => setSelectedPeriod(shiftPeriod(selectedPeriod, -1))}
              onNextMonth={() => setSelectedPeriod(shiftPeriod(selectedPeriod, 1))}
              onGoToday={handleGoToday}
              onSelectDay={handleSelectDay}
              onSelectEvent={handleSelectEvent}
            />
          ) : (
            <CalendarYearGrid
              year={selectedYear}
              selectedPeriod={selectedPeriod}
              todayIso={todayIso}
              months={yearOverview}
              onPrevYear={() => setSelectedPeriod(shiftPeriod(selectedPeriod, -12))}
              onNextYear={() => setSelectedPeriod(shiftPeriod(selectedPeriod, 12))}
              onGoToday={handleGoToday}
              onSelectMonth={(p) => {
                setSelectedPeriod(p);
                setViewMode('month');
              }}
            />
          )}
        </div>

        {/* Right Stack: Alert Banner + Upcoming Events + Legend/Tip */}
        <div className="flex flex-col gap-4">
          {/* Pagos Próximos Alert Card */}
          {kpis.pendingDueThisMonthCount > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F8CACA] bg-[#FCE7E7] px-4 py-3.5 shadow-2xs">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-[#E11D48]">
                  <AlertTriangle className="h-5 w-5 fill-[#E11D48] text-white" />
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-bold text-[#B91C1C]">Pagos próximos</p>
                  <p className="text-xs font-medium text-[#7F1D1D]">
                    Tienes {kpis.pendingDueThisMonthCount}{' '}
                    {kpis.pendingDueThisMonthCount === 1
                      ? 'pago pendiente este mes.'
                      : 'pagos pendientes este mes.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleOpenPendingDetails}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#E11D48] px-3.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-[#BE123C] cursor-pointer whitespace-nowrap"
              >
                <span>Ver detalles</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3.5 shadow-2xs">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600/15 text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-bold text-emerald-800">Pagos al día</p>
                  <p className="text-xs font-medium text-emerald-700">
                    No tienes vencimientos pendientes en este mes.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleOpenPendingDetails}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-emerald-700 cursor-pointer whitespace-nowrap"
              >
                <span>Ver detalles</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Próximos Eventos Card */}
          <section
            aria-label="Próximos Eventos"
            className="flex-1 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-5 w-5 text-[#1D63DC]" />
                <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
                  Próximos Eventos
                </h2>
              </div>
              <button
                type="button"
                onClick={handleOpenAllUpcoming}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63DC] transition-colors hover:text-[#0F2749] cursor-pointer whitespace-nowrap"
              >
                <span>Ver calendario</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {upcomingEventsPreview.length === 0 ? (
              <div className="rounded-xl bg-slate-50 px-4 py-8 text-center">
                <p className="text-sm font-semibold text-[#0F2749]">Sin eventos próximos</p>
                <p className="mt-1 text-xs text-slate-500">
                  Agrega tarjetas activas para visualizar sus cortes y vencimientos.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {upcomingEventsPreview.map((ev) => {
                  const badge = formatSpanishShortMonthBadge(ev.date);
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => handleSelectEvent(ev)}
                      className="flex w-full items-center gap-3 py-3 first:pt-1 last:pb-1 text-left transition-colors hover:bg-slate-50/80 rounded-xl px-1.5 -mx-1.5 cursor-pointer"
                    >
                      <span
                        className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl font-bold leading-none shadow-2xs ${getEventBadgeStyle(
                          ev.type,
                        )}`}
                      >
                        <span className="text-[17px] tabular-nums">{badge.dayNum}</span>
                        <span className="mt-0.5 text-[10px] tracking-wider uppercase opacity-95">
                          {badge.monthShort}
                        </span>
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-bold text-[#0F2749]">
                          {ev.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-600 tabular-nums">
                          {ev.subtitle}
                        </p>
                      </div>

                      <span
                        className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold whitespace-nowrap ${getCountdownPillStyle(
                          ev,
                        )}`}
                      >
                        {ev.isSettled && ev.type === 'due'
                          ? 'Al día'
                          : formatCountdownLabel(ev.daysFromToday)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Bottom 2-Column Row: Interactive Leyenda + Consejo */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[0.95fr_1.1fr]">
            {/* Leyenda */}
            <section
              aria-label="Leyenda del calendario"
              className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
            >
              <h3 className="mb-2.5 text-[15px] font-bold text-[#0F2749]">Leyenda</h3>
              <ul className="space-y-1.5">
                {LEGEND_ITEMS.map((item) => {
                  const active = enabledTypes.has(item.type);
                  return (
                    <li key={item.type}>
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleLegendType(item.type)}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1 text-left text-xs font-medium transition-all cursor-pointer ${
                          active
                            ? 'text-[#0F2749] hover:bg-slate-50'
                            : 'text-slate-400 opacity-50 hover:opacity-80'
                        }`}
                      >
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.dotClass}`} />
                        <span>{item.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            {/* Consejo */}
            <section
              aria-label="Consejo financiero"
              className="flex flex-col justify-center rounded-2xl border border-emerald-200/90 bg-[#DCFCE7] p-4 shadow-xs"
            >
              <div className="flex items-start gap-2.5">
                <Lightbulb className="mt-0.5 h-6 w-6 shrink-0 text-[#15803D]" />
                <div>
                  <h3 className="text-[15px] font-bold text-[#14532D]">Consejo</h3>
                  <p className="mt-1 text-xs leading-relaxed font-medium text-[#166534]">
                    {tipMessage}
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Interactive Day / Event Detail Modal */}
      <CalendarEventModal
        open={detailModal.open}
        title={detailModal.title}
        subtitle={detailModal.subtitle}
        events={detailModal.events}
        onClose={() => setDetailModal((prev) => ({ ...prev, open: false }))}
        onQuickPayCard={handleQuickPayCard}
      />

      {/* Connected PaymentForm modal */}
      <PaymentForm
        open={payModalOpen}
        onOpenChange={setPayModalOpen}
        cards={cards}
        cardBalancesMinor={cardBalancesMinor}
        defaultCardId={payCardId}
        onSubmitPayment={saveLedgerPayment}
      />
    </div>
  );
}
