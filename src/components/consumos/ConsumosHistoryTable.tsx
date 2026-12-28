import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Filter,
  List,
  Paperclip,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { EXPENSE_CATEGORIES, type CreditCard, type Currency } from '../../types/finance';
import {
  LEDGER_STATUSES,
  TRANSACTION_TYPES,
  type UnifiedLedgerEntry,
} from '../../types/transaction';
import {
  buildVisiblePageNumbers,
  formatConsumoCompactMoney,
  formatShortSlashDate,
  getShortCategoryLabel,
  type PaginationResult,
} from '../../utils/consumosView';
import { getCategoryIconMeta, InlineCardBrandChip } from './CategoryVisuals';

interface ConsumosHistoryTableProps {
  pagination: PaginationResult<UnifiedLedgerEntry>;
  cards: CreditCard[];
  cardMap: Map<string, CreditCard>;
  filtersOpen: boolean;
  onToggleFilters: () => void;
  tab: 'all' | 'installments' | 'pending';
  onTabChange: (tab: 'all' | 'installments' | 'pending') => void;
  search: string;
  onSearchChange: (val: string) => void;
  filterCard: string;
  onFilterCardChange: (val: string) => void;
  filterCategory: string;
  onFilterCategoryChange: (val: string) => void;
  filterType: string;
  onFilterTypeChange: (val: string) => void;
  filterStatus: string;
  onFilterStatusChange: (val: string) => void;
  includePayments: boolean;
  onIncludePaymentsChange: (val: boolean) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  onPageChange: (page: number) => void;
  onInspectEntry: (entry: UnifiedLedgerEntry, mode: 'view' | 'correct' | 'reverse') => void;
  activeCurrency: Currency;
}

function getStatusBadge(status: UnifiedLedgerEntry['status']) {
  if (status === 'Contabilizado') {
    return {
      label: 'Registrado',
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

export function ConsumosHistoryTable({
  pagination,
  cards,
  cardMap,
  filtersOpen,
  onToggleFilters,
  tab,
  onTabChange,
  search,
  onSearchChange,
  filterCard,
  onFilterCardChange,
  filterCategory,
  onFilterCategoryChange,
  filterType,
  onFilterTypeChange,
  filterStatus,
  onFilterStatusChange,
  includePayments,
  onIncludePaymentsChange,
  hasActiveFilters,
  onResetFilters,
  onPageChange,
  onInspectEntry,
  activeCurrency,
}: ConsumosHistoryTableProps) {
  const pageNumbers = buildVisiblePageNumbers(pagination.page, pagination.totalPages);

  return (
    <section
      aria-label="Historial de Consumos"
      className="flex flex-1 flex-col rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
    >
      {/* Header Row */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <List className="h-5 w-5 text-[#1D63DC]" />
          <h2 className="text-[17px] font-bold tracking-tight text-[#0F2749]">
            Historial de Consumos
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
        <div className="mb-3.5 space-y-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'installments', label: 'En cuotas' },
                  { id: 'pending', label: 'Pendientes' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onTabChange(t.id)}
                  className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                    tab === t.id
                      ? 'bg-[#1D63DC] text-white'
                      : 'text-slate-600 hover:text-[#0F2749]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePayments}
                  onChange={(e) => onIncludePaymentsChange(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Incluir pagos
              </label>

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
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                aria-label="Filtrar historial por texto"
                placeholder="Buscar..."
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
              aria-label="Filtrar por categoría"
              value={filterCategory}
              onChange={(e) => onFilterCategoryChange(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-[#0F2749] focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">Todas las categorías</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
              {includePayments && <option value="Pago">Pago</option>}
            </select>

            <select
              aria-label="Filtrar por tipo"
              value={filterType}
              onChange={(e) => onFilterTypeChange(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-[#0F2749] focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">Todos los tipos</option>
              {TRANSACTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
              {includePayments && <option value="Pago">Pago</option>}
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
                  {st}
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
            No se encontraron movimientos en {activeCurrency} con los filtros actuales.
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
                  <th className="px-2 py-2">Establecimiento</th>
                  <th className="px-2 py-2">Categoría</th>
                  <th className="px-2 py-2">Tarjeta</th>
                  <th className="px-2 py-2 text-right">Monto</th>
                  <th className="px-2 py-2 text-center">Estado</th>
                  <th className="px-1.5 py-2 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[11.5px]">
                {pagination.items.map((entry) => {
                  const card = cardMap.get(entry.cardId);
                  const { Icon, colorClass } = getCategoryIconMeta(entry.category);
                  const badge = getStatusBadge(entry.status);
                  const isCredit =
                    entry.kind === 'payment' || entry.transaction?.direction === 'credit';
                  const canMutate =
                    entry.status !== 'Revertido' &&
                    entry.transaction?.sourceCollection !== 'expenses';

                  return (
                    <tr
                      key={entry.key}
                      className="transition-colors hover:bg-blue-50/35"
                    >
                      <td className="whitespace-nowrap px-2 py-2.5 font-mono text-[11px] text-slate-700 tabular-nums">
                        {formatShortSlashDate(entry.date)}
                      </td>
                      <td className="max-w-[128px] px-2 py-2.5">
                        <div className="flex min-w-0 items-center gap-1">
                          <p
                            className={`truncate font-semibold ${
                              entry.status === 'Revertido'
                                ? 'text-slate-400 line-through'
                                : 'text-[#0F2749]'
                            }`}
                            title={entry.merchant}
                          >
                            {entry.merchant}
                          </p>
                          {entry.hasReceipt && (
                            <button
                              type="button"
                              aria-label={`Ver factura adjunta de ${entry.merchant}`}
                              title="Tiene factura adjunta"
                              onClick={() => onInspectEntry(entry, 'view')}
                              className="shrink-0 rounded p-0.5 text-[#1D63DC] transition-colors hover:bg-blue-100 cursor-pointer"
                            >
                              <Paperclip className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        {entry.installmentCount > 1 && (
                          <span className="block text-[10px] font-medium text-blue-700">
                            {entry.installmentsPaid}/{entry.installmentCount} cuotas
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5">
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-700">
                          <Icon className={`h-3.5 w-3.5 shrink-0 ${colorClass}`} />
                          <span>{getShortCategoryLabel(entry.category)}</span>
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5">
                        {card ? (
                          <span className="inline-flex items-center gap-1">
                            <InlineCardBrandChip brand={card.brand} />
                            <span className="font-mono text-[11px] font-medium text-slate-700 tabular-nums">
                              {card.lastFour}
                            </span>
                          </span>
                        ) : (
                          <span className="text-[11px] text-slate-400">Eliminada</span>
                        )}
                      </td>
                      <td
                        className={`whitespace-nowrap px-2 py-2.5 text-right font-mono text-[11.5px] font-bold tabular-nums ${
                          entry.status === 'Revertido'
                            ? 'text-slate-400 line-through'
                            : isCredit
                              ? 'text-emerald-700'
                              : 'text-[#0F2749]'
                        }`}
                      >
                        {isCredit ? '-' : ''}
                        {formatConsumoCompactMoney(entry.amountMinor, entry.currency)}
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
                            aria-label={`Ver detalle de ${entry.merchant}`}
                            title="Ver detalle"
                            onClick={() => onInspectEntry(entry, 'view')}
                            className="rounded-lg p-1 text-[#1D4ED8] transition-colors hover:bg-blue-50 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Editar ${entry.merchant}`}
                            title={canMutate && entry.transaction ? 'Corregir (auditado)' : 'Ver registro'}
                            onClick={() =>
                              onInspectEntry(
                                entry,
                                canMutate && entry.transaction ? 'correct' : 'view',
                              )
                            }
                            className="rounded-lg p-1 text-[#0F2749] transition-colors hover:bg-slate-100 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Revertir ${entry.merchant}`}
                            title={canMutate ? 'Revertir movimiento' : 'Ver registro'}
                            onClick={() => onInspectEntry(entry, canMutate ? 'reverse' : 'view')}
                            className="rounded-lg p-1 text-rose-600 transition-colors hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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
            {pagination.items.map((entry) => {
              const card = cardMap.get(entry.cardId);
              const { Icon, colorClass } = getCategoryIconMeta(entry.category);
              const badge = getStatusBadge(entry.status);
              const isCredit =
                entry.kind === 'payment' || entry.transaction?.direction === 'credit';

              return (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => onInspectEntry(entry, 'view')}
                  className="flex w-full items-start justify-between gap-3 py-3 text-left transition-colors hover:bg-slate-50 cursor-pointer"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100">
                      <Icon className={`h-4 w-4 ${colorClass}`} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <p
                          className={`truncate text-sm font-semibold ${
                            entry.status === 'Revertido'
                              ? 'text-slate-400 line-through'
                              : 'text-[#0F2749]'
                          }`}
                        >
                          {entry.merchant}
                        </p>
                        {entry.hasReceipt && (
                          <Paperclip
                            className="h-3.5 w-3.5 shrink-0 text-[#1D63DC]"
                            aria-label="Tiene factura adjunta"
                          />
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {formatShortSlashDate(entry.date)} · {getShortCategoryLabel(entry.category)}
                        {card ? ` · •••• ${card.lastFour}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`whitespace-nowrap font-mono text-sm font-bold tabular-nums ${
                        entry.status === 'Revertido'
                          ? 'text-slate-400 line-through'
                          : isCredit
                            ? 'text-emerald-700'
                            : 'text-[#0F2749]'
                      }`}
                    >
                      {isCredit ? '-' : ''}
                      {formatConsumoCompactMoney(entry.amountMinor, entry.currency)}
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

      {/* Pagination Footer matching mockup */}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5 text-xs text-slate-600">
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
