import type { Currency } from './card';
import type { LedgerPayment, LedgerTransaction } from './transaction';

export type ReconciliationStatus = 'pending' | 'in_review' | 'reconciled';

export type UnidentifiedItemStatus = 'pending_investigation' | 'resolved';

export type StatementAuditAction =
  | 'created'
  | 'updated'
  | 'dates_adjusted'
  | 'reconciled'
  | 'reopened'
  | 'unidentified_updated'
  | 'document_attached'
  | 'document_removed';

export interface UnidentifiedMovement {
  id: string;
  description: string;
  date: string; // YYYY-MM-DD
  amountMinor: number; // Always positive integer centavos
  direction: 'charge' | 'credit';
  status: UnidentifiedItemStatus;
  notes: string;
}

export interface StatementAttachment {
  fileName: string;
  storagePath: string; // Empty when local-only demo preview
  downloadUrl: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string; // ISO string
  isLocalPreview?: boolean;
}

export interface StatementSnapshot {
  cycleStartDate: string;
  cutoffDate: string;
  dueDate: string;
  previousBalanceMinor: number;
  bankPurchasesMinor: number;
  bankPaymentsMinor: number;
  bankCreditsMinor: number;
  bankInterestMinor: number;
  bankFeesMinor: number;
  bankBalanceAtCutoffMinor: number;
  systemBalanceAtCutoffMinor: number;
  differenceMinor: number;
  minimumPaymentMinor: number | null;
  fullPaymentToAvoidInterestMinor: number | null;
  capturedAt: string;
}

export interface StatementRecord {
  id: string;
  ownerId: string;
  cardId: string;
  period: string; // YYYY-MM
  currency: Currency;
  /** Exact cycle dates — editable to match the bank's official statement. */
  cycleStartDate: string; // YYYY-MM-DD
  cutoffDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  /** True when user explicitly confirmed/edited dates from bank PDF (not estimated from card defaults). */
  datesConfirmedFromBank: boolean;
  // All monetary amounts stored in exact integer minor units (centavos)
  previousBalanceMinor: number;
  bankPurchasesMinor: number;
  bankPaymentsMinor: number;
  bankCreditsMinor: number;
  bankInterestMinor: number;
  bankFeesMinor: number;
  bankBalanceAtCutoffMinor: number;
  /** NEVER invented — null until explicitly provided from official bank statement. */
  minimumPaymentMinor: number | null;
  fullPaymentToAvoidInterestMinor: number | null;
  reconciliationStatus: ReconciliationStatus;
  unidentifiedItems: UnidentifiedMovement[];
  attachment: StatementAttachment | null;
  reconciledSnapshot: StatementSnapshot | null;
  reconciledAt: string | null;
  notes: string;
  amountUnit: 'minor';
  isLegacyV1?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StatementAuditEntry {
  id: string;
  ownerId: string;
  statementId: string;
  action: StatementAuditAction;
  reason: string;
  previousStatus?: ReconciliationStatus;
  newStatus?: ReconciliationStatus;
  previousBalanceMinor?: number;
  newBalanceMinor?: number;
  previousCutoffDate?: string;
  newCutoffDate?: string;
  createdAt?: unknown;
}

export interface ClassifiedCycleMovements {
  /** Exact cycle window used for classification. */
  cycleStartDate: string;
  cutoffDate: string;
  dueDate: string;
  /** True if dates come from an explicit statement record rather than habitual card days. */
  isOfficialCycleDates: boolean;
  /** 1. Pending movements (do NOT impact posted cutoff balance). */
  pendingTransactions: LedgerTransaction[];
  pendingPayments: LedgerPayment[];
  /** 2. Posted movements inside [cycleStartDate, cutoffDate]. */
  postedCycleTransactions: LedgerTransaction[];
  postedCyclePayments: LedgerPayment[];
  /** 3. Posted charges/credits occurring strictly AFTER cutoffDate. */
  postCutoffTransactions: LedgerTransaction[];
  /** 4. Posted payments occurring strictly AFTER cutoffDate. */
  postCutoffPayments: LedgerPayment[];
  /** 5. Reversed movements (excluded from balances, retained for audit). */
  reversedTransactions: LedgerTransaction[];
  reversedPayments: LedgerPayment[];
}

export interface StatementCycleCalculationMinor {
  cardId: string;
  period: string;
  currency: Currency;
  cycleStartDate: string;
  cutoffDate: string;
  dueDate: string;
  isOfficialCycleDates: boolean;
  /** Live current card balance across ALL posted history (distinct from statement cutoff balance!). */
  liveCardBalanceMinor: number;
  /** Prior balance entering this cycle. */
  previousBalanceMinor: number;
  // System-calculated posted totals strictly within [cycleStartDate, cutoffDate]
  purchasesMinor: number;
  cashAdvancesMinor: number;
  interestMinor: number;
  feesMinor: number;
  creditsMinor: number;
  paymentsMinor: number;
  /** Computed cutoff balance = prev + purchases + cashAdvances + interest + fees - credits - payments. */
  computedBalanceAtCutoffMinor: number;
  // Post-cutoff live activity deltas (strictly AFTER cutoffDate)
  postCutoffNetChargesMinor: number;
  postCutoffPaymentsMinor: number;
  /** Pending counts/amounts shown separately (never included in balances). */
  pendingChargesMinor: number;
  pendingPaymentsMinor: number;
  // Reconciliation comparison against official statement (when saved)
  statement: StatementRecord | null;
  differenceMinor: number | null;
  purchasesDiffMinor: number | null;
  paymentsDiffMinor: number | null;
  creditsDiffMinor: number | null;
  interestDiffMinor: number | null;
  feesDiffMinor: number | null;
  unidentifiedNetMinor: number;
  unresolvedUnidentifiedCount: number;
  /** Net unexplained gap after accounting for registered unidentified items. */
  unexplainedDifferenceMinor: number | null;
  classified: ClassifiedCycleMovements;
}

export const RECONCILIATION_STATUS_LABELS: Record<ReconciliationStatus, string> = {
  pending: 'Pendiente',
  in_review: 'En investigación',
  reconciled: 'Conciliado',
};

export const STATEMENT_AUDIT_ACTION_LABELS: Record<StatementAuditAction, string> = {
  created: 'Estado registrado',
  updated: 'Datos actualizados',
  dates_adjusted: 'Fechas de ciclo ajustadas',
  reconciled: 'Conciliado y respaldado',
  reopened: 'Reabierto para revisión',
  unidentified_updated: 'Partidas no identificadas actualizadas',
  document_attached: 'PDF adjuntado',
  document_removed: 'PDF eliminado',
};

export const PDF_UPLOAD_LIMITS = {
  MAX_BYTES: 15 * 1024 * 1024, // 15 MB
  ALLOWED_MIME: 'application/pdf',
} as const;
