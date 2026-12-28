import { Ban, Check, PauseCircle, XCircle } from 'lucide-react';
import type { EnrichedCardItem } from '../../hooks/useCards';
import {
  formatCardSummaryAmount,
  resolveCardSurfaceTheme,
} from '../../utils/cardsView';
import {
  BankLogoMark,
  CardNetworkLogo,
  CardUtilizationRing,
} from './CardVisualEmblems';

interface MasterCardTileProps {
  item: EnrichedCardItem;
  selected: boolean;
  onSelect: () => void;
}

export function MasterCardTile({ item, selected, onSelect }: MasterCardTileProps) {
  const { card, usedMinor, limitMinor, availableMinor, utilizationPercent } = item;
  const digits = card.lastFourDigits || card.lastFour;
  const theme = resolveCardSurfaceTheme(card, utilizationPercent);

  const statusMeta =
    card.status === 'Activa'
      ? { Icon: Check, className: 'text-emerald-300', label: 'Activa' }
      : card.status === 'Inactiva'
        ? { Icon: PauseCircle, className: 'text-slate-300', label: 'Inactiva' }
        : card.status === 'Bloqueada'
          ? { Icon: Ban, className: 'text-amber-300', label: 'Bloqueada' }
          : { Icon: XCircle, className: 'text-rose-300', label: 'Cancelada' };

  const StatusIcon = statusMeta.Icon;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`Seleccionar tarjeta ${card.name} (${card.bank}) terminación ${digits}`}
      className={`group relative w-full overflow-hidden rounded-2xl p-4 text-left text-white transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
        selected
          ? 'ring-[3px] ring-[#2563EB] ring-offset-2 ring-offset-[#EEF3FB] shadow-lg'
          : 'shadow-sm hover:-translate-y-0.5 hover:shadow-md'
      } ${card.status !== 'Activa' ? 'opacity-90' : ''}`}
      style={{ background: theme.gradientCss }}
    >
      {/* Subtle glossy diagonal reflection matching reference mockup */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-10 h-52 w-52 rounded-full bg-white/[0.06] blur-md"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-16 w-44 -skew-x-12 bg-gradient-to-b from-white/[0.08] to-transparent"
      />

      {selected && (
        <span
          aria-hidden="true"
          className="absolute top-2.5 right-2.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-[#2563EB] text-white shadow-md ring-2 ring-white/90"
        >
          <Check className="h-3.5 w-3.5 stroke-[2.75]" />
        </span>
      )}

      <div className="relative z-10">
        {/* Top Row: Bank emblem + Network Brand */}
        <div className={`flex items-center justify-between gap-3 ${selected ? 'pr-7' : ''}`}>
          <BankLogoMark bank={card.bank} brand={card.brand} size="md" />
          <div className="shrink-0">
            <CardNetworkLogo brand={card.brand} size="md" />
          </div>
        </div>

        {/* Middle Row: Custom Name, Digits & Status */}
        <div className="mt-2.5 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[15px] font-bold tracking-tight text-white">
              {card.name}
            </h3>
            <p className="mt-0.5 whitespace-nowrap font-mono text-xs tracking-[0.12em] text-white/85 tabular-nums">
              •••• •••• •••• {digits} <span className="text-white/55">·</span>{' '}
              <span className="text-[11px] font-semibold tracking-normal text-white/80">
                {card.currency}
              </span>
            </p>
            <div className={`mt-1 inline-flex items-center gap-1 text-xs font-semibold ${statusMeta.className}`}>
              <StatusIcon className="h-3.5 w-3.5" />
              <span>{statusMeta.label}</span>
            </div>
          </div>
        </div>

        {/* Bottom Row: 3 inline balances + 64px Utilization Ring */}
        <div className="mt-2.5 flex items-end justify-between gap-2.5">
          <div className="grid min-w-0 flex-1 grid-cols-3 gap-1.5 sm:gap-2">
            <div className="min-w-0">
              <p className="text-[11px] text-white/75">
                <span className="sm:hidden">Utilizado</span>
                <span className="hidden sm:inline">Balance Utilizado</span>
              </p>
              <p className="mt-0.5 whitespace-nowrap font-mono text-xs sm:text-sm font-bold text-white tabular-nums">
                {formatCardSummaryAmount(usedMinor, card.currency)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-white/75">
                <span className="sm:hidden">Límite</span>
                <span className="hidden sm:inline">Límite de Crédito</span>
              </p>
              <p className="mt-0.5 whitespace-nowrap font-mono text-xs sm:text-sm font-bold text-white tabular-nums">
                {formatCardSummaryAmount(limitMinor, card.currency)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-white/75">Disponible</p>
              <p className="mt-0.5 whitespace-nowrap font-mono text-xs sm:text-sm font-bold text-white tabular-nums">
                {formatCardSummaryAmount(availableMinor, card.currency)}
              </p>
            </div>
          </div>

          <CardUtilizationRing percent={utilizationPercent} strokeColor={theme.ringStroke} />
        </div>
      </div>
    </button>
  );
}
