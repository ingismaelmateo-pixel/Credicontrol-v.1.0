import { AlertTriangle, CheckCircle2, RefreshCw, Scale } from 'lucide-react';
import type { Currency } from '../../types/finance';
import type { StatementCycleCalculationMinor } from '../../types/statement';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import { formatSignedCompactMoney } from '../../utils/estadosCuentaView';

interface StatementReconciliationCardProps {
  cycle: StatementCycleCalculationMinor;
  currency: Currency;
  onSyncAction: () => void;
}

export function StatementReconciliationCard({
  cycle,
  currency,
  onSyncAction,
}: StatementReconciliationCardProps) {
  const stmt = cycle.statement;
  const sysMinor = cycle.computedBalanceAtCutoffMinor;
  const bankMinor = stmt ? stmt.bankBalanceAtCutoffMinor : null;
  const diffMinor = cycle.differenceMinor;
  const isMatch = stmt !== null && diffMinor === 0;
  const isExplained = stmt !== null && diffMinor !== 0 && cycle.unexplainedDifferenceMinor === 0;

  return (
    <section
      aria-label="Conciliación de Movimientos"
      className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
    >
      <div className="mb-3 flex items-center gap-2">
        <Scale className="h-5 w-5 text-[#1D63DC]" />
        <h2 className="text-[16px] font-bold tracking-tight text-[#0F2749]">
          Conciliación de Movimientos
        </h2>
      </div>

      {/* Sistema <-> Banco comparison strip */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="rounded-xl bg-[#E8F0FE] px-2.5 py-2.5 text-center sm:px-3">
          <p className="text-[11px] font-semibold text-[#1E3A8A]">Sistema</p>
          <p className="mt-0.5 font-mono text-[15px] font-extrabold text-[#0F2749] tabular-nums whitespace-nowrap sm:text-[17px]">
            {formatConsumoCompactMoney(sysMinor, currency)}
          </p>
        </div>

        <button
          type="button"
          onClick={onSyncAction}
          title={stmt ? 'Abrir conciliación y auditoría' : 'Registrar estado bancario'}
          aria-label={stmt ? 'Gestionar conciliación' : 'Registrar estado bancario'}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#1D63DC] shadow-sm ring-1 ring-blue-200 transition-transform hover:scale-105 hover:bg-blue-50 cursor-pointer"
        >
          <RefreshCw className="h-4.5 w-4.5 stroke-[2.25]" />
        </button>

        <div className="rounded-xl bg-[#E8F0FE] px-2.5 py-2.5 text-center sm:px-3">
          <p className="text-[11px] font-semibold text-[#1E3A8A]">Banco</p>
          <div className="mt-0.5 flex items-center justify-center gap-1.5">
            <p className="font-mono text-[15px] font-extrabold text-[#0F2749] tabular-nums whitespace-nowrap sm:text-[17px]">
              {bankMinor === null ? '—' : formatConsumoCompactMoney(bankMinor, currency)}
            </p>
            {stmt && (
              <span className="shrink-0" aria-hidden="true">
                {isMatch || isExplained ? (
                  <CheckCircle2 className="h-4.5 w-4.5 fill-[#15803D] text-white" />
                ) : (
                  <AlertTriangle className="h-4.5 w-4.5 fill-amber-500 text-white" />
                )}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Outcome Banner */}
      {!stmt ? (
        <button
          type="button"
          onClick={onSyncAction}
          className="mt-3 flex w-full items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/75 px-3 py-2 text-left text-xs font-semibold text-[#1E3A8A] transition-colors hover:bg-blue-100/75 cursor-pointer"
        >
          <RefreshCw className="h-4 w-4 shrink-0 text-[#1D63DC]" />
          <span>Registra el estado bancario de este corte para comparar contra tus movimientos.</span>
        </button>
      ) : isMatch ? (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-3 py-2 text-xs font-semibold text-[#14532D]">
          <CheckCircle2 className="h-4 w-4 shrink-0 fill-[#15803D] text-white" />
          <span>Tus registros coinciden con el estado de cuenta del banco.</span>
        </div>
      ) : isExplained ? (
        <button
          type="button"
          onClick={onSyncAction}
          className="mt-3 flex w-full items-center gap-2 rounded-xl border border-emerald-200 bg-[#DCFCE7] px-3 py-2 text-left text-xs font-semibold text-[#14532D] cursor-pointer"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 fill-[#15803D] text-white" />
          <span>
            Diferencia de {formatSignedCompactMoney(diffMinor ?? 0, currency)} explicada con partidas registradas.
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={onSyncAction}
          className="mt-3 flex w-full items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-left text-xs font-semibold text-amber-900 hover:bg-amber-100/70 cursor-pointer"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Diferencia detectada de{' '}
            <strong className="font-mono tabular-nums">
              {formatSignedCompactMoney(cycle.unexplainedDifferenceMinor ?? diffMinor ?? 0, currency)}
            </strong>
            . Haz clic para conciliar.
          </span>
        </button>
      )}
    </section>
  );
}
