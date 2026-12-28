import {
  CURRENCIES,
  FIELD_LIMITS,
  type Currency,
  type Expense,
  type MonthlyBudget,
} from '../types/finance';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import {
  INCOME_CATEGORIES,
  INCOME_FREQUENCIES,
  INCOME_STATUSES,
  RESERVE_STATUSES,
  type CurrencyFundsLedgerMinor,
  type IncomeRecord,
  type ReserveRecord,
} from '../types/planning';
import { parseMoneyInputToMinor, toMinorUnits } from './calculations';
import { detectSensitiveFinancialData } from './security';

/**
 * Pure financial planning & internal funds ledger engine.
 * All calculations execute in exact integer minor units (centavos) strictly isolated by currency.
 *
 * INVARIANT (no double deduction):
 *   available = totalReceivedIncomes - totalPostedPayments - totalReserved
 *   When a reserve pays a card:
 *     - totalReserved decreases by X
 *     - totalPostedPayments increases by X
 *     - available changes by 0
 */
export function computeInternalFundsLedgerMinor(
  currency: Currency,
  period: string,
  incomes: IncomeRecord[],
  transactions: LedgerTransaction[],
  payments: LedgerPayment[],
  reserves: ReserveRecord[],
  budgets: MonthlyBudget[],
): CurrencyFundsLedgerMinor {
  const seenInc = new Set<string>();
  let receivedIncomesMinor = 0;
  let pendingIncomesMinor = 0;
  let monthlyReceivedIncomesMinor = 0;
  let monthlyPendingIncomesMinor = 0;

  for (const inc of incomes) {
    if (inc.currency !== currency) continue;
    const key = inc.idempotencyKey || inc.id;
    if (seenInc.has(key)) continue;
    seenInc.add(key);

    const amt = Math.max(0, Math.round(inc.amountMinor));
    const inPeriod = inc.date.startsWith(period);
    if (inc.status === 'Recibido') {
      receivedIncomesMinor += amt;
      if (inPeriod) monthlyReceivedIncomesMinor += amt;
    } else {
      pendingIncomesMinor += amt;
      if (inPeriod) monthlyPendingIncomesMinor += amt;
    }
  }

  // Monthly net card expenses (posted only)
  const seenTx = new Set<string>();
  let monthlyExpensesMinor = 0;
  const monthlyCategorySpend = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.currency !== currency) continue;
    if (tx.status !== 'Contabilizado') continue;
    const key = tx.idempotencyKey || tx.id;
    if (seenTx.has(key)) continue;
    seenTx.add(key);

    if (tx.date.startsWith(period)) {
      const signed = tx.direction === 'credit' ? -tx.amountMinor : tx.amountMinor;
      monthlyExpensesMinor += Math.round(signed);
      monthlyCategorySpend.set(
        tx.category,
        (monthlyCategorySpend.get(tx.category) ?? 0) + Math.round(signed),
      );
    }
  }
  monthlyExpensesMinor = Math.max(0, monthlyExpensesMinor);

  // Total posted card payments (deduplicated by idempotencyKey)
  const seenPay = new Set<string>();
  let totalPostedPaymentsMinor = 0;
  for (const pay of payments) {
    if (pay.currency !== currency) continue;
    if (pay.status !== 'Contabilizado') continue;
    const key = pay.idempotencyKey || pay.id;
    if (seenPay.has(key)) continue;
    seenPay.add(key);
    totalPostedPaymentsMinor += Math.max(0, Math.round(pay.amountMinor));
  }

  // Reserves (strictly separated by currency)
  let reservedMinor = 0;
  let reserveTargetsMinor = 0;
  for (const r of reserves) {
    if (r.currency !== currency) continue;
    reservedMinor += Math.max(0, Math.round(r.accumulatedAmountMinor));
    if (r.status === 'Activa' || r.status === 'Pausada') {
      reserveTargetsMinor += Math.max(0, Math.round(r.targetAmountMinor));
    }
  }

  const availableMinor = receivedIncomesMinor - totalPostedPaymentsMinor - reservedMinor;

  // Monthly budgets summary
  let totalBudgetedMinor = 0;
  let totalBudgetSpentMinor = 0;
  for (const b of budgets) {
    if (b.currency !== currency || b.month !== period) continue;
    totalBudgetedMinor += toMinorUnits(b.limitAmount);
    totalBudgetSpentMinor += Math.max(0, monthlyCategorySpend.get(b.category) ?? 0);
  }
  const totalBudgetRemainingMinor = totalBudgetedMinor - totalBudgetSpentMinor;

  return {
    currency,
    receivedIncomesMinor,
    pendingIncomesMinor,
    monthlyReceivedIncomesMinor,
    monthlyPendingIncomesMinor,
    monthlyExpensesMinor,
    totalPostedPaymentsMinor,
    reservedMinor,
    reserveTargetsMinor,
    availableMinor,
    totalBudgetedMinor,
    totalBudgetSpentMinor,
    totalBudgetRemainingMinor,
  };
}

/**
 * Exact budget utilization status in integer minor units.
 * Alerts trigger at >= 80% ('warning80') and >= 100% ('critical100').
 */
export function calculateBudgetStatusMinor(
  budget: MonthlyBudget,
  expenses: Expense[],
): {
  budget: MonthlyBudget;
  limitMinor: number;
  spentMinor: number;
  remainingMinor: number;
  percentUsed: number;
  alertLevel: 'ok' | 'warning80' | 'critical100';
} {
  const limitMinor = toMinorUnits(budget.limitAmount);
  let spentMinor = 0;
  for (const e of expenses) {
    if (
      e.currency === budget.currency &&
      e.category === budget.category &&
      e.date.startsWith(budget.month)
    ) {
      const amt = toMinorUnits(e.amount);
      spentMinor += e.type === 'Crédito/Devolución' ? -amt : amt;
    }
  }
  spentMinor = Math.max(0, spentMinor);
  const remainingMinor = limitMinor - spentMinor;
  const percentUsed = limitMinor > 0 ? Number(((spentMinor / limitMinor) * 100).toFixed(1)) : 0;
  const alertLevel: 'ok' | 'warning80' | 'critical100' =
    percentUsed >= 100 ? 'critical100' : percentUsed >= 80 ? 'warning80' : 'ok';

  return { budget, limitMinor, spentMinor, remainingMinor, percentUsed, alertLevel };
}

/**
 * Computes reserve progress percentage safely clamped to [0, 100] for visual bars,
 * plus exact remaining amount to reach goal.
 */
export function calculateReserveProgress(reserve: Pick<ReserveRecord, 'targetAmountMinor' | 'accumulatedAmountMinor'>): {
  percentComplete: number;
  barPercent: number;
  remainingMinor: number;
  isGoalReached: boolean;
} {
  const target = Math.max(0, Math.round(reserve.targetAmountMinor));
  const accumulated = Math.max(0, Math.round(reserve.accumulatedAmountMinor));
  const percentComplete = target > 0 ? Number(((accumulated / target) * 100).toFixed(1)) : 0;
  const remainingMinor = Math.max(0, target - accumulated);
  return {
    percentComplete,
    barPercent: Math.min(100, Math.max(0, percentComplete)),
    remainingMinor,
    isGoalReached: target > 0 && accumulated >= target,
  };
}

// ---- Strict Form Validators ----

export interface IncomeFormValidationInput {
  name: string;
  category: string;
  amountRaw: string;
  currency: string;
  date: string;
  frequency: string;
  status: string;
  description: string;
}

export function validateIncomeForm(input: IncomeFormValidationInput): {
  errors: Record<string, string>;
  amountMinor: number | null;
} {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  if (!name || name.length > FIELD_LIMITS.MERCHANT_MAX) {
    errors.name = `Ingresa un nombre válido (1 a ${FIELD_LIMITS.MERCHANT_MAX} caracteres).`;
  } else {
    const sensName = detectSensitiveFinancialData(name);
    if (sensName.hasSensitiveData) errors.name = sensName.reason!;
  }
  if (!INCOME_CATEGORIES.includes(input.category as never)) {
    errors.category = 'Selecciona una categoría de ingreso válida.';
  }
  const amountMinor = parseMoneyInputToMinor(input.amountRaw);
  if (amountMinor === null || amountMinor <= 0 || amountMinor > FIELD_LIMITS.AMOUNT_MINOR_MAX) {
    errors.amount = 'El importe debe ser mayor que cero.';
  }
  if (!CURRENCIES.includes(input.currency as never)) {
    errors.currency = 'Selecciona DOP o USD.';
  }
  if (!FIELD_LIMITS.ISO_DATE_REGEX.test(input.date)) {
    errors.date = 'Selecciona una fecha de recepción válida.';
  }
  if (!INCOME_FREQUENCIES.includes(input.frequency as never)) {
    errors.frequency = 'Selecciona una frecuencia válida.';
  }
  if (!INCOME_STATUSES.includes(input.status as never)) {
    errors.status = 'Selecciona Pendiente o Recibido.';
  }
  if (input.description.length > FIELD_LIMITS.DESCRIPTION_MAX) {
    errors.description = `La descripción no puede exceder ${FIELD_LIMITS.DESCRIPTION_MAX} caracteres.`;
  } else {
    const sensDesc = detectSensitiveFinancialData(input.description);
    if (sensDesc.hasSensitiveData) errors.description = sensDesc.reason!;
  }
  return { errors, amountMinor };
}

export interface ReserveFormValidationInput {
  name: string;
  cardId: string;
  targetAmountRaw: string;
  currency: string;
  targetDate: string;
  status: string;
  notes: string;
}

export function validateReserveForm(input: ReserveFormValidationInput): {
  errors: Record<string, string>;
  targetAmountMinor: number | null;
} {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  if (!name || name.length > FIELD_LIMITS.MERCHANT_MAX) {
    errors.name = `Ingresa un nombre de reserva válido (1 a ${FIELD_LIMITS.MERCHANT_MAX} caracteres).`;
  } else {
    const sensName = detectSensitiveFinancialData(name);
    if (sensName.hasSensitiveData) errors.name = sensName.reason!;
  }
  if (!input.cardId || !FIELD_LIMITS.SAFE_ID_REGEX.test(input.cardId)) {
    errors.cardId = 'Selecciona una tarjeta asociada.';
  }
  const targetAmountMinor = parseMoneyInputToMinor(input.targetAmountRaw);
  if (
    targetAmountMinor === null ||
    targetAmountMinor <= 0 ||
    targetAmountMinor > FIELD_LIMITS.AMOUNT_MINOR_MAX
  ) {
    errors.targetAmount = 'El importe objetivo debe ser mayor que cero.';
  }
  if (!CURRENCIES.includes(input.currency as never)) {
    errors.currency = 'Selecciona DOP o USD.';
  }
  if (!FIELD_LIMITS.ISO_DATE_REGEX.test(input.targetDate)) {
    errors.targetDate = 'Selecciona una fecha objetivo válida.';
  }
  if (!RESERVE_STATUSES.includes(input.status as never)) {
    errors.status = 'Selecciona un estado válido.';
  }
  if (input.notes.length > FIELD_LIMITS.NOTES_MAX) {
    errors.notes = `Las notas no pueden exceder ${FIELD_LIMITS.NOTES_MAX} caracteres.`;
  } else {
    const sensNotes = detectSensitiveFinancialData(input.notes);
    if (sensNotes.hasSensitiveData) errors.notes = sensNotes.reason!;
  }
  return { errors, targetAmountMinor };
}

export function validateReserveMovementAmount(input: {
  type: 'contribution' | 'withdrawal' | 'utilization';
  amountRaw: string;
  availableFundsMinor: number;
  reserveAccumulatedMinor: number;
  enforceInternalFundsLimit?: boolean;
}): { error: string | null; amountMinor: number | null } {
  const amountMinor = parseMoneyInputToMinor(input.amountRaw);
  if (amountMinor === null || amountMinor <= 0 || amountMinor > FIELD_LIMITS.AMOUNT_MINOR_MAX) {
    return { error: 'Ingresa un importe mayor que cero.', amountMinor: null };
  }
  if (
    input.type === 'contribution' &&
    input.enforceInternalFundsLimit !== false &&
    amountMinor > input.availableFundsMinor
  ) {
    return {
      error:
        'El monto supera el dinero disponible en el libro interno de fondos. Registra un ingreso recibido primero.',
      amountMinor,
    };
  }
  if (
    (input.type === 'withdrawal' || input.type === 'utilization') &&
    amountMinor > input.reserveAccumulatedMinor
  ) {
    return {
      error: 'El monto supera el dinero acumulado actualmente en esta reserva.',
      amountMinor,
    };
  }
  return { error: null, amountMinor };
}
