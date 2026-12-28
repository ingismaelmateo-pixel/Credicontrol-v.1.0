import {
  Briefcase,
  Car,
  CreditCard,
  Film,
  Fuel,
  GraduationCap,
  Heart,
  Laptop,
  MoreHorizontal,
  ShoppingBag,
  Utensils,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { CardBrand } from '../../types/finance';

export const CATEGORY_ICON_MAP: Record<string, { Icon: LucideIcon; colorClass: string; dotHex: string }> = {
  Alimentación: { Icon: Utensils, colorClass: 'text-emerald-700', dotHex: '#1D63DC' },
  Combustible: { Icon: Fuel, colorClass: 'text-amber-600', dotHex: '#F59E0B' },
  Transporte: { Icon: Car, colorClass: 'text-emerald-600', dotHex: '#16A34A' },
  Salud: { Icon: Heart, colorClass: 'text-rose-500', dotHex: '#F43F5E' },
  Educación: { Icon: GraduationCap, colorClass: 'text-sky-600', dotHex: '#0EA5E9' },
  Entretenimiento: { Icon: Film, colorClass: 'text-pink-600', dotHex: '#EC4899' },
  'Compras personales': { Icon: ShoppingBag, colorClass: 'text-violet-600', dotHex: '#7C3AED' },
  Servicios: { Icon: Zap, colorClass: 'text-cyan-600', dotHex: '#0891B2' },
  Tecnología: { Icon: Laptop, colorClass: 'text-indigo-600', dotHex: '#4F46E5' },
  Otros: { Icon: MoreHorizontal, colorClass: 'text-slate-500', dotHex: '#94A3B8' },
  Pago: { Icon: Wallet, colorClass: 'text-emerald-700', dotHex: '#16A34A' },
};

export function getCategoryIconMeta(category: string) {
  return (
    CATEGORY_ICON_MAP[category] || {
      Icon: Briefcase,
      colorClass: 'text-slate-600',
      dotHex: '#64748B',
    }
  );
}

export function InlineCardBrandChip({ brand }: { brand: CardBrand }) {
  if (brand === 'Visa') {
    return (
      <span className="inline-flex h-5 w-9 shrink-0 items-center justify-center rounded-[4px] bg-[#1A3B8F] text-[9px] font-black italic tracking-wider text-white">
        VISA
      </span>
    );
  }
  if (brand === 'Mastercard') {
    return (
      <span
        className="inline-flex h-5 w-9 shrink-0 items-center justify-center rounded-[4px] bg-slate-100"
        aria-label="Mastercard"
      >
        <svg viewBox="0 0 32 20" className="h-4 w-7" aria-hidden="true">
          <circle cx="11.5" cy="10" r="7" fill="#EB001B" />
          <circle cx="20.5" cy="10" r="7" fill="#F79E1B" fillOpacity="0.92" />
        </svg>
      </span>
    );
  }
  if (brand === 'American Express') {
    return (
      <span className="inline-flex h-5 w-9 shrink-0 items-center justify-center rounded-[4px] bg-[#006FCF] text-[8px] font-extrabold tracking-tight text-white">
        AMEX
      </span>
    );
  }
  return (
    <span className="inline-flex h-5 w-9 shrink-0 items-center justify-center rounded-[4px] bg-slate-200 text-slate-700">
      <CreditCard className="h-3 w-3" />
    </span>
  );
}
