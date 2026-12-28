import type { Currency } from './card';

export type IncomeCategory =
  | 'Salario'
  | 'Honorarios'
  | 'Negocios'
  | 'Alquileres'
  | 'Ingresos extraordinarios'
  | 'Otros';

export type IncomeFrequency = 'Único' | 'Semanal' | 'Quincenal' | 'Mensual';

export type IncomeStatus = 'Pendiente' | 'Recibido';

export type ReserveStatus = 'Activa' | 'Completada' | 'Pausada' | 'Cerrada';

export type ReserveMovementType = 'contribution' | 'withdrawal' | 'utilization';

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'Salario',
  'Honorarios',
  'Negocios',
  'Alquileres',
  'Ingresos extraordinarios',
  'Otros',
];

export const INCOME_FREQUENCIES: IncomeFrequency[] = [
  'Único',
  'Semanal',
  'Quincenal',
  'Mensual',
];

export const INCOME_STATUSES: IncomeStatus[] = ['Pendiente', 'Recibido'];

export const RESERVE_STATUSES: ReserveStatus[] = [
  'Activa',
  'Completada',
  'Pausada',
  'Cerrada',
];

export interface IncomeRecord {
  id: string;
  ownerId: string;
  name: string;
  category: IncomeCategory;
  amountMinor: number; // Always positive integer centavos
  currency: Currency;
  date: string; // YYYY-MM-DD
  billingPeriod: string; // YYYY-MM
  frequency: IncomeFrequency;
  description: string;
  status: IncomeStatus;
  reconciled: boolean;
  idempotencyKey: string;
  amountUnit: 'minor';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IncomeAuditEntry {
  id: string;
  ownerId: string;
  entityId: string;
  action: 'created' | 'updated' | 'received' | 'reconciled';
  reason: string;
  previousStatus?: IncomeStatus;
  newStatus?: IncomeStatus;
  previousAmountMinor?: number;
  newAmountMinor?: number;
  createdAt?: unknown;
}

export interface ReserveRecord {
  id: string;
  ownerId: string;
  name: string;
  cardId: string;
  targetAmountMinor: number; // Positive integer centavos
  accumulatedAmountMinor: number; // Non-negative integer centavos
  currency: Currency;
  targetDate: string; // YYYY-MM-DD
  status: ReserveStatus;
  notes: string;
  amountUnit: 'minor';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReserveMovementRecord {
  id: string;
  ownerId: string;
  reserveId: string;
  type: ReserveMovementType;
  amountMinor: number; // Positive integer centavos
  currency: Currency;
  date: string; // YYYY-MM-DD
  cardId?: string;
  paymentId?: string; // Set when type === 'utilization'
  idempotencyKey: string;
  notes: string;
  amountUnit: 'minor';
  createdAt?: unknown;
}

export interface CurrencyFundsLedgerMinor {
  currency: Currency;
  /** All posted ('Recibido') incomes recorded in the internal ledger. */
  receivedIncomesMinor: number;
  /** Pending incomes (NOT included in available money). */
  pendingIncomesMinor: number;
  /** Monthly received incomes for the target period. */
  monthlyReceivedIncomesMinor: number;
  /** Monthly pending incomes for the target period. */
  monthlyPendingIncomesMinor: number;
  /** Monthly net card expenses (posted charges - posted credits). */
  monthlyExpensesMinor: number;
  /** Total posted card payments (including reserve-funded payments). */
  totalPostedPaymentsMinor: number;
  /** Current total accumulated across all reserves in this currency. */
  reservedMinor: number;
  /** Total sum of target amounts across active/paused reserves. */
  reserveTargetsMinor: number;
  /**
   * Internal available money NOT yet reserved or paid out:
   *   available = receivedIncomes - totalPostedPayments - reserved
   * Because reserve-funded payments simultaneously reduce `reserved` and increase
   * `totalPostedPayments`, paying a card from a reserve leaves `available` unchanged
   * (zero double deduction).
   */
  availableMinor: number;
  /** Total monthly budgeted amount and remaining budget across categories. */
  totalBudgetedMinor: number;
  totalBudgetSpentMinor: number;
  totalBudgetRemainingMinor: number;
}
