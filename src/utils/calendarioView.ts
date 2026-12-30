import type { CardBrand, CreditCard, Currency } from '../types/finance';
import type { IncomeRecord } from '../types/planning';
import type { LoanPaymentRecord, LoanRecord } from '../types/loan';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import { computeCardLedgerBalanceMinor } from './ledger';
import { formatConsumoCompactMoney } from './consumosView';
import { resolveEffectiveLoanStatus } from './loansView';
import {
  daysBetweenIso,
  daysInMonth,
  getCutoffDateForPeriod,
  getDueDateForPeriod,
  getTodayIso,
  pad2,
  shiftPeriod,
} from './finance';

export type CalendarEventType = 'cutoff' | 'due' | 'paid' | 'other';

export const CALENDAR_WEEKDAYS_SUN_FIRST = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;

const SPANISH_MONTHS_LONG = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const SPANISH_MONTHS_SHORT_UPPER = [
  'ENE',
  'FEB',
  'MAR',
  'ABR',
  'MAY',
  'JUN',
  'JUL',
  'AGO',
  'SEP',
  'OCT',
  'NOV',
  'DIC',
];

const SPANISH_MONTHS_TITLE = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export interface CalendarEventItem {
  id: string;
  type: CalendarEventType;
  date: string; // YYYY-MM-DD
  title: string;
  chipTitle: string;
  chipSubtitle: string;
  subtitle: string;
  cardId?: string;
  loanId?: string;
  cardName?: string;
  cardBrand?: CardBrand;
  bank?: string;
  lastFour?: string;
  amountMinor?: number;
  currency?: Currency;
  status?: string;
  daysFromToday: number;
  isOverdue: boolean;
  isSettled?: boolean;
}

export interface CalendarGridCell {
  iso: string;
  day: number;
  period: string;
  inCurrentMonth: boolean;
}

export interface CalendarKpis {
  activeCardsCount: number;
  upcomingDueCount: number;
  upcomingCutoffCount: number;
  pendingDueThisMonthCount: number;
  monthlyPaidDopMinor: number;
  monthlyPaidUsdMinor: number;
  monthlyPaidCount: number;
}

export interface CalendarYearMonthSummary {
  period: string;
  monthNumber: number; // 1..12
  label: string;
  totalDays: number;
  firstWeekdaySun: number;
  cutoffCount: number;
  dueCount: number;
  paidCount: number;
  otherCount: number;
  eventTypesByDay: Map<number, Set<CalendarEventType>>;
}

export function formatMonthTitle(period: string): string {
  if (!/^\d{4}-\d{2}$/.test(period)) return period;
  const [y, m] = period.split('-').map(Number);
  const name = SPANISH_MONTHS_TITLE[m - 1];
  return name ? `${name} ${y}` : period;
}

export function formatSpanishDayMonth(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [, m, d] = isoDate.split('-').map(Number);
  const name = SPANISH_MONTHS_LONG[m - 1];
  return name ? `${d} de ${name}` : isoDate;
}

export function formatSpanishShortMonthBadge(isoDate: string): {
  dayNum: string;
  monthShort: string;
} {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return { dayNum: '--', monthShort: '---' };
  }
  const [, m, d] = isoDate.split('-').map(Number);
  return {
    dayNum: String(d),
    monthShort: SPANISH_MONTHS_SHORT_UPPER[m - 1] ?? '---',
  };
}

export function formatCountdownLabel(daysFromToday: number): string {
  if (daysFromToday === 0) return 'Hoy';
  if (daysFromToday === 1) return 'Mañana';
  if (daysFromToday > 1) return `En ${daysFromToday} días`;
  const past = Math.abs(daysFromToday);
  return past === 1 ? 'Hace 1 día' : `Hace ${past} días`;
}

export function getShortBrandLabel(card?: CreditCard): string {
  if (!card) return '';
  if (card.brand === 'American Express') return 'Amex';
  if (card.brand === 'Mastercard') return 'Mastercard';
  if (card.brand === 'Visa') return 'Visa';
  return card.name.split(' ')[0] || 'Tarjeta';
}

export function getShortCardWord(card: CreditCard): string {
  if (card.brand === 'American Express') return 'Amex';
  if (card.brand === 'Mastercard') return 'Mastercard';
  if (card.brand === 'Visa') return 'Visa';
  return card.name.split(' ')[0] || card.name;
}

/**
 * Generates selectable month options centered around a base period (e.g., 12 months back to 12 forward).
 */
export function buildSelectablePeriods(basePeriod: string, back = 12, forward = 12): string[] {
  const result: string[] = [];
  for (let delta = -back; delta <= forward; delta += 1) {
    result.push(shiftPeriod(basePeriod, delta));
  }
  return result;
}

/**
 * Builds a Sunday-first calendar grid (exact multiple of 7 cells) matching the reference layout.
 */
export function buildMonthCalendarGrid(period: string): CalendarGridCell[] {
  const [year, month] = period.split('-').map(Number);
  const totalDays = daysInMonth(year, month);
  const firstWeekdaySun = new Date(year, month - 1, 1).getDay(); // 0=Dom..6=Sáb

  const prevPeriod = shiftPeriod(period, -1);
  const [prevYear, prevMonth] = prevPeriod.split('-').map(Number);
  const prevTotalDays = daysInMonth(prevYear, prevMonth);

  const cells: CalendarGridCell[] = [];

  for (let i = firstWeekdaySun - 1; i >= 0; i -= 1) {
    const day = prevTotalDays - i;
    cells.push({
      iso: `${prevPeriod}-${pad2(day)}`,
      day,
      period: prevPeriod,
      inCurrentMonth: false,
    });
  }

  for (let day = 1; day <= totalDays; day += 1) {
    cells.push({
      iso: `${period}-${pad2(day)}`,
      day,
      period,
      inCurrentMonth: true,
    });
  }

  const nextPeriod = shiftPeriod(period, 1);
  let nextDay = 1;
  while (cells.length % 7 !== 0) {
    cells.push({
      iso: `${nextPeriod}-${pad2(nextDay)}`,
      day: nextDay,
      period: nextPeriod,
      inCurrentMonth: false,
    });
    nextDay += 1;
  }

  return cells;
}

/**
 * Builds all real calendar events for a specific month (YYYY-MM).
 */
export function buildCalendarEventsForPeriod(params: {
  period: string;
  cards: CreditCard[];
  transactions: LedgerTransaction[];
  ledgerPayments: LedgerPayment[];
  incomes?: IncomeRecord[];
  loans?: LoanRecord[];
  loanPayments?: LoanPaymentRecord[];
  todayIso?: string;
}): CalendarEventItem[] {
  const {
    period,
    cards,
    transactions,
    ledgerPayments,
    incomes = [],
    loans = [],
    loanPayments = [],
    todayIso = getTodayIso(),
  } = params;

  const events: CalendarEventItem[] = [];
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const balancesByCardId = new Map<string, number>();

  for (const card of cards) {
    balancesByCardId.set(
      card.id,
      computeCardLedgerBalanceMinor(card, transactions, ledgerPayments).postedBalanceMinor,
    );
  }

  // 1. Card cutoffs and payment due dates for active/non-cancelled cards
  for (const card of cards) {
    if (card.status === 'Cancelada') continue;
    const balanceMinor = balancesByCardId.get(card.id) ?? 0;
    const shortBrand = getShortCardWord(card);

    // Cutoff date inside selected period
    const cutoffIso = getCutoffDateForPeriod(period, card.cutoffDay);
    if (cutoffIso.startsWith(period)) {
      const days = daysBetweenIso(todayIso, cutoffIso);
      events.push({
        id: `cutoff_${card.id}_${cutoffIso}`,
        type: 'cutoff',
        date: cutoffIso,
        title: `Corte Tarjeta ${card.brand} •••• ${card.lastFour}`,
        chipTitle: 'Corte',
        chipSubtitle: shortBrand,
        subtitle: `Fecha de corte: ${formatSpanishDayMonth(cutoffIso)}`,
        cardId: card.id,
        cardName: card.name,
        cardBrand: card.brand,
        bank: card.bank,
        lastFour: card.lastFour,
        amountMinor: balanceMinor,
        currency: card.currency,
        status: card.status,
        daysFromToday: days,
        isOverdue: false,
      });
    }

    // Payment due date falling inside selected period (check previous and current billing periods)
    const seenDueDates = new Set<string>();
    for (const billingP of [shiftPeriod(period, -1), period]) {
      const dueIso = getDueDateForPeriod(billingP, card.cutoffDay, card.dueDay);
      if (!dueIso.startsWith(period) || seenDueDates.has(dueIso)) continue;
      seenDueDates.add(dueIso);

      const days = daysBetweenIso(todayIso, dueIso);
      const isSettled = balanceMinor <= 0;
      const isOverdue = !isSettled && days < 0;

      events.push({
        id: `due_${card.id}_${dueIso}`,
        type: 'due',
        date: dueIso,
        title: `Pago Tarjeta ${card.brand} •••• ${card.lastFour}`,
        chipTitle: 'Pago',
        chipSubtitle: shortBrand,
        subtitle: isSettled
          ? `Al día | Banco: ${card.bank}`
          : `Monto: ${formatConsumoCompactMoney(balanceMinor, card.currency)} | Banco: ${card.bank}`,
        cardId: card.id,
        cardName: card.name,
        cardBrand: card.brand,
        bank: card.bank,
        lastFour: card.lastFour,
        amountMinor: balanceMinor,
        currency: card.currency,
        status: isSettled ? 'Al día' : isOverdue ? 'Vencido' : 'Pendiente',
        daysFromToday: days,
        isOverdue,
        isSettled,
      });
    }
  }

  // 2. Real posted payments ('paid') and pending payments ('other') in the period
  for (const pay of ledgerPayments) {
    if (!pay.date.startsWith(period) || pay.status === 'Revertido') continue;
    const card = cardMap.get(pay.cardId);
    const shortBrand = card ? getShortCardWord(card) : 'Pago';
    const days = daysBetweenIso(todayIso, pay.date);

    if (pay.status === 'Contabilizado') {
      events.push({
        id: `paid_${pay.id}`,
        type: 'paid',
        date: pay.date,
        title: card
          ? `Pago realizado · ${card.name} •••• ${card.lastFour}`
          : `Pago realizado`,
        chipTitle: 'Pago',
        chipSubtitle: shortBrand,
        subtitle: `Monto: ${formatConsumoCompactMoney(pay.amountMinor, pay.currency)}${card ? ` | Banco: ${card.bank}` : ''}`,
        cardId: pay.cardId,
        cardName: card?.name,
        cardBrand: card?.brand,
        bank: card?.bank,
        lastFour: card?.lastFour,
        amountMinor: pay.amountMinor,
        currency: pay.currency,
        status: 'Completado',
        daysFromToday: days,
        isOverdue: false,
        isSettled: true,
      });
    } else if (pay.status === 'Pendiente') {
      events.push({
        id: `pending_${pay.id}`,
        type: 'other',
        date: pay.date,
        title: card
          ? `Pago pendiente · ${card.name} •••• ${card.lastFour}`
          : `Pago pendiente de confirmación`,
        chipTitle: 'Pend.',
        chipSubtitle: shortBrand,
        subtitle: `En tránsito: ${formatConsumoCompactMoney(pay.amountMinor, pay.currency)}${card ? ` | ${card.bank}` : ''}`,
        cardId: pay.cardId,
        cardName: card?.name,
        cardBrand: card?.brand,
        bank: card?.bank,
        lastFour: card?.lastFour,
        amountMinor: pay.amountMinor,
        currency: pay.currency,
        status: 'En tránsito',
        daysFromToday: days,
        isOverdue: false,
      });
    }
  }

  // 3. Scheduled or received incomes ('other') falling inside selected period
  for (const inc of incomes) {
    if (!inc.date.startsWith(period)) continue;
    const days = daysBetweenIso(todayIso, inc.date);
    events.push({
      id: `inc_${inc.id}`,
      type: 'other',
      date: inc.date,
      title: `Ingreso · ${inc.name || inc.category}`,
      chipTitle: 'Ingreso',
      chipSubtitle: inc.currency,
      subtitle: `${formatConsumoCompactMoney(inc.amountMinor, inc.currency)} | ${inc.status}`,
      amountMinor: inc.amountMinor,
      currency: inc.currency,
      status: inc.status,
      daysFromToday: days,
      isOverdue: false,
    });
  }

  // 4. Loan & debt due dates ('due') inside selected period
  const loanMap = new Map(loans.map((l) => [l.id, l]));
  for (const loan of loans) {
    if (loan.status === 'Pagado' || loan.remainingBalanceMinor <= 0) continue;
    if (!loan.nextDueDate || !loan.nextDueDate.startsWith(period)) continue;
    const days = daysBetweenIso(todayIso, loan.nextDueDate);
    const effectiveStatus = resolveEffectiveLoanStatus(loan, todayIso);
    const installmentMinor = Math.min(loan.installmentAmountMinor, loan.remainingBalanceMinor);
    events.push({
      id: `loan_due_${loan.id}_${loan.nextDueDate}`,
      type: 'due',
      date: loan.nextDueDate,
      title: `Cuota ${loan.kind} · ${loan.name}`,
      chipTitle: 'Cuota',
      chipSubtitle: loan.name.slice(0, 12),
      subtitle: `Cuota: ${formatConsumoCompactMoney(installmentMinor, loan.currency)} | ${loan.lender || loan.category}`,
      loanId: loan.id,
      bank: loan.lender || loan.category,
      amountMinor: installmentMinor,
      currency: loan.currency,
      status: effectiveStatus,
      daysFromToday: days,
      isOverdue: effectiveStatus === 'Vencido',
      isSettled: false,
    });
  }

  // 5. Loan payments ('paid') recorded inside selected period
  for (const lp of loanPayments) {
    if (!lp.date.startsWith(period)) continue;
    const loan = loanMap.get(lp.loanId);
    const days = daysBetweenIso(todayIso, lp.date);
    events.push({
      id: `loan_paid_${lp.id}`,
      type: 'paid',
      date: lp.date,
      title: `Abono ${loan?.kind ?? 'Préstamo'} · ${loan?.name ?? 'Deuda'}`,
      chipTitle: 'Abono',
      chipSubtitle: loan?.name.slice(0, 12) ?? 'Préstamo',
      subtitle: `${formatConsumoCompactMoney(lp.amountMinor, lp.currency)} (${lp.paymentType}) | ${lp.paymentMethod}`,
      loanId: lp.loanId,
      bank: loan?.lender,
      amountMinor: lp.amountMinor,
      currency: lp.currency,
      status: 'Completado',
      daysFromToday: days,
      isOverdue: false,
      isSettled: true,
    });
  }

  const typeOrder: Record<CalendarEventType, number> = {
    due: 0,
    cutoff: 1,
    paid: 2,
    other: 3,
  };

  return events.sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    return typeOrder[a.type] - typeOrder[b.type];
  });
}

/**
 * Computes the 4 gradient KPI card metrics for the selected month.
 * Payments are strictly isolated by currency (DOP vs USD).
 */
export function computeCalendarKpis(params: {
  period: string;
  cards: CreditCard[];
  monthEvents: CalendarEventItem[];
  ledgerPayments: LedgerPayment[];
}): CalendarKpis {
  const { period, cards, monthEvents, ledgerPayments } = params;

  const activeCardsCount = cards.filter((c) => c.status === 'Activa').length;
  const dueEvents = monthEvents.filter((e) => e.type === 'due');
  const pendingDueThisMonthCount = dueEvents.filter((e) => !e.isSettled).length;
  const upcomingCutoffCount = monthEvents.filter((e) => e.type === 'cutoff').length;

  let monthlyPaidDopMinor = 0;
  let monthlyPaidUsdMinor = 0;
  let monthlyPaidCount = 0;

  for (const pay of ledgerPayments) {
    if (pay.status !== 'Contabilizado' || !pay.date.startsWith(period)) continue;
    monthlyPaidCount += 1;
    if (pay.currency === 'USD') {
      monthlyPaidUsdMinor += Math.max(0, Math.round(pay.amountMinor));
    } else {
      monthlyPaidDopMinor += Math.max(0, Math.round(pay.amountMinor));
    }
  }

  return {
    activeCardsCount,
    upcomingDueCount: pendingDueThisMonthCount > 0 ? pendingDueThisMonthCount : dueEvents.length,
    upcomingCutoffCount,
    pendingDueThisMonthCount,
    monthlyPaidDopMinor,
    monthlyPaidUsdMinor,
    monthlyPaidCount,
  };
}

/**
 * Builds the chronological Upcoming Events list starting from today across the next 3 months.
 */
export function buildUpcomingCalendarEvents(params: {
  cards: CreditCard[];
  transactions: LedgerTransaction[];
  ledgerPayments: LedgerPayment[];
  incomes?: IncomeRecord[];
  loans?: LoanRecord[];
  loanPayments?: LoanPaymentRecord[];
  todayIso?: string;
  limit?: number;
  basePeriod?: string;
}): CalendarEventItem[] {
  const {
    cards,
    transactions,
    ledgerPayments,
    incomes = [],
    loans = [],
    loanPayments = [],
    todayIso = getTodayIso(),
    limit = 6,
    basePeriod,
  } = params;

  const anchorPeriod = basePeriod || todayIso.slice(0, 7);
  const periods = [anchorPeriod, shiftPeriod(anchorPeriod, 1), shiftPeriod(anchorPeriod, 2)];
  const seen = new Set<string>();
  const collected: CalendarEventItem[] = [];

  for (const p of periods) {
    const monthEvs = buildCalendarEventsForPeriod({
      period: p,
      cards,
      transactions,
      ledgerPayments,
      incomes,
      loans,
      loanPayments,
      todayIso,
    });
    for (const ev of monthEvs) {
      if (seen.has(ev.id)) continue;
      seen.add(ev.id);
      if (ev.type === 'due' || ev.type === 'cutoff' || (ev.type === 'other' && ev.status === 'En tránsito')) {
        if (ev.date >= todayIso || (ev.type === 'due' && ev.isOverdue)) {
          collected.push(ev);
        }
      }
    }
  }

  collected.sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    return a.type === 'due' ? -1 : 1;
  });

  return collected.slice(0, limit);
}

/**
 * Builds a 12-month overview for the "Año" toggle view.
 */
export function buildYearCalendarOverview(params: {
  year: number;
  cards: CreditCard[];
  transactions: LedgerTransaction[];
  ledgerPayments: LedgerPayment[];
  incomes?: IncomeRecord[];
  loans?: LoanRecord[];
  loanPayments?: LoanPaymentRecord[];
  todayIso?: string;
}): CalendarYearMonthSummary[] {
  const {
    year,
    cards,
    transactions,
    ledgerPayments,
    incomes = [],
    loans = [],
    loanPayments = [],
    todayIso = getTodayIso(),
  } = params;

  return Array.from({ length: 12 }, (_, idx) => {
    const monthNumber = idx + 1;
    const period = `${year}-${pad2(monthNumber)}`;
    const events = buildCalendarEventsForPeriod({
      period,
      cards,
      transactions,
      ledgerPayments,
      incomes,
      loans,
      loanPayments,
      todayIso,
    });

    const eventTypesByDay = new Map<number, Set<CalendarEventType>>();
    let cutoffCount = 0;
    let dueCount = 0;
    let paidCount = 0;
    let otherCount = 0;

    for (const ev of events) {
      if (ev.type === 'cutoff') cutoffCount += 1;
      else if (ev.type === 'due') dueCount += 1;
      else if (ev.type === 'paid') paidCount += 1;
      else otherCount += 1;

      const day = Number(ev.date.slice(8, 10));
      const set = eventTypesByDay.get(day) ?? new Set<CalendarEventType>();
      set.add(ev.type);
      eventTypesByDay.set(day, set);
    }

    return {
      period,
      monthNumber,
      label: SPANISH_MONTHS_TITLE[idx],
      totalDays: daysInMonth(year, monthNumber),
      firstWeekdaySun: new Date(year, idx, 1).getDay(),
      cutoffCount,
      dueCount,
      paidCount,
      otherCount,
      eventTypesByDay,
    };
  });
}

export function getContextualCalendarTip(params: {
  upcomingEvents: CalendarEventItem[];
  pendingDueThisMonthCount: number;
}): string {
  const overdue = params.upcomingEvents.find((e) => e.isOverdue);
  if (overdue) {
    const label = overdue.cardName ?? overdue.title;
    return `Tienes un vencimiento atrasado en ${label}. Paga pronto para reducir cargos por mora.`;
  }
  const soonestDue = params.upcomingEvents.find((e) => e.type === 'due' && !e.isSettled && e.daysFromToday <= 5);
  if (soonestDue) {
    const label = soonestDue.cardName ?? soonestDue.title;
    return `${label} vence ${soonestDue.daysFromToday === 0 ? 'hoy' : `en ${soonestDue.daysFromToday} día(s)`}. Paga antes de la fecha límite para evitar intereses.`;
  }
  return 'Paga antes de la fecha límite para evitar intereses.';
}
