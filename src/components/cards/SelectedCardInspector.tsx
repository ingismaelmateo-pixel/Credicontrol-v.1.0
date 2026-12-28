import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  Coins,
  FileText,
  History,
  PauseCircle,
  Pencil,
  Percent,
  ShoppingCart,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { EnrichedCardItem } from '../../hooks/useCards';
import type { CardStatus } from '../../types/finance';
import {
  formatCardSummaryAmount,
  formatInterestRateAnnual,
  resolveCardSurfaceTheme,
} from '../../utils/cardsView';
import { BankLogoMark, CardNetworkLogo } from './CardVisualEmblems';

interface SelectedCardInspectorProps {
  item: EnrichedCardItem;
  onEdit: (item: EnrichedCardItem) => void;
  onRequestStatusChange: (item: EnrichedCardItem, status: CardStatus) => void;
  onRequestDelete: (item: EnrichedCardItem) => void;
  onOpenAuditDetails: (item: EnrichedCardItem) => void;
}

export function SelectedCardInspector({
  item,
  onEdit,
  onRequestStatusChange,
  onRequestDelete,
  onOpenAuditDetails,
}: SelectedCardInspectorProps) {
  const {
    card,
    usedMinor,
    limitMinor,
    availableMinor,
    utilizationPercent,
    warnings,
    movementCount,
    expenseCount,
    paymentCount,
    statementCount,
  } = item;

  const digits = card.lastFourDigits || card.lastFour;
  const dueDay = card.paymentDueDay ?? card.dueDay;
  const theme = resolveCardSurfaceTheme(card, utilizationPercent);
  const clampedUtil = Math.min(100, Math.max(0, utilizationPercent));

  const barFillClass =
    utilizationPercent > 80
      ? 'bg-rose-500'
      : utilizationPercent > 50
        ? 'bg-amber-500'
        : 'bg-[#16A34A]';

  const statusBadge =
    card.status === 'Activa'
      ? { Icon: Check, className: 'bg-emerald-500 text-white', label: 'Activa' }
      : card.status === 'Inactiva'
        ? { Icon: PauseCircle, className: 'bg-slate-600 text-white', label: 'Inactiva' }
        : card.status === 'Bloqueada'
          ? { Icon: Ban, className: 'bg-amber-500 text-white', label: 'Bloqueada' }
          : { Icon: XCircle, className: 'bg-rose-600 text-white', label: 'Cancelada' };

  const StatusIcon = statusBadge.Icon;
  const isInactiveOrCanceled = card.status === 'Inactiva' || card.status === 'Cancelada';
  const isBlocked = card.status === 'Bloqueada';

  return (
    <section
      aria-label={`Detalle de tarjeta ${card.name}`}
      className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-xs"
    >
      {/* Hero Visual Card Banner */}
      <div
        className="relative flex min-h-[154px] flex-col justify-between overflow-hidden rounded-2xl p-5 text-white shadow-sm"
        style={{ background: theme.gradientCss }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 h-60 w-60 rounded-full bg-white/[0.08] blur-md"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-16 w-48 -skew-x-12 bg-gradient-to-b from-white/[0.08] to-transparent"
        />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <BankLogoMark bank={card.bank} brand={card.brand} size="lg" />
          <div className="shrink-0">
            <CardNetworkLogo brand={card.brand} size="lg" />
          </div>
        </div>

        <div className="relative z-10 mt-5 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold tracking-tight text-white">
              {card.name}
            </h2>
            <p className="mt-0.5 whitespace-nowrap font-mono text-sm tracking-[0.14em] text-white/90 tabular-nums">
              •••• •••• •••• {digits}
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold shadow-xs ${statusBadge.className}`}
          >
            <StatusIcon className="h-3.5 w-3.5 stroke-[2.5]" />
            <span>{statusBadge.label}</span>
          </span>
        </div>
      </div>

      {/* 3 Metric Stat Tiles */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200/75 bg-slate-50/90 px-3 py-3.5 text-center">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] text-white shadow-xs">
            <Wallet className="h-4 w-4" />
          </span>
          <p className="mt-2 text-xs font-medium text-slate-600">Balance Utilizado</p>
          <p className="mt-0.5 whitespace-nowrap font-mono text-lg font-bold text-[#0F2749] tabular-nums">
            {formatCardSummaryAmount(usedMinor, card.currency)}
          </p>
        </div>

        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200/75 bg-slate-50/90 px-3 py-3.5 text-center">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F2749]/10 text-[#0F2749]">
            <Coins className="h-4 w-4" />
          </span>
          <p className="mt-2 text-xs font-medium text-slate-600">Límite de Crédito</p>
          <p className="mt-0.5 whitespace-nowrap font-mono text-lg font-bold text-[#0F2749] tabular-nums">
            {formatCardSummaryAmount(limitMinor, card.currency)}
          </p>
        </div>

        <div className="flex flex-col items-center justify-center rounded-xl border border-emerald-200/75 bg-[#ECFDF5] px-3 py-3.5 text-center">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#16A34A] text-white shadow-xs">
            <Check className="h-4 w-4 stroke-[2.5]" />
          </span>
          <p className="mt-2 text-xs font-medium text-emerald-800">Disponible</p>
          <p className="mt-0.5 whitespace-nowrap font-mono text-lg font-bold text-[#065F46] tabular-nums">
            {formatCardSummaryAmount(availableMinor, card.currency)}
          </p>
        </div>
      </div>

      {/* Utilization Progress Bar */}
      <div className="mt-4">
        <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200/80">
          <div
            className={`h-full rounded-full transition-all duration-300 ${barFillClass}`}
            style={{ width: `${clampedUtil}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-sm font-semibold">
          <span className="text-slate-800 tabular-nums">
            {Math.round(utilizationPercent)}% utilizado
          </span>
          <span className="whitespace-nowrap font-mono text-[#0F2749] tabular-nums">
            {formatCardSummaryAmount(availableMinor, card.currency)} disponible
          </span>
        </div>

        {warnings.length > 0 && (
          <div
            className={`mt-2.5 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
              warnings[0].isCritical
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{warnings[0].detail}</span>
          </div>
        )}
      </div>

      {/* Cutoff, Due Date, and Interest Rate Strip */}
      <div className="mt-4 grid grid-cols-1 divide-y divide-slate-200/80 rounded-xl border border-slate-200/80 bg-slate-50/75 px-3 py-2.5 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="flex items-center gap-2.5 py-1.5 sm:px-2 sm:py-0.5">
          <Calendar className="h-4 w-4 shrink-0 text-[#0F2749]/80" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500">Fecha de Corte</p>
            <p className="truncate text-xs font-bold text-[#0F2749] tabular-nums">
              {card.cutoffDay} de cada mes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 py-1.5 sm:px-3 sm:py-0.5">
          <Calendar className="h-4 w-4 shrink-0 text-[#0F2749]/80" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500">Fecha de Pago</p>
            <p className="truncate text-xs font-bold text-[#0F2749] tabular-nums">
              {dueDay} de cada mes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 py-1.5 sm:px-3 sm:py-0.5">
          <Percent className="h-4 w-4 shrink-0 text-[#0F2749]/80" />
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500">Tasa de Interés</p>
            <p className="truncate text-xs font-bold text-[#0F2749] tabular-nums">
              {formatInterestRateAnnual(card.annualInterestRate)}
            </p>
          </div>
        </div>
      </div>

      {/* 4 Primary Action Buttons */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => onEdit(item)}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#1D63DC] px-3 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1E40AF] cursor-pointer"
        >
          <Pencil className="h-3.5 w-3.5" />
          <span>Editar</span>
        </button>

        <button
          type="button"
          onClick={() =>
            onRequestStatusChange(item, isInactiveOrCanceled ? 'Activa' : 'Inactiva')
          }
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-slate-200/80 px-3 text-xs font-semibold text-[#0F2749] transition-colors hover:bg-slate-300/80 cursor-pointer"
        >
          {isInactiveOrCanceled ? (
            <>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
              <span>Activar</span>
            </>
          ) : (
            <>
              <PauseCircle className="h-3.5 w-3.5" />
              <span>Desactivar</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onRequestStatusChange(item, isBlocked ? 'Activa' : 'Bloqueada')}
          className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer ${
            isBlocked
              ? 'bg-amber-600 hover:bg-amber-700'
              : 'bg-[#DC2626] hover:bg-[#B91C1C]'
          }`}
        >
          <Ban className="h-3.5 w-3.5" />
          <span>{isBlocked ? 'Desbloquear' : 'Bloquear'}</span>
        </button>

        <button
          type="button"
          onClick={() => onRequestDelete(item)}
          title={
            item.historySummary.totalConnectedRecords > 0
              ? 'Eliminar tarjeta junto con su historial conectado'
              : 'Eliminar tarjeta definitivamente'
          }
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-rose-200/80 bg-rose-100/90 px-3 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-200/80 cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Eliminar</span>
        </button>
      </div>

      {/* Connected Modules & Audit Action Strip */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/consumos"
            className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-[#1D63DC] hover:underline"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            <span>Consumos ({expenseCount})</span>
          </Link>
          <Link
            to="/pagos"
            className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-[#1D63DC] hover:underline"
          >
            <Wallet className="h-3.5 w-3.5" />
            <span>Pagos ({paymentCount})</span>
          </Link>
          <Link
            to="/estados-de-cuenta"
            className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-[#1D63DC] hover:underline"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Estados ({statementCount})</span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => onOpenAuditDetails(item)}
          className="inline-flex items-center gap-1 font-semibold text-[#1D63DC] hover:underline cursor-pointer"
        >
          <History className="h-3.5 w-3.5" />
          <span>Auditoría y ajuste de balance</span>
        </button>
      </div>
    </section>
  );
}
