import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import { formatSlashDate, type StatementReviewItem } from '../../utils/estadosCuentaView';

interface StatementReviewItemsCardProps {
  items: StatementReviewItem[];
  onReviewItem: (item: StatementReviewItem) => void;
}

export function StatementReviewItemsCard({
  items,
  onReviewItem,
}: StatementReviewItemsCardProps) {
  if (items.length === 0) {
    return (
      <section
        aria-label="Movimientos por Revisar"
        className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3.5 shadow-2xs"
      >
        <div className="flex items-center gap-2.5 text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <h2 className="text-[14px] font-bold">Movimientos por Revisar (0)</h2>
            <p className="text-xs text-emerald-700">
              No hay partidas pendientes ni cargos sin identificar en este ciclo.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Movimientos por Revisar"
      className="rounded-2xl border border-[#F6D392] bg-[#FEF2D6] p-4 shadow-2xs"
    >
      <div className="mb-2.5 flex items-center gap-2 text-[#B45309]">
        <AlertTriangle className="h-5 w-5 shrink-0 fill-[#F59E0B] text-white" />
        <h2 className="text-[15px] font-bold tracking-tight">
          Movimientos por Revisar ({items.length})
        </h2>
      </div>

      <div className="divide-y divide-[#F6D392]/70">
        {items.slice(0, 4).map((item) => (
          <div
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0.5 last:pb-0.5"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-[#0F2749]" title={item.title}>
                {item.title}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <span className="font-mono text-xs font-extrabold text-[#0F2749] tabular-nums whitespace-nowrap">
                {formatConsumoCompactMoney(item.amountMinor, item.currency)}
              </span>
              <span className="hidden font-mono text-[11px] font-medium text-slate-600 tabular-nums sm:inline">
                {formatSlashDate(item.date)}
              </span>
              <button
                type="button"
                onClick={() => onReviewItem(item)}
                className="inline-flex h-7 items-center rounded-lg bg-[#EA7614] px-3 text-[11px] font-bold text-white shadow-2xs transition-colors hover:bg-[#C25D0A] cursor-pointer whitespace-nowrap"
              >
                Revisar
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
