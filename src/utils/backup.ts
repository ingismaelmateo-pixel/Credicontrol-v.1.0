import {
  CARD_BRANDS,
  CARD_STATUSES,
  EXPENSE_CATEGORIES,
  FIELD_LIMITS,
  type CardBrand,
  type CardStatus,
  type CreditCard,
  type Currency,
  type MonthlyBudget,
  type UserPreferences,
} from '../types/finance';
import {
  LEDGER_STATUSES,
  TRANSACTION_TYPES,
  type LedgerPayment,
  type LedgerStatus,
  type LedgerTransaction,
  type TransactionType,
} from '../types/transaction';
import {
  INCOME_CATEGORIES,
  INCOME_FREQUENCIES,
  INCOME_STATUSES,
  RESERVE_STATUSES,
  type IncomeCategory,
  type IncomeFrequency,
  type IncomeRecord,
  type IncomeStatus,
  type ReserveRecord,
  type ReserveStatus,
} from '../types/planning';
import type { ReconciliationStatus, StatementRecord } from '../types/statement';
import { fromMinorUnits, toMinorUnits } from './calculations';
import { generateSafeId } from './finance';
import { expenseToLedgerTransaction, paymentToLedgerPayment } from './ledger';
import { detectSensitiveFinancialData } from './security';

export const BACKUP_MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface CrediControlBackupPayloadV2 {
  version: 2;
  app: 'CrediControl';
  exportedAt: string;
  preferences: Omit<UserPreferences, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>;
  cards: Array<Omit<CreditCard, 'ownerId' | 'createdAt' | 'updatedAt'>>;
  transactions: Array<Omit<LedgerTransaction, 'ownerId' | 'createdAt' | 'updatedAt'>>;
  payments: Array<Omit<LedgerPayment, 'ownerId' | 'createdAt' | 'updatedAt'>>;
  statementRecords: Array<Omit<StatementRecord, 'ownerId' | 'createdAt' | 'updatedAt'>>;
  budgets: Array<Omit<MonthlyBudget, 'ownerId' | 'createdAt' | 'updatedAt'>>;
  incomes: Array<Omit<IncomeRecord, 'ownerId' | 'createdAt' | 'updatedAt'>>;
  reserves: Array<Omit<ReserveRecord, 'ownerId' | 'createdAt' | 'updatedAt'>>;
}

export interface BackupSummary {
  version: number;
  exportedAt: string | null;
  cards: number;
  transactions: number;
  payments: number;
  statements: number;
  budgets: number;
  incomes: number;
  reserves: number;
}

export type ParseBackupResult =
  | {
      ok: true;
      data: CrediControlBackupPayloadV2;
      summary: BackupSummary;
      warnings: string[];
    }
  | {
      ok: false;
      error: string;
    };

function sanitizeId(raw: unknown, prefix: string): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (s && s.length <= 128 && FIELD_LIMITS.SAFE_ID_REGEX.test(s)) {
    return s;
  }
  return generateSafeId(prefix);
}

function asCurrency(raw: unknown, fallback: Currency = 'DOP'): Currency {
  return raw === 'USD' ? 'USD' : raw === 'DOP' ? 'DOP' : fallback;
}

function clampString(raw: unknown, maxLen: number, fallback = ''): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  return (s || fallback).slice(0, maxLen);
}

function checkSensitiveFields(fields: Array<[string, string]>): string | null {
  for (const [label, value] of fields) {
    const res = detectSensitiveFinancialData(value);
    if (res.hasSensitiveData) {
      return `${res.reason || 'Datos sensibles no permitidos'} (campo: ${label}).`;
    }
  }
  return null;
}

export function buildUserBackupPayload(params: {
  preferences: UserPreferences;
  cards: CreditCard[];
  transactions: LedgerTransaction[];
  payments: LedgerPayment[];
  statementRecords: StatementRecord[];
  budgets: MonthlyBudget[];
  incomes: IncomeRecord[];
  reserves: ReserveRecord[];
  exportedAt?: string;
}): CrediControlBackupPayloadV2 {
  const {
    preferences,
    cards,
    transactions,
    payments,
    statementRecords,
    budgets,
    incomes,
    reserves,
    exportedAt = new Date().toISOString(),
  } = params;

  return {
    version: 2,
    app: 'CrediControl',
    exportedAt,
    preferences: {
      displayName: preferences.displayName,
      primaryCurrency: preferences.primaryCurrency,
      alertDaysBeforeDue: preferences.alertDaysBeforeDue,
      lowAvailabilityThreshold: preferences.lowAvailabilityThreshold,
      notifyBudget80: preferences.notifyBudget80,
      notifyBudget100: preferences.notifyBudget100,
      notifyDueDate: preferences.notifyDueDate,
      alertDaysBeforeCutoff: preferences.alertDaysBeforeCutoff,
      inAppNotificationsEnabled: preferences.inAppNotificationsEnabled,
      pushNotificationsEnabled: preferences.pushNotificationsEnabled,
      allowedHoursStart: preferences.allowedHoursStart,
      allowedHoursEnd: preferences.allowedHoursEnd,
      notifyCutoffDate: preferences.notifyCutoffDate,
      notifyUtilization50: preferences.notifyUtilization50,
      notifyUtilization80: preferences.notifyUtilization80,
      notifyLowAvailability: preferences.notifyLowAvailability,
      notifyReserveIncomplete: preferences.notifyReserveIncomplete,
      notifyPendingPayment: preferences.notifyPendingPayment,
    },
    cards: cards.map((c) => ({
      id: c.id,
      name: c.name,
      bank: c.bank,
      brand: c.brand,
      lastFour: c.lastFourDigits || c.lastFour,
      lastFourDigits: c.lastFourDigits || c.lastFour,
      creditLimit: c.creditLimit,
      openingBalance: c.openingBalance,
      creditLimitMinor:
        typeof c.creditLimitMinor === 'number' ? c.creditLimitMinor : toMinorUnits(c.creditLimit),
      openingBalanceMinor:
        typeof c.openingBalanceMinor === 'number'
          ? c.openingBalanceMinor
          : toMinorUnits(c.openingBalance),
      amountUnit: 'minor',
      cutoffDay: c.cutoffDay,
      dueDay: c.paymentDueDay ?? c.dueDay,
      paymentDueDay: c.paymentDueDay ?? c.dueDay,
      currency: c.currency,
      annualInterestRate: c.annualInterestRate,
      color: c.color,
      status: c.status,
    })),
    transactions: transactions.map((t) => ({
      id: t.id,
      cardId: t.cardId,
      date: t.date,
      billingPeriod: t.billingPeriod,
      merchant: t.merchant,
      description: t.description,
      category: t.category,
      amountMinor: t.amountMinor,
      currency: t.currency,
      type: t.type,
      direction: t.direction,
      status: t.status,
      installmentCount: t.installmentCount,
      installmentsPaid: t.installmentsPaid,
      idempotencyKey: t.idempotencyKey,
      ...(t.relatedTransactionId ? { relatedTransactionId: t.relatedTransactionId } : {}),
      notes: t.notes,
      amountUnit: 'minor',
      sourceCollection: 'transactions',
    })),
    payments: payments.map((p) => ({
      id: p.id,
      cardId: p.cardId,
      date: p.date,
      billingPeriod: p.billingPeriod,
      amountMinor: p.amountMinor,
      currency: p.currency,
      method: p.method,
      sourceAccount: p.sourceAccount,
      reference: p.reference,
      status: p.status,
      idempotencyKey: p.idempotencyKey,
      notes: p.notes,
      amountUnit: 'minor',
    })),
    statementRecords: statementRecords.map((s) => ({
      id: s.id,
      cardId: s.cardId,
      period: s.period,
      currency: s.currency,
      cycleStartDate: s.cycleStartDate,
      cutoffDate: s.cutoffDate,
      dueDate: s.dueDate,
      datesConfirmedFromBank: s.datesConfirmedFromBank,
      previousBalanceMinor: s.previousBalanceMinor,
      bankPurchasesMinor: s.bankPurchasesMinor,
      bankPaymentsMinor: s.bankPaymentsMinor,
      bankCreditsMinor: s.bankCreditsMinor,
      bankInterestMinor: s.bankInterestMinor,
      bankFeesMinor: s.bankFeesMinor,
      bankBalanceAtCutoffMinor: s.bankBalanceAtCutoffMinor,
      minimumPaymentMinor: s.minimumPaymentMinor,
      fullPaymentToAvoidInterestMinor: s.fullPaymentToAvoidInterestMinor,
      reconciliationStatus: s.reconciliationStatus,
      unidentifiedItems: s.unidentifiedItems,
      attachment: null, // PDF binaries in Cloud Storage are never serialized inside JSON backups
      reconciledSnapshot: s.reconciledSnapshot,
      reconciledAt: s.reconciledAt,
      notes: s.notes,
      amountUnit: 'minor',
    })),
    budgets: budgets.map((b) => ({
      id: b.id,
      category: b.category,
      month: b.month,
      currency: b.currency,
      limitAmount: b.limitAmount,
    })),
    incomes: incomes.map((i) => ({
      id: i.id,
      name: i.name,
      category: i.category,
      amountMinor: i.amountMinor,
      currency: i.currency,
      date: i.date,
      billingPeriod: i.billingPeriod,
      frequency: i.frequency,
      description: i.description,
      status: i.status,
      reconciled: i.reconciled,
      idempotencyKey: i.idempotencyKey,
      amountUnit: 'minor',
    })),
    reserves: reserves.map((r) => ({
      id: r.id,
      name: r.name,
      cardId: r.cardId,
      targetAmountMinor: r.targetAmountMinor,
      accumulatedAmountMinor: r.accumulatedAmountMinor,
      currency: r.currency,
      targetDate: r.targetDate,
      status: r.status,
      notes: r.notes,
      amountUnit: 'minor',
    })),
  };
}

export function parseAndValidateBackupJson(rawText: string): ParseBackupResult {
  if (!rawText || rawText.trim().length === 0) {
    return { ok: false, error: 'El archivo de respaldo está vacío.' };
  }
  if (rawText.length > BACKUP_MAX_FILE_BYTES) {
    return { ok: false, error: 'El archivo excede el tamaño máximo permitido de 5 MB.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'El archivo no contiene un formato JSON válido.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Estructura raíz inválida en el respaldo.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.app !== undefined && obj.app !== 'CrediControl') {
    return { ok: false, error: 'El archivo no pertenece a CrediControl.' };
  }
  if (!Array.isArray(obj.cards)) {
    return { ok: false, error: 'El respaldo no contiene la lista de tarjetas requerida.' };
  }

  const warnings: string[] = [];
  const version = typeof obj.version === 'number' ? obj.version : 1;

  // Preferences
  const rawPrefs =
    obj.preferences && typeof obj.preferences === 'object'
      ? (obj.preferences as Record<string, unknown>)
      : {};
  const displayName = clampString(rawPrefs.displayName, FIELD_LIMITS.DISPLAY_NAME_MAX, 'Usuario') || 'Usuario';
  const prefErr = checkSensitiveFields([['nombre de perfil', displayName]]);
  if (prefErr) return { ok: false, error: prefErr };

  const preferences: CrediControlBackupPayloadV2['preferences'] = {
    displayName,
    primaryCurrency: asCurrency(rawPrefs.primaryCurrency, 'DOP'),
    alertDaysBeforeDue: Math.min(30, Math.max(1, Math.round(Number(rawPrefs.alertDaysBeforeDue ?? 7)))),
    lowAvailabilityThreshold: Math.min(80, Math.max(5, Math.round(Number(rawPrefs.lowAvailabilityThreshold ?? 25)))),
    notifyBudget80: typeof rawPrefs.notifyBudget80 === 'boolean' ? rawPrefs.notifyBudget80 : true,
    notifyBudget100: typeof rawPrefs.notifyBudget100 === 'boolean' ? rawPrefs.notifyBudget100 : true,
    notifyDueDate: typeof rawPrefs.notifyDueDate === 'boolean' ? rawPrefs.notifyDueDate : true,
    alertDaysBeforeCutoff:
      typeof rawPrefs.alertDaysBeforeCutoff === 'number'
        ? Math.min(20, Math.max(1, Math.round(rawPrefs.alertDaysBeforeCutoff)))
        : 3,
    inAppNotificationsEnabled:
      typeof rawPrefs.inAppNotificationsEnabled === 'boolean'
        ? rawPrefs.inAppNotificationsEnabled
        : true,
    pushNotificationsEnabled:
      typeof rawPrefs.pushNotificationsEnabled === 'boolean'
        ? rawPrefs.pushNotificationsEnabled
        : false,
    allowedHoursStart:
      typeof rawPrefs.allowedHoursStart === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(rawPrefs.allowedHoursStart)
        ? rawPrefs.allowedHoursStart
        : '08:00',
    allowedHoursEnd:
      typeof rawPrefs.allowedHoursEnd === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(rawPrefs.allowedHoursEnd)
        ? rawPrefs.allowedHoursEnd
        : '21:00',
    notifyCutoffDate: typeof rawPrefs.notifyCutoffDate === 'boolean' ? rawPrefs.notifyCutoffDate : true,
    notifyUtilization50: typeof rawPrefs.notifyUtilization50 === 'boolean' ? rawPrefs.notifyUtilization50 : true,
    notifyUtilization80: typeof rawPrefs.notifyUtilization80 === 'boolean' ? rawPrefs.notifyUtilization80 : true,
    notifyLowAvailability:
      typeof rawPrefs.notifyLowAvailability === 'boolean' ? rawPrefs.notifyLowAvailability : true,
    notifyReserveIncomplete:
      typeof rawPrefs.notifyReserveIncomplete === 'boolean' ? rawPrefs.notifyReserveIncomplete : true,
    notifyPendingPayment:
      typeof rawPrefs.notifyPendingPayment === 'boolean' ? rawPrefs.notifyPendingPayment : true,
  };

  // Cards
  const cards: CrediControlBackupPayloadV2['cards'] = [];
  const cardIdSet = new Set<string>();
  for (const raw of obj.cards) {
    if (!raw || typeof raw !== 'object') continue;
    const c = raw as Record<string, unknown>;
    const id = sanitizeId(c.id, 'card');
    const name = clampString(c.name, FIELD_LIMITS.CARD_NAME_MAX);
    const bank = clampString(c.bank, FIELD_LIMITS.BANK_MAX);
    const digits = clampString(c.lastFourDigits ?? c.lastFour, 4);
    if (!name || !bank || !FIELD_LIMITS.LAST_FOUR_REGEX.test(digits)) {
      return { ok: false, error: 'Una de las tarjetas del respaldo tiene nombre, banco o dígitos inválidos.' };
    }
    const sensitiveErr = checkSensitiveFields([
      ['nombre de tarjeta', name],
      ['banco', bank],
    ]);
    if (sensitiveErr) return { ok: false, error: sensitiveErr };

    const creditLimitMinor =
      typeof c.creditLimitMinor === 'number' && Number.isInteger(c.creditLimitMinor)
        ? c.creditLimitMinor
        : c.amountUnit === 'minor'
          ? Math.round(Number(c.creditLimit ?? 0))
          : toMinorUnits(Number(c.creditLimit ?? 0));
    const openingBalanceMinor =
      typeof c.openingBalanceMinor === 'number' && Number.isInteger(c.openingBalanceMinor)
        ? c.openingBalanceMinor
        : c.amountUnit === 'minor'
          ? Math.round(Number(c.openingBalance ?? 0))
          : toMinorUnits(Number(c.openingBalance ?? 0));

    if (creditLimitMinor <= 0 || openingBalanceMinor < 0 || openingBalanceMinor > creditLimitMinor) {
      return { ok: false, error: `Límite o balance inválido en la tarjeta "${name}".` };
    }

    const brand: CardBrand = CARD_BRANDS.includes(c.brand as CardBrand)
      ? (c.brand as CardBrand)
      : 'Visa';
    const status: CardStatus = CARD_STATUSES.includes(c.status as CardStatus)
      ? (c.status as CardStatus)
      : 'Activa';
    const color =
      typeof c.color === 'string' && FIELD_LIMITS.HEX_COLOR_REGEX.test(c.color)
        ? c.color
        : '#0F172A';
    const cutoffDay = Math.min(31, Math.max(1, Math.round(Number(c.cutoffDay ?? 15))));
    const paymentDueDay = Math.min(
      31,
      Math.max(1, Math.round(Number(c.paymentDueDay ?? c.dueDay ?? 5))),
    );

    cards.push({
      id,
      name,
      bank,
      brand,
      lastFour: digits,
      lastFourDigits: digits,
      creditLimit: fromMinorUnits(creditLimitMinor),
      openingBalance: fromMinorUnits(openingBalanceMinor),
      creditLimitMinor,
      openingBalanceMinor,
      amountUnit: 'minor',
      cutoffDay,
      dueDay: paymentDueDay,
      paymentDueDay,
      currency: asCurrency(c.currency, 'DOP'),
      annualInterestRate: Math.min(
        FIELD_LIMITS.ANNUAL_RATE_MAX,
        Math.max(0, Number(c.annualInterestRate ?? 0)),
      ),
      color,
      status,
    });
    cardIdSet.add(id);
  }

  // Transactions (v2 canonical or v1 expenses fallback)
  const transactions: CrediControlBackupPayloadV2['transactions'] = [];
  if (Array.isArray(obj.transactions)) {
    for (const raw of obj.transactions) {
      if (!raw || typeof raw !== 'object') continue;
      const t = raw as Record<string, unknown>;
      const cardId = String(t.cardId ?? '');
      if (!cardIdSet.has(cardId)) continue;
      const merchant = clampString(t.merchant, FIELD_LIMITS.MERCHANT_MAX, 'Comercio');
      const description = clampString(t.description, FIELD_LIMITS.DESCRIPTION_MAX, merchant);
      const notes = clampString(t.notes, FIELD_LIMITS.NOTES_MAX);
      const sensitiveErr = checkSensitiveFields([
        ['establecimiento', merchant],
        ['descripción', description],
        ['observaciones', notes],
      ]);
      if (sensitiveErr) return { ok: false, error: sensitiveErr };

      const amountMinor =
        typeof t.amountMinor === 'number' && Number.isInteger(t.amountMinor)
          ? t.amountMinor
          : toMinorUnits(Number(t.amount ?? 0));
      if (amountMinor <= 0 || amountMinor > FIELD_LIMITS.AMOUNT_MINOR_MAX) continue;
      const date = FIELD_LIMITS.ISO_DATE_REGEX.test(String(t.date ?? ''))
        ? String(t.date)
        : new Date().toISOString().slice(0, 10);
      const billingPeriod = FIELD_LIMITS.PERIOD_REGEX.test(String(t.billingPeriod ?? ''))
        ? String(t.billingPeriod)
        : date.slice(0, 7);

      const id = sanitizeId(t.id, 'tx');
      const idempotencyKey = sanitizeId(t.idempotencyKey ?? id, 'tx');
      const type: TransactionType = TRANSACTION_TYPES.includes(t.type as TransactionType)
        ? (t.type as TransactionType)
        : 'Compra';
      const status: LedgerStatus = LEDGER_STATUSES.includes(t.status as LedgerStatus)
        ? (t.status as LedgerStatus)
        : 'Contabilizado';
      const installmentCount = Math.min(
        FIELD_LIMITS.INSTALLMENTS_MAX,
        Math.max(1, Math.round(Number(t.installmentCount ?? 1))),
      );
      const installmentsPaid = Math.min(
        installmentCount,
        Math.max(0, Math.round(Number(t.installmentsPaid ?? 0))),
      );

      transactions.push({
        id,
        cardId,
        date,
        billingPeriod,
        merchant,
        description,
        category: EXPENSE_CATEGORIES.includes(t.category as (typeof EXPENSE_CATEGORIES)[number])
          ? (t.category as LedgerTransaction['category'])
          : 'Otros',
        amountMinor,
        currency: asCurrency(t.currency, 'DOP'),
        type,
        direction: t.direction === 'credit' ? 'credit' : 'charge',
        status,
        installmentCount,
        installmentsPaid,
        idempotencyKey,
        ...(typeof t.relatedTransactionId === 'string' &&
        FIELD_LIMITS.SAFE_ID_REGEX.test(t.relatedTransactionId)
          ? { relatedTransactionId: t.relatedTransactionId }
          : {}),
        notes,
        amountUnit: 'minor',
        sourceCollection: 'transactions',
      });
    }
  } else if (Array.isArray(obj.expenses)) {
    for (const raw of obj.expenses) {
      if (!raw || typeof raw !== 'object') continue;
      const e = raw as Record<string, unknown>;
      const cardId = String(e.cardId ?? '');
      if (!cardIdSet.has(cardId)) continue;
      const merchant = clampString(e.merchant, FIELD_LIMITS.MERCHANT_MAX, 'Comercio');
      const description = clampString(e.description, FIELD_LIMITS.DESCRIPTION_MAX, merchant);
      const notes = clampString(e.notes, FIELD_LIMITS.NOTES_MAX);
      const sensitiveErr = checkSensitiveFields([
        ['establecimiento', merchant],
        ['descripción', description],
        ['observaciones', notes],
      ]);
      if (sensitiveErr) return { ok: false, error: sensitiveErr };

      const converted = expenseToLedgerTransaction({
        id: sanitizeId(e.id, 'tx'),
        ownerId: 'local',
        cardId,
        date: FIELD_LIMITS.ISO_DATE_REGEX.test(String(e.date ?? ''))
          ? String(e.date)
          : new Date().toISOString().slice(0, 10),
        billingPeriod: FIELD_LIMITS.PERIOD_REGEX.test(String(e.billingPeriod ?? ''))
          ? String(e.billingPeriod)
          : String(e.date ?? '').slice(0, 7) || new Date().toISOString().slice(0, 7),
        merchant,
        description,
        category: EXPENSE_CATEGORIES.includes(e.category as (typeof EXPENSE_CATEGORIES)[number])
          ? (e.category as LedgerTransaction['category'])
          : 'Otros',
        amount: Math.max(0.01, Number(e.amount ?? 0)),
        currency: asCurrency(e.currency, 'DOP'),
        type: 'Compra',
        installments: Math.max(1, Math.round(Number(e.installments ?? 1))),
        notes,
      });
      transactions.push({
        id: converted.id,
        cardId: converted.cardId,
        date: converted.date,
        billingPeriod: converted.billingPeriod,
        merchant: converted.merchant,
        description: converted.description,
        category: converted.category,
        amountMinor: converted.amountMinor,
        currency: converted.currency,
        type: converted.type,
        direction: converted.direction,
        status: converted.status,
        installmentCount: converted.installmentCount,
        installmentsPaid: converted.installmentsPaid,
        idempotencyKey: converted.idempotencyKey,
        notes: converted.notes,
        amountUnit: 'minor',
        sourceCollection: 'transactions',
      });
    }
  }

  // Payments (supports both v2 and v1)
  const payments: CrediControlBackupPayloadV2['payments'] = [];
  if (Array.isArray(obj.payments)) {
    for (const raw of obj.payments) {
      if (!raw || typeof raw !== 'object') continue;
      const p = raw as Record<string, unknown>;
      const cardId = String(p.cardId ?? '');
      if (!cardIdSet.has(cardId)) continue;
      const method = clampString(p.method, FIELD_LIMITS.METHOD_MAX, 'Transferencia bancaria');
      const sourceAccount = clampString(p.sourceAccount, FIELD_LIMITS.METHOD_MAX, 'Cuenta bancaria');
      const reference = clampString(p.reference, FIELD_LIMITS.REFERENCE_MAX);
      const notes = clampString(p.notes, FIELD_LIMITS.NOTES_MAX);
      const sensitiveErr = checkSensitiveFields([
        ['método de pago', method],
        ['cuenta de origen', sourceAccount],
        ['referencia', reference],
        ['observaciones', notes],
      ]);
      if (sensitiveErr) return { ok: false, error: sensitiveErr };

      if (typeof p.amountMinor === 'number' && Number.isInteger(p.amountMinor)) {
        if (p.amountMinor <= 0 || p.amountMinor > FIELD_LIMITS.AMOUNT_MINOR_MAX) continue;
        const id = sanitizeId(p.id, 'pay');
        const date = FIELD_LIMITS.ISO_DATE_REGEX.test(String(p.date ?? ''))
          ? String(p.date)
          : new Date().toISOString().slice(0, 10);
        const billingPeriod = FIELD_LIMITS.PERIOD_REGEX.test(String(p.billingPeriod ?? ''))
          ? String(p.billingPeriod)
          : date.slice(0, 7);
        const status: LedgerStatus = LEDGER_STATUSES.includes(p.status as LedgerStatus)
          ? (p.status as LedgerStatus)
          : 'Contabilizado';
        payments.push({
          id,
          cardId,
          date,
          billingPeriod,
          amountMinor: p.amountMinor,
          currency: asCurrency(p.currency, 'DOP'),
          method,
          sourceAccount,
          reference,
          status,
          idempotencyKey: sanitizeId(p.idempotencyKey ?? id, 'pay'),
          notes,
          amountUnit: 'minor',
        });
      } else {
        const amt = Number(p.amount ?? 0);
        if (!Number.isFinite(amt) || amt <= 0) continue;
        const conv = paymentToLedgerPayment({
          id: sanitizeId(p.id, 'pay'),
          ownerId: 'local',
          cardId,
          date: FIELD_LIMITS.ISO_DATE_REGEX.test(String(p.date ?? ''))
            ? String(p.date)
            : new Date().toISOString().slice(0, 10),
          billingPeriod: FIELD_LIMITS.PERIOD_REGEX.test(String(p.billingPeriod ?? ''))
            ? String(p.billingPeriod)
            : new Date().toISOString().slice(0, 7),
          amount: amt,
          currency: asCurrency(p.currency, 'DOP'),
          method,
          reference,
          notes,
        });
        payments.push({
          id: conv.id,
          cardId: conv.cardId,
          date: conv.date,
          billingPeriod: conv.billingPeriod,
          amountMinor: conv.amountMinor,
          currency: conv.currency,
          method: conv.method,
          sourceAccount: conv.sourceAccount,
          reference: conv.reference,
          status: conv.status,
          idempotencyKey: conv.idempotencyKey,
          notes: conv.notes,
          amountUnit: 'minor',
        });
      }
    }
  }

  // Statement records (v2)
  const statementRecords: CrediControlBackupPayloadV2['statementRecords'] = [];
  let hadAttachments = false;
  if (Array.isArray(obj.statementRecords)) {
    for (const raw of obj.statementRecords) {
      if (!raw || typeof raw !== 'object') continue;
      const s = raw as Record<string, unknown>;
      const cardId = String(s.cardId ?? '');
      if (!cardIdSet.has(cardId)) continue;
      const notes = clampString(s.notes, FIELD_LIMITS.NOTES_MAX);
      const sensitiveErr = checkSensitiveFields([['notas del estado de cuenta', notes]]);
      if (sensitiveErr) return { ok: false, error: sensitiveErr };
      if (s.attachment) hadAttachments = true;

      const recStatus: ReconciliationStatus =
        s.reconciliationStatus === 'reconciled' || s.reconciliationStatus === 'in_review'
          ? s.reconciliationStatus
          : 'pending';
      statementRecords.push({
        id: sanitizeId(s.id, 'stmt'),
        cardId,
        period: FIELD_LIMITS.PERIOD_REGEX.test(String(s.period ?? ''))
          ? String(s.period)
          : new Date().toISOString().slice(0, 7),
        currency: asCurrency(s.currency, 'DOP'),
        cycleStartDate: FIELD_LIMITS.ISO_DATE_REGEX.test(String(s.cycleStartDate ?? ''))
          ? String(s.cycleStartDate)
          : String(s.cutoffDate ?? new Date().toISOString().slice(0, 10)),
        cutoffDate: FIELD_LIMITS.ISO_DATE_REGEX.test(String(s.cutoffDate ?? ''))
          ? String(s.cutoffDate)
          : new Date().toISOString().slice(0, 10),
        dueDate: FIELD_LIMITS.ISO_DATE_REGEX.test(String(s.dueDate ?? ''))
          ? String(s.dueDate)
          : new Date().toISOString().slice(0, 10),
        datesConfirmedFromBank: Boolean(s.datesConfirmedFromBank),
        previousBalanceMinor: Math.max(0, Math.round(Number(s.previousBalanceMinor ?? 0))),
        bankPurchasesMinor: Math.max(0, Math.round(Number(s.bankPurchasesMinor ?? 0))),
        bankPaymentsMinor: Math.max(0, Math.round(Number(s.bankPaymentsMinor ?? 0))),
        bankCreditsMinor: Math.max(0, Math.round(Number(s.bankCreditsMinor ?? 0))),
        bankInterestMinor: Math.max(0, Math.round(Number(s.bankInterestMinor ?? 0))),
        bankFeesMinor: Math.max(0, Math.round(Number(s.bankFeesMinor ?? 0))),
        bankBalanceAtCutoffMinor: Math.max(0, Math.round(Number(s.bankBalanceAtCutoffMinor ?? 0))),
        minimumPaymentMinor:
          s.minimumPaymentMinor === null || s.minimumPaymentMinor === undefined
            ? null
            : Math.max(0, Math.round(Number(s.minimumPaymentMinor))),
        fullPaymentToAvoidInterestMinor:
          s.fullPaymentToAvoidInterestMinor === null ||
          s.fullPaymentToAvoidInterestMinor === undefined
            ? null
            : Math.max(0, Math.round(Number(s.fullPaymentToAvoidInterestMinor))),
        reconciliationStatus: recStatus,
        unidentifiedItems: Array.isArray(s.unidentifiedItems)
          ? (s.unidentifiedItems as StatementRecord['unidentifiedItems']).slice(0, 50)
          : [],
        attachment: null,
        reconciledSnapshot:
          s.reconciledSnapshot && typeof s.reconciledSnapshot === 'object'
            ? (s.reconciledSnapshot as StatementRecord['reconciledSnapshot'])
            : null,
        reconciledAt: typeof s.reconciledAt === 'string' ? s.reconciledAt.slice(0, 40) : null,
        notes,
        amountUnit: 'minor',
      });
    }
  }
  if (hadAttachments) {
    warnings.push(
      'Los archivos PDF adjuntos a estados de cuenta se almacenan en Cloud Storage y deben adjuntarse manualmente tras restaurar.',
    );
  }

  // Budgets
  const budgets: CrediControlBackupPayloadV2['budgets'] = [];
  if (Array.isArray(obj.budgets)) {
    for (const raw of obj.budgets) {
      if (!raw || typeof raw !== 'object') continue;
      const b = raw as Record<string, unknown>;
      const limitAmount = Number(b.limitAmount ?? 0);
      if (!Number.isFinite(limitAmount) || limitAmount <= 0 || limitAmount > FIELD_LIMITS.AMOUNT_MAX) {
        continue;
      }
      budgets.push({
        id: sanitizeId(b.id, 'bud'),
        category: EXPENSE_CATEGORIES.includes(b.category as (typeof EXPENSE_CATEGORIES)[number])
          ? (b.category as MonthlyBudget['category'])
          : 'Otros',
        month: FIELD_LIMITS.PERIOD_REGEX.test(String(b.month ?? ''))
          ? String(b.month)
          : new Date().toISOString().slice(0, 7),
        currency: asCurrency(b.currency, 'DOP'),
        limitAmount,
      });
    }
  }

  // Incomes
  const incomes: CrediControlBackupPayloadV2['incomes'] = [];
  if (Array.isArray(obj.incomes)) {
    for (const raw of obj.incomes) {
      if (!raw || typeof raw !== 'object') continue;
      const inc = raw as Record<string, unknown>;
      const name = clampString(inc.name, 80, 'Ingreso');
      const description = clampString(inc.description, 160);
      const sensitiveErr = checkSensitiveFields([
        ['nombre de ingreso', name],
        ['descripción de ingreso', description],
      ]);
      if (sensitiveErr) return { ok: false, error: sensitiveErr };

      const amountMinor = Math.round(Number(inc.amountMinor ?? 0));
      if (amountMinor <= 0 || amountMinor > FIELD_LIMITS.AMOUNT_MINOR_MAX) continue;
      const date = FIELD_LIMITS.ISO_DATE_REGEX.test(String(inc.date ?? ''))
        ? String(inc.date)
        : new Date().toISOString().slice(0, 10);
      const id = sanitizeId(inc.id, 'inc');
      incomes.push({
        id,
        name,
        category: INCOME_CATEGORIES.includes(inc.category as IncomeCategory)
          ? (inc.category as IncomeCategory)
          : 'Otros',
        amountMinor,
        currency: asCurrency(inc.currency, 'DOP'),
        date,
        billingPeriod: FIELD_LIMITS.PERIOD_REGEX.test(String(inc.billingPeriod ?? ''))
          ? String(inc.billingPeriod)
          : date.slice(0, 7),
        frequency: INCOME_FREQUENCIES.includes(inc.frequency as IncomeFrequency)
          ? (inc.frequency as IncomeFrequency)
          : 'Único',
        description,
        status: INCOME_STATUSES.includes(inc.status as IncomeStatus)
          ? (inc.status as IncomeStatus)
          : 'Recibido',
        reconciled: Boolean(inc.reconciled),
        idempotencyKey: sanitizeId(inc.idempotencyKey ?? id, 'inc'),
        amountUnit: 'minor',
      });
    }
  }

  // Reserves
  const reserves: CrediControlBackupPayloadV2['reserves'] = [];
  if (Array.isArray(obj.reserves)) {
    for (const raw of obj.reserves) {
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      const cardId = String(r.cardId ?? '');
      if (!cardIdSet.has(cardId)) continue;
      const name = clampString(r.name, 80, 'Reserva');
      const notes = clampString(r.notes, FIELD_LIMITS.NOTES_MAX);
      const sensitiveErr = checkSensitiveFields([
        ['nombre de reserva', name],
        ['notas de reserva', notes],
      ]);
      if (sensitiveErr) return { ok: false, error: sensitiveErr };

      const targetAmountMinor = Math.round(Number(r.targetAmountMinor ?? 0));
      const accumulatedAmountMinor = Math.min(
        FIELD_LIMITS.AMOUNT_MINOR_MAX,
        Math.max(0, Math.round(Number(r.accumulatedAmountMinor ?? 0))),
      );
      if (targetAmountMinor <= 0 || targetAmountMinor > FIELD_LIMITS.AMOUNT_MINOR_MAX) continue;
      reserves.push({
        id: sanitizeId(r.id, 'res'),
        name,
        cardId,
        targetAmountMinor,
        accumulatedAmountMinor,
        currency: asCurrency(r.currency, 'DOP'),
        targetDate: FIELD_LIMITS.ISO_DATE_REGEX.test(String(r.targetDate ?? ''))
          ? String(r.targetDate)
          : new Date().toISOString().slice(0, 10),
        status: RESERVE_STATUSES.includes(r.status as ReserveStatus)
          ? (r.status as ReserveStatus)
          : 'Activa',
        notes,
        amountUnit: 'minor',
      });
    }
  }

  const exportedAt = typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString();
  const payload: CrediControlBackupPayloadV2 = {
    version: 2,
    app: 'CrediControl',
    exportedAt,
    preferences,
    cards,
    transactions,
    payments,
    statementRecords,
    budgets,
    incomes,
    reserves,
  };

  return {
    ok: true,
    data: payload,
    summary: {
      version,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : null,
      cards: cards.length,
      transactions: transactions.length,
      payments: payments.length,
      statements: statementRecords.length,
      budgets: budgets.length,
      incomes: incomes.length,
      reserves: reserves.length,
    },
    warnings,
  };
}
