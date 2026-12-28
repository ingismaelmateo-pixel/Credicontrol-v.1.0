import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  List,
  MoreHorizontal,
  Pencil,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { MonthlyBudget } from '../../types/finance';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import {
  formatBudgetShortPeriod,
  getBudgetDisplayBadge,
  type BudgetRowItem,
} from '../../utils/presupuestosView';
import { getCategoryIconMeta } from '../consumos/CategoryVisuals';

interface BudgetListCardProps {
  rows: BudgetRowItem[];
  availableMonths: string[];
  availableCategories: string[];
  monthFilter: string;
  onMonthFilterChange: (month: string) => void;
  categoryFilter: string;
  onCategoryFilterChange: (category: string) => void;
  onExportCsv: () => void;
  onViewDetail: (item: BudgetRowItem) => void;
  onEdit: (budget: MonthlyBudget) => void;
  onDelete: (budget: MonthlyBudget) => void;
}

const PAGE_SIZE = 5;

function BudgetStatusPill({ alertLevel }: { alertLevel: BudgetRowItem['alertLevel'] }) {
  const badge = getBudgetDisplayBadge(alertLevel);
  if (badge.key === 'critical100') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] px-3 py-0.5 text-[11.5px] font-bold text-[#DC2626] whitespace-nowrap">
        <XCircle className="h-3.5 w-3.5 fill-[#DC2626] text-white" />
        {badge.label}
      </span>
    );
  }
  if (badge.key === 'warning80') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-3 py-0.5 text-[11.5px] font-bold text-[#B45309] whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5" />
        {badge.label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-3 py-0.5 text-[11.5px] font-bold text-[#15803D] whitespace-nowrap">
      <CheckCircle2 className="h-3.5 w-3.5 fill-[#15803D] text-white" />
      {badge.label}
    </span>
  );
}

export function BudgetListCard({
  rows,
  availableMonths,
  availableCategories,
  monthFilter,
  onMonthFilterChange,
  categoryFilter,
  onCategoryFilterChange,
  onExportCsv,
  onViewDetail,
  onEdit,
  onDelete,
}: BudgetListCardProps) {
  const [page, setPage] = useState(1);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageItems = rows.slice(startIdx, startIdx + PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [monthFilter, categoryFilter, rows.length]);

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

  const showStart = rows.length === 0 ? 0 : startIdx + 1;
  const showEnd = Math.min(rows.length, startIdx + pageItems.length);

  return (
    <section
      ref={containerRef}
      aria-label="Mis Presupuestos"
      className="rounded-2xl border border-slate-200/80 bg-white shadow-xs"
    >
      <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-2">
          <List className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Mis Presupuestos
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <select
              aria-label="Filtrar presupuestos por mes"
              value={monthFilter}
              onChange={(e) => onMonthFilterChange(e.target.value)}
              className="h-9 appearance-none rounded-xl border border-slate-200 bg-white pr-7 pl-3 text-xs font-semibold text-[#0F2749] shadow-2xs hover:border-blue-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              <option value="all">Todos los meses</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatBudgetShortPeriod(m)}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-slate-500">
              ▾
            </span>
          </div>

          <div className="relative">
            <select
              aria-label="Filtrar presupuestos por categoría"
              value={categoryFilter}
              onChange={(e) => onCategoryFilterChange(e.target.value)}
              className="h-9 appearance-none rounded-xl border border-slate-200 bg-white pr-7 pl-3 text-xs font-semibold text-[#0F2749] shadow-2xs hover:border-blue-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              <option value="all">Todas las categorías</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] text-slate-500">
              ▾
            </span>
          </div>

          <button
            type="button"
            disabled={rows.length === 0}
            onClick={onExportCsv}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 hover:bg-blue-50 disabled:opacity-45 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar</span>
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="border-t border-slate-100 px-5 py-10 text-center text-xs text-slate-500">
          No hay presupuestos que coincidan con los filtros seleccionados.
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[780px] text-sm">
              <thead>
                <tr className="bg-[#E6EFFC] text-left text-xs font-bold text-[#0F2749]">
                  <th className="px-5 py-2.5">Período</th>
                  <th className="px-3 py-2.5">Categoría</th>
                  <th className="px-3 py-2.5 text-right">Monto Presupuestado</th>
                  <th className="px-3 py-2.5 text-right">Gastado</th>
                  <th className="px-3 py-2.5 text-right">Restante</th>
                  <th className="px-3 py-2.5 text-center">Estado</th>
                  <th className="px-5 py-2.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pageItems.map((item) => {
                  const { budget, limitMinor, spentMinor, remainingMinor, alertLevel } = item;
                  const { Icon: CatIcon, colorClass } = getCategoryIconMeta(budget.category);
                  const menuOpen = openMenuId === budget.id;

                  return (
                    <tr key={budget.id} className="transition-colors hover:bg-blue-50/35">
                      <td className="px-5 py-3 text-xs font-semibold text-[#0F2749] whitespace-nowrap">
                        {formatBudgetShortPeriod(budget.month)}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <CatIcon className={`h-4 w-4 shrink-0 ${colorClass}`} />
                          <span className="truncate text-[13px] font-bold text-[#0F2749]">
                            {budget.category}
                          </span>
                          {budget.currency === 'USD' && (
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                              USD
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-[13px] font-bold text-[#0F2749] tabular-nums whitespace-nowrap">
                        {formatConsumoCompactMoney(limitMinor, budget.currency)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-[13px] font-semibold text-[#0F2749] tabular-nums whitespace-nowrap">
                        {formatConsumoCompactMoney(spentMinor, budget.currency)}
                      </td>
                      <td
                        className={`px-3 py-3 text-right font-mono text-[13px] font-extrabold tabular-nums whitespace-nowrap ${
                          remainingMinor < 0 ? 'text-[#DC2626]' : 'text-[#0F2749]'
                        }`}
                      >
                        {remainingMinor < 0 ? '-' : ''}
                        {formatConsumoCompactMoney(Math.abs(remainingMinor), budget.currency)}
                      </td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <BudgetStatusPill alertLevel={alertLevel} />
                      </td>
                      <td className="relative px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center overflow-hidden rounded-full bg-[#E6F0FE]">
                          <button
                            type="button"
                            aria-label={`Ver detalle de ${budget.category}`}
                            title="Ver detalle y consumos"
                            onClick={() => onViewDetail(item)}
                            className="inline-flex h-7 w-9 items-center justify-center text-[#1D63DC] transition-colors hover:bg-[#1D63DC] hover:text-white cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <div className="relative border-l border-blue-200/80">
                            <button
                              type="button"
                              aria-label={`Más acciones de ${budget.category}`}
                              aria-expanded={menuOpen}
                              onClick={() => setOpenMenuId(menuOpen ? null : budget.id)}
                              className="inline-flex h-7 w-9 items-center justify-center text-[#1D63DC] transition-colors hover:bg-[#1D63DC] hover:text-white cursor-pointer"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>

                            {menuOpen && (
                              <div className="absolute right-0 z-30 mt-1.5 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-left shadow-xl">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onEdit(budget);
                                  }}
                                  className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  Editar presupuesto
                                </button>
                                <Link
                                  to="/consumos"
                                  onClick={() => setOpenMenuId(null)}
                                  className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50"
                                >
                                  <ArrowRight className="h-3.5 w-3.5" />
                                  Ver consumos
                                </Link>
                                <div className="my-1 border-t border-slate-100" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMenuId(null);
                                    onDelete(budget);
                                  }}
                                  className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Eliminar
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
            {pageItems.map((item) => {
              const { budget, limitMinor, spentMinor, remainingMinor, percentUsed, alertLevel } = item;
              const { Icon: CatIcon, colorClass } = getCategoryIconMeta(budget.category);
              return (
                <div key={budget.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <CatIcon className={`h-4 w-4 shrink-0 ${colorClass}`} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#0F2749]">
                          {budget.category}
                        </p>
                        <p className="text-[11px] font-medium text-slate-500">
                          {formatBudgetShortPeriod(budget.month)} · {budget.currency}
                        </p>
                      </div>
                    </div>
                    <p
                      className={`shrink-0 font-mono text-sm font-extrabold tabular-nums ${
                        remainingMinor < 0 ? 'text-[#DC2626]' : 'text-[#0F2749]'
                      }`}
                    >
                      {remainingMinor < 0 ? '-' : ''}
                      {formatConsumoCompactMoney(Math.abs(remainingMinor), budget.currency)}
                    </p>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        alertLevel === 'critical100'
                          ? 'bg-rose-500'
                          : alertLevel === 'warning80'
                            ? 'bg-amber-500'
                            : 'bg-[#0D63F3]'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, percentUsed))}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      Gastado:{' '}
                      <strong className="font-mono text-[#0F2749] tabular-nums">
                        {formatConsumoCompactMoney(spentMinor, budget.currency)}
                      </strong>
                    </span>
                    <span>
                      Tope:{' '}
                      <strong className="font-mono text-[#0F2749] tabular-nums">
                        {formatConsumoCompactMoney(limitMinor, budget.currency)}
                      </strong>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <BudgetStatusPill alertLevel={alertLevel} />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Ver ${budget.category}`}
                        onClick={() => onViewDetail(item)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#E6F0FE] text-[#1D63DC] cursor-pointer"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Editar ${budget.category}`}
                        onClick={() => onEdit(budget)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Eliminar ${budget.category}`}
                        onClick={() => onDelete(budget)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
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
              Mostrando {showStart}–{showEnd} de {rows.length} registros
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
