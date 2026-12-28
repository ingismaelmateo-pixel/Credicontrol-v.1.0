export type Currency = 'DOP' | 'USD';

export type CardBrand = 'Visa' | 'Mastercard' | 'American Express' | 'Otra';

export type CardStatus = 'Activa' | 'Inactiva' | 'Bloqueada' | 'Cancelada';

export type CardSortOption =
  | 'name_asc'
  | 'limit_desc'
  | 'limit_asc'
  | 'balance_desc'
  | 'balance_asc';

export type CardAlertLevel = 'ok' | 'warning50' | 'warning80' | 'critical10';

export interface CardFilterState {
  search: string;
  bank: string; // 'ALL' or bank name
  status: 'ALL' | CardStatus;
  currency: 'ALL' | Currency;
  sortBy: CardSortOption;
}

export interface CardFormValues {
  id: string;
  name: string;
  bank: string;
  brand: CardBrand;
  lastFourDigits: string;
  creditLimit: string;
  openingBalance: string;
  cutoffDay: string;
  paymentDueDay: string;
  currency: Currency;
  annualInterestRate: string;
  color: string;
  status: CardStatus;
}

export interface CardBalanceAdjustment {
  id: string;
  ownerId: string;
  cardId: string;
  previousBalanceMinor: number;
  newBalanceMinor: number;
  deltaMinor: number;
  currency: Currency;
  reason: string;
  createdAt?: unknown;
}

export interface CreditCardDocument {
  ownerId: string;
  name: string;
  bank: string;
  brand: CardBrand;
  lastFourDigits: string;
  creditLimit: number; // Integer minor units (centavos)
  openingBalance: number; // Integer minor units (centavos)
  currency: Currency;
  cutoffDay: number;
  paymentDueDay: number;
  annualInterestRate: number;
  color: string;
  status: CardStatus;
  amountUnit: 'minor';
  createdAt?: unknown;
  updatedAt?: unknown;
}
