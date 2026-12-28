import { Landmark } from 'lucide-react';
import type { CardBrand } from '../../types/finance';
import { detectBankEmblem } from '../../utils/cardsView';

export function BankLogoMark({
  bank,
  brand,
  size = 'md',
}: {
  bank: string;
  brand: CardBrand;
  size?: 'md' | 'lg';
}) {
  const kind = detectBankEmblem(bank, brand);
  const iconBoxClass =
    size === 'lg'
      ? 'h-12 w-12 rounded-xl'
      : 'h-9 w-9 rounded-lg';

  if (kind === 'popular') {
    return (
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`flex ${iconBoxClass} shrink-0 items-center justify-center bg-sky-500/25 border border-sky-200/35 shadow-inner`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 36 36" className={size === 'lg' ? 'h-8 w-8' : 'h-6 w-6'}>
            <circle cx="18" cy="18" r="13" fill="none" stroke="#93C5FD" strokeWidth="2.5" strokeDasharray="3 2.5" />
            <circle cx="18" cy="18" r="6" fill="#FFFFFF" />
          </svg>
        </span>
        <span
          className={`font-bold uppercase tracking-wide text-white leading-tight ${
            size === 'lg' ? 'text-base sm:text-lg' : 'text-xs'
          }`}
        >
          {bank}
        </span>
      </div>
    );
  }

  if (kind === 'bhd') {
    return (
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`flex ${iconBoxClass} shrink-0 items-center justify-center bg-white/10 border border-white/15`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 36 36" className={size === 'lg' ? 'h-8 w-8' : 'h-6 w-6'}>
            <defs>
              <linearGradient id="bhdRing" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="50%" stopColor="#22C55E" />
                <stop offset="100%" stopColor="#F59E0B" />
              </linearGradient>
            </defs>
            <circle cx="18" cy="18" r="11" fill="none" stroke="url(#bhdRing)" strokeWidth="6" />
            <circle cx="18" cy="18" r="5" fill="#0F172A" />
          </svg>
        </span>
        <span
          className={`font-bold uppercase tracking-wide text-white leading-tight truncate ${
            size === 'lg' ? 'text-base sm:text-lg' : 'text-sm'
          }`}
        >
          {bank}
        </span>
      </div>
    );
  }

  if (kind === 'amex') {
    return (
      <div className="flex items-center gap-2 min-w-0">
        <div className="leading-none">
          <span
            className={`block font-black uppercase tracking-wide text-white ${
              size === 'lg' ? 'text-base' : 'text-xs'
            }`}
          >
            AMERICAN EXPRESS
          </span>
          {bank.toLowerCase() !== 'american express' && (
            <span className="mt-0.5 block text-[11px] font-medium text-white/80 truncate">
              {bank}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (kind === 'banreservas') {
    return (
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`flex ${iconBoxClass} shrink-0 items-center justify-center bg-sky-400/20 border border-sky-200/30`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 36 36" className={size === 'lg' ? 'h-8 w-8' : 'h-6 w-6'}>
            <circle cx="18" cy="18" r="12" fill="none" stroke="#38BDF8" strokeWidth="2.5" />
            <path d="M18 6v24M6 18h24" stroke="#E0F2FE" strokeWidth="1.8" />
          </svg>
        </span>
        <span
          className={`font-bold uppercase tracking-wide text-white leading-tight truncate ${
            size === 'lg' ? 'text-base sm:text-lg' : 'text-xs'
          }`}
        >
          {bank}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <span
        className={`flex ${iconBoxClass} shrink-0 items-center justify-center bg-white/15 border border-white/20`}
        aria-hidden="true"
      >
        <Landmark className={size === 'lg' ? 'h-6 w-6 text-sky-200' : 'h-4 w-4 text-sky-200'} />
      </span>
      <span
        className={`font-bold uppercase tracking-wide text-white leading-tight truncate ${
          size === 'lg' ? 'text-base sm:text-lg' : 'text-xs'
        }`}
      >
        {bank}
      </span>
    </div>
  );
}

export function CardNetworkLogo({
  brand,
  size = 'md',
}: {
  brand: CardBrand;
  size?: 'md' | 'lg';
}) {
  if (brand === 'Visa') {
    return (
      <span
        className={`font-black italic tracking-wider text-white drop-shadow-xs select-none ${
          size === 'lg' ? 'text-2xl' : 'text-lg'
        }`}
      >
        VISA
      </span>
    );
  }

  if (brand === 'Mastercard') {
    return (
      <span className="inline-flex items-center justify-center select-none" aria-label="Mastercard">
        <svg
          viewBox="0 0 42 26"
          className={size === 'lg' ? 'h-8 w-13' : 'h-6 w-10'}
          aria-hidden="true"
        >
          <circle cx="15" cy="13" r="10" fill="#EB001B" />
          <circle cx="27" cy="13" r="10" fill="#F79E1B" fillOpacity="0.92" />
        </svg>
      </span>
    );
  }

  if (brand === 'American Express') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md border border-white/30 bg-white/15 font-extrabold tracking-tight text-white ${
          size === 'lg' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[10px]'
        }`}
      >
        AMEX
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-md border border-white/25 bg-white/15 font-semibold text-white ${
        size === 'lg' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-[10px]'
      }`}
    >
      {brand}
    </span>
  );
}

export function CardUtilizationRing({
  percent,
  strokeColor,
}: {
  percent: number;
  strokeColor: string;
}) {
  const clamped = Math.min(100, Math.max(0, percent));
  const radius = 25;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
      <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="rgba(255,255,255,0.06)"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="5"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <span className="absolute text-sm font-bold text-white tabular-nums">
        {Math.round(clamped)}%
      </span>
    </div>
  );
}
