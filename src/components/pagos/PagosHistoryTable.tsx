import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Filter,
  List,
  Paperclip,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import {
  PAYMENT_METHODS,
  type CreditCard,
  type Currency,
} from '../../types/finance';
import { LEDGER_STATUSES, type LedgerPayment } from '../../types/transaction';
import {
  buildVisiblePageNumbers,
  formatConsumoCompactMoney,
  formatShortSlashDate,
  type PaginationResult,
} from '../../utils/consumosView';
import { getShortPaymentMethodLabel } from '../../utils/pagosView';
import { InlineCardBrandChip } from '../consumos/CategoryVisuals';

interface PagosHistoryTableProps {
  pagination: PaginationResult<LedgerPayment>;
  cards: CreditCard[];
  cardMap: Map<string, CreditCard>;
  filtersOpen: boolean;
  onToggleFilters: () => void;
  search: string;
  onSearchChange: (val: string) => void;
  filterCard: string;
  onFilterCardChange: (val: string) => void;
  filterMethod: string;
  onFilterMethodChange: (val: string) => void;
  filterStatus: string;
  onFilterStatusChange: (val: string) => void;
  periodScope: 'month' | 'all';
  onPeriodScopeChange: (val: 'month' | 'all') => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  onPageChange: (page: number) => void;
  onViewPayment: (payment: LedgerPayment) => void;
  onConfirmPayment: (payment: LedgerPayment) => void;
  onReversePayment: (payment: LedgerPayment) => void;
  busy?: boolean;
  activeCurrency: Currency;
}

function getPaymentBadge(status: LedgerPayment['status']) {
  if (status === 'Contabilizado') {
    return {
      label: 'Completado',
      className: 'bg-[#D1FAE5] text-[#065F46]',
    };
  }
  if (status === 'Pendiente') {
    return {
      label: 'Pendiente',
      className: 'bg-[#FEF3C7] text-[#92400E]',
    };
  }
  return {
    label: 'Revertido',
    className: 'bg-slate-200 text-slate-500',
  };
}

export function PagosHistoryTable({
  pagination,
  cards,
  cardMap,
  filtersOpen,
  onToggleFilters,
  search,
  onSearchChange,
  filterCard,
  onFilterCardChange,
  filterMethod,
  onFilterMethodChange,
  filterStatus,
  onFilterStatusChange,
  periodScope,
  onPeriodScopeChange,
  hasActiveFilters,
  onResetFilters,
  onPageChange,
  onViewPayment,
  onConfirmPayment,
  onReversePayment,
  busy = false,
  activeCurrency,
}: PagosHistoryTableProps) {
  const pageNumbers = buildVisiblePageNumbers(pagination.page, pagination.totalPages);

  return (
    <section
      aria-label="Historial de Pagos"
      className="flex flex-1 flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
    >
      {/* Header Row */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <List className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Historial de Pagos
          </h2>
        </div>

        <button
          type="button"
          aria-expanded={filtersOpen}
          onClick={onToggleFilters}
          className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
            filtersOpen || hasActiveFilters
              ? 'border-blue-300 bg-blue-50 text-[#1D4ED8]'
              : 'border-slate-200 bg-slate-50 text-[#0F2749] hover:bg-slate-100'
          }`}
        >
          <Filter className="h-3.5 w-3.5" />
          <span>Filtros</span>
          {hasActiveFilters && (
            <span className="h-1.5 w-1.5 rounded-full bg-[#1D63DC]" aria-hidden="true" />
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${filtersOpen ? 'rotate-180' : ''}`}
          />
        </button>
      </div>

      {/* Expandable Filter Panel */}
      {filtersOpen && (
        <div className="mb-3 space-y-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: 'Todos los meses' },
                  { id: 'month', label: 'Solo mes actual' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onPeriodScopeChange(opt.id)}
                  className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                    periodScope === opt.id
                      ? 'bg-[#1D63DC] text-white'
                      : 'text-slate-600 hover:text-[#0F2749]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D63DC] hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Limpiar
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Filtrar pagos por texto"
                placeholder="Buscar referencia..."
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-2.5 pl-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <select
              aria-label="Filtrar por tarjeta"
              value={filterCard}
              onChange={(e) => onFilterCardChange(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-[#0F2749] focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">Todas las tarjetas</option>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.lastFour}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por método"
              value={filterMethod}
              onChange={(e) => onFilterMethodChange(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-[#0F2749] focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">Todos los métodos</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {getShortPaymentMethodLabel(m)}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por estado"
              value={filterStatus}
              onChange={(e) => onFilterStatusChange(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-[#0F2749] focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">Todos los estados</option>
              {LEDGER_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st === 'Contabilizado' ? 'Completado' : st}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Table Content */}
      {pagination.items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
          <p className="text-xs font-medium text-slate-600">
            No se encontraron pagos en {activeCurrency} con los filtros actuales.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-2 text-xs font-semibold text-[#1D63DC] hover:underline cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-semibold text-[#0F2749]">
                  <th className="px-2 py-2">Fecha</th>
                  <th className="px-2 py-2">Tarjeta</th>
                  <th className="px-2 py-2">Método</th>
                  <th className="px-2 py-2 text-right">Importe</th>
                  <th className="px-2 py-2">Referencia</th>
                  <th className="px-2 py-2 text-center">Estado</th>
                  <th className="px-1.5 py-2 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[11.5px]">
                {pagination.items.map((pay) => {
                  const card = cardMap.get(pay.cardId);
                  const badge = getPaymentBadge(pay.status);
                  const isReversed = pay.status === 'Revertido';

                  return (
                    <tr key={pay.id} className="transition-colors hover:bg-blue-50/35">
                      <td className="whitespace-nowrap px-2 py-2.5 font-mono text-[11px] text-slate-700 tabular-nums">
                        {formatShortSlashDate(pay.date)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5">
                        <div className="inline-flex items-center gap-1">
                          {card ? (
                            <>
                              <InlineCardBrandChip brand={card.brand} />
                              <span className="font-mono text-[11px] font-semibold text-[#0F2749] tabular-nums">
                                {card.lastFour}
                              </span>
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-400">Eliminada</span>
                          )}
                          {pay.receipt && (
                            <button
                              type="button"
                              aria-label={`Ver comprobante de pago ${pay.reference || pay.id}`}
                              title="Tiene factura de pago adjunta"
                              onClick={() => onViewPayment(pay)}
                              className="rounded p-0.5 text-[#1D63DC] transition-colors hover:bg-blue-100 cursor-pointer"
                            >
                              <Paperclip className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td
                        className="max-w-[106px] truncate px-2 py-2.5 text-[11px] text-slate-700"
                        title={`${pay.method} · ${pay.sourceAccount}`}
                      >
                        {getShortPaymentMethodLabel(pay.method)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-2 py-2.5 text-right font-mono text-[11.5px] font-bold tabular-nums ${
                          isReversed ? 'text-slate-400 line-through' : 'text-[#0F2749]'
                        }`}
                      >
                        {formatConsumoCompactMoney(pay.amountMinor, pay.currency)}
                      </td>
                      <td
                        className="max-w-[108px] truncate px-2 py-2.5 font-mono text-[10.5px] text-slate-600"
                        title={pay.reference || 'Sin referencia'}
                      >
                        {pay.reference || '—'}
                      </td>
                      <td className="whitespace-nowrap px-1.5 py-2.5 text-center">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-1 py-2.5 text-right">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            aria-label={`Ver detalle del pago ${pay.reference || pay.id}`}
                            title="Ver detalle y comprobante"
                            onClick={() => onViewPayment(pay)}
                            className="rounded-lg p-1 text-[#1D4ED8] transition-colors hover:bg-blue-50 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {pay.status === 'Pendiente' && (
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Confirmar pago ${pay.reference || pay.id}`}
                              title="Confirmar pago"
                              onClick={() => onConfirmPayment(pay)}
                              className="rounded-lg p-1 text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-40 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {!isReversed && (
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Revertir pago ${pay.reference || pay.id}`}
                              title="Revertir pago"
                              onClick={() => onReversePayment(pay)}
                              className="rounded-lg p-1 text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="divide-y divide-slate-100 md:hidden">
            {pagination.items.map((pay) => {
              const card = cardMap.get(pay.cardId);
              const badge = getPaymentBadge(pay.status);
              const isReversed = pay.status === 'Revertido';

              return (
                <button
                  key={pay.id}
                  type="button"
                  onClick={() => onViewPayment(pay)}
                  className="flex w-full items-start justify-between gap-3 py-3 text-left transition-colors hover:bg-slate-50 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {card && <InlineCardBrandChip brand={card.brand} />}
                      <p
                        className={`truncate text-sm font-semibold ${
                          isReversed ? 'text-slate-400 line-through' : 'text-[#0F2749]'
                        }`}
                      >
                        {card ? `${card.name} · ${card.lastFour}` : 'Tarjeta eliminada'}
                      </p>
                      {pay.receipt && (
                        <Paperclip
                          className="h-3.5 w-3.5 shrink-0 text-[#1D63DC]"
                          aria-label="Tiene comprobante adjunto"
                        />
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {formatShortSlashDate(pay.date)} · {getShortPaymentMethodLabel(pay.method)}
                      {pay.reference ? ` · ${pay.reference}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`whitespace-nowrap font-mono text-sm font-bold tabular-nums ${
                        isReversed ? 'text-slate-400 line-through' : 'text-[#0F2749]'
                      }`}
                    >
                      {formatConsumoCompactMoney(pay.amountMinor, pay.currency)}
                    </p>
                    <span
                      className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Pagination Footer */}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
        <span className="tabular-nums">
          Mostrando {pagination.startItem}-{pagination.endItem} de {pagination.totalItems}{' '}
          {pagination.totalItems === 1 ? 'registro' : 'registros'}
        </span>

        <div className="inline-flex items-center gap-1" role="navigation" aria-label="Paginación">
          <button
            type="button"
            disabled={pagination.page <= 1}
            aria-label="Página anterior"
            onClick={() => onPageChange(pagination.page - 1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          {pageNumbers.map((num, idx) =>
            num === 'ellipsis' ? (
              <span key={`el-${idx}`} className="px-1.5 text-slate-400">
                ...
              </span>
            ) : (
              <button
                key={num}
                type="button"
                aria-current={pagination.page === num ? 'page' : undefined}
                onClick={() => onPageChange(num)}
                className={`flex h-8 min-w-[32px] items-center justify-center rounded-lg border px-2 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                  pagination.page === num
                    ? 'border-[#1D63DC] bg-[#1D63DC] text-white shadow-xs'
                    : 'border-slate-200 bg-white text-[#0F2749] hover:bg-slate-50'
                }`}
              >
                {num}
              </button>
            ),
          )}

          <button
            type="button"
            disabled={pagination.page >= pagination.totalPages}
            aria-label="Página siguiente"
            onClick={() => onPageChange(pagination.page + 1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
