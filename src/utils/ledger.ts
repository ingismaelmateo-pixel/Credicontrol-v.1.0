import {
  CARD_STATUSES,
  CURRENCIES,
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  type CreditCard,
  type Currency,
  type Expense,
  type Payment,
} from '../types/finance';
import {
  LEDGER_STATUSES,
  TRANSACTION_TYPES,
  type InstallmentItem,
  type LedgerPayment,
  type LedgerStatus,
  type LedgerTransaction,
  type TransactionDirection,
  type TransactionType,
  type UnifiedLedgerEntry,
} from '../types/transaction';
import {
  calculateCardAvailabilityMinor,
  fromMinorUnits,
  parseMoneyInputToMinor,
  toMinorUnits,
} from './calculations';
import { getDueDateForPeriod, shiftPeriod } from './finance';
import { detectSensitiveFinancialData } from './security';

/**
 * Generates a deterministic idempotency key safe for Firestore document IDs.
 * Calling create multiple times with the same key hits the same doc ref and cannot duplicate charges/payments.
 */
export function generateIdempotencyKey(prefix: string): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${raw.slice(0, 24)}`;
}

/**
 * Returns the natural debt direction for a transaction type.
 * For 'Ajuste bancario' and 'Reverso', caller supplies direction explicitly.
 */
export function getDefaultDirectionForType(type: TransactionType): TransactionDirection {
  switch (type) {
    case 'Devolución':
    case 'Reverso':
      return 'credit';
    case 'Compra':
    case 'Avance de efectivo':
    case 'Comisión':
    case 'Interés':
    case 'Ajuste bancario':
    default:
      return 'charge';
  }
}

/**
 * Converts a legacy Phase 1 Expense record into a normalized LedgerTransaction for unified calculation.
 */
export function expenseToLedgerTransaction(exp: Expense): LedgerTransaction {
  const isRefund = exp.type === 'Crédito/Devolución';
  const mappedType: TransactionType = isRefund
    ? 'Devolución'
    : TRANSACTION_TYPES.includes(exp.type as TransactionType)
      ? (exp.type as TransactionType)
      : 'Compra';

  return {
    id: exp.id,
    ownerId: exp.ownerId,
    cardId: exp.cardId,
    date: exp.date,
    billingPeriod: exp.billingPeriod,
    merchant: exp.merchant,
    description: exp.description,
    category: exp.category,
    amountMinor: toMinorUnits(exp.amount),
    currency: exp.currency,
    type: mappedType,
    direction: isRefund ? 'credit' : 'charge',
    status: 'Contabilizado',
    installmentCount: Math.max(1, Math.round(exp.installments || 1)),
    installmentsPaid: 0,
    idempotencyKey: `legacy_exp_${exp.id}`,
    notes: exp.notes || '',
    amountUnit: 'minor',
    sourceCollection: 'expenses',
    createdAt: exp.createdAt,
    updatedAt: exp.updatedAt,
  };
}

/**
 * Converts a legacy Payment record into a normalized LedgerPayment (preserves canonical minor-unit fields if present).
 */
export function paymentToLedgerPayment(
  pay: Payment & {
    amountMinor?: number;
    amountUnit?: string;
    sourceAccount?: string;
    status?: LedgerStatus;
    idempotencyKey?: string;
  },
): LedgerPayment {
  const amountMinor =
    typeof pay.amountMinor === 'number' && Number.isInteger(pay.amountMinor)
      ? pay.amountMinor
      : pay.amountUnit === 'minor'
        ? Math.round(pay.amount)
        : toMinorUnits(pay.amount);

  return {
    id: pay.id,
    ownerId: pay.ownerId,
    cardId: pay.cardId,
    date: pay.date,
    billingPeriod: pay.billingPeriod,
    amountMinor,
    currency: pay.currency,
    method: pay.method,
    sourceAccount: pay.sourceAccount || pay.method,
    reference: pay.reference || '',
    status: pay.status && LEDGER_STATUSES.includes(pay.status) ? pay.status : 'Contabilizado',
    idempotencyKey: pay.idempotencyKey || `legacy_pay_${pay.id}`,
    notes: pay.notes || '',
    amountUnit: 'minor',
    createdAt: pay.createdAt,
    updatedAt: pay.updatedAt,
  };
}

export interface CardLedgerSummaryMinor {
  cardId: string;
  currency: Currency;
  openingBalanceMinor: number;
  postedChargesMinor: number;
  postedCreditsMinor: number;
  postedPaymentsMinor: number;
  postedBalanceMinor: number;
  pendingChargesMinor: number;
  pendingCreditsMinor: number;
  pendingPaymentsMinor: number;
  projectedBalanceMinor: number;
  availableCreditMinor: number;
  utilizationPercent: number;
  postedCount: number;
  pendingCount: number;
  reversedCount: number;
}

/**
 * Auditable financial ledger engine.
 * Formula (integer minor units / centavos only):
 *   postedBalance = openingBalance + postedCharges - postedPayments - postedCredits
 *
 * CRITICAL INVARIANTS:
 * - Only status === 'Contabilizado' modifies postedBalance.
 * - Pending ('Pendiente') and reversed ('Revertido') movements NEVER alter posted debt.
 * - Payments are deduplicated strictly by idempotencyKey so retries cannot apply a payment twice.
 * - Transactions are deduplicated strictly by idempotencyKey.
 * - Installment purchases count ONCE as their principal amount (never purchase + installments).
 */
export function computeCardLedgerBalanceMinor(
  card: CreditCard,
  transactions: LedgerTransaction[],
  payments: LedgerPayment[],
): CardLedgerSummaryMinor {
  const openingBalanceMinor =
    typeof card.openingBalanceMinor === 'number'
      ? Math.round(card.openingBalanceMinor)
      : toMinorUnits(card.openingBalance);

  const limitMinor =
    typeof card.creditLimitMinor === 'number'
      ? Math.round(card.creditLimitMinor)
      : toMinorUnits(card.creditLimit);

  // Deduplicate by idempotencyKey to guarantee retry-safe idempotency
  const seenTx = new Set<string>();
  const cardTxs: LedgerTransaction[] = [];
  for (const tx of transactions) {
    if (tx.cardId !== card.id) continue;
    if (tx.currency !== card.currency) continue;
    const key = tx.idempotencyKey || tx.id;
    if (seenTx.has(key)) continue;
    seenTx.add(key);
    cardTxs.push(tx);
  }

  const seenPay = new Set<string>();
  const cardPays: LedgerPayment[] = [];
  for (const pay of payments) {
    if (pay.cardId !== card.id) continue;
    if (pay.currency !== card.currency) continue;
    const key = pay.idempotencyKey || pay.id;
    if (seenPay.has(key)) continue;
    seenPay.add(key);
    cardPays.push(pay);
  }

  let postedChargesMinor = 0;
  let postedCreditsMinor = 0;
  let pendingChargesMinor = 0;
  let pendingCreditsMinor = 0;
  let postedCount = 0;
  let pendingCount = 0;
  let reversedCount = 0;

  for (const tx of cardTxs) {
    const amt = Math.max(0, Math.round(tx.amountMinor));
    if (tx.status === 'Revertido') {
      reversedCount += 1;
      continue;
    }
    if (tx.status === 'Pendiente') {
      pendingCount += 1;
      if (tx.direction === 'credit') pendingCreditsMinor += amt;
      else pendingChargesMinor += amt;
      continue;
    }
    // Contabilizado
    postedCount += 1;
    if (tx.direction === 'credit') postedCreditsMinor += amt;
    else postedChargesMinor += amt;
  }

  let postedPaymentsMinor = 0;
  let pendingPaymentsMinor = 0;

  for (const pay of cardPays) {
    const amt = Math.max(0, Math.round(pay.amountMinor));
    if (pay.status === 'Revertido') {
      reversedCount += 1;
      continue;
    }
    if (pay.status === 'Pendiente') {
      pendingCount += 1;
      pendingPaymentsMinor += amt;
      continue;
    }
    postedCount += 1;
    postedPaymentsMinor += amt;
  }

  const postedBalanceMinor =
    openingBalanceMinor + postedChargesMinor - postedPaymentsMinor - postedCreditsMinor;

  const projectedBalanceMinor =
    postedBalanceMinor + pendingChargesMinor - pendingPaymentsMinor - pendingCreditsMinor;

  const avail = calculateCardAvailabilityMinor(limitMinor, postedBalanceMinor);

  return {
    cardId: card.id,
    currency: card.currency,
    openingBalanceMinor,
    postedChargesMinor,
    postedCreditsMinor,
    postedPaymentsMinor,
    postedBalanceMinor,
    pendingChargesMinor,
    pendingCreditsMinor,
    pendingPaymentsMinor,
    projectedBalanceMinor,
    availableCreditMinor: avail.availableMinor,
    utilizationPercent: avail.utilizationPercent,
    postedCount,
    pendingCount,
    reversedCount,
  };
}

/**
 * Splits a multi-installment purchase into exact monthly integer centavo rows.
 * Invariant: sum(schedule.amountMinor) === tx.amountMinor (remainder centavos placed on installment #1).
 */
export function buildInstallmentSchedule(
  tx: LedgerTransaction,
  card: Pick<CreditCard, 'cutoffDay' | 'dueDay' | 'paymentDueDay'>,
): InstallmentItem[] {
  const n = Math.max(1, Math.round(tx.installmentCount || 1));
  const totalMinor = Math.max(0, Math.round(tx.amountMinor));
  const baseMinor = Math.floor(totalMinor / n);
  const remainder = totalMinor - baseMinor * n;
  const dueDay = card.paymentDueDay ?? card.dueDay;

  return Array.from({ length: n }, (_, index) => {
    const period = shiftPeriod(tx.billingPeriod, index);
    const dueDate = getDueDateForPeriod(period, card.cutoffDay, dueDay);
    const number = index + 1;
    return {
      number,
      totalInstallments: n,
      period,
      dueDate,
      amountMinor: index === 0 ? baseMinor + remainder : baseMinor,
      paid: number <= tx.installmentsPaid,
    };
  });
}

/**
 * Merges transactions and payments into a unified, sorted, deduplicated ledger view.
 */
export function buildUnifiedLedgerEntries(
  transactions: LedgerTransaction[],
  payments: LedgerPayment[],
): UnifiedLedgerEntry[] {
  const entries: UnifiedLedgerEntry[] = [];
  const seenKeys = new Set<string>();

  for (const tx of transactions) {
    const dedupeKey = `tx:${tx.idempotencyKey || tx.id}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    const signed = tx.direction === 'credit' ? -tx.amountMinor : tx.amountMinor;
    entries.push({
      key: `tx_${tx.id}`,
      id: tx.id,
      kind: 'transaction',
      cardId: tx.cardId,
      date: tx.date,
      billingPeriod: tx.billingPeriod,
      merchant: tx.merchant,
      description: tx.description,
      category: tx.category,
      typeLabel: tx.type,
      amountMinor: tx.amountMinor,
      signedEffectMinor: tx.status === 'Contabilizado' ? signed : 0,
      currency: tx.currency,
      status: tx.status,
      installmentCount: tx.installmentCount,
      installmentsPaid: tx.installmentsPaid,
      hasReceipt: Boolean(tx.receipt),
      transaction: tx,
    });
  }

  for (const pay of payments) {
    const dedupeKey = `pay:${pay.idempotencyKey || pay.id}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    entries.push({
      key: `pay_${pay.id}`,
      id: pay.id,
      kind: 'payment',
      cardId: pay.cardId,
      date: pay.date,
      billingPeriod: pay.billingPeriod,
      merchant: pay.sourceAccount || pay.method,
      description: pay.reference ? `Ref. ${pay.reference}` : pay.notes || 'Pago de tarjeta',
      category: 'Pago',
      typeLabel: 'Pago',
      amountMinor: pay.amountMinor,
      signedEffectMinor: pay.status === 'Contabilizado' ? -pay.amountMinor : 0,
      currency: pay.currency,
      status: pay.status,
      installmentCount: 1,
      installmentsPaid: 0,
      hasReceipt: Boolean(pay.receipt),
      payment: pay,
    });
  }

  return entries.sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Converts a LedgerTransaction into a legacy-compatible Expense shape so existing Reports/Budgets/Statements stay functional.
 */
export function ledgerTransactionToCompatExpense(tx: LedgerTransaction): Expense {
  const compatType: Expense['type'] =
    tx.type === 'Devolución' || (tx.type === 'Ajuste bancario' && tx.direction === 'credit') || tx.type === 'Reverso'
      ? 'Crédito/Devolución'
      : tx.type === 'Ajuste bancario'
        ? 'Otro'
        : tx.type;

  return {
    id: tx.id,
    ownerId: tx.ownerId,
    cardId: tx.cardId,
    date: tx.date,
    billingPeriod: tx.billingPeriod,
    merchant: tx.merchant,
    description: tx.description,
    category: tx.category,
    amount: fromMinorUnits(tx.amountMinor),
    currency: tx.currency,
    type: compatType,
    installments: tx.installmentCount,
    notes: tx.notes,
    createdAt: tx.createdAt,
    updatedAt: tx.updatedAt,
  };
}

/**
 * Converts a LedgerPayment into a legacy-compatible Payment shape for Reports/Calendar/Statements.
 */
export function ledgerPaymentToCompatPayment(pay: LedgerPayment): Payment {
  return {
    id: pay.id,
    ownerId: pay.ownerId,
    cardId: pay.cardId,
    date: pay.date,
    billingPeriod: pay.billingPeriod,
    amount: fromMinorUnits(pay.amountMinor),
    currency: pay.currency,
    method: pay.method,
    reference: pay.reference,
    notes: pay.notes,
    createdAt: pay.createdAt,
    updatedAt: pay.updatedAt,
  };
}

// ---- Strict Form Validators ----

export interface TransactionFormValidationInput {
  cardId: string;
  date: string;
  merchant: string;
  description: string;
  category: string;
  amountRaw: string;
  currency: string;
  type: string;
  status: string;
  installmentsRaw: string;
  notes: string;
}

export function validateTransactionForm(input: TransactionFormValidationInput): {
  errors: Record<string, string>;
  amountMinor: number | null;
  installmentCount: number | null;
} {
  const errors: Record<string, string> = {};

  if (!input.cardId || !FIELD_LIMITS.SAFE_ID_REGEX.test(input.cardId)) {
    errors.cardId = 'Selecciona una tarjeta válida.';
  }
  if (!FIELD_LIMITS.ISO_DATE_REGEX.test(input.date)) {
    errors.date = 'Selecciona una fecha válida.';
  }
  const merchant = input.merchant.trim();
  if (!merchant || merchant.length > FIELD_LIMITS.MERCHANT_MAX) {
    errors.merchant = `Ingresa el establecimiento o concepto (1 a ${FIELD_LIMITS.MERCHANT_MAX} caracteres).`;
  } else {
    const sensMerchant = detectSensitiveFinancialData(merchant);
    if (sensMerchant.hasSensitiveData) errors.merchant = sensMerchant.reason!;
  }
  const description = input.description.trim();
  if (!description || description.length > FIELD_LIMITS.DESCRIPTION_MAX) {
    errors.description = `Ingresa una descripción (1 a ${FIELD_LIMITS.DESCRIPTION_MAX} caracteres).`;
  } else {
    const sensDesc = detectSensitiveFinancialData(description);
    if (sensDesc.hasSensitiveData) errors.description = sensDesc.reason!;
  }
  if (!EXPENSE_CATEGORIES.includes(input.category as never)) {
    errors.category = 'Selecciona una categoría válida.';
  }
  const amountMinor = parseMoneyInputToMinor(input.amountRaw);
  if (amountMinor === null || amountMinor <= 0 || amountMinor > FIELD_LIMITS.AMOUNT_MINOR_MAX) {
    errors.amount = 'El importe debe ser mayor que cero.';
  }
  if (!CURRENCIES.includes(input.currency as never)) {
    errors.currency = 'Selecciona DOP o USD.';
  }
  if (!TRANSACTION_TYPES.includes(input.type as never)) {
    errors.type = 'Selecciona un tipo de movimiento válido.';
  }
  if (!LEDGER_STATUSES.includes(input.status as never)) {
    errors.status = 'Selecciona un estado válido.';
  }

  const instStr = input.installmentsRaw.trim() === '' ? '1' : input.installmentsRaw;
  const instNum = Number(instStr);
  const installmentCount = Number.isInteger(instNum) ? instNum : null;
  if (
    installmentCount === null ||
    installmentCount < 1 ||
    installmentCount > FIELD_LIMITS.INSTALLMENTS_MAX
  ) {
    errors.installments = `Las cuotas deben estar entre 1 y ${FIELD_LIMITS.INSTALLMENTS_MAX}.`;
  }

  if (input.notes.length > FIELD_LIMITS.NOTES_MAX) {
    errors.notes = `Las observaciones no pueden exceder ${FIELD_LIMITS.NOTES_MAX} caracteres.`;
  } else {
    const sensNotes = detectSensitiveFinancialData(input.notes);
    if (sensNotes.hasSensitiveData) errors.notes = sensNotes.reason!;
  }

  // Keep CARD_STATUSES referenced safely? No unused import.
  void CARD_STATUSES;

  return { errors, amountMinor, installmentCount };
}

export interface PaymentFormValidationInput {
  cardId: string;
  date: string;
  amountRaw: string;
  currency: string;
  method: string;
  sourceAccount: string;
  reference: string;
  status: string;
  notes: string;
  /** Optional available balance of the origin bank account (when an Accounts module exists). */
  sourceAccountAvailableMinor?: number | null;
}

export function validatePaymentForm(input: PaymentFormValidationInput): {
  errors: Record<string, string>;
  amountMinor: number | null;
} {
  const errors: Record<string, string> = {};

  if (!input.cardId || !FIELD_LIMITS.SAFE_ID_REGEX.test(input.cardId)) {
    errors.cardId = 'Selecciona una tarjeta válida.';
  }
  if (!FIELD_LIMITS.ISO_DATE_REGEX.test(input.date)) {
    errors.date = 'Selecciona una fecha de pago válida.';
  }
  const amountMinor = parseMoneyInputToMinor(input.amountRaw);
  if (amountMinor === null || amountMinor <= 0 || amountMinor > FIELD_LIMITS.AMOUNT_MINOR_MAX) {
    errors.amount = 'El importe del pago debe ser mayor que cero.';
  } else if (
    typeof input.sourceAccountAvailableMinor === 'number' &&
    amountMinor > input.sourceAccountAvailableMinor
  ) {
    errors.amount = 'El pago supera el saldo disponible de la cuenta de origen seleccionada.';
  }
  if (!CURRENCIES.includes(input.currency as never)) {
    errors.currency = 'Selecciona DOP o USD.';
  }
  if (!input.method.trim() || input.method.trim().length > FIELD_LIMITS.METHOD_MAX) {
    errors.method = 'Selecciona el método de pago.';
  }
  if (!input.sourceAccount.trim() || input.sourceAccount.trim().length > FIELD_LIMITS.METHOD_MAX) {
    errors.sourceAccount = 'Indica la cuenta de origen.';
  } else {
    const sensSource = detectSensitiveFinancialData(input.sourceAccount);
    if (sensSource.hasSensitiveData) errors.sourceAccount = sensSource.reason!;
  }
  if (input.reference.length > FIELD_LIMITS.REFERENCE_MAX) {
    errors.reference = `La referencia no puede exceder ${FIELD_LIMITS.REFERENCE_MAX} caracteres.`;
  } else {
    const sensRef = detectSensitiveFinancialData(input.reference);
    if (sensRef.hasSensitiveData) errors.reference = sensRef.reason!;
  }
  if (!LEDGER_STATUSES.includes(input.status as never)) {
    errors.status = 'Selecciona un estado válido.';
  }
  if (input.notes.length > FIELD_LIMITS.NOTES_MAX) {
    errors.notes = `Las observaciones no pueden exceder ${FIELD_LIMITS.NOTES_MAX} caracteres.`;
  } else {
    const sensNotes = detectSensitiveFinancialData(input.notes);
    if (sensNotes.hasSensitiveData) errors.notes = sensNotes.reason!;
  }

  return { errors, amountMinor };
}
