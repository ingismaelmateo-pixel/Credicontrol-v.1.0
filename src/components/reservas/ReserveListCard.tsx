import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard as CreditCardIcon,
  Download,
  Eye,
  List,
  MoreHorizontal,
  PauseCircle,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { CreditCard } from '../../types/finance';
import type { ReserveRecord } from '../../types/planning';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import {
  formatReserveSlashDate,
  getReserveDisplayBadge,
  type ReserveDisplayState,
  type ReserveTimeframeFilter,
} from '../../utils/reservasView';

interface ReserveListCardProps {
  reserves: ReserveRecord[];
  cardMap: Map<string, CreditCard>;
  stateFilter: ReserveDisplayState;
  onStateFilterChange: (state: ReserveDisplayState) => void;
  timeframeFilter: ReserveTimeframeFilter;
  onTimeframeFilterChange: (tf: ReserveTimeframeFilter) => void;
  onExportCsv: () => void;
  onViewHistory: (r: ReserveRecord) => void;
  onContribute: (r: ReserveRecord) => void;
  onWithdraw: (r: ReserveRecord) => void;
  onPayCard: (r: ReserveRecord) => void;
  onEdit: (r: ReserveRecord) => void;
  onDelete: (r: ReserveRecord) => void;
}

const PAGE_SIZE = 5;

function ReserveStatusPill({ reserve }: { reserve: ReserveRecord }) {
  const badge = getReserveDisplayBadge(reserve);
  if (badge.key === 'covered') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-3 py-0.5 text-[11.5px] font-bold text-[#15803D] whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 fill-[#15803D] text-white" />
        {badge.label}
      </span>
    );
  }
  if (badge.key === 'scheduled') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F0FE] px-3 py-0.5 text-[11.5px] font-bold text-[#1D4ED8] whitespace-nowrap">
        <Clock className="h-3.5 w-3.5" />
        {badge.label}
      </span>
    );
  }
  if (badge.key === 'paused') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-0.5 text-[11.5px] font-bold text-amber-800 whitespace-nowrap">
        <PauseCircle className="h-3.5 w-3.5" />
        {badge.label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-0.5 text-[11.5px] font-bold text-slate-600 whitespace-nowrap">
      {badge.label}
    </span>
  );
}

export function ReserveListCard({
  reserves,
  cardMap,
  stateFilter,
  onStateFilterChange,
  timeframeFilter,
  onTimeframeFilterChange,
  onExportCsv,
  onViewHistory,
  onContribute,
  onWithdraw,
  onPayCard,
  onEdit,
  onDelete,
}: ReserveListCardProps) {
  const [page, setPage] = useState(1);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const totalPages = Math.max(1, Math.ceil(reserves.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageItems = reserves.slice(startIdx, startIdx + PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [stateFilter, timeframeFilter, reserves.length]);

  useEffect(() => {
    if (!openMenuId) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openMenuId]);

  const showStart = reserves.length === 0 ? 0 : startIdx + 1;
  const showEnd = Math.min(reserves.length, startIdx + pageItems.length);

  return (
    <section
      ref={containerRef}
      aria-label="Lista de Reservas"
      className="rounded-2xl border border-slate-200/80 bg-white shadow-xs"
    >
      <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-2">
          <List className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Lista de Reservas
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <select
              aria-label="Filtrar reservas por estado"
              value={stateFilter}
              onChange={(e) => onStateFilterChange(e.target.value as ReserveDisplayState)}
              className="h-9 appearance-none rounded-xl border border-slate-200 bg-white pr-7 pl-3 text-xs font-semibold text-[#0F2749] shadow-2xs hover:border-blue-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              <option value="all">Todos los estados</option>
              <option value="covered">Reservado</option>
              <option value="scheduled">Programado</option>
              <option value="paused">Pausada</option>
              <option value="closed">Cerrada</option>
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-slate-500">
              ▾
            </span>
          </div>

          <div className="relative">
            <select
              aria-label="Filtrar reservas por período"
              value={timeframeFilter}
              onChange={(e) => onTimeframeFilterChange(e.target.value as ReserveTimeframeFilter)}
              className="h-9 appearance-none rounded-xl border border-slate-200 bg-white pr-7 pl-3 text-xs font-semibold text-[#0F2749] shadow-2xs hover:border-blue-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              <option value="all">Todos los meses</option>
              <option value="this_month">Este mes</option>
              <option value="next_month">Próximo mes</option>
              <option value="this_year">Este año</option>
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-slate-500">
              ▾
            </span>
          </div>

          <button
            type="button"
            disabled={reserves.length === 0}
            onClick={onExportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 hover:bg-blue-50 disabled:opacity-45 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar</span>
          </button>
        </div>
      </div>

      {reserves.length === 0 ? (
        <div className="border-t border-slate-100 px-5 py-10 text-center text-xs text-slate-500">
          No hay reservas que coincidan con los filtros seleccionados.
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[740px] text-sm">
              <thead>
                <tr className="bg-[#E6EFFC] text-left text-xs font-bold text-[#0F2749]">
                  <th className="px-5 py-2.5">Fecha</th>
                  <th className="px-3 py-2.5">Descripción</th>
                  <th className="px-3 py-2.5 text-right">Monto</th>
                  <th className="px-3 py-2.5">Tipo</th>
                  <th className="px-3 py-2.5 text-center">Estado</th>
                  <th className="px-5 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageItems.map((r) => {
                  const card = cardMap.get(r.cardId);
                  const menuOpen = openMenuId === r.id;
                  const pct =
                    r.targetAmountMinor > 0
                      ? Math.min(100, Math.round((r.accumulatedAmountMinor / r.targetAmountMinor) * 100))
                      : 0;

                  return (
                    <tr key={r.id} className="transition-colors hover:bg-blue-50/35">
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-[#0F2749] tabular-nums whitespace-nowrap">
                        {formatReserveSlashDate(r.targetDate)}
                      </td>
                      <td className="max-w-[280px] px-3 py-3">
                        <p className="truncate text-[13px] font-bold text-[#0F2749]">{r.name}</p>
                        <p className="truncate text-[11px] font-medium text-slate-500">
                          {card ? `${card.brand} •••• ${card.lastFour}` : 'Tarjeta asociada'} ·{' '}
                          {formatConsumoCompactMoney(r.accumulatedAmountMinor, r.currency)} acumulado ({pct}%)
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-[13px] font-extrabold text-[#0F2749] tabular-nums whitespace-nowrap">
                        {formatConsumoCompactMoney(r.targetAmountMinor, r.currency)}
                      </td>
                      <td className="px-3 py-3 text-xs font-semibold text-slate-700 whitespace-nowrap">
                        Tarjeta
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <ReserveStatusPill reserve={r} />
                      </td>
                      <td className="relative px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center overflow-hidden rounded-full bg-[#E6F0FE]">
                          <button
                            type="button"
                            aria-label={`Ver historial de ${r.name}`}
                            title="Ver detalle e historial"
                            onClick={() => onViewHistory(r)}
                            className="inline-flex h-7 w-9 items-center justify-center text-[#1D63DC] transition-colors hover:bg-[#1D63DC] hover:text-white cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <div className="relative border-l border-blue-200/80">
                            <button
                              type="button"
                              aria-label={`Gestionar ${r.name}`}
                              aria-expanded={menuOpen}
                              onClick={() => setOpenMenuId(menuOpen ? null : r.id)}
                              className="inline-flex h-7 w-9 items-center justify-center text-[#1D63DC] transition-colors hover:bg-[#1D63DC] hover:text-white cursor-pointer"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>

                            {menuOpen && (
                              <div className="absolute right-0 z-30 mt-1.5 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-left shadow-xl">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onContribute(r);
                                  }}
                                  className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                >
                                  <ArrowUpCircle className="h-3.5 w-3.5" />
                                  Aportar fondos
                                </button>
                                <button
                                  type="button"
                                  disabled={r.accumulatedAmountMinor <= 0}
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onPayCard(r);
                                  }}
                                  className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50 disabled:opacity-40 cursor-pointer"
                                >
                                  <CreditCardIcon className="h-3.5 w-3.5" />
                                  Pagar tarjeta
                                </button>
                                <button
                                  type="button"
                                  disabled={r.accumulatedAmountMinor <= 0}
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onWithdraw(r);
                                  }}
                                  className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-50 disabled:opacity-40 cursor-pointer"
                                >
                                  <ArrowDownCircle className="h-3.5 w-3.5" />
                                  Retirar fondos
                                </button>
                                <div className="my-1 border-t border-slate-100" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onEdit(r);
                                  }}
                                  className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Editar reserva
                                </button>
                                <button
                                  type="button"
                                  disabled={r.accumulatedAmountMinor > 0}
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onDelete(r);
                                  }}
                                  className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  {r.accumulatedAmountMinor > 0 ? 'Con saldo activo' : 'Eliminar'}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Cards */}
          <div className="divide-y divide-slate-100 border-t border-slate-100 md:hidden">
            {pageItems.map((r) => {
              const card = cardMap.get(r.cardId);
              const pct =
                r.targetAmountMinor > 0
                  ? Math.min(100, Math.round((r.accumulatedAmountMinor / r.targetAmountMinor) * 100))
                  : 0;
              return (
                <div key={r.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#0F2749]">{r.name}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {formatReserveSlashDate(r.targetDate)} ·{' '}
                        {card ? `${card.brand} •••• ${card.lastFour}` : r.currency}
                      </p>
                    </div>
                    <p className="shrink-0 font-mono text-sm font-extrabold text-[#0F2749] tabular-nums">
                      {formatConsumoCompactMoney(r.targetAmountMinor, r.currency)}
                    </p>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${pct >= 100 ? 'bg-[#16A34A]' : 'bg-[#0D63F3]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ReserveStatusPill reserve={r} />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onContribute(r)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#DCFCE7] px-2.5 text-[11px] font-bold text-[#15803D] cursor-pointer"
                      >
                        <ArrowUpCircle className="h-3.5 w-3.5" />
                        Aportar
                      </button>
                      <button
                        type="button"
                        disabled={r.accumulatedAmountMinor <= 0}
                        onClick={() => onPayCard(r)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#E6F0FE] px-2.5 text-[11px] font-bold text-[#1D4ED8] disabled:opacity-40 cursor-pointer"
                      >
                        <CreditCardIcon className="h-3.5 w-3.5" />
                        Pagar
                      </button>
                      <button
                        type="button"
                        aria-label={`Ver ${r.name}`}
                        onClick={() => onViewHistory(r)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 cursor-pointer"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 sm:px-5">
            <p className="text-xs font-medium text-[#0F2749]">
              Mostrando {showStart}–{showEnd} de {reserves.length} registros
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Página anterior"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  className={`flex h-8 min-w-[32px] items-center justify-center rounded-lg px-2 text-xs font-bold transition-colors cursor-pointer ${
                    p === safePage
                      ? 'bg-[#1D63DC] text-white shadow-2xs'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {p}
                </button>
              ))}
              <button
                type="button"
                aria-label="Página siguiente"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
