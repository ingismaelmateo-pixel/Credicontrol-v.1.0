import type { CardBrand, CardStatus, Currency } from './card';

export type {
  CardAlertLevel,
  CardBalanceAdjustment,
  CardBrand,
  CardFilterState,
  CardFormValues,
  CardSortOption,
  CardStatus,
  CreditCardDocument,
  Currency,
} from './card';

export type ExpenseCategory =
  | 'Alimentación'
  | 'Combustible'
  | 'Transporte'
  | 'Salud'
  | 'Educación'
  | 'Entretenimiento'
  | 'Compras personales'
  | 'Servicios'
  | 'Tecnología'
  | 'Otros';

export type ExpenseType =
  | 'Compra'
  | 'Avance de efectivo'
  | 'Comisión'
  | 'Interés'
  | 'Crédito/Devolución'
  | 'Otro';

export const CURRENCIES: Currency[] = ['DOP', 'USD'];

export const CARD_BRANDS: CardBrand[] = [
  'Visa',
  'Mastercard',
  'American Express',
  'Otra',
];

export const CARD_STATUSES: CardStatus[] = ['Activa', 'Inactiva', 'Bloqueada', 'Cancelada'];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Alimentación',
  'Combustible',
  'Transporte',
  'Salud',
  'Educación',
  'Entretenimiento',
  'Compras personales',
  'Servicios',
  'Tecnología',
  'Otros',
];

export const EXPENSE_TYPES: ExpenseType[] = [
  'Compra',
  'Avance de efectivo',
  'Comisión',
  'Interés',
  'Crédito/Devolución',
  'Otro',
];

export const PAYMENT_METHODS: string[] = [
  'Transferencia bancaria',
  'Pago desde cuenta corriente',
  'Pago desde cuenta de ahorros',
  'Débito automático',
  'Depósito en sucursal',
  'Pago en línea / App bancaria',
  'Otro',
];

export const CARD_COLORS: { name: string; hex: string }[] = [
  { name: 'Azul marino', hex: '#0F172A' },
  { name: 'Azul corporativo', hex: '#1E3A8A' },
  { name: 'Pizarra', hex: '#334155' },
  { name: 'Verde esmeralda', hex: '#065F46' },
  { name: 'Vino', hex: '#7F1D1D' },
  { name: 'Bronce oscuro', hex: '#78350F' },
  { name: 'Índigo', hex: '#312E81' },
  { name: 'Petróleo', hex: '#164E63' },
];

// Blueprint validation constants (synchronized with firebase-blueprint.json)
export const FIELD_LIMITS = {
  DISPLAY_NAME_MAX: 80,
  CARD_NAME_MAX: 60,
  BANK_MAX: 60,
  MERCHANT_MAX: 80,
  DESCRIPTION_MAX: 160,
  METHOD_MAX: 80,
  REFERENCE_MAX: 80,
  NOTES_MAX: 400,
  ADJUSTMENT_REASON_MAX: 240,
  AMOUNT_MAX: 100_000_000,
  AMOUNT_MINOR_MAX: 10_000_000_000, // 100,000,000.00 in centavos
  INSTALLMENTS_MAX: 120,
  ANNUAL_RATE_MAX: 200,
  LAST_FOUR_REGEX: /^[0-9]{4}$/,
  ISO_DATE_REGEX: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  PERIOD_REGEX: /^[0-9]{4}-[0-9]{2}$/,
  HEX_COLOR_REGEX: /^#[0-9a-fA-F]{6}$/,
  SAFE_ID_REGEX: /^[a-zA-Z0-9_\-]+$/,
} as const;

export interface UserPreferences {
  id?: string;
  ownerId: string;
  displayName: string;
  primaryCurrency: Currency;
  alertDaysBeforeDue: number;
  lowAvailabilityThreshold: number;
  notifyBudget80: boolean;
  notifyBudget100: boolean;
  notifyDueDate: boolean;
  // Phase 6 extended alert & notification preferences (optional for backward compatibility)
  alertDaysBeforeCutoff?: number;
  inAppNotificationsEnabled?: boolean;
  pushNotificationsEnabled?: boolean;
  allowedHoursStart?: string; // HH:mm in America/Santo_Domingo
  allowedHoursEnd?: string; // HH:mm in America/Santo_Domingo
  notifyCutoffDate?: boolean;
  notifyUtilization50?: boolean;
  notifyUtilization80?: boolean;
  notifyLowAvailability?: boolean;
  notifyReserveIncomplete?: boolean;
  notifyPendingPayment?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CreditCard {
  id: string;
  ownerId: string;
  name: string;
  bank: string;
  brand: CardBrand;
  lastFour: string;
  lastFourDigits?: string;
  creditLimit: number; // Major units for UI calculations (derived from creditLimitMinor)
  openingBalance: number; // Major units for UI calculations (derived from openingBalanceMinor)
  creditLimitMinor?: number; // Exact integer centavos stored in Firestore
  openingBalanceMinor?: number; // Exact integer centavos stored in Firestore
  amountUnit?: 'minor' | 'major';
  cutoffDay: number;
  dueDay: number;
  paymentDueDay?: number;
  currency: Currency;
  annualInterestRate: number;
  color: string;
  status: CardStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Expense {
  id: string;
  ownerId: string;
  cardId: string;
  date: string; // YYYY-MM-DD
  billingPeriod: string; // YYYY-MM
  merchant: string;
  description: string;
  category: ExpenseCategory;
  amount: number;
  currency: Currency;
  type: ExpenseType;
  installments: number;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Payment {
  id: string;
  ownerId: string;
  cardId: string;
  date: string; // YYYY-MM-DD
  billingPeriod: string; // YYYY-MM
  amount: number;
  currency: Currency;
  method: string;
  reference: string;
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BankStatement {
  id: string;
  ownerId: string;
  cardId: string;
  period: string; // YYYY-MM
  currency: Currency;
  previousBalance: number;
  bankBalanceAtCutoff: number;
  minimumPayment: number;
  fullPaymentToAvoidInterest: number;
  bankInterest: number;
  bankFees: number;
  bankCredits: number;
  cutoffDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MonthlyBudget {
  id: string;
  ownerId: string;
  category: ExpenseCategory;
  month: string; // YYYY-MM
  currency: Currency;
  limitAmount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}
