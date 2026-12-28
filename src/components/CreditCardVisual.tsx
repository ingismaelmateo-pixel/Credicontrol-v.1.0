import { AlertTriangle } from 'lucide-react';
import type { CreditCard } from '../types/finance';
import type { CardMetrics } from '../utils/finance';
import { formatCurrency, formatShortDate } from '../utils/finance';
import type { UtilizationWarning } from '../utils/calculations';

interface CreditCardVisualProps {
  card: CreditCard;
  metrics: CardMetrics;
  warnings?: UtilizationWarning[];
  movementCount?: number;
  actions?: React.ReactNode;
  onSelect?: () => void;
}

export function CreditCardVisual({
  card,
  metrics,
  warnings = [],
  movementCount,
  actions,
  onSelect,
}: CreditCardVisualProps) {
  const utilClamped = Math.min(100, Math.max(0, metrics.utilizationPercent));
  const topWarning = warnings[0] ?? null;

  const utilColor =
    metrics.utilizationPercent > 80 || topWarning?.level === 'critical10'
      ? 'bg-red-500'
      : metrics.utilizationPercent > 50
        ? 'bg-amber-500'
        : 'bg-emerald-500';

  const statusTone =
    card.status === 'Activa'
      ? 'text-emerald-200'
      : card.status === 'Inactiva'
        ? 'text-slate-300'
        : card.status === 'Bloqueada'
          ? 'text-amber-200'
          : 'text-red-200';

  const digits = card.lastFourDigits || card.lastFour;
  const dueDay = card.paymentDueDay ?? card.dueDay;

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-sm">
      {/* Card surface */}
      <div
        role={onSelect ? 'button' : undefined}
        tabIndex={onSelect ? 0 : undefined}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (onSelect && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onSelect();
          }
        }}
        className={`relative flex min-h-[168px] flex-col justify-between p-5 text-white ${
          onSelect ? 'cursor-pointer' : ''
        } ${card.status !== 'Activa' ? 'opacity-90' : ''}`}
        style={{
          background: `linear-gradient(135deg, ${card.color} 0%, #0F172A 100%)`,
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs text-white/75">{card.bank}</p>
            <h3 className="truncate text-base font-semibold tracking-tight text-white">
              {card.name}
            </h3>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs font-medium text-white/90">{card.brand}</p>
            <p className={`text-xs font-medium ${statusTone}`}>{card.status}</p>
          </div>
        </div>

        <div className="my-4 flex items-center justify-between gap-3">
          <p className="font-mono text-sm tracking-[0.1em] text-white/95 tabular-nums whitespace-nowrap">
            •••• •••• •••• {digits}
          </p>
          <span className="shrink-0 font-mono text-xs text-white/80">{card.currency}</span>
        </div>

        <div className="flex items-end justify-between gap-4 text-xs text-white/80">
          <div>
            <p className="text-[11px] text-white/65">Disponible</p>
            <p className="font-mono text-sm font-semibold text-white tabular-nums">
              {formatCurrency(metrics.availableCredit, card.currency)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-white/65">Corte / Pago</p>
            <p className="font-mono text-xs text-white tabular-nums">
              Día {card.cutoffDay} · Día {dueDay}
            </p>
          </div>
        </div>
      </div>

      {/* Metrics footer */}
      <div className="flex flex-1 flex-col justify-between gap-3.5 p-4">
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <p className="text-slate-500">Balance utilizado</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {formatCurrency(metrics.usedBalance, card.currency)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-slate-500">Límite total</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {formatCurrency(card.creditLimit, card.currency)}
            </p>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-slate-500">Utilización</span>
            <span className="font-mono font-medium text-slate-800 tabular-nums">
              {metrics.utilizationPercent.toFixed(1)}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all ${utilColor}`}
              style={{ width: `${utilClamped}%` }}
            />
          </div>
        </div>

        {topWarning && (
          <div
            className={`flex items-center gap-1.5 text-xs font-medium ${
              topWarning.isCritical ? 'text-red-700' : 'text-amber-700'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{topWarning.label}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <div className="min-w-0">
            <span className="block truncate tabular-nums">
              Pago: {formatShortDate(metrics.nextDueDate)}
            </span>
            {typeof movementCount === 'number' && movementCount > 0 && (
              <span className="text-[11px] text-slate-400">
                {movementCount} mov. registrado(s)
              </span>
            )}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
        </div>
      </div>
    </article>
  );
}
