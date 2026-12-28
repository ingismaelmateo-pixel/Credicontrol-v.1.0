import type { CreditCard, Currency } from '../types/finance';

export interface CardSurfaceTheme {
  gradientCss: string;
  accentHex: string;
  ringStroke: string;
}

const COLOR_GRADIENTS: Record<string, string> = {
  '#0F172A': 'linear-gradient(135deg, #1559D4 0%, #0A378E 52%, #051D54 100%)',
  '#1E3A8A': 'linear-gradient(135deg, #1D4ED8 0%, #1E3A8A 55%, #0F1E4D 100%)',
  '#334155': 'linear-gradient(135deg, #27303F 0%, #161C26 55%, #090D14 100%)',
  '#065F46': 'linear-gradient(135deg, #0D9661 0%, #066341 55%, #033825 100%)',
  '#7F1D1D': 'linear-gradient(135deg, #B91C1C 0%, #7F1D1D 55%, #450A0A 100%)',
  '#78350F': 'linear-gradient(135deg, #B45309 0%, #78350F 55%, #451A03 100%)',
  '#312E81': 'linear-gradient(135deg, #4F46E5 0%, #312E81 55%, #1E1B4B 100%)',
  '#164E63': 'linear-gradient(135deg, #0891B2 0%, #155E75 55%, #083344 100%)',
};

export function resolveCardSurfaceTheme(
  card: Pick<CreditCard, 'color' | 'bank' | 'brand'>,
  utilizationPercent: number,
): CardSurfaceTheme {
  const normalizedHex = (card.color || '#0F172A').toUpperCase();
  const normalizedBank = card.bank.toLowerCase();

  let gradientCss = COLOR_GRADIENTS[normalizedHex];
  if (!gradientCss) {
    gradientCss = `linear-gradient(135deg, ${card.color || '#1559D4'} 0%, #0B1936 100%)`;
  } else if (normalizedHex === '#0F172A' && normalizedBank.includes('bhd')) {
    gradientCss = COLOR_GRADIENTS['#334155'];
  }

  let ringStroke = '#22C55E';
  if (utilizationPercent > 80) {
    ringStroke = '#F87171';
  } else if (utilizationPercent > 50) {
    ringStroke = '#F59E0B';
  } else if (normalizedHex === '#065F46') {
    ringStroke = '#38BDF8';
  }

  return {
    gradientCss,
    accentHex: card.color || '#1559D4',
    ringStroke,
  };
}

export function resolveSelectedCardId<T extends { card: CreditCard }>(
  filteredCards: T[],
  currentSelectedId: string | null,
): string | null {
  if (filteredCards.length === 0) return null;
  if (currentSelectedId && filteredCards.some((item) => item.card.id === currentSelectedId)) {
    return currentSelectedId;
  }
  return filteredCards[0].card.id;
}

export function formatCardSummaryAmount(minor: number, currency: Currency): string {
  const rounded = Math.round(minor);
  const absMajor = Math.abs(rounded) / 100;
  const hasCents = Math.abs(rounded) % 100 !== 0;
  const prefix = currency === 'DOP' ? 'RD$' : 'US$';
  const formatted = new Intl.NumberFormat('es-DO', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(absMajor);
  return rounded < 0 ? `-${prefix} ${formatted}` : `${prefix} ${formatted}`;
}

export function formatInterestRateAnnual(annualInterestRate: number): string {
  const safe = Number.isFinite(annualInterestRate) ? annualInterestRate : 0;
  return `${safe.toFixed(2)}% anual`;
}

export type BankEmblemKind =
  | 'popular'
  | 'bhd'
  | 'banreservas'
  | 'scotiabank'
  | 'amex'
  | 'generic';

export function detectBankEmblem(bank: string, brand?: string): BankEmblemKind {
  const b = bank.toLowerCase();
  if (b.includes('popular')) return 'popular';
  if (b.includes('bhd')) return 'bhd';
  if (b.includes('reservas') || b.includes('banreservas')) return 'banreservas';
  if (b.includes('scotia')) return 'scotiabank';
  if (b.includes('american express') || b.includes('amex') || brand === 'American Express') {
    return 'amex';
  }
  return 'generic';
}
