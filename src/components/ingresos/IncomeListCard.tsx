import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  List,
  Lock,
  MoreHorizontal,
  Pencil,
  Trash2,
} from 'lucide-react';
import { INCOME_CATEGORIES, type IncomeCategory, type IncomeRecord } from '../../types/planning';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import { formatIncomeSlashDate, type IncomeTimeframeFilter } from '../../utils/ingresosView';
import { IncomeCategoryBadge } from './IncomeCategoryVisuals';

interface IncomeListCardProps {
  incomes: IncomeRecord[];
  categoryFilter: 'ALL' | IncomeCategory;
  onCategoryFilterChange: (cat: 'ALL' | IncomeCategory) => void;
  timeframeFilter: IncomeTimeframeFilter;
  onTimeframeFilterChange: (tf: IncomeTimeframeFilter) => void;
  onExportCsv: () => void;
  onView: (inc: IncomeRecord) => void;
  onEdit: (inc: IncomeRecord) => void;
  onMarkReceived: (inc: IncomeRecord) => void;
  onReconcile: (inc: IncomeRecord) => void;
  onDelete: (inc: IncomeRecord) => void;
  busyId: string | null;
}

const PAGE_SIZE = 5;

export function IncomeListCard({
  incomes,
  categoryFilter,
  onCategoryFilterChange,
  timeframeFilter,
  onTimeframeFilterChange,
  onExportCsv,
  onView,
  onEdit,
  onMarkReceived,
  onReconcile,
  onDelete,
  busyId,
}: IncomeListCardProps) {
  const [page, setPage] = useState(1);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const totalPages = Math.max(1, Math.ceil(incomes.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageItems = incomes.slice(startIdx, startIdx + PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [categoryFilter, timeframeFilter, incomes.length]);

  useEffect(() => {
    if (!openMenuId) return;
    function handleOutside(e: MouseEvent) {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openMenuId]);

  const showStart = incomes.length === 0 ? 0 : startIdx + 1;
  const showEnd = Math.min(incomes.length, startIdx + pageItems.length);

  return (
    <section
      ref={menuContainerRef}
      aria-label="Lista de Ingresos"
      className="rounded-2xl border border-slate-200/80 bg-white shadow-xs"
    >
      {/* Header Row */}
      <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-2">
          <List className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Lista de Ingresos
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <select
              aria-label="Filtrar ingresos por tipo"
              value={categoryFilter}
              onChange={(e) => onCategoryFilterChange(e.target.value as 'ALL' | IncomeCategory)}
              className="h-9 appearance-none rounded-xl border border-slate-200 bg-white pr-7 pl-3 text-xs font-semibold text-[#0F2749] shadow-2xs hover:border-blue-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              <option value="ALL">Todos los tipos</option>
              {INCOME_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-slate-500">
              ▾
            </span>
          </div>

          <div className="relative">
            <select
              aria-label="Filtrar ingresos por período"
              value={timeframeFilter}
              onChange={(e) => onTimeframeFilterChange(e.target.value as IncomeTimeframeFilter)}
              className="h-9 appearance-none rounded-xl border border-slate-200 bg-white pr-7 pl-3 text-xs font-semibold text-[#0F2749] shadow-2xs hover:border-blue-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              <option value="this_month">Este mes</option>
              <option value="prev_month">Mes anterior</option>
              <option value="last_3_months">Últimos 3 meses</option>
              <option value="this_year">Este año</option>
              <option value="all">Todos</option>
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-slate-500">
              ▾
            </span>
          </div>

          <button
            type="button"
            onClick={onExportCsv}
            disabled={incomes.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 hover:bg-blue-50 disabled:opacity-45 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#0F2749]" />
            <span>Exportar</span>
          </button>
        </div>
      </div>

      {incomes.length === 0 ? (
        <div className="border-t border-slate-100 px-5 py-10 text-center text-xs text-slate-500">
          No hay ingresos que coincidan con los filtros seleccionados.
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[780px] text-sm">
              <thead>
                <tr className="bg-[#E6EFFC] text-left text-xs font-bold text-[#0F2749]">
                  <th className="px-5 py-2.5">Fecha</th>
                  <th className="px-3 py-2.5">Tipo</th>
                  <th className="px-3 py-2.5">Descripción</th>
                  <th className="px-3 py-2.5 text-right">Monto</th>
                  <th className="px-3 py-2.5 text-center">Moneda</th>
                  <th className="px-3 py-2.5">Frecuencia</th>
                  <th className="px-3 py-2.5 text-center">Estado</th>
                  <th className="px-5 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageItems.map((inc) => {
                  const menuOpen = openMenuId === inc.id;
                  return (
                    <tr key={inc.id} className="transition-colors hover:bg-blue-50/35">
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-[#0F2749] tabular-nums whitespace-nowrap">
                        {formatIncomeSlashDate(inc.date)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <IncomeCategoryBadge category={inc.category} compact />
                      </td>
                      <td className="max-w-[260px] px-3 py-3">
                        <p className="truncate text-[13px] font-semibold text-[#0F2749]" title={inc.name}>
                          {inc.description || inc.name}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-[13px] font-extrabold text-[#0F2749] tabular-nums whitespace-nowrap">
                        {formatConsumoCompactMoney(inc.amountMinor, inc.currency)}
                      </td>
                      <td className="px-3 py-3 text-center text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {inc.currency}
                      </td>
                      <td className="px-3 py-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {inc.frequency}
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        {inc.status === 'Recibido' ? (
                          <span
                            title={inc.reconciled ? 'Conciliado y protegido' : 'Recibido'}
                            className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-3 py-0.5 text-[11.5px] font-bold text-[#15803D]"
                          >
                            {inc.reconciled && <Lock className="h-3 w-3" />}
                            Recibido
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-0.5 text-[11.5px] font-bold text-amber-800">
                            Pendiente
                          </span>
                        )}
                      </td>
                      <td className="relative px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={`Ver detalle de ${inc.name}`}
                            title="Ver detalle"
                            onClick={() => onView(inc)}
                            className="inline-flex h-7 w-9 items-center justify-center rounded-full bg-[#E6F0FE] text-[#1D63DC] transition-colors hover:bg-[#1D63DC] hover:text-white cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>

                          <div className="relative">
                            <button
                              type="button"
                              aria-label={`Más acciones para ${inc.name}`}
                              aria-expanded={menuOpen}
                              onClick={() => setOpenMenuId(menuOpen ? null : inc.id)}
                              className="inline-flex h-7 w-9 items-center justify-center rounded-full bg-[#E6F0FE] text-[#1D63DC] transition-colors hover:bg-[#1D63DC] hover:text-white cursor-pointer"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>

                            {menuOpen && (
                              <div className="absolute right-0 z-30 mt-1.5 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-left shadow-xl">
                                {inc.status === 'Pendiente' && (
                                  <button
                                    type="button"
                                    disabled={busyId === inc.id}
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      onMarkReceived(inc);
                                    }}
                                    className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Marcar como recibido
                                  </button>
                                )}
                                {inc.status === 'Recibido' && !inc.reconciled && (
                                  <button
                                    type="button"
                                    disabled={busyId === inc.id}
                                    onClick={() => {
                                      setOpenMenuId(null);
                                      onReconcile(inc);
                                    }}
                                    className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#0F2749] hover:bg-blue-50 cursor-pointer"
                                  >
                                    <Lock className="h-3.5 w-3.5 text-[#1D63DC]" />
                                    Conciliar ingreso
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onEdit(inc);
                                  }}
                                  className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Editar ingreso
                                </button>
                                <button
                                  type="button"
                                  disabled={inc.reconciled || busyId === inc.id}
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onDelete(inc);
                                  }}
                                  className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  {inc.reconciled ? 'Bloqueado (conciliado)' : 'Eliminar'}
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

          {/* Mobile Card List */}
          <div className="divide-y divide-slate-100 border-t border-slate-100 md:hidden">
            {pageItems.map((inc) => (
              <div key={inc.id} className="space-y-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <IncomeCategoryBadge category={inc.category} compact />
                    <p className="truncate text-sm font-bold text-[#0F2749]">
                      {inc.description || inc.name}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {formatIncomeSlashDate(inc.date)} · {inc.frequency} · {inc.currency}
                    </p>
                  </div>
                  <p className="shrink-0 font-mono text-sm font-extrabold text-[#0F2749] tabular-nums">
                    {formatConsumoCompactMoney(inc.amountMinor, inc.currency)}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2">
                  {inc.status === 'Recibido' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D]">
                      {inc.reconciled && <Lock className="h-3 w-3" />}
                      Recibido
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      Pendiente
                    </span>
                  )}

                  <div className="flex items-center gap-1.5">
                    {inc.status === 'Pendiente' && (
                      <button
                        type="button"
                        disabled={busyId === inc.id}
                        onClick={() => onMarkReceived(inc)}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#DCFCE7] px-2.5 text-[11px] font-bold text-[#15803D] cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Recibir
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Ver ${inc.name}`}
                      onClick={() => onView(inc)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#E6F0FE] text-[#1D63DC] cursor-pointer"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Editar ${inc.name}`}
                      onClick={() => onEdit(inc)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={inc.reconciled || busyId === inc.id}
                      aria-label={`Eliminar ${inc.name}`}
                      onClick={() => onDelete(inc)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 disabled:opacity-35 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 sm:px-5">
            <p className="text-xs font-medium text-[#0F2749]">
              Mostrando {showStart}–{showEnd} de {incomes.length} registros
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
