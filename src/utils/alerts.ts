import type { CreditCard, MonthlyBudget, UserPreferences } from '../types/finance';
import type { ReserveRecord } from '../types/planning';
import type { StatementRecord } from '../types/statement';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import type { LoanRecord } from '../types/loan';
import {
  ALERT_TIMEZONE,
  DEFAULT_ALERT_PREFERENCES,
  TIME_HHMM_REGEX,
  type AlertType,
  type NotificationRecord,
  type ResolvedAlertPreferences,
} from '../types/notification';
import { calculateCardAvailabilityMinor, fromMinorUnits, toMinorUnits } from './calculations';
import {
  formatCurrency,
  getCutoffDateForPeriod,
  getDueDateForPeriod,
  shiftPeriod,
} from './finance';
import { computeCardLedgerBalanceMinor, ledgerTransactionToCompatExpense } from './ledger';
import { calculateBudgetStatusMinor } from './planning';

export interface SantoDomingoNow {
  isoDate: string; // YYYY-MM-DD
  period: string; // YYYY-MM
  hour: number; // 0..23
  minute: number; // 0..59
}

/**
 * Computes the current calendar date, billing period, and clock time strictly
 * in the America/Santo_Domingo timezone (AST / UTC-4, no DST).
 */
export function getSantoDomingoNow(reference: Date = new Date()): SantoDomingoNow {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: ALERT_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(reference);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const year = pick('year');
  const month = pick('month');
  const day = pick('day');
  let hour = Number(pick('hour'));
  if (hour === 24) hour = 0;
  const minute = Number(pick('minute'));
  const isoDate = `${year}-${month}-${day}`;
  return {
    isoDate,
    period: `${year}-${month}`,
    hour: Number.isFinite(hour) ? hour : 0,
    minute: Number.isFinite(minute) ? minute : 0,
  };
}

/**
 * Returns signed calendar day difference (targetIso - baseIso) using UTC midnight math.
 */
export function daysBetweenIso(baseIso: string, targetIso: string): number {
  const [by, bm, bd] = baseIso.split('-').map(Number);
  const [ty, tm, td] = targetIso.split('-').map(Number);
  const baseMs = Date.UTC(by, bm - 1, bd);
  const targetMs = Date.UTC(ty, tm - 1, td);
  return Math.round((targetMs - baseMs) / 86_400_000);
}

/**
 * Checks whether a local HH:mm time falls inside the user's allowed notification window.
 * Supports normal windows (e.g. 08:00-21:00) and wraparound windows (e.g. 22:00-07:00).
 */
export function isWithinAllowedHours(
  hour: number,
  minute: number,
  startHHMM: string,
  endHHMM: string,
): boolean {
  if (!TIME_HHMM_REGEX.test(startHHMM) || !TIME_HHMM_REGEX.test(endHHMM)) return true;
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  const nowMin = hour * 60 + minute;
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  if (startMin === endMin) return true; // 24h allowed
  if (startMin < endMin) {
    return nowMin >= startMin && nowMin < endMin;
  }
  return nowMin >= startMin || nowMin < endMin;
}

export function resolveAlertPreferences(
  prefs?: Partial<UserPreferences> | null,
): ResolvedAlertPreferences {
  const clamp = (val: unknown, fallback: number, min: number, max: number) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  };

  return {
    alertDaysBeforeDue: clamp(
      prefs?.alertDaysBeforeDue,
      DEFAULT_ALERT_PREFERENCES.alertDaysBeforeDue,
      1,
      30,
    ),
    alertDaysBeforeCutoff: clamp(
      prefs?.alertDaysBeforeCutoff,
      DEFAULT_ALERT_PREFERENCES.alertDaysBeforeCutoff,
      1,
      20,
    ),
    lowAvailabilityThreshold: clamp(
      prefs?.lowAvailabilityThreshold,
      DEFAULT_ALERT_PREFERENCES.lowAvailabilityThreshold,
      5,
      80,
    ),
    inAppNotificationsEnabled:
      prefs?.inAppNotificationsEnabled ?? DEFAULT_ALERT_PREFERENCES.inAppNotificationsEnabled,
    pushNotificationsEnabled:
      prefs?.pushNotificationsEnabled ?? DEFAULT_ALERT_PREFERENCES.pushNotificationsEnabled,
    allowedHoursStart:
      prefs?.allowedHoursStart && TIME_HHMM_REGEX.test(prefs.allowedHoursStart)
        ? prefs.allowedHoursStart
        : DEFAULT_ALERT_PREFERENCES.allowedHoursStart,
    allowedHoursEnd:
      prefs?.allowedHoursEnd && TIME_HHMM_REGEX.test(prefs.allowedHoursEnd)
        ? prefs.allowedHoursEnd
        : DEFAULT_ALERT_PREFERENCES.allowedHoursEnd,
    notifyDueDate: prefs?.notifyDueDate ?? DEFAULT_ALERT_PREFERENCES.notifyDueDate,
    notifyCutoffDate: prefs?.notifyCutoffDate ?? DEFAULT_ALERT_PREFERENCES.notifyCutoffDate,
    notifyUtilization50:
      prefs?.notifyUtilization50 ?? DEFAULT_ALERT_PREFERENCES.notifyUtilization50,
    notifyUtilization80:
      prefs?.notifyUtilization80 ?? DEFAULT_ALERT_PREFERENCES.notifyUtilization80,
    notifyLowAvailability:
      prefs?.notifyLowAvailability ?? DEFAULT_ALERT_PREFERENCES.notifyLowAvailability,
    notifyBudget80: prefs?.notifyBudget80 ?? DEFAULT_ALERT_PREFERENCES.notifyBudget80,
    notifyBudget100: prefs?.notifyBudget100 ?? DEFAULT_ALERT_PREFERENCES.notifyBudget100,
    notifyReserveIncomplete:
      prefs?.notifyReserveIncomplete ?? DEFAULT_ALERT_PREFERENCES.notifyReserveIncomplete,
    notifyPendingPayment:
      prefs?.notifyPendingPayment ?? DEFAULT_ALERT_PREFERENCES.notifyPendingPayment,
  };
}

/**
 * Generates a deterministic, Firestore-safe deduplication ID per user + entity + event + cycle/period.
 */
export function buildAlertDedupeKey(
  userId: string,
  eventType: AlertType,
  entityId: string,
  cycleKey: string,
): string {
  const sanitize = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  const userTag = sanitize(userId).slice(0, 12);
  return `al_${eventType}_${sanitize(entityId)}_${sanitize(cycleKey)}_${userTag}`.slice(0, 120);
}

/**
 * Resolves the next upcoming due date and cutoff date for a card relative to todayIso,
 * preferring explicit official bank statement dates when available.
 */
export function getNextCardDates(
  card: CreditCard,
  statements: StatementRecord[],
  todayIso: string,
): {
  nextDueDate: string;
  nextDuePeriod: string;
  daysUntilDue: number;
  nextCutoffDate: string;
  nextCutoffPeriod: string;
  daysUntilCutoff: number;
} {
  const basePeriod = todayIso.slice(0, 7);
  const candidatePeriods = [shiftPeriod(basePeriod, -1), basePeriod, shiftPeriod(basePeriod, 1), shiftPeriod(basePeriod, 2)];

  const findDueForPeriod = (p: string) => {
    const stmt = statements.find((s) => s.cardId === card.id && s.period === p);
    return stmt?.dueDate || getDueDateForPeriod(p, card.cutoffDay, card.dueDay);
  };
  const findCutoffForPeriod = (p: string) => {
    const stmt = statements.find((s) => s.cardId === card.id && s.period === p);
    return stmt?.cutoffDate || getCutoffDateForPeriod(p, card.cutoffDay);
  };

  let nextDueDate = findDueForPeriod(basePeriod);
  let nextDuePeriod = basePeriod;
  let daysUntilDue = daysBetweenIso(todayIso, nextDueDate);
  for (const p of candidatePeriods) {
    const d = findDueForPeriod(p);
    const diff = daysBetweenIso(todayIso, d);
    if (diff >= 0 && (daysUntilDue < 0 || diff < daysUntilDue)) {
      nextDueDate = d;
      nextDuePeriod = p;
      daysUntilDue = diff;
    }
  }

  let nextCutoffDate = findCutoffForPeriod(basePeriod);
  let nextCutoffPeriod = basePeriod;
  let daysUntilCutoff = daysBetweenIso(todayIso, nextCutoffDate);
  for (const p of candidatePeriods) {
    const c = findCutoffForPeriod(p);
    const diff = daysBetweenIso(todayIso, c);
    if (diff >= 0 && (daysUntilCutoff < 0 || diff < daysUntilCutoff)) {
      nextCutoffDate = c;
      nextCutoffPeriod = p;
      daysUntilCutoff = diff;
    }
  }

  return {
    nextDueDate,
    nextDuePeriod,
    daysUntilDue,
    nextCutoffDate,
    nextCutoffPeriod,
    daysUntilCutoff,
  };
}

export interface EvaluateAlertsInput {
  userId: string;
  cards: CreditCard[];
  transactions: LedgerTransaction[];
  payments: LedgerPayment[];
  statements: StatementRecord[];
  budgets: MonthlyBudget[];
  reserves: ReserveRecord[];
  loans?: LoanRecord[];
  preferences?: Partial<UserPreferences> | null;
  referenceDate?: Date;
  source?: 'cloud_function' | 'client_preview';
}

/**
 * Pure deterministic alert engine shared in design with Cloud Functions.
 * Evaluates all 10 required financial alert rules using integer minor-unit math
 * and America/Santo_Domingo dates, returning strictly deduplicated records.
 */
export function evaluateFinancialAlerts(input: EvaluateAlertsInput): NotificationRecord[] {
  const now = getSantoDomingoNow(input.referenceDate ?? new Date());
  const prefs = resolveAlertPreferences(input.preferences);
  const source = input.source ?? 'client_preview';
  const createdAtIso = (input.referenceDate ?? new Date()).toISOString();
  const alerts: NotificationRecord[] = [];
  const seen = new Set<string>();

  const pushAlert = (record: Omit<NotificationRecord, 'id' | 'ownerId' | 'dedupeKey' | 'read' | 'readAt' | 'source' | 'pushStatus' | 'createdAt' | 'updatedAt'> & { cycleKey: string }) => {
    const dedupeKey = buildAlertDedupeKey(input.userId, record.type, record.entityId, record.cycleKey);
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    const { cycleKey: _cycleKey, ...rest } = record;
    void _cycleKey;
    alerts.push({
      ...rest,
      id: dedupeKey,
      ownerId: input.userId,
      dedupeKey,
      read: false,
      readAt: null,
      source,
      pushStatus: 'not_requested',
      createdAt: createdAtIso,
      updatedAt: createdAtIso,
    });
  };

  const cardMap = new Map(input.cards.map((c) => [c.id, c]));

  // 1–6. Card alerts: due today, due soon, cutoff soon, utilization >50% / >80%, low availability
  for (const card of input.cards) {
    if (card.status === 'Cancelada') continue;
    const ledger = computeCardLedgerBalanceMinor(card, input.transactions, input.payments);
    const limitMinor =
      typeof card.creditLimitMinor === 'number'
        ? Math.round(card.creditLimitMinor)
        : toMinorUnits(card.creditLimit);
    const avail = calculateCardAvailabilityMinor(limitMinor, ledger.postedBalanceMinor);
    const dates = getNextCardDates(card, input.statements, now.isoDate);

    // Due date alerts (only when card has positive debt)
    if (prefs.notifyDueDate && ledger.postedBalanceMinor > 0) {
      if (dates.daysUntilDue === 0) {
        pushAlert({
          type: 'due_today',
          severity: 'critical',
          title: `Vencimiento hoy — ${card.name}`,
          message: `Hoy vence el pago de ${card.name} (•••• ${card.lastFour}). Balance actual: ${formatCurrency(fromMinorUnits(ledger.postedBalanceMinor), card.currency)}.`,
          entityType: 'card',
          entityId: card.id,
          period: now.period,
          referenceDate: dates.nextDueDate,
          currency: card.currency,
          actionRoute: '/calendario',
          cycleKey: dates.nextDueDate,
        });
      } else if (dates.daysUntilDue > 0 && dates.daysUntilDue <= prefs.alertDaysBeforeDue) {
        pushAlert({
          type: 'due_soon',
          severity: dates.daysUntilDue <= 2 ? 'critical' : 'warning',
          title: `Pago próximo — ${card.name}`,
          message: `${card.name} (•••• ${card.lastFour}) vence en ${dates.daysUntilDue} día(s) (${dates.nextDueDate}). Balance: ${formatCurrency(fromMinorUnits(ledger.postedBalanceMinor), card.currency)}.`,
          entityType: 'card',
          entityId: card.id,
          period: now.period,
          referenceDate: dates.nextDueDate,
          currency: card.currency,
          actionRoute: '/calendario',
          cycleKey: dates.nextDueDate,
        });
      }
    }

    // Cutoff soon alert
    if (
      prefs.notifyCutoffDate &&
      dates.daysUntilCutoff >= 0 &&
      dates.daysUntilCutoff <= prefs.alertDaysBeforeCutoff
    ) {
      pushAlert({
        type: 'cutoff_soon',
        severity: 'info',
        title:
          dates.daysUntilCutoff === 0
            ? `Corte hoy — ${card.name}`
            : `Corte próximo — ${card.name}`,
        message:
          dates.daysUntilCutoff === 0
            ? `Hoy es el día de corte de ${card.name} (${card.bank}). Revisa consumos antes del cierre.`
            : `${card.name} (${card.bank}) corta en ${dates.daysUntilCutoff} día(s) (${dates.nextCutoffDate}).`,
        entityType: 'card',
        entityId: card.id,
        period: now.period,
        referenceDate: dates.nextCutoffDate,
        currency: card.currency,
        actionRoute: '/estados-de-cuenta',
        cycleKey: dates.nextCutoffDate,
      });
    }

    // Utilization >80% and >50%
    if (prefs.notifyUtilization80 && avail.utilizationPercent > 80) {
      pushAlert({
        type: 'utilization_80',
        severity: 'critical',
        title: `Utilización crítica (${avail.utilizationPercent.toFixed(1)}%) — ${card.name}`,
        message: `Superaste el 80% del límite en ${card.name}. Utilizado: ${formatCurrency(fromMinorUnits(ledger.postedBalanceMinor), card.currency)} de ${formatCurrency(fromMinorUnits(limitMinor), card.currency)}.`,
        entityType: 'card',
        entityId: card.id,
        period: now.period,
        referenceDate: now.isoDate,
        currency: card.currency,
        actionRoute: '/tarjetas',
        cycleKey: now.period,
      });
    } else if (prefs.notifyUtilization50 && avail.utilizationPercent > 50) {
      pushAlert({
        type: 'utilization_50',
        severity: 'warning',
        title: `Utilización elevada (${avail.utilizationPercent.toFixed(1)}%) — ${card.name}`,
        message: `Superaste el 50% del límite en ${card.name}. Considera reducir el saldo antes del corte.`,
        entityType: 'card',
        entityId: card.id,
        period: now.period,
        referenceDate: now.isoDate,
        currency: card.currency,
        actionRoute: '/tarjetas',
        cycleKey: now.period,
      });
    }

    // Low available credit
    if (
      prefs.notifyLowAvailability &&
      limitMinor > 0 &&
      avail.availablePercent <= prefs.lowAvailabilityThreshold
    ) {
      pushAlert({
        type: 'low_availability',
        severity: avail.availablePercent <= 10 ? 'critical' : 'warning',
        title: `Crédito disponible bajo — ${card.name}`,
        message: `Solo queda ${avail.availablePercent.toFixed(1)}% disponible (${formatCurrency(fromMinorUnits(avail.availableMinor), card.currency)}) en ${card.name}.`,
        entityType: 'card',
        entityId: card.id,
        period: now.period,
        referenceDate: now.isoDate,
        currency: card.currency,
        actionRoute: '/tarjetas',
        cycleKey: now.period,
      });
    }
  }

  // 7–8. Monthly budget alerts (80% and 100%)
  const postedExpenses = input.transactions
    .filter((tx) => tx.status === 'Contabilizado')
    .map(ledgerTransactionToCompatExpense);
  const currentBudgets = input.budgets.filter((b) => b.month === now.period);
  for (const budget of currentBudgets) {
    const status = calculateBudgetStatusMinor(budget, postedExpenses);
    if (prefs.notifyBudget100 && status.percentUsed >= 100) {
      pushAlert({
        type: 'budget_100',
        severity: 'critical',
        title: `Presupuesto al ${Math.round(status.percentUsed)}% — ${budget.category} (${budget.currency})`,
        message: `Alcanzaste o superaste el límite mensual de ${formatCurrency(fromMinorUnits(status.limitMinor), budget.currency)}. Gasto registrado: ${formatCurrency(fromMinorUnits(status.spentMinor), budget.currency)}.`,
        entityType: 'budget',
        entityId: budget.id,
        period: budget.month,
        referenceDate: now.isoDate,
        currency: budget.currency,
        actionRoute: '/presupuestos',
        cycleKey: budget.month,
      });
    } else if (prefs.notifyBudget80 && status.percentUsed >= 80 && status.percentUsed < 100) {
      pushAlert({
        type: 'budget_80',
        severity: 'warning',
        title: `Presupuesto al ${Math.round(status.percentUsed)}% — ${budget.category} (${budget.currency})`,
        message: `Te queda ${formatCurrency(fromMinorUnits(status.remainingMinor), budget.currency)} disponible en ${budget.category} para ${budget.month}.`,
        entityType: 'budget',
        entityId: budget.id,
        period: budget.month,
        referenceDate: now.isoDate,
        currency: budget.currency,
        actionRoute: '/presupuestos',
        cycleKey: budget.month,
      });
    }
  }

  // 9. Incomplete payment reserves
  if (prefs.notifyReserveIncomplete) {
    for (const reserve of input.reserves) {
      if (reserve.status !== 'Activa') continue;
      if (reserve.accumulatedAmountMinor >= reserve.targetAmountMinor) continue;
      const daysToTarget = daysBetweenIso(now.isoDate, reserve.targetDate);
      const progressPct =
        reserve.targetAmountMinor > 0
          ? Math.round((reserve.accumulatedAmountMinor / reserve.targetAmountMinor) * 100)
          : 0;
      const missingMinor = reserve.targetAmountMinor - reserve.accumulatedAmountMinor;
      if (daysToTarget <= Math.max(prefs.alertDaysBeforeDue, 10)) {
        pushAlert({
          type: 'reserve_incomplete',
          severity: daysToTarget <= 3 ? 'critical' : 'warning',
          title: `Reserva incompleta (${progressPct}%) — ${reserve.name}`,
          message:
            daysToTarget < 0
              ? `La meta venció el ${reserve.targetDate} y faltan ${formatCurrency(fromMinorUnits(missingMinor), reserve.currency)}.`
              : `Faltan ${formatCurrency(fromMinorUnits(missingMinor), reserve.currency)} para tu objetivo del ${reserve.targetDate}.`,
          entityType: 'reserve',
          entityId: reserve.id,
          period: now.period,
          referenceDate: reserve.targetDate,
          currency: reserve.currency,
          actionRoute: '/reservas',
          cycleKey: reserve.targetDate,
        });
      }
    }
  }

  // 10. Pending payments awaiting confirmation
  if (prefs.notifyPendingPayment) {
    const seenPayments = new Set<string>();
    for (const pay of input.payments) {
      if (pay.status !== 'Pendiente') continue;
      const key = pay.idempotencyKey || pay.id;
      if (seenPayments.has(key)) continue;
      seenPayments.add(key);
      const card = cardMap.get(pay.cardId);
      pushAlert({
        type: 'pending_payment',
        severity: 'warning',
        title: `Pago pendiente de confirmar — ${card?.name ?? 'Tarjeta'}`,
        message: `Tienes un pago de ${formatCurrency(fromMinorUnits(pay.amountMinor), pay.currency)} (${pay.date}) esperando confirmación bancaria.`,
        entityType: 'payment',
        entityId: pay.id,
        period: pay.billingPeriod || now.period,
        referenceDate: pay.date,
        currency: pay.currency,
        actionRoute: '/pagos',
        cycleKey: pay.date,
      });
    }
  }

  // 11. Active Loans & Debts due/overdue alerts
  if (prefs.notifyDueDate && input.loans && input.loans.length > 0) {
    for (const loan of input.loans) {
      if (loan.status === 'Pagado' || loan.remainingBalanceMinor <= 0 || !loan.nextDueDate) {
        continue;
      }
      const daysUntilDue = daysBetweenIso(now.isoDate, loan.nextDueDate);
      const installmentFmt = formatCurrency(
        fromMinorUnits(Math.min(loan.installmentAmountMinor, loan.remainingBalanceMinor)),
        loan.currency,
      );
      const balanceFmt = formatCurrency(fromMinorUnits(loan.remainingBalanceMinor), loan.currency);

      if (daysUntilDue < 0) {
        pushAlert({
          type: 'loan_overdue',
          severity: 'critical',
          title: `Cuota vencida — ${loan.name}`,
          message: `Tu ${loan.category.toLowerCase()} con ${loan.lender || 'acreedor'} venció hace ${Math.abs(daysUntilDue)} día(s) (${loan.nextDueDate}). Cuota estimada: ${installmentFmt}.`,
          entityType: 'loan',
          entityId: loan.id,
          period: now.period,
          referenceDate: loan.nextDueDate,
          currency: loan.currency,
          actionRoute: '/prestamos',
          cycleKey: loan.nextDueDate,
        });
      } else if (daysUntilDue === 0) {
        pushAlert({
          type: 'loan_due_today',
          severity: 'critical',
          title: `Cuota vence hoy — ${loan.name}`,
          message: `Hoy vence la cuota (${installmentFmt}) de ${loan.name}. Saldo pendiente: ${balanceFmt}.`,
          entityType: 'loan',
          entityId: loan.id,
          period: now.period,
          referenceDate: loan.nextDueDate,
          currency: loan.currency,
          actionRoute: '/prestamos',
          cycleKey: loan.nextDueDate,
        });
      } else if (daysUntilDue <= prefs.alertDaysBeforeDue) {
        pushAlert({
          type: 'loan_due_soon',
          severity: daysUntilDue <= 2 ? 'critical' : 'warning',
          title: `Próxima cuota — ${loan.name}`,
          message: `Vence en ${daysUntilDue} día(s) (${loan.nextDueDate}). Cuota: ${installmentFmt} · Saldo: ${balanceFmt}.`,
          entityType: 'loan',
          entityId: loan.id,
          period: now.period,
          referenceDate: loan.nextDueDate,
          currency: loan.currency,
          actionRoute: '/prestamos',
          cycleKey: loan.nextDueDate,
        });
      }
    }
  }

  const severityRank = { critical: 0, warning: 1, info: 2 };
  return alerts.sort(
    (a, b) =>
      severityRank[a.severity] - severityRank[b.severity] ||
      b.referenceDate.localeCompare(a.referenceDate),
  );
}
