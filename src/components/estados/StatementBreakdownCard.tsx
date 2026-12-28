import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  FileEdit,
  FileUp,
} from 'lucide-react';
import type { CreditCard } from '../../types/finance';
import type { StatementCycleCalculationMinor, StatementRecord } from '../../types/statement';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import {
  computeStatementUtilization,
  formatFileSizeCompact,
  formatShortMonthYearLabel,
  formatSignedCompactMoney,
  formatSlashDate,
  type StatementDisplayStatus,
} from '../../utils/estadosCuentaView';
import { InlineCardBrandChip } from '../consumos/CategoryVisuals';

interface StatementBreakdownCardProps {
  card: CreditCard;
  cycle: StatementCycleCalculationMinor;
  displayStatus: StatementDisplayStatus;
  onOpenDetail: (stmt: StatementRecord) => void;
  onOpenEdit: (stmt: StatementRecord | null) => void;
}

function StatusBadge({ status, onClick }: { status: StatementDisplayStatus; onClick: () => void }) {
  if (status === 'reconciled') {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#15803D] transition-colors hover:bg-emerald-200/70 cursor-pointer whitespace-nowrap"
      >
        <span>Conciliado</span>
        <CheckCircle2 className="h-3.5 w-3.5 fill-[#15803D] text-white" />
      </button>
    );
  }
  if (status === 'difference') {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 transition-colors hover:bg-amber-100 cursor-pointer whitespace-nowrap"
      >
        <AlertTriangle className="h-3.5 w-3.5" />
        <span>Con diferencia</span>
      </button>
    );
  }
  if (status === 'in_review') {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 transition-colors hover:bg-amber-100 cursor-pointer whitespace-nowrap"
      >
        <Clock className="h-3.5 w-3.5" />
        <span>En revisión</span>
      </button>
    );
  }
  if (status === 'pending') {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-bold text-[#1D4ED8] transition-colors hover:bg-blue-100 cursor-pointer whitespace-nowrap"
      >
        <Clock className="h-3.5 w-3.5" />
        <span>Pendiente</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-200 cursor-pointer whitespace-nowrap"
    >
      <span>Sin registrar</span>
    </button>
  );
}

export function StatementBreakdownCard({
  card,
  cycle,
  displayStatus,
  onOpenDetail,
  onOpenEdit,
}: StatementBreakdownCardProps) {
  const currency = card.currency;
  const stmt = cycle.statement;

  const previousMinor = stmt ? stmt.previousBalanceMinor : cycle.previousBalanceMinor;
  const purchasesMinor = stmt
    ? stmt.bankPurchasesMinor
    : cycle.purchasesMinor + cycle.cashAdvancesMinor;
  const creditsMinor = stmt ? stmt.bankCreditsMinor : cycle.creditsMinor;
  const interestMinor = stmt ? stmt.bankInterestMinor : cycle.interestMinor;
  const feesMinor = stmt ? stmt.bankFeesMinor : cycle.feesMinor;
  const totalChargesMinor = purchasesMinor + interestMinor + feesMinor;
  const paymentsMinor = stmt ? stmt.bankPaymentsMinor : cycle.paymentsMinor;
  const balanceAtCutoffMinor = stmt
    ? stmt.bankBalanceAtCutoffMinor
    : cycle.computedBalanceAtCutoffMinor;

  const util = computeStatementUtilization(card, balanceAtCutoffMinor);
  const ringSize = 136;
  const strokeWidth = 15;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (Math.min(100, Math.max(0, util.percent)) / 100) * circumference;

  const ringColor =
    util.percent >= 80 ? '#EF4444' : util.percent >= 50 ? '#F59E0B' : '#1D63DC';

  return (
    <section
      aria-label="Desglose del estado de cuenta"
      className="flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:p-5"
    >
      {/* Top Card Identity + Status Badge */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="shrink-0 scale-110 origin-left mr-1">
            <InlineCardBrandChip brand={card.brand} />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-[17px] font-bold tracking-tight text-[#0F2749] sm:text-lg">
              Tarjeta {card.brand} •••• {card.lastFour}
            </h2>
            <p className="truncate text-xs font-medium text-slate-500">{card.bank}</p>
          </div>
        </div>

        <StatusBadge
          status={displayStatus}
          onClick={() => (stmt ? onOpenDetail(stmt) : onOpenEdit(null))}
        />
      </div>

      {/* Soft-Blue Cycle Info Bar */}
      <div className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl bg-[#EEF4FF] px-3.5 py-2 text-xs font-semibold text-[#0F2749]">
        <CalendarDays className="h-4 w-4 shrink-0 text-[#1D63DC]" />
        <span>Período: {formatShortMonthYearLabel(cycle.period)}</span>
        <span className="text-slate-300">|</span>
        <span>Corte: {formatSlashDate(cycle.cutoffDate)}</span>
        <span className="text-slate-300">|</span>
        <span>Vencimiento: {formatSlashDate(cycle.dueDate)}</span>
      </div>

      {/* Main 2-Column Body: Breakdown Lines + Utilization Ring */}
      <div className="mt-4 grid flex-1 grid-cols-1 gap-5 md:grid-cols-[1.28fr_0.85fr] md:items-center">
        {/* Left: Breakdown Ledger Lines */}
        <div className="space-y-1.5 text-[13px]">
          {[
            { label: 'Balance Anterior', value: formatConsumoCompactMoney(previousMinor, currency) },
            { label: 'Compras del Período', value: formatConsumoCompactMoney(purchasesMinor, currency) },
            { label: 'Devoluciones', value: formatConsumoCompactMoney(creditsMinor, currency) },
            { label: 'Intereses', value: formatConsumoCompactMoney(interestMinor, currency) },
            { label: 'Comisiones', value: formatConsumoCompactMoney(feesMinor, currency) },
          ].map((row) => (
            <div key={row.label} className="flex items-center justify-between px-2 py-0.5">
              <span className="font-medium text-slate-700">{row.label}</span>
              <span className="font-mono font-bold text-[#0F2749] tabular-nums">{row.value}</span>
            </div>
          ))}

          {/* Highlighted Total Cargos Row */}
          <div className="flex items-center justify-between rounded-xl bg-[#E8F0FE] px-3 py-2 text-[13.5px]">
            <span className="font-bold text-[#0F2749]">Total Cargos</span>
            <span className="font-mono font-extrabold text-[#0F2749] tabular-nums">
              {formatConsumoCompactMoney(totalChargesMinor, currency)}
            </span>
          </div>

          {/* Pagos Realizados */}
          <div className="flex items-center justify-between px-2 py-1">
            <span className="font-medium text-slate-700">Pagos Realizados</span>
            <span className="font-mono font-bold text-[#15803D] tabular-nums">
              {paymentsMinor > 0
                ? formatSignedCompactMoney(-paymentsMinor, currency)
                : formatConsumoCompactMoney(0, currency)}
            </span>
          </div>

          {/* Solid Navy Balance al Corte Pill */}
          <div className="flex items-center justify-between rounded-xl bg-gradient-to-r from-[#091C3B] to-[#0F2F63] px-3.5 py-2.5 text-white shadow-xs">
            <span className="text-sm font-bold">Balance al Corte</span>
            <span className="font-mono text-lg font-extrabold tracking-tight tabular-nums">
              {formatConsumoCompactMoney(balanceAtCutoffMinor, currency)}
            </span>
          </div>
        </div>

        {/* Right: Utilization Donut Ring + Credit Limit + Available */}
        <div className="flex flex-col items-center justify-center md:border-l md:border-slate-100 md:pl-5">
          <div className="relative flex h-[136px] w-[136px] items-center justify-center">
            <svg width={ringSize} height={ringSize} className="-rotate-90" aria-hidden="true">
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth={strokeWidth}
              />
              <circle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={radius}
                fill="none"
                stroke={ringColor}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-2xl font-extrabold leading-none text-[#0F2749] tabular-nums">
                {util.percent}%
              </span>
              <span className="mt-1 text-[10.5px] font-semibold leading-tight text-slate-600">
                Utilización
                <br />
                de Crédito
              </span>
            </div>
          </div>

          <div className="mt-3 w-full max-w-[180px] space-y-2 text-center">
            <div>
              <p className="text-[11px] font-semibold text-slate-600">Límite de Crédito</p>
              <p className="font-mono text-base font-extrabold text-[#0F2749] tabular-nums">
                {formatConsumoCompactMoney(util.limitMinor, currency)}
              </p>
            </div>
            <div className="border-t border-slate-200/80 pt-2">
              <p className="text-[11px] font-semibold text-slate-600">Crédito Disponible</p>
              <p className="font-mono text-base font-extrabold text-[#15803D] tabular-nums">
                {formatConsumoCompactMoney(util.availableMinor, currency)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom PDF Attachment Bar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-[#F4F8FE] px-3.5 py-2.5">
        {stmt?.attachment ? (
          <>
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-9 shrink-0 items-center justify-center rounded-lg bg-[#E11D48] text-[10px] font-extrabold tracking-wide text-white shadow-2xs">
                PDF
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#0F2749]" title={stmt.attachment.fileName}>
                  {stmt.attachment.fileName}
                </p>
                <p className="text-[11px] font-medium text-slate-500 tabular-nums">
                  ({formatFileSizeCompact(stmt.attachment.sizeBytes)})
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <a
                href={stmt.attachment.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-400 bg-white px-3.5 text-xs font-bold text-[#1D4ED8] shadow-2xs transition-colors hover:bg-[#1D63DC] hover:text-white"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Descargar</span>
              </a>
              <button
                type="button"
                title="Gestionar PDF y conciliación"
                onClick={() => onOpenDetail(stmt)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-[#0F2749] cursor-pointer"
              >
                <FileEdit className="h-4 w-4" />
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-[10px] font-extrabold tracking-wide text-slate-500">
                PDF
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#0F2749]">
                  {stmt ? 'Sin PDF adjunto para este período' : 'Sin estado bancario registrado'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {stmt
                    ? 'Adjunta el estado oficial en PDF (máx. 15 MB).'
                    : 'Registra el corte del banco para conciliar y adjuntar el PDF.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => (stmt ? onOpenDetail(stmt) : onOpenEdit(null))}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-blue-400 bg-white px-3.5 text-xs font-bold text-[#1D4ED8] shadow-2xs transition-colors hover:bg-[#1D63DC] hover:text-white cursor-pointer"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>{stmt ? 'Adjuntar PDF' : 'Registrar estado'}</span>
            </button>
          </>
        )}
      </div>
    </section>
  );
}
