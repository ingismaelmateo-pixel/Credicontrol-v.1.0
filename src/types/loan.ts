import type { Currency } from './finance';
import type { GeneralPaymentMethod } from './workspace';

export type LoanCategory =
  | 'Préstamo personal'
  | 'Préstamo bancario'
  | 'Deuda personal'
  | 'Deuda institucional'
  | 'Financiamiento'
  | 'Compra a cuotas';

export type LoanKind = 'Préstamo' | 'Deuda' | 'Financiamiento';

export type LoanStatus = 'Activo' | 'Pendiente' | 'Vencido' | 'Pagado';

export type LoanFrequency = 'Mensual' | 'Quincenal' | 'Semanal' | 'Único';

export const LOAN_CATEGORIES: LoanCategory[] = [
  'Préstamo personal',
  'Préstamo bancario',
  'Deuda personal',
  'Deuda institucional',
  'Financiamiento',
  'Compra a cuotas',
];

export const LOAN_KINDS: LoanKind[] = ['Préstamo', 'Deuda', 'Financiamiento'];

export const LOAN_STATUSES: LoanStatus[] = ['Activo', 'Pendiente', 'Vencido', 'Pagado'];

export const LOAN_FREQUENCIES: LoanFrequency[] = ['Mensual', 'Quincenal', 'Semanal', 'Único'];

export function resolveLoanKindFromCategory(category: LoanCategory): LoanKind {
  switch (category) {
    case 'Préstamo personal':
    case 'Préstamo bancario':
      return 'Préstamo';
    case 'Deuda personal':
    case 'Deuda institucional':
      return 'Deuda';
    case 'Financiamiento':
    case 'Compra a cuotas':
      return 'Financiamiento';
  }
}

export interface LoanRecord {
  id: string;
  ownerId: string;
  name: string;
  lender: string;
  category: LoanCategory;
  kind: LoanKind;
  currency: Currency;
  principalMinor: number; // Capital inicial (centavos)
  remainingBalanceMinor: number; // Saldo pendiente actual (centavos)
  annualInterestRate: number; // Tasa anual (%) e.g. 14.5
  installmentAmountMinor: number; // Cuota periódica (centavos)
  termMonths: number; // Cantidad total de cuotas
  installmentsPaid: number; // Cuotas abonadas
  startDate: string; // YYYY-MM-DD
  nextDueDate: string; // YYYY-MM-DD
  frequency: LoanFrequency;
  status: LoanStatus;
  linkedCardId?: string;
  notes: string;
  idempotencyKey: string;
  amountUnit: 'minor';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type LoanPaymentType = 'Cuota' | 'Abono a capital' | 'Liquidación';

export interface LoanPaymentRecord {
  id: string;
  ownerId: string;
  loanId: string;
  date: string; // YYYY-MM-DD
  billingPeriod: string; // YYYY-MM
  amountMinor: number; // Total pagado (centavos)
  principalPaidMinor: number; // Capital amortizado
  interestPaidMinor: number; // Interés cubierto
  currency: Currency;
  paymentType: LoanPaymentType;
  paymentMethod: GeneralPaymentMethod;
  reference: string;
  notes: string;
  linkedExpenseId?: string; // Idempotency key del gasto vinculado en Gastos (gexp_loan_*)
  idempotencyKey: string;
  amountUnit: 'minor';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AmortizationScheduleRow {
  installmentNumber: number;
  dueDate: string;
  paymentMinor: number;
  principalMinor: number;
  interestMinor: number;
  endingBalanceMinor: number;
  isPaid: boolean;
  isCurrent: boolean;
  isOverdue: boolean;
}
