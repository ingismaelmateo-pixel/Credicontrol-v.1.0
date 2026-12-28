import { AlertTriangle, ArrowRight, BarChart3, CheckCircle2, Clock } from 'lucide-react';
import type { StatementRecord } from '../../types/statement';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import {
  formatShortMonthYearLabel,
  formatSlashDate,
} from '../../utils/estadosCuentaView';

interface StatementHistoryCardProps {
  statements: StatementRecord[];
  activeStatementId: string | null;
  onSelectStatement: (stmt: StatementRecord) => void;
  onViewAll: () => void;
}

function StatusPill({ status }: { status: StatementRecord['reconciliationStatus'] }) {
  if (status === 'reconciled') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D] whitespace-nowrap">
        <CheckCircle2 className="h-3 w-3 fill-[#15803D] text-white" />
        Conciliado
      </span>
    );
  }
  if (status === 'in_review') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 whitespace-nowrap">
        <AlertTriangle className="h-3 w-3" />
        Revisión
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8] whitespace-nowrap">
      <Clock className="h-3 w-3" />
      Pendiente
    </span>
  );
}

export function StatementHistoryCard({
  statements,
  activeStatementId,
  onSelectStatement,
  onViewAll,
}: StatementHistoryCardProps) {
  const preview = statements.slice(0, 3);

  return (
    <section
      aria-label="Historial de Estados de Cuenta"
      className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[16px] font-bold tracking-tight text-[#0F2749]">
            Historial de Estados de Cuenta
          </h2>
        </div>
        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63DC] transition-colors hover:text-[#0F2749] cursor-pointer whitespace-nowrap"
        >
          <span>Ver todos</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {preview.length === 0 ? (
        <div className="rounded-xl bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
          No hay estados de cuenta registrados para esta selección.
        </div>
      ) : (
        <>
          {/* Desktop / Tablet compact table matching mockup */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#E6EFFC] text-left font-bold text-[#0F2749]">
                  <th className="rounded-l-lg px-2.5 py-2">Período</th>
                  <th className="px-2 py-2">Corte</th>
                  <th className="px-2 py-2">Vencimiento</th>
                  <th className="px-2 py-2 text-right">Balance al Corte</th>
                  <th className="rounded-r-lg px-2.5 py-2 text-right">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {preview.map((stmt) => {
                  const isActive = stmt.id === activeStatementId;
                  return (
                    <tr
                      key={stmt.id}
                      onClick={() => onSelectStatement(stmt)}
                      className={`transition-colors cursor-pointer ${
                        isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50/90'
                      }`}
                    >
                      <td className="px-2.5 py-2.5 font-semibold text-[#0F2749] whitespace-nowrap">
                        {formatShortMonthYearLabel(stmt.period)}
                      </td>
                      <td className="px-2 py-2.5 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                        {formatSlashDate(stmt.cutoffDate)}
                      </td>
                      <td className="px-2 py-2.5 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                        {formatSlashDate(stmt.dueDate)}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono font-bold text-[#0F2749] tabular-nums whitespace-nowrap">
                        {formatConsumoCompactMoney(stmt.bankBalanceAtCutoffMinor, stmt.currency)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right">
                        <StatusPill status={stmt.reconciliationStatus} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="divide-y divide-slate-100 sm:hidden">
            {preview.map((stmt) => (
              <button
                key={stmt.id}
                type="button"
                onClick={() => onSelectStatement(stmt)}
                className="flex w-full items-center justify-between gap-2 py-2.5 text-left"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#0F2749]">
                    {formatShortMonthYearLabel(stmt.period)}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                    Corte {formatSlashDate(stmt.cutoffDate)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-xs font-bold text-[#0F2749] tabular-nums">
                    {formatConsumoCompactMoney(stmt.bankBalanceAtCutoffMinor, stmt.currency)}
                  </p>
                  <div className="mt-0.5">
                    <StatusPill status={stmt.reconciliationStatus} />
                  </div>
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
