import { Link } from 'react-router-dom';
import { ArrowRight, CreditCard as CreditCardIcon, Landmark, Plus } from 'lucide-react';
import type { CreditCard, Currency } from '../../types/finance';
import { CardBrandBadge, UtilizationRing } from './DashboardCardBrandMarks';

export interface DashboardCardSummaryItem {
  card: CreditCard;
  usedBalanceMinor: number;
  utilizationPercent: number;
}

function formatCompactMoney(minor: number, currency: Currency): string {
  const prefix = currency === 'DOP' ? 'RD$' : 'US$';
  const abs = Math.abs(minor) / 100;
  const hasCents = Math.abs(minor) % 100 !== 0;
  const formatted = new Intl.NumberFormat('es-DO', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(abs);
  return minor < 0 ? `-${prefix} ${formatted}` : `${prefix} ${formatted}`;
}

export function DashboardCardsShowcase({
  cards,
  currency,
}: {
  cards: DashboardCardSummaryItem[];
  currency: Currency;
}) {
  const visibleCards = cards.slice(0, 2);

  return (
    <section className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4.5 shadow-xs">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCardIcon className="h-4 w-4 text-[#1D63DC]" />
          <h2 className="text-[15px] font-bold tracking-tight text-[#0F2749]">
            Mis Tarjetas
          </h2>
        </div>
        <Link
          to="/tarjetas"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D63DC] hover:underline whitespace-nowrap"
        >
          Ver todas <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {visibleCards.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center">
          <p className="text-xs font-medium text-slate-600">
            No tienes tarjetas registradas en {currency}.
          </p>
          <Link
            to="/tarjetas"
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#1D63DC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
          >
            <Plus className="h-3.5 w-3.5" />
            Registrar tarjeta
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {visibleCards.map(({ card, usedBalanceMinor, utilizationPercent }, idx) => {
            const isPrimaryGradient = idx === 0;
            const ringColor =
              utilizationPercent > 80
                ? '#F87171'
                : utilizationPercent > 50
                  ? '#FBBF24'
                  : isPrimaryGradient
                    ? '#38BDF8'
                    : '#F59E0B';

            return (
              <Link
                key={card.id}
                to="/tarjetas"
                className={`group flex flex-col justify-between rounded-2xl p-3.5 text-white shadow-sm transition-transform hover:-translate-y-0.5 ${
                  isPrimaryGradient
                    ? 'bg-gradient-to-br from-[#17469E] via-[#123375] to-[#0B1D45]'
                    : 'bg-gradient-to-br from-[#1E293B] via-[#111827] to-[#090D16]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-white/15">
                      <Landmark className="h-3.5 w-3.5 text-sky-300" />
                    </span>
                    <span className="truncate text-xs font-semibold text-white/95">
                      {card.bank}
                    </span>
                  </div>
                  <CardBrandBadge brand={card.brand} variant="dark" />
                </div>

                <p className="mt-2.5 whitespace-nowrap font-mono text-[11px] tracking-wider text-slate-300 tabular-nums">
                  •••• •••• •••• {card.lastFour}
                </p>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-300/90">Balance utilizado</p>
                    <p className="whitespace-nowrap font-mono text-sm font-bold text-white tabular-nums">
                      {formatCompactMoney(usedBalanceMinor, card.currency)}
                    </p>
                  </div>
                  <UtilizationRing percent={utilizationPercent} strokeColor={ringColor} />
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span
                    className={`font-medium ${
                      card.status === 'Activa' ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    ● {card.status}
                  </span>
                  <span className="truncate max-w-[110px] text-slate-300/80">{card.name}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
