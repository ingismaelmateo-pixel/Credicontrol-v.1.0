import { FIELD_LIMITS, type BankStatement, type CreditCard } from '../types/finance';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import {
  PDF_UPLOAD_LIMITS,
  type ClassifiedCycleMovements,
  type StatementCycleCalculationMinor,
  type StatementRecord,
  type StatementSnapshot,
  type UnidentifiedMovement,
} from '../types/statement';
import { fromMinorUnits, parseMoneyInputToMinor, toMinorUnits } from './calculations';
import {
  getCutoffDateForPeriod,
  getCycleDateRange,
  getDueDateForPeriod,
  shiftPeriod,
} from './finance';
import { computeCardLedgerBalanceMinor } from './ledger';
import { detectSensitiveFinancialData } from './security';

/**
 * Adds a signed number of days to an ISO YYYY-MM-DD date using UTC calendar arithmetic
 * so DST shifts never distort statement cycle boundaries.
 */
export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * Resolves the effective cycle window [cycleStartDate, cutoffDate, dueDate] for a card & period.
 * Priority:
 *   1. Explicit dates stored on the period's StatementRecord (real bank dates).
 *   2. If the PREVIOUS period has an explicit bank cutoffDate, cycle starts the day right after it!
 *   3. Fallback: estimated from the card's habitual cutoffDay & dueDay (marked as estimated).
 */
export function resolveEffectiveCycleDates(
  card: CreditCard,
  period: string,
  statements: StatementRecord[],
): {
  cycleStartDate: string;
  cutoffDate: string;
  dueDate: string;
  isOfficialCycleDates: boolean;
} {
  const currentStmt =
    statements.find((s) => s.cardId === card.id && s.period === period) ?? null;

  if (currentStmt) {
    return {
      cycleStartDate: currentStmt.cycleStartDate,
      cutoffDate: currentStmt.cutoffDate,
      dueDate: currentStmt.dueDate,
      isOfficialCycleDates: Boolean(currentStmt.datesConfirmedFromBank),
    };
  }

  const prevPeriod = shiftPeriod(period, -1);
  const prevStmt =
    statements.find((s) => s.cardId === card.id && s.period === prevPeriod) ?? null;
  const fallback = getCycleDateRange(period, card.cutoffDay);
  const cutoffDate = getCutoffDateForPeriod(period, card.cutoffDay);
  const dueDate = getDueDateForPeriod(period, card.cutoffDay, card.dueDay);

  const cycleStartDate = prevStmt?.cutoffDate
    ? addDaysIso(prevStmt.cutoffDate, 1)
    : fallback.startDate;

  return {
    cycleStartDate,
    cutoffDate,
    dueDate,
    isOfficialCycleDates: false,
  };
}

/**
 * Deduplicates transactions/payments by idempotencyKey (or id) before computing balances.
 */
function dedupeByKey<T extends { id: string; idempotencyKey?: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const key = item.idempotencyKey || item.id;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/**
 * Classifies ALL transactions and payments for a card strictly against the effective cycle
 * window [cycleStartDate, cutoffDate], separating:
 *   1. Pendientes
 *   2. Contabilizados del ciclo
 *   3. Consumos/créditos posteriores al corte
 *   4. Pagos posteriores al corte
 *   5. Reversados
 */
export function classifyCardMovementsForCycle(
  cardId: string,
  cycleStartDate: string,
  cutoffDate: string,
  dueDate: string,
  isOfficialCycleDates: boolean,
  transactions: LedgerTransaction[],
  payments: LedgerPayment[],
): ClassifiedCycleMovements {
  const cardTxs = dedupeByKey(transactions.filter((t) => t.cardId === cardId));
  const cardPays = dedupeByKey(payments.filter((p) => p.cardId === cardId));

  const pendingTransactions: LedgerTransaction[] = [];
  const postedCycleTransactions: LedgerTransaction[] = [];
  const postCutoffTransactions: LedgerTransaction[] = [];
  const reversedTransactions: LedgerTransaction[] = [];

  for (const tx of cardTxs) {
    if (tx.status === 'Revertido') {
      reversedTransactions.push(tx);
    } else if (tx.status === 'Pendiente') {
      pendingTransactions.push(tx);
    } else if (tx.date > cutoffDate) {
      postCutoffTransactions.push(tx);
    } else if (tx.date >= cycleStartDate && tx.date <= cutoffDate) {
      postedCycleTransactions.push(tx);
    }
  }

  const pendingPayments: LedgerPayment[] = [];
  const postedCyclePayments: LedgerPayment[] = [];
  const postCutoffPayments: LedgerPayment[] = [];
  const reversedPayments: LedgerPayment[] = [];

  for (const pay of cardPays) {
    if (pay.status === 'Revertido') {
      reversedPayments.push(pay);
    } else if (pay.status === 'Pendiente') {
      pendingPayments.push(pay);
    } else if (pay.date > cutoffDate) {
      postCutoffPayments.push(pay);
    } else if (pay.date >= cycleStartDate && pay.date <= cutoffDate) {
      postedCyclePayments.push(pay);
    }
  }

  const byDateDesc = <T extends { date: string }>(a: T, b: T) => b.date.localeCompare(a.date);

  return {
    cycleStartDate,
    cutoffDate,
    dueDate,
    isOfficialCycleDates,
    pendingTransactions: pendingTransactions.sort(byDateDesc),
    pendingPayments: pendingPayments.sort(byDateDesc),
    postedCycleTransactions: postedCycleTransactions.sort(byDateDesc),
    postedCyclePayments: postedCyclePayments.sort(byDateDesc),
    postCutoffTransactions: postCutoffTransactions.sort(byDateDesc),
    postCutoffPayments: postCutoffPayments.sort(byDateDesc),
    reversedTransactions: reversedTransactions.sort(byDateDesc),
    reversedPayments: reversedPayments.sort(byDateDesc),
  };
}

/**
 * Pure exact integer-centavos billing statement & bank reconciliation engine.
 *
 * Guarantees:
 *   - Never invents minimumPayment or fullPaymentToAvoidInterest.
 *   - Never modifies original transactions or payments.
 *   - Explicitly separates live current card balance from statement cutoff balance.
 *   - Respects real bank cycle date overrides (including previous period's cutoffDate).
 */
export function calculateStatementCycleMinor(
  card: CreditCard,
  period: string,
  transactions: LedgerTransaction[],
  payments: LedgerPayment[],
  statements: StatementRecord[],
): StatementCycleCalculationMinor {
  const statement =
    statements.find((s) => s.cardId === card.id && s.period === period) ?? null;

  const { cycleStartDate, cutoffDate, dueDate, isOfficialCycleDates } =
    resolveEffectiveCycleDates(card, period, statements);

  const classified = classifyCardMovementsForCycle(
    card.id,
    cycleStartDate,
    cutoffDate,
    dueDate,
    isOfficialCycleDates,
    transactions,
    payments,
  );

  // Live balance across ALL posted history (distinct from statement cutoff balance!)
  const liveLedger = computeCardLedgerBalanceMinor(card, transactions, payments);
  const liveCardBalanceMinor = liveLedger.postedBalanceMinor;

  // Calculate opening balance entering this cycle (strictly < cycleStartDate)
  const openingBaseMinor =
    typeof card.openingBalanceMinor === 'number'
      ? Math.round(card.openingBalanceMinor)
      : toMinorUnits(card.openingBalance);

  const cardTxs = dedupeByKey(
    transactions.filter((t) => t.cardId === card.id && t.status === 'Contabilizado'),
  );
  const cardPays = dedupeByKey(
    payments.filter((p) => p.cardId === card.id && p.status === 'Contabilizado'),
  );

  let priorNetChargesMinor = 0;
  for (const tx of cardTxs) {
    if (tx.date < cycleStartDate) {
      priorNetChargesMinor += tx.direction === 'credit' ? -Math.round(tx.amountMinor) : Math.round(tx.amountMinor);
    }
  }
  let priorPaymentsMinor = 0;
  for (const pay of cardPays) {
    if (pay.date < cycleStartDate) {
      priorPaymentsMinor += Math.round(pay.amountMinor);
    }
  }

  const computedPriorBalanceMinor = Math.max(
    0,
    openingBaseMinor + priorNetChargesMinor - priorPaymentsMinor,
  );

  // If the bank statement explicitly records a previousBalance, use it as the cycle anchor
  const previousBalanceMinor = statement
    ? Math.max(0, Math.round(statement.previousBalanceMinor))
    : computedPriorBalanceMinor;

  // Posted cycle totals
  let purchasesMinor = 0;
  let cashAdvancesMinor = 0;
  let interestMinor = 0;
  let feesMinor = 0;
  let creditsMinor = 0;

  for (const tx of classified.postedCycleTransactions) {
    const amt = Math.round(tx.amountMinor);
    if (tx.direction === 'credit' || tx.type === 'Devolución' || tx.type === 'Reverso') {
      creditsMinor += amt;
    } else if (tx.type === 'Avance de efectivo') {
      cashAdvancesMinor += amt;
    } else if (tx.type === 'Interés') {
      interestMinor += amt;
    } else if (tx.type === 'Comisión') {
      feesMinor += amt;
    } else {
      purchasesMinor += amt;
    }
  }

  const paymentsMinor = classified.postedCyclePayments.reduce(
    (sum, p) => sum + Math.round(p.amountMinor),
    0,
  );

  const computedBalanceAtCutoffMinor =
    previousBalanceMinor +
    purchasesMinor +
    cashAdvancesMinor +
    interestMinor +
    feesMinor -
    creditsMinor -
    paymentsMinor;

  // Post-cutoff live activity (strictly > cutoffDate)
  const postCutoffNetChargesMinor = classified.postCutoffTransactions.reduce(
    (sum, tx) =>
      sum + (tx.direction === 'credit' ? -Math.round(tx.amountMinor) : Math.round(tx.amountMinor)),
    0,
  );
  const postCutoffPaymentsMinor = classified.postCutoffPayments.reduce(
    (sum, p) => sum + Math.round(p.amountMinor),
    0,
  );

  // Pending totals (never included in balance)
  const pendingChargesMinor = classified.pendingTransactions.reduce(
    (sum, tx) =>
      sum + (tx.direction === 'credit' ? -Math.round(tx.amountMinor) : Math.round(tx.amountMinor)),
    0,
  );
  const pendingPaymentsMinor = classified.pendingPayments.reduce(
    (sum, p) => sum + Math.round(p.amountMinor),
    0,
  );

  // Reconciliation deltas against bank statement (null when no statement is registered yet)
  let differenceMinor: number | null = null;
  let purchasesDiffMinor: number | null = null;
  let paymentsDiffMinor: number | null = null;
  let creditsDiffMinor: number | null = null;
  let interestDiffMinor: number | null = null;
  let feesDiffMinor: number | null = null;
  let unidentifiedNetMinor = 0;
  let unresolvedUnidentifiedCount = 0;
  let unexplainedDifferenceMinor: number | null = null;

  if (statement) {
    differenceMinor = Math.round(statement.bankBalanceAtCutoffMinor) - computedBalanceAtCutoffMinor;
    purchasesDiffMinor =
      Math.round(statement.bankPurchasesMinor) - (purchasesMinor + cashAdvancesMinor);
    paymentsDiffMinor = Math.round(statement.bankPaymentsMinor) - paymentsMinor;
    creditsDiffMinor = Math.round(statement.bankCreditsMinor) - creditsMinor;
    interestDiffMinor = Math.round(statement.bankInterestMinor) - interestMinor;
    feesDiffMinor = Math.round(statement.bankFeesMinor) - feesMinor;

    for (const item of statement.unidentifiedItems) {
      const signed = item.direction === 'credit' ? -Math.round(item.amountMinor) : Math.round(item.amountMinor);
      unidentifiedNetMinor += signed;
      if (item.status === 'pending_investigation') {
        unresolvedUnidentifiedCount += 1;
      }
    }
    unexplainedDifferenceMinor = differenceMinor - unidentifiedNetMinor;
  }

  return {
    cardId: card.id,
    period,
    currency: card.currency,
    cycleStartDate,
    cutoffDate,
    dueDate,
    isOfficialCycleDates,
    liveCardBalanceMinor,
    previousBalanceMinor,
    purchasesMinor,
    cashAdvancesMinor,
    interestMinor,
    feesMinor,
    creditsMinor,
    paymentsMinor,
    computedBalanceAtCutoffMinor,
    postCutoffNetChargesMinor,
    postCutoffPaymentsMinor,
    pendingChargesMinor,
    pendingPaymentsMinor,
    statement,
    differenceMinor,
    purchasesDiffMinor,
    paymentsDiffMinor,
    creditsDiffMinor,
    interestDiffMinor,
    feesDiffMinor,
    unidentifiedNetMinor,
    unresolvedUnidentifiedCount,
    unexplainedDifferenceMinor,
    classified,
  };
}

/**
 * Builds an immutable snapshot preserving all figures at the moment a statement is reconciled.
 */
export function buildStatementSnapshot(
  statement: StatementRecord,
  systemBalanceAtCutoffMinor: number,
): StatementSnapshot {
  const bankBal = Math.round(statement.bankBalanceAtCutoffMinor);
  const sysBal = Math.round(systemBalanceAtCutoffMinor);
  return {
    cycleStartDate: statement.cycleStartDate,
    cutoffDate: statement.cutoffDate,
    dueDate: statement.dueDate,
    previousBalanceMinor: Math.round(statement.previousBalanceMinor),
    bankPurchasesMinor: Math.round(statement.bankPurchasesMinor),
    bankPaymentsMinor: Math.round(statement.bankPaymentsMinor),
    bankCreditsMinor: Math.round(statement.bankCreditsMinor),
    bankInterestMinor: Math.round(statement.bankInterestMinor),
    bankFeesMinor: Math.round(statement.bankFeesMinor),
    bankBalanceAtCutoffMinor: bankBal,
    systemBalanceAtCutoffMinor: sysBal,
    differenceMinor: bankBal - sysBal,
    minimumPaymentMinor: statement.minimumPaymentMinor,
    fullPaymentToAvoidInterestMinor: statement.fullPaymentToAvoidInterestMinor,
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Converts a canonical Phase 5 StatementRecord back to the legacy BankStatement shape
 * so existing Phase 1–4 pages/reports stay 100% compatible.
 */
export function statementRecordToLegacy(record: StatementRecord): BankStatement {
  return {
    id: record.id,
    ownerId: record.ownerId,
    cardId: record.cardId,
    period: record.period,
    currency: record.currency,
    previousBalance: fromMinorUnits(record.previousBalanceMinor),
    bankBalanceAtCutoff: fromMinorUnits(record.bankBalanceAtCutoffMinor),
    minimumPayment: fromMinorUnits(record.minimumPaymentMinor ?? 0),
    fullPaymentToAvoidInterest: fromMinorUnits(record.fullPaymentToAvoidInterestMinor ?? 0),
    bankInterest: fromMinorUnits(record.bankInterestMinor),
    bankFees: fromMinorUnits(record.bankFeesMinor),
    bankCredits: fromMinorUnits(record.bankCreditsMinor),
    cutoffDate: record.cutoffDate,
    dueDate: record.dueDate,
    notes: record.notes,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

// ---- Strict Form Validators ----

export interface StatementFormRawInput {
  cardId: string;
  period: string;
  cycleStartDate: string;
  cutoffDate: string;
  dueDate: string;
  previousBalance: string;
  bankPurchases: string;
  bankPayments: string;
  bankCredits: string;
  bankInterest: string;
  bankFees: string;
  bankBalanceAtCutoff: string;
  minimumPayment: string; // Optional — empty string means null (NOT invented as 0!)
  fullPaymentToAvoidInterest: string; // Optional — empty string means null
  notes: string;
}

function parseNonNegativeMinor(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const minor = parseMoneyInputToMinor(trimmed);
  if (minor === null || minor < 0 || minor > FIELD_LIMITS.AMOUNT_MINOR_MAX) return null;
  return minor;
}

function parseOptionalNonNegativeMinor(raw: string): { ok: boolean; value: number | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  const minor = parseMoneyInputToMinor(trimmed);
  if (minor === null || minor < 0 || minor > FIELD_LIMITS.AMOUNT_MINOR_MAX) {
    return { ok: false, value: null };
  }
  return { ok: true, value: minor };
}

export function validateStatementForm(input: StatementFormRawInput): {
  errors: Record<string, string>;
  parsed: {
    previousBalanceMinor: number;
    bankPurchasesMinor: number;
    bankPaymentsMinor: number;
    bankCreditsMinor: number;
    bankInterestMinor: number;
    bankFeesMinor: number;
    bankBalanceAtCutoffMinor: number;
    minimumPaymentMinor: number | null;
    fullPaymentToAvoidInterestMinor: number | null;
  } | null;
} {
  const errors: Record<string, string> = {};

  if (!input.cardId || !FIELD_LIMITS.SAFE_ID_REGEX.test(input.cardId)) {
    errors.cardId = 'Selecciona una tarjeta válida.';
  }
  if (!FIELD_LIMITS.PERIOD_REGEX.test(input.period)) {
    errors.period = 'Selecciona un período de facturación válido (AAAA-MM).';
  }
  if (!FIELD_LIMITS.ISO_DATE_REGEX.test(input.cycleStartDate)) {
    errors.cycleStartDate = 'Selecciona la fecha de inicio del ciclo.';
  }
  if (!FIELD_LIMITS.ISO_DATE_REGEX.test(input.cutoffDate)) {
    errors.cutoffDate = 'Selecciona la fecha exacta de corte.';
  }
  if (
    FIELD_LIMITS.ISO_DATE_REGEX.test(input.cycleStartDate) &&
    FIELD_LIMITS.ISO_DATE_REGEX.test(input.cutoffDate) &&
    input.cycleStartDate > input.cutoffDate
  ) {
    errors.cycleStartDate = 'La fecha de inicio no puede ser posterior a la fecha de corte.';
  }
  if (!FIELD_LIMITS.ISO_DATE_REGEX.test(input.dueDate)) {
    errors.dueDate = 'Selecciona la fecha límite de pago.';
  }
  if (
    FIELD_LIMITS.ISO_DATE_REGEX.test(input.cutoffDate) &&
    FIELD_LIMITS.ISO_DATE_REGEX.test(input.dueDate) &&
    input.dueDate < input.cutoffDate
  ) {
    errors.dueDate = 'La fecha límite de pago no puede ser anterior al corte.';
  }

  const prev = parseNonNegativeMinor(input.previousBalance);
  const purch = parseNonNegativeMinor(input.bankPurchases);
  const pays = parseNonNegativeMinor(input.bankPayments);
  const creds = parseNonNegativeMinor(input.bankCredits);
  const intr = parseNonNegativeMinor(input.bankInterest);
  const fees = parseNonNegativeMinor(input.bankFees);
  const bal = parseNonNegativeMinor(input.bankBalanceAtCutoff);
  const minPay = parseOptionalNonNegativeMinor(input.minimumPayment);
  const fullPay = parseOptionalNonNegativeMinor(input.fullPaymentToAvoidInterest);

  if (prev === null) errors.previousBalance = 'Importe inválido (>= 0).';
  if (purch === null) errors.bankPurchases = 'Importe inválido (>= 0).';
  if (pays === null) errors.bankPayments = 'Importe inválido (>= 0).';
  if (creds === null) errors.bankCredits = 'Importe inválido (>= 0).';
  if (intr === null) errors.bankInterest = 'Importe inválido (>= 0).';
  if (fees === null) errors.bankFees = 'Importe inválido (>= 0).';
  if (bal === null) errors.bankBalanceAtCutoff = 'Importe inválido (>= 0).';
  if (!minPay.ok) errors.minimumPayment = 'Importe inválido (>= 0 o déjalo vacío).';
  if (!fullPay.ok) errors.fullPaymentToAvoidInterest = 'Importe inválido (>= 0 o déjalo vacío).';
  if (input.notes.length > FIELD_LIMITS.NOTES_MAX) {
    errors.notes = `Las observaciones no pueden exceder ${FIELD_LIMITS.NOTES_MAX} caracteres.`;
  } else {
    const sensNotes = detectSensitiveFinancialData(input.notes);
    if (sensNotes.hasSensitiveData) errors.notes = sensNotes.reason!;
  }

  if (
    Object.keys(errors).length > 0 ||
    prev === null ||
    purch === null ||
    pays === null ||
    creds === null ||
    intr === null ||
    fees === null ||
    bal === null
  ) {
    return { errors, parsed: null };
  }

  return {
    errors,
    parsed: {
      previousBalanceMinor: prev,
      bankPurchasesMinor: purch,
      bankPaymentsMinor: pays,
      bankCreditsMinor: creds,
      bankInterestMinor: intr,
      bankFeesMinor: fees,
      bankBalanceAtCutoffMinor: bal,
      minimumPaymentMinor: minPay.value,
      fullPaymentToAvoidInterestMinor: fullPay.value,
    },
  };
}

export function validatePdfFile(file: { name: string; type: string; size: number }): string | null {
  const isPdfType = file.type === PDF_UPLOAD_LIMITS.ALLOWED_MIME;
  const isPdfExt = file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfType && !isPdfExt) {
    return 'Solo se permiten documentos en formato PDF.';
  }
  if (file.size <= 0) {
    return 'El archivo PDF está vacío.';
  }
  if (file.size > PDF_UPLOAD_LIMITS.MAX_BYTES) {
    return 'El archivo PDF supera el límite permitido de 15 MB.';
  }
  return null;
}

export function sanitizeStorageFileName(fileName: string): string {
  const cleaned = fileName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._\-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 96);
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned || 'estado'}.pdf`;
}

export function computeUnidentifiedTotals(items: UnidentifiedMovement[]): {
  netMinor: number;
  unresolvedCount: number;
} {
  let netMinor = 0;
  let unresolvedCount = 0;
  for (const item of items) {
    netMinor += item.direction === 'credit' ? -Math.round(item.amountMinor) : Math.round(item.amountMinor);
    if (item.status === 'pending_investigation') unresolvedCount += 1;
  }
  return { netMinor, unresolvedCount };
}
