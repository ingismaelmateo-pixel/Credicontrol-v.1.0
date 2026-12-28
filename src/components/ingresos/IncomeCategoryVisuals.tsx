import { Briefcase, DollarSign, Gift, Home, Sparkles, User } from 'lucide-react';
import type { IncomeCategory } from '../../types/planning';

interface CategoryMeta {
  pillClass: string;
  iconClass: string;
  activeChipClass: string;
  shortLabel: string;
  Icon: typeof User;
}

export const INCOME_CATEGORY_META: Record<IncomeCategory, CategoryMeta> = {
  Salario: {
    pillClass: 'bg-[#E5F0FF] text-[#1D4ED8]',
    iconClass: 'text-[#1D63DC]',
    activeChipClass: 'border-[#1D63DC] bg-[#E5F0FF] text-[#0F2749] ring-2 ring-blue-500/20',
    shortLabel: 'Salario',
    Icon: User,
  },
  Honorarios: {
    pillClass: 'bg-[#DCFCE7] text-[#15803D]',
    iconClass: 'text-[#15803D]',
    activeChipClass: 'border-[#16A34A] bg-[#DCFCE7] text-[#14532D] ring-2 ring-emerald-500/20',
    shortLabel: 'Honorarios',
    Icon: DollarSign,
  },
  Otros: {
    pillClass: 'bg-[#F3E8FF] text-[#6D28D9]',
    iconClass: 'text-[#6D28D9]',
    activeChipClass: 'border-[#7C3AED] bg-[#F3E8FF] text-[#4C1D95] ring-2 ring-purple-500/20',
    shortLabel: 'Otros',
    Icon: Gift,
  },
  Alquileres: {
    pillClass: 'bg-[#FEF3C7] text-[#B45309]',
    iconClass: 'text-[#D97706]',
    activeChipClass: 'border-[#D97706] bg-[#FEF3C7] text-[#78350F] ring-2 ring-amber-500/20',
    shortLabel: 'Alquileres',
    Icon: Home,
  },
  Negocios: {
    pillClass: 'bg-[#E0E7FF] text-[#3730A3]',
    iconClass: 'text-[#4338CA]',
    activeChipClass: 'border-[#4F46E5] bg-[#E0E7FF] text-[#312E81] ring-2 ring-indigo-500/20',
    shortLabel: 'Negocios',
    Icon: Briefcase,
  },
  'Ingresos extraordinarios': {
    pillClass: 'bg-[#CFFAFE] text-[#0E7490]',
    iconClass: 'text-[#0891B2]',
    activeChipClass: 'border-[#0891B2] bg-[#CFFAFE] text-[#155E75] ring-2 ring-cyan-500/20',
    shortLabel: 'Extraordinario',
    Icon: Sparkles,
  },
};

export function IncomeBagIcon({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M9.5 3.5h5l-1.1 3.1h-2.8L9.5 3.5Z"
        fill="currentColor"
        opacity="0.95"
      />
      <rect x="8.6" y="6.2" width="6.8" height="1.8" rx="0.9" fill="currentColor" />
      <path
        d="M8.8 8.6C6.4 10.2 4.5 13.1 4.5 16c0 2.9 2.4 4.8 7.5 4.8s7.5-1.9 7.5-4.8c0-2.9-1.9-5.8-4.3-7.4H8.8Z"
        fill="currentColor"
      />
      <path
        d="M12 11.2v6.6m1.8-5.1c-.3-.6-.9-.9-1.8-.9-1 0-1.7.5-1.7 1.2 0 1.6 3.5.9 3.5 2.7 0 .8-.7 1.3-1.8 1.3-.9 0-1.6-.4-1.9-1"
        stroke="#1D4ED8"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IncomeCategoryBadge({
  category,
  compact = false,
}: {
  category: IncomeCategory;
  compact?: boolean;
}) {
  const meta = INCOME_CATEGORY_META[category] ?? INCOME_CATEGORY_META.Otros;
  const Icon = meta.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-bold whitespace-nowrap ${
        compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
      } ${meta.pillClass}`}
    >
      <Icon className={`h-3.5 w-3.5 shrink-0 ${meta.iconClass}`} />
      <span>{meta.shortLabel}</span>
    </span>
  );
}
