import {
  CARD_BRANDS,
  CARD_STATUSES,
  CURRENCIES,
  FIELD_LIMITS,
  type CardAlertLevel,
  type CardFilterState,
  type CreditCard,
  type Currency,
} from '../types/finance';
import { detectSensitiveFinancialData } from './security';

export const MINOR_UNIT_FACTOR = 100;

/**
 * Converts a major-unit monetary value (e.g. 1250.50) into exact integer minor units (125050).
 */
export function toMinorUnits(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round((amount + Number.EPSILON) * MINOR_UNIT_FACTOR);
}

/**
 * Converts integer minor units (centavos) back into major units for display.
 */
export function fromMinorUnits(minor: number): number {
  if (!Number.isFinite(minor)) return 0;
  return Math.round(minor) / MINOR_UNIT_FACTOR;
}

/**
 * Parses a decimal string from an input field into exact integer minor units without floating-point drift.
 * Accepts "1250", "1250.5", "1250.50", or "1250,50". Returns null when invalid.
 */
export function parseMoneyInputToMinor(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (!cleaned) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;

  const isNegative = cleaned.startsWith('-');
  const unsigned = isNegative ? cleaned.slice(1) : cleaned;
  const [intPart, fracPart = ''] = unsigned.split('.');
  const centsStr = fracPart.padEnd(2, '0');
  const units = Number(intPart);
  const cents = Number(centsStr);
  if (!Number.isSafeInteger(units) || !Number.isSafeInteger(cents)) return null;

  const totalMinor = units * MINOR_UNIT_FACTOR + cents;
  if (!Number.isSafeInteger(totalMinor)) return null;
  return isNegative ? -totalMinor : totalMinor;
}

export interface MinorAvailabilityResult {
  limitMinor: number;
  usedMinor: number;
  availableMinor: number;
  utilizationPercent: number;
  availablePercent: number;
}

/**
 * Integer-only availability and utilization calculations.
 */
export function calculateCardAvailabilityMinor(
  limitMinor: number,
  usedMinor: number,
): MinorAvailabilityResult {
  const safeLimit = Math.max(0, Math.round(limitMinor));
  const safeUsed = Math.round(usedMinor);
  const availableMinor = safeLimit - safeUsed;

  if (safeLimit === 0) {
    return {
      limitMinor: 0,
      usedMinor: safeUsed,
      availableMinor,
      utilizationPercent: 0,
      availablePercent: 0,
    };
  }

  // Basis points (0.01%) using integer math for deterministic rounding
  const utilBasisPoints = Math.round((safeUsed * 10000) / safeLimit);
  const utilizationPercent = utilBasisPoints / 100;
  const availablePercent = Math.round((availableMinor * 10000) / safeLimit) / 100;

  return {
    limitMinor: safeLimit,
    usedMinor: safeUsed,
    availableMinor,
    utilizationPercent,
    availablePercent,
  };
}

export interface UtilizationWarning {
  level: CardAlertLevel;
  label: string;
  detail: string;
  isCritical: boolean;
}

/**
 * Evaluates Phase 2 warning thresholds:
 * - Available credit < 10% (highest priority)
 * - Utilization > 80%
 * - Utilization > 50%
 */
export function getUtilizationWarnings(
  limitMinor: number,
  usedMinor: number,
): UtilizationWarning[] {
  if (limitMinor <= 0) return [];
  const stats = calculateCardAvailabilityMinor(limitMinor, usedMinor);
  const warnings: UtilizationWarning[] = [];

  if (stats.availablePercent < 10) {
    warnings.push({
      level: 'critical10',
      label: 'Disponibilidad < 10%',
      detail: `Crédito disponible inferior al 10% (${stats.availablePercent.toFixed(1)}% libre).`,
      isCritical: true,
    });
  }

  if (stats.utilizationPercent > 80) {
    warnings.push({
      level: 'warning80',
      label: 'Utilización > 80%',
      detail: `Has utilizado el ${stats.utilizationPercent.toFixed(1)}% del límite autorizado.`,
      isCritical: true,
    });
  } else if (stats.utilizationPercent > 50) {
    warnings.push({
      level: 'warning50',
      label: 'Utilización > 50%',
      detail: `La tarjeta supera el 50% de uso (${stats.utilizationPercent.toFixed(1)}%).`,
      isCritical: false,
    });
  }

  return warnings;
}

export function getPrimaryUtilizationAlertLevel(
  limitMinor: number,
  usedMinor: number,
): CardAlertLevel {
  const warnings = getUtilizationWarnings(limitMinor, usedMinor);
  if (warnings.some((w) => w.level === 'critical10')) return 'critical10';
  if (warnings.some((w) => w.level === 'warning80')) return 'warning80';
  if (warnings.some((w) => w.level === 'warning50')) return 'warning50';
  return 'ok';
}

export interface CardValidationInput {
  name: string;
  bank: string;
  brand: string;
  lastFourDigits: string;
  creditLimitRaw: string;
  openingBalanceRaw: string;
  currency: string;
  cutoffDayRaw: string;
  paymentDueDayRaw: string;
  annualInterestRateRaw: string;
  color: string;
  status: string;
}

export interface CardValidationResult {
  errors: Record<string, string>;
  creditLimitMinor: number | null;
  openingBalanceMinor: number | null;
  cutoffDay: number | null;
  paymentDueDay: number | null;
  annualInterestRate: number | null;
}

/**
 * Strict Phase 2 form validation:
 * - creditLimit > 0
 * - 0 <= openingBalance <= creditLimit
 * - lastFourDigits numeric (4 digits)
 * - cutoffDay & paymentDueDay integers 1..31
 * - annualInterestRate >= 0 (max 200)
 */
export function validateCardForm(input: CardValidationInput): CardValidationResult {
  const errors: Record<string, string> = {};
  const name = input.name.trim();
  const bank = input.bank.trim();
  const digits = input.lastFourDigits.trim();

  if (!name || name.length > FIELD_LIMITS.CARD_NAME_MAX) {
    errors.name = `Ingresa un nombre personalizado (1 a ${FIELD_LIMITS.CARD_NAME_MAX} caracteres).`;
  } else {
    const sensName = detectSensitiveFinancialData(name);
    if (sensName.hasSensitiveData) errors.name = sensName.reason!;
  }
  if (!bank || bank.length > FIELD_LIMITS.BANK_MAX) {
    errors.bank = `Ingresa el banco emisor (1 a ${FIELD_LIMITS.BANK_MAX} caracteres).`;
  } else {
    const sensBank = detectSensitiveFinancialData(bank);
    if (sensBank.hasSensitiveData) errors.bank = sensBank.reason!;
  }
  if (!CARD_BRANDS.includes(input.brand as never)) {
    errors.brand = 'Selecciona una marca de tarjeta válida.';
  }
  if (!FIELD_LIMITS.LAST_FOUR_REGEX.test(digits)) {
    errors.lastFourDigits =
      'Ingresa exactamente los últimos 4 dígitos numéricos (nunca el número completo).';
  }
  if (!CURRENCIES.includes(input.currency as never)) {
    errors.currency = 'Selecciona DOP o USD.';
  }

  const creditLimitMinor = parseMoneyInputToMinor(input.creditLimitRaw);
  if (
    creditLimitMinor === null ||
    creditLimitMinor <= 0 ||
    creditLimitMinor > FIELD_LIMITS.AMOUNT_MINOR_MAX
  ) {
    errors.creditLimit = 'El límite de crédito debe ser mayor que cero.';
  }

  const openingStr = input.openingBalanceRaw.trim() === '' ? '0' : input.openingBalanceRaw;
  const openingBalanceMinor = parseMoneyInputToMinor(openingStr);
  if (
    openingBalanceMinor === null ||
    openingBalanceMinor < 0 ||
    openingBalanceMinor > FIELD_LIMITS.AMOUNT_MINOR_MAX
  ) {
    errors.openingBalance = 'El balance inicial no puede ser negativo.';
  } else if (creditLimitMinor !== null && creditLimitMinor > 0 && openingBalanceMinor > creditLimitMinor) {
    errors.openingBalance = 'El balance inicial no puede superar el límite de crédito.';
  }

  const cutoffNum = Number(input.cutoffDayRaw);
  const cutoffDay =
    input.cutoffDayRaw.trim() !== '' && Number.isInteger(cutoffNum) ? cutoffNum : null;
  if (cutoffDay === null || cutoffDay < 1 || cutoffDay > 31) {
    errors.cutoffDay = 'El día de corte debe ser un número entero entre 1 y 31.';
  }

  const dueNum = Number(input.paymentDueDayRaw);
  const paymentDueDay =
    input.paymentDueDayRaw.trim() !== '' && Number.isInteger(dueNum) ? dueNum : null;
  if (paymentDueDay === null || paymentDueDay < 1 || paymentDueDay > 31) {
    errors.paymentDueDay = 'El día de pago debe ser un número entero entre 1 y 31.';
  }

  const rateStr = input.annualInterestRateRaw.trim() === '' ? '0' : input.annualInterestRateRaw;
  const rateNum = Number(rateStr.replace(',', '.'));
  const annualInterestRate = Number.isFinite(rateNum) ? rateNum : null;
  if (
    annualInterestRate === null ||
    annualInterestRate < 0 ||
    annualInterestRate > FIELD_LIMITS.ANNUAL_RATE_MAX
  ) {
    errors.annualInterestRate = `La tasa anual no puede ser negativa (0% a ${FIELD_LIMITS.ANNUAL_RATE_MAX}%).`;
  }

  if (!FIELD_LIMITS.HEX_COLOR_REGEX.test(input.color)) {
    errors.color = 'Selecciona un color identificador válido.';
  }
  if (!CARD_STATUSES.includes(input.status as never)) {
    errors.status = 'Selecciona un estado válido.';
  }

  return {
    errors,
    creditLimitMinor,
    openingBalanceMinor,
    cutoffDay,
    paymentDueDay,
    annualInterestRate,
  };
}

export function validateAdjustmentReasonAndAmount(
  targetBalanceRaw: string,
  reason: string,
  creditLimitMinor: number,
): {
  errors: Record<string, string>;
  targetBalanceMinor: number | null;
} {
  const errors: Record<string, string> = {};
  const targetBalanceMinor = parseMoneyInputToMinor(targetBalanceRaw);
  if (
    targetBalanceMinor === null ||
    targetBalanceMinor < 0 ||
    targetBalanceMinor > FIELD_LIMITS.AMOUNT_MINOR_MAX
  ) {
    errors.targetBalance = 'Ingresa un balance válido mayor o igual a 0.';
  } else if (creditLimitMinor > 0 && targetBalanceMinor > creditLimitMinor) {
    errors.targetBalance = 'El balance ajustado no puede superar el límite de crédito.';
  }

  const trimmedReason = reason.trim();
  if (trimmedReason.length < 5 || trimmedReason.length > FIELD_LIMITS.ADJUSTMENT_REASON_MAX) {
    errors.reason = `Describe el motivo del ajuste (5 a ${FIELD_LIMITS.ADJUSTMENT_REASON_MAX} caracteres).`;
  } else {
    const sensReason = detectSensitiveFinancialData(trimmedReason);
    if (sensReason.hasSensitiveData) errors.reason = sensReason.reason!;
  }

  return { errors, targetBalanceMinor };
}

export interface CardWithBalance {
  card: CreditCard;
  limitMinor: number;
  usedMinor: number;
  availableMinor: number;
  utilizationPercent: number;
}

/**
 * Pure filter + sort pipeline for the Cards list view.
 */
export function filterAndSortCards<T extends CardWithBalance>(
  items: T[],
  filters: CardFilterState,
): T[] {
  const query = filters.search.trim().toLowerCase();

  const filtered = items.filter(({ card }) => {
    if (filters.currency !== 'ALL' && card.currency !== filters.currency) return false;
    if (filters.status !== 'ALL' && card.status !== filters.status) return false;
    if (filters.bank !== 'ALL' && card.bank.toLowerCase() !== filters.bank.toLowerCase()) {
      return false;
    }
    if (query) {
      const digits = card.lastFourDigits || card.lastFour;
      const haystack = `${card.name} ${card.bank} ${card.brand} ${digits} ${card.currency}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (filters.sortBy) {
      case 'limit_desc':
        return b.limitMinor - a.limitMinor;
      case 'limit_asc':
        return a.limitMinor - b.limitMinor;
      case 'balance_desc':
        return b.usedMinor - a.usedMinor;
      case 'balance_asc':
        return a.usedMinor - b.usedMinor;
      case 'name_asc':
      default:
        return a.card.name.localeCompare(b.card.name, 'es');
    }
  });
}

export interface CardCurrencyTotalsMinor {
  currency: Currency;
  cardCount: number;
  activeCount: number;
  totalLimitMinor: number;
  totalBalanceMinor: number;
  totalAvailableMinor: number;
  utilizationPercent: number;
}

/**
 * Computes exact minor-unit totals separated strictly by currency (DOP vs USD).
 */
export function getCardTotalsByCurrencyMinor(
  items: CardWithBalance[],
): Record<Currency, CardCurrencyTotalsMinor> {
  const out = {} as Record<Currency, CardCurrencyTotalsMinor>;

  for (const currency of CURRENCIES) {
    const group = items.filter((item) => item.card.currency === currency);
    let totalLimitMinor = 0;
    let totalBalanceMinor = 0;
    let activeCount = 0;

    for (const item of group) {
      totalLimitMinor += item.limitMinor;
      totalBalanceMinor += Math.max(0, item.usedMinor);
      if (item.card.status === 'Activa') activeCount += 1;
    }

    const avail = calculateCardAvailabilityMinor(totalLimitMinor, totalBalanceMinor);
    out[currency] = {
      currency,
      cardCount: group.length,
      activeCount,
      totalLimitMinor,
      totalBalanceMinor,
      totalAvailableMinor: avail.availableMinor,
      utilizationPercent: avail.utilizationPercent,
    };
  }

  return out;
}
