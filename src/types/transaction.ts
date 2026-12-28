import type { Currency } from './card';
import type { ExpenseCategory } from './finance';

export type LedgerStatus = 'Pendiente' | 'Contabilizado' | 'Revertido';

export type TransactionType =
  | 'Compra'
  | 'Avance de efectivo'
  | 'Comisión'
  | 'Interés'
  | 'Devolución'
  | 'Ajuste bancario'
  | 'Reverso';

export type TransactionDirection = 'charge' | 'credit';

export const LEDGER_STATUSES: LedgerStatus[] = ['Pendiente', 'Contabilizado', 'Revertido'];

export const TRANSACTION_TYPES: TransactionType[] = [
  'Compra',
  'Avance de efectivo',
  'Comisión',
  'Interés',
  'Devolución',
  'Ajuste bancario',
  'Reverso',
];

export const SOURCE_ACCOUNTS: string[] = [
  'Cuenta corriente principal',
  'Cuenta de ahorros principal',
  'Cuenta en dólares (USD)',
  'Efectivo / Depósito en ventanilla',
  'Otra cuenta bancaria',
];

export interface InstallmentItem {
  number: number;
  totalInstallments: number;
  period: string; // YYYY-MM
  dueDate: string; // YYYY-MM-DD (estimated based on card dueDay)
  amountMinor: number;
  paid: boolean;
}

export const RECEIPT_UPLOAD_LIMITS = {
  MAX_BYTES: 10 * 1024 * 1024, // 10 MB
  ALLOWED_MIMES: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const,
  ALLOWED_EXTENSIONS: ['.pdf', '.jpg', '.jpeg', '.png', '.webp'] as const,
  ACCEPT_ATTR: 'application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp',
} as const;

export interface TransactionReceipt {
  fileName: string;
  storagePath: string;
  downloadUrl: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  /** True only when created in local demo sandbox (never persisted to Firestore). */
  isLocalPreview?: boolean;
}

export interface LedgerTransaction {
  id: string;
  ownerId: string;
  cardId: string;
  date: string; // YYYY-MM-DD
  billingPeriod: string; // YYYY-MM
  merchant: string;
  description: string;
  category: ExpenseCategory;
  amountMinor: number; // Always positive integer centavos
  currency: Currency;
  type: TransactionType;
  direction: TransactionDirection; // 'charge' increases debt, 'credit' decreases debt
  status: LedgerStatus;
  installmentCount: number; // 1 = single payment, >1 = purchase in installments
  installmentsPaid: number; // 0..installmentCount
  idempotencyKey: string;
  relatedTransactionId?: string;
  receipt?: TransactionReceipt | null;
  notes: string;
  amountUnit: 'minor';
  sourceCollection?: 'transactions' | 'expenses';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LedgerPayment {
  id: string;
  ownerId: string;
  cardId: string;
  date: string; // YYYY-MM-DD
  billingPeriod: string; // YYYY-MM
  amountMinor: number; // Always positive integer centavos
  currency: Currency;
  method: string;
  sourceAccount: string;
  reference: string;
  status: LedgerStatus;
  idempotencyKey: string;
  receipt?: TransactionReceipt | null;
  notes: string;
  amountUnit: 'minor';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LedgerAuditEntry {
  id: string;
  ownerId: string;
  entityId: string;
  action:
    | 'created'
    | 'confirmed'
    | 'corrected'
    | 'reversed'
    | 'installment_updated'
    | 'receipt_attached'
    | 'receipt_removed';
  reason: string;
  previousStatus?: LedgerStatus;
  newStatus?: LedgerStatus;
  previousAmountMinor?: number;
  newAmountMinor?: number;
  createdAt?: unknown;
}

export type UnifiedLedgerKind = 'transaction' | 'payment';

export interface UnifiedLedgerEntry {
  key: string;
  id: string;
  kind: UnifiedLedgerKind;
  cardId: string;
  date: string;
  billingPeriod: string;
  merchant: string;
  description: string;
  category: string;
  typeLabel: string;
  amountMinor: number;
  signedEffectMinor: number; // + increases debt, - decreases debt
  currency: Currency;
  status: LedgerStatus;
  installmentCount: number;
  installmentsPaid: number;
  hasReceipt?: boolean;
  transaction?: LedgerTransaction;
  payment?: LedgerPayment;
}
