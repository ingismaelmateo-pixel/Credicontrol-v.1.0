import {
  CARD_BRANDS,
  CARD_STATUSES,
  CURRENCIES,
  EXPENSE_CATEGORIES,
  EXPENSE_TYPES,
  FIELD_LIMITS,
  type BankStatement,
  type CreditCard,
  type Currency,
  type Expense,
  type MonthlyBudget,
  type Payment,
} from '../types/finance';

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getTodayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function getCurrentPeriod(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`;
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate();
}

export function shiftPeriod(period: string, deltaMonths: number): string {
  const [yStr, mStr] = period.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const totalMonths = y * 12 + (m - 1) + deltaMonths;
  const newYear = Math.floor(totalMonths / 12);
  const newMonth = (totalMonths % 12 + 12) % 12 + 1;
  return `${newYear}-${pad2(newMonth)}`;
}

/**
 * Computes the billing period (YYYY-MM) for a transaction date given the card's cutoff day.
 * Transactions made strictly AFTER the cutoff day belong to the NEXT billing period.
 */
export function computeBillingPeriod(dateStr: string, cutoffDay: number): string {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const maxDay = daysInMonth(year, month);
  const effectiveCutoff = Math.min(Math.max(1, Math.round(cutoffDay)), maxDay);
  const basePeriod = `${year}-${pad2(month)}`;
  return day > effectiveCutoff ? shiftPeriod(basePeriod, 1) : basePeriod;
}

/**
 * Returns the inclusive [startDate, endDate] range of a billing period.
 */
export function getCycleDateRange(
  period: string,
  cutoffDay: number,
): { startDate: string; endDate: string } {
  const [yStr, mStr] = period.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const endMax = daysInMonth(year, month);
  const endDay = Math.min(Math.max(1, Math.round(cutoffDay)), endMax);
  const endDate = `${year}-${pad2(month)}-${pad2(endDay)}`;

  const prevPeriod = shiftPeriod(period, -1);
  const [pyStr, pmStr] = prevPeriod.split('-');
  const py = Number(pyStr);
  const pm = Number(pmStr);
  const prevMax = daysInMonth(py, pm);
  const prevCutoff = Math.min(Math.max(1, Math.round(cutoffDay)), prevMax);
  const nextDayDate = new Date(py, pm - 1, prevCutoff + 1);
  const startDate = `${nextDayDate.getFullYear()}-${pad2(nextDayDate.getMonth() + 1)}-${pad2(nextDayDate.getDate())}`;

  return { startDate, endDate };
}

/**
 * Computes the payment due date (YYYY-MM-DD) for a given billing period.
 * If dueDay <= cutoffDay, the due date falls in the month AFTER the cutoff period.
 */
export function getDueDateForPeriod(
  period: string,
  cutoffDay: number,
  dueDay: number,
): string {
  const duePeriod = dueDay <= cutoffDay ? shiftPeriod(period, 1) : period;
  const [yStr, mStr] = duePeriod.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const maxDay = daysInMonth(y, m);
  const clampedDay = Math.min(Math.max(1, Math.round(dueDay)), maxDay);
  return `${y}-${pad2(m)}-${pad2(clampedDay)}`;
}

export function getCutoffDateForPeriod(period: string, cutoffDay: number): string {
  const [yStr, mStr] = period.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const maxDay = daysInMonth(y, m);
  const clampedDay = Math.min(Math.max(1, Math.round(cutoffDay)), maxDay);
  return `${y}-${pad2(m)}-${pad2(clampedDay)}`;
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function getNextCutoffDate(cutoffDay: number, refIso: string = getTodayIso()): string {
  const [yStr, mStr] = refIso.split('-');
  const thisPeriod = `${yStr}-${mStr}`;
  const candidate = getCutoffDateForPeriod(thisPeriod, cutoffDay);
  if (candidate >= refIso) {
    return candidate;
  }
  return getCutoffDateForPeriod(shiftPeriod(thisPeriod, 1), cutoffDay);
}

export function getNextDueDate(
  cutoffDay: number,
  dueDay: number,
  refIso: string = getTodayIso(),
): string {
  const [yStr, mStr] = refIso.split('-');
  const thisPeriod = `${yStr}-${mStr}`;
  const candidate = getDueDateForPeriod(shiftPeriod(thisPeriod, -1), cutoffDay, dueDay);
  if (candidate >= refIso) {
    return candidate;
  }
  const current = getDueDateForPeriod(thisPeriod, cutoffDay, dueDay);
  if (current >= refIso) {
    return current;
  }
  return getDueDateForPeriod(shiftPeriod(thisPeriod, 1), cutoffDay, dueDay);
}

export interface CardMetrics {
  totalCharges: number;
  totalInterest: number;
  totalFees: number;
  totalCredits: number;
  totalPayments: number;
  usedBalance: number;
  availableCredit: number;
  utilizationPercent: number;
  nextCutoffDate: string;
  nextDueDate: string;
  daysToCutoff: number;
  daysToDue: number;
}

/**
 * Calculates live credit card metrics from all registered movements.
 * Formula:
 *   pendingBalance = openingBalance + charges + interest + fees - credits - payments
 *   availableCredit = creditLimit - usedBalance
 *   utilizationPercent = (usedBalance / creditLimit) * 100
 * Payments are strictly isolated from expenses and never treated as negative expenses.
 */
export function calculateCardMetrics(
  card: CreditCard,
  expenses: Expense[],
  payments: Payment[],
  refIso: string = getTodayIso(),
): CardMetrics {
  const cardExpenses = expenses.filter((e) => e.cardId === card.id);
  const cardPayments = payments.filter((p) => p.cardId === card.id);

  let totalCharges = 0;
  let totalInterest = 0;
  let totalFees = 0;
  let totalCredits = 0;

  for (const exp of cardExpenses) {
    if (exp.type === 'Interés') {
      totalInterest += exp.amount;
    } else if (exp.type === 'Comisión') {
      totalFees += exp.amount;
    } else if (exp.type === 'Crédito/Devolución') {
      totalCredits += exp.amount;
    } else {
      totalCharges += exp.amount;
    }
  }

  const totalPayments = cardPayments.reduce((sum, p) => sum + p.amount, 0);

  const usedBalance = round2(
    card.openingBalance +
      totalCharges +
      totalInterest +
      totalFees -
      totalCredits -
      totalPayments,
  );

  const availableCredit = round2(card.creditLimit - usedBalance);
  const utilizationPercent =
    card.creditLimit > 0 ? round2((usedBalance / card.creditLimit) * 100) : 0;

  const nextCutoffDate = getNextCutoffDate(card.cutoffDay, refIso);
  const nextDueDate = getNextDueDate(card.cutoffDay, card.dueDay, refIso);

  return {
    totalCharges: round2(totalCharges),
    totalInterest: round2(totalInterest),
    totalFees: round2(totalFees),
    totalCredits: round2(totalCredits),
    totalPayments: round2(totalPayments),
    usedBalance,
    availableCredit,
    utilizationPercent,
    nextCutoffDate,
    nextDueDate,
    daysToCutoff: daysBetweenIso(refIso, nextCutoffDate),
    daysToDue: daysBetweenIso(refIso, nextDueDate),
  };
}

export interface StatementComputation {
  cardId: string;
  period: string;
  currency: Currency;
  cycleStartDate: string;
  cycleEndDate: string;
  cutoffDate: string;
  dueDate: string;
  previousBalance: number;
  purchases: number;
  cashAdvances: number;
  interest: number;
  fees: number;
  credits: number;
  payments: number;
  computedBalanceAtCutoff: number;
  bankStatement: BankStatement | null;
  reconciliationDifference: number | null;
  periodExpenses: Expense[];
  periodPayments: Payment[];
}

/**
 * Computes a complete billing statement for a specific card and period (YYYY-MM).
 * Pending balance rule:
 *   previousBalance + purchases + cashAdvances + interest + fees - credits - payments
 */
export function calculateStatementSummary(
  card: CreditCard,
  period: string,
  expenses: Expense[],
  payments: Payment[],
  statements: BankStatement[],
): StatementComputation {
  const { startDate, endDate } = getCycleDateRange(period, card.cutoffDay);
  const cutoffDate = getCutoffDateForPeriod(period, card.cutoffDay);
  const dueDate = getDueDateForPeriod(period, card.cutoffDay, card.dueDay);

  const bankStatement =
    statements.find((s) => s.cardId === card.id && s.period === period) ?? null;

  const priorExpenses = expenses.filter(
    (e) => e.cardId === card.id && e.billingPeriod < period,
  );
  const priorPayments = payments.filter(
    (p) => p.cardId === card.id && p.billingPeriod < period,
  );

  const priorNetExpenses = priorExpenses.reduce((sum, e) => {
    return e.type === 'Crédito/Devolución' ? sum - e.amount : sum + e.amount;
  }, 0);
  const priorTotalPayments = priorPayments.reduce((sum, p) => sum + p.amount, 0);

  const previousBalance = bankStatement
    ? round2(bankStatement.previousBalance)
    : round2(Math.max(0, card.openingBalance + priorNetExpenses - priorTotalPayments));

  const periodExpenses = expenses.filter(
    (e) => e.cardId === card.id && e.billingPeriod === period,
  );
  const periodPayments = payments.filter(
    (p) => p.cardId === card.id && p.billingPeriod === period,
  );

  let purchases = 0;
  let cashAdvances = 0;
  let interest = 0;
  let fees = 0;
  let credits = 0;

  for (const exp of periodExpenses) {
    switch (exp.type) {
      case 'Avance de efectivo':
        cashAdvances += exp.amount;
        break;
      case 'Interés':
        interest += exp.amount;
        break;
      case 'Comisión':
        fees += exp.amount;
        break;
      case 'Crédito/Devolución':
        credits += exp.amount;
        break;
      default:
        purchases += exp.amount;
        break;
    }
  }

  const totalPayments = periodPayments.reduce((sum, p) => sum + p.amount, 0);

  const computedBalanceAtCutoff = round2(
    previousBalance +
      purchases +
      cashAdvances +
      interest +
      fees -
      credits -
      totalPayments,
  );

  const reconciliationDifference = bankStatement
    ? round2(bankStatement.bankBalanceAtCutoff - computedBalanceAtCutoff)
    : null;

  return {
    cardId: card.id,
    period,
    currency: card.currency,
    cycleStartDate: startDate,
    cycleEndDate: endDate,
    cutoffDate,
    dueDate,
    previousBalance,
    purchases: round2(purchases),
    cashAdvances: round2(cashAdvances),
    interest: round2(interest),
    fees: round2(fees),
    credits: round2(credits),
    payments: round2(totalPayments),
    computedBalanceAtCutoff,
    bankStatement,
    reconciliationDifference,
    periodExpenses,
    periodPayments,
  };
}

export interface BudgetStatus {
  budget: MonthlyBudget;
  spent: number;
  remaining: number;
  percentUsed: number;
  alertLevel: 'ok' | 'warning80' | 'critical100';
}

/**
 * Evaluates a monthly category budget against actual outflows in the same currency.
 * Credits/refunds reduce category spend; card payments are NEVER counted as spend.
 */
export function calculateBudgetStatus(
  budget: MonthlyBudget,
  expenses: Expense[],
): BudgetStatus {
  const spentRaw = expenses
    .filter(
      (e) =>
        e.category === budget.category &&
        e.currency === budget.currency &&
        e.date.startsWith(budget.month),
    )
    .reduce(
      (sum, e) => (e.type === 'Crédito/Devolución' ? sum - e.amount : sum + e.amount),
      0,
    );

  const spent = round2(Math.max(0, spentRaw));
  const remaining = round2(budget.limitAmount - spent);
  const percentUsed =
    budget.limitAmount > 0 ? round2((spent / budget.limitAmount) * 100) : 0;

  let alertLevel: BudgetStatus['alertLevel'] = 'ok';
  if (percentUsed >= 100) {
    alertLevel = 'critical100';
  } else if (percentUsed >= 80) {
    alertLevel = 'warning80';
  }

  return {
    budget,
    spent,
    remaining,
    percentUsed,
    alertLevel,
  };
}

export interface CurrencySummary {
  currency: Currency;
  cardCount: number;
  totalLimit: number;
  totalDebt: number;
  totalAvailable: number;
  utilizationPercent: number;
  monthlySpent: number;
  monthlyPaid: number;
}

/**
 * Aggregates portfolio metrics strictly separated by currency (DOP vs USD).
 */
export function summarizeByCurrency(
  cards: CreditCard[],
  expenses: Expense[],
  payments: Payment[],
  month: string = getCurrentPeriod(),
  refIso: string = getTodayIso(),
): Record<Currency, CurrencySummary> {
  const result = {} as Record<Currency, CurrencySummary>;

  for (const currency of CURRENCIES) {
    const currencyCards = cards.filter((c) => c.currency === currency);
    let totalLimit = 0;
    let totalDebt = 0;

    for (const card of currencyCards) {
      const m = calculateCardMetrics(card, expenses, payments, refIso);
      totalLimit += card.creditLimit;
      totalDebt += Math.max(0, m.usedBalance);
    }

    const monthlySpent = expenses
      .filter((e) => e.currency === currency && e.date.startsWith(month))
      .reduce(
        (sum, e) => (e.type === 'Crédito/Devolución' ? sum - e.amount : sum + e.amount),
        0,
      );

    const monthlyPaid = payments
      .filter((p) => p.currency === currency && p.date.startsWith(month))
      .reduce((sum, p) => sum + p.amount, 0);

    const roundedLimit = round2(totalLimit);
    const roundedDebt = round2(totalDebt);
    const totalAvailable = round2(roundedLimit - roundedDebt);
    const utilizationPercent =
      roundedLimit > 0 ? round2((roundedDebt / roundedLimit) * 100) : 0;

    result[currency] = {
      currency,
      cardCount: currencyCards.length,
      totalLimit: roundedLimit,
      totalDebt: roundedDebt,
      totalAvailable,
      utilizationPercent,
      monthlySpent: round2(Math.max(0, monthlySpent)),
      monthlyPaid: round2(monthlyPaid),
    };
  }

  return result;
}

export function formatCurrency(amount: number, currency: Currency): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('es-DO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safeAmount));
  const prefix = currency === 'DOP' ? 'RD$' : 'US$';
  return safeAmount < 0 ? `-${prefix} ${formatted}` : `${prefix} ${formatted}`;
}

export function formatShortDate(isoDate: string): string {
  if (!FIELD_LIMITS.ISO_DATE_REGEX.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('es-DO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatPeriodLabel(period: string): string {
  if (!FIELD_LIMITS.PERIOD_REGEX.test(period)) return period;
  const [y, m] = period.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  const raw = new Intl.DateTimeFormat('es-DO', {
    month: 'long',
    year: 'numeric',
  }).format(date);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

// ---- Validation Helpers (synchronized with firebase-blueprint.json) ----
export type ValidationErrors = Record<string, string>;

export function validateCardInput(input: {
  name: string;
  bank: string;
  brand: string;
  lastFour: string;
  creditLimit: number;
  openingBalance: number;
  cutoffDay: number;
  dueDay: number;
  currency: string;
  annualInterestRate: number;
  color: string;
  status: string;
}): ValidationErrors {
  const errors: ValidationErrors = {};
  const name = input.name.trim();
  const bank = input.bank.trim();

  if (!name || name.length > FIELD_LIMITS.CARD_NAME_MAX) {
    errors.name = `Ingresa un nombre válido (1 a ${FIELD_LIMITS.CARD_NAME_MAX} caracteres).`;
  }
  if (!bank || bank.length > FIELD_LIMITS.BANK_MAX) {
    errors.bank = `Ingresa el banco emisor (1 a ${FIELD_LIMITS.BANK_MAX} caracteres).`;
  }
  if (!CARD_BRANDS.includes(input.brand as never)) {
    errors.brand = 'Selecciona un tipo de tarjeta válido.';
  }
  if (!FIELD_LIMITS.LAST_FOUR_REGEX.test(input.lastFour.trim())) {
    errors.lastFour = 'Ingresa exactamente los últimos 4 dígitos numéricos (por seguridad nunca el número completo).';
  }
  if (!Number.isFinite(input.creditLimit) || input.creditLimit <= 0 || input.creditLimit > FIELD_LIMITS.AMOUNT_MAX) {
    errors.creditLimit = 'El límite de crédito debe ser mayor a 0.';
  }
  if (!Number.isFinite(input.openingBalance) || input.openingBalance < 0 || input.openingBalance > FIELD_LIMITS.AMOUNT_MAX) {
    errors.openingBalance = 'El balance inicial no puede ser negativo.';
  }
  if (!Number.isInteger(input.cutoffDay) || input.cutoffDay < 1 || input.cutoffDay > 31) {
    errors.cutoffDay = 'El día de corte debe estar entre 1 y 31.';
  }
  if (!Number.isInteger(input.dueDay) || input.dueDay < 1 || input.dueDay > 31) {
    errors.dueDay = 'El día límite de pago debe estar entre 1 y 31.';
  }
  if (!CURRENCIES.includes(input.currency as never)) {
    errors.currency = 'Selecciona una moneda válida.';
  }
  if (!Number.isFinite(input.annualInterestRate) || input.annualInterestRate < 0 || input.annualInterestRate > FIELD_LIMITS.ANNUAL_RATE_MAX) {
    errors.annualInterestRate = 'La tasa anual debe estar entre 0% y 200%.';
  }
  if (!FIELD_LIMITS.HEX_COLOR_REGEX.test(input.color)) {
    errors.color = 'Selecciona un color identificador válido.';
  }
  if (!CARD_STATUSES.includes(input.status as never)) {
    errors.status = 'Selecciona un estado válido.';
  }
  return errors;
}

export function validateExpenseInput(input: {
  cardId: string;
  date: string;
  merchant: string;
  description: string;
  category: string;
  amount: number;
  currency: string;
  type: string;
  installments: number;
  notes: string;
}): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!input.cardId || !FIELD_LIMITS.SAFE_ID_REGEX.test(input.cardId)) {
    errors.cardId = 'Selecciona una tarjeta válida.';
  }
  if (!FIELD_LIMITS.ISO_DATE_REGEX.test(input.date)) {
    errors.date = 'Selecciona una fecha de consumo válida.';
  }
  const merchant = input.merchant.trim();
  if (!merchant || merchant.length > FIELD_LIMITS.MERCHANT_MAX) {
    errors.merchant = `Ingresa el establecimiento (máximo ${FIELD_LIMITS.MERCHANT_MAX} caracteres).`;
  }
  const desc = input.description.trim();
  if (!desc || desc.length > FIELD_LIMITS.DESCRIPTION_MAX) {
    errors.description = `Ingresa una descripción (máximo ${FIELD_LIMITS.DESCRIPTION_MAX} caracteres).`;
  }
  if (!EXPENSE_CATEGORIES.includes(input.category as never)) {
    errors.category = 'Selecciona una categoría válida.';
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > FIELD_LIMITS.AMOUNT_MAX) {
    errors.amount = 'El importe debe ser un número mayor a 0.';
  }
  if (!CURRENCIES.includes(input.currency as never)) {
    errors.currency = 'Selecciona una moneda válida.';
  }
  if (!EXPENSE_TYPES.includes(input.type as never)) {
    errors.type = 'Selecciona un tipo de movimiento válido.';
  }
  if (!Number.isInteger(input.installments) || input.installments < 1 || input.installments > FIELD_LIMITS.INSTALLMENTS_MAX) {
    errors.installments = `Las cuotas deben estar entre 1 y ${FIELD_LIMITS.INSTALLMENTS_MAX}.`;
  }
  if (input.notes.length > FIELD_LIMITS.NOTES_MAX) {
    errors.notes = `Las observaciones no pueden exceder ${FIELD_LIMITS.NOTES_MAX} caracteres.`;
  }
  return errors;
}

export function validatePaymentInput(input: {
  cardId: string;
  date: string;
  amount: number;
  currency: string;
  method: string;
  reference: string;
  notes: string;
}): ValidationErrors {
  const errors: ValidationErrors = {};
  if (!input.cardId || !FIELD_LIMITS.SAFE_ID_REGEX.test(input.cardId)) {
    errors.cardId = 'Selecciona una tarjeta válida.';
  }
  if (!FIELD_LIMITS.ISO_DATE_REGEX.test(input.date)) {
    errors.date = 'Selecciona una fecha de pago válida.';
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > FIELD_LIMITS.AMOUNT_MAX) {
    errors.amount = 'El importe pagado debe ser mayor a 0.';
  }
  if (!CURRENCIES.includes(input.currency as never)) {
    errors.currency = 'Selecciona una moneda válida.';
  }
  if (!input.method.trim() || input.method.trim().length > FIELD_LIMITS.METHOD_MAX) {
    errors.method = 'Indica la cuenta o método de pago.';
  }
  if (input.reference.length > FIELD_LIMITS.REFERENCE_MAX) {
    errors.reference = `La referencia no puede exceder ${FIELD_LIMITS.REFERENCE_MAX} caracteres.`;
  }
  if (input.notes.length > FIELD_LIMITS.NOTES_MAX) {
    errors.notes = `Las observaciones no pueden exceder ${FIELD_LIMITS.NOTES_MAX} caracteres.`;
  }
  return errors;
}
