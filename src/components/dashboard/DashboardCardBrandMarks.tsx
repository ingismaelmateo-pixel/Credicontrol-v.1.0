import type { CardBrand } from '../../types/finance';

export function CardBrandBadge({
  brand,
  variant = 'dark',
}: {
  brand: CardBrand;
  variant?: 'dark' | 'tile';
}) {
  if (brand === 'Visa') {
    if (variant === 'tile') {
      return (
        <span className="inline-flex h-8 w-12 shrink-0 items-center justify-center rounded-md bg-[#1A3B8F] text-[11px] font-black italic tracking-wider text-white">
          VISA
        </span>
      );
    }
    return (
      <span className="text-sm font-black italic tracking-wider text-white">
        VISA
      </span>
    );
  }

  if (brand === 'Mastercard') {
    return (
      <span
        className={`inline-flex items-center justify-center ${
          variant === 'tile' ? 'h-8 w-12 rounded-md bg-slate-100' : ''
        }`}
        aria-label="Mastercard"
      >
        <svg viewBox="0 0 36 22" className="h-6 w-9" aria-hidden="true">
          <circle cx="13" cy="11" r="8" fill="#EB001B" />
          <circle cx="23" cy="11" r="8" fill="#F79E1B" fillOpacity="0.9" />
        </svg>
      </span>
    );
  }

  if (brand === 'American Express') {
    return (
      <span className="inline-flex h-7 items-center justify-center rounded bg-sky-600 px-1.5 text-[10px] font-bold tracking-tight text-white">
        AMEX
      </span>
    );
  }

  return (
    <span className="inline-flex h-7 items-center justify-center rounded bg-white/15 px-2 text-[10px] font-semibold text-white">
      {brand}
    </span>
  );
}

export function UtilizationRing({
  percent,
  strokeColor = '#3B82F6',
}: {
  percent: number;
  strokeColor?: string;
}) {
  const clamped = Math.min(100, Math.max(0, percent));
  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
      <svg className="h-12 w-12 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="4.5"
        />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <span className="absolute text-[11px] font-bold text-white tabular-nums">
        {Math.round(clamped)}%
      </span>
    </div>
  );
}
