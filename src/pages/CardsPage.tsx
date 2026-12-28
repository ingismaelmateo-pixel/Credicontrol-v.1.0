import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  DollarSign,
  Info,
  Landmark,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useCards, type EnrichedCardItem } from '../hooks/useCards';
import {
  CARD_STATUSES,
  CURRENCIES,
  type CardSortOption,
  type CardStatus,
  type CreditCard,
  type Currency,
} from '../types/finance';
import { resolveSelectedCardId } from '../utils/cardsView';
import { MasterCardTile } from '../components/cards/MasterCardTile';
import { SelectedCardInspector } from '../components/cards/SelectedCardInspector';
import { CardForm } from '../components/CardForm';
import { CardDetails } from '../components/CardDetails';
import { Button } from '../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';

const SORT_OPTIONS: { value: CardSortOption; label: string }[] = [
  { value: 'name_asc', label: 'Ordenar por: Nombre' },
  { value: 'limit_desc', label: 'Ordenar por: Mayor límite' },
  { value: 'limit_asc', label: 'Ordenar por: Menor límite' },
  { value: 'balance_desc', label: 'Ordenar por: Mayor balance' },
  { value: 'balance_asc', label: 'Ordenar por: Menor balance' },
];

function MisTarjetasHeaderEmblem() {
  return (
    <div
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-sm"
      aria-hidden="true"
    >
      <svg viewBox="0 0 28 22" className="h-6 w-7">
        <rect x="1" y="2" width="24" height="16" rx="3" fill="currentColor" opacity="0.28" />
        <rect x="3" y="4" width="24" height="16" rx="3" fill="currentColor" />
        <rect x="3" y="8" width="24" height="3" fill="#0F2749" opacity="0.45" />
        <rect x="6" y="14" width="7" height="2.5" rx="1" fill="#DBEAFE" />
      </svg>
    </div>
  );
}

export function CardsPage() {
  const {
    cards,
    filteredCards,
    banks,
    filters,
    updateFilter,
    resetFilters,
    dataLoading,
    localAdjustments,
    createOrUpdateCard,
    changeCardStatus,
    adjustOpeningBalance,
    removeCardSafely,
  } = useCards();

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<EnrichedCardItem | null>(null);
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [detailOpenAdjust, setDetailOpenAdjust] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState<EnrichedCardItem | null>(null);
  const [confirmStatus, setConfirmStatus] = useState<{
    item: EnrichedCardItem;
    status: CardStatus;
  } | null>(null);
  const [processingAction, setProcessingAction] = useState(false);
  const [tipDismissed, setTipDismissed] = useState(false);
  const inspectorRef = useRef<HTMLDivElement>(null);

  const activeSelectedId = useMemo(
    () => resolveSelectedCardId(filteredCards, selectedCardId),
    [filteredCards, selectedCardId],
  );

  const selectedItem = useMemo(
    () => filteredCards.find((item) => item.card.id === activeSelectedId) ?? null,
    [activeSelectedId, filteredCards],
  );

  const activeDetailItem = detailItemId
    ? cards.find((item) => item.card.id === detailItemId) ?? null
    : null;

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.bank !== 'ALL' ||
    filters.status !== 'ALL' ||
    filters.currency !== 'ALL';

  const openCreate = () => {
    setEditingItem(null);
    setFormOpen(true);
  };

  const openEdit = (item: EnrichedCardItem) => {
    setEditingItem(item);
    setFormOpen(true);
  };

  const openDetails = (item: EnrichedCardItem, openAdjust = false) => {
    setDetailItemId(item.card.id);
    setDetailOpenAdjust(openAdjust);
  };

  const handleSaveCard = async (
    payload: Omit<CreditCard, 'ownerId' | 'createdAt' | 'updatedAt'>,
    isUpdate: boolean,
  ) => {
    await createOrUpdateCard(payload, isUpdate);
    setSelectedCardId(payload.id);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setProcessingAction(true);
    try {
      const deleted = await removeCardSafely(confirmDelete);
      if (deleted) {
        if (detailItemId === confirmDelete.card.id) {
          setDetailItemId(null);
        }
        if (selectedCardId === confirmDelete.card.id) {
          setSelectedCardId(null);
        }
        setConfirmDelete(null);
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'No se pudo eliminar la tarjeta y su historial. Intenta nuevamente.',
      );
    } finally {
      setProcessingAction(false);
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!confirmStatus) return;
    setProcessingAction(true);
    try {
      await changeCardStatus(confirmStatus.item.card, confirmStatus.status);
      setConfirmStatus(null);
    } finally {
      setProcessingAction(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Row matching reference */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <MisTarjetasHeaderEmblem />
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F2749] sm:text-[28px]">
              Mis Tarjetas
            </h1>
            <p className="text-sm text-slate-600">
              Administra tus tarjetas de crédito y conoce tu disponibilidad.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-5 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>Registrar Nueva Tarjeta</span>
        </button>
      </div>

      {/* 5-Control White Filter Bar */}
      <div className="space-y-2">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[1.15fr_1fr_1fr_1fr_1.15fr]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Buscar por nombre"
              placeholder="Buscar por nombre..."
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200/90 bg-white pr-3 pl-9 text-[13px] text-slate-800 shadow-2xs placeholder:text-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="relative">
            <Landmark className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#0F2749]/75" />
            <select
              aria-label="Filtrar por banco"
              value={filters.bank}
              onChange={(e) => updateFilter('bank', e.target.value)}
              className="h-10 w-full appearance-none rounded-xl border border-slate-200/90 bg-white pr-6 pl-8.5 text-[13px] font-medium text-[#0F2749] shadow-2xs focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              <option value="ALL">Todos los Bancos</option>
              {banks.map((bank) => (
                <option key={bank} value={bank}>
                  {bank}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-slate-400">
              ▾
            </span>
          </div>

          <div className="relative">
            <CheckCircle2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#0F2749]/75" />
            <select
              aria-label="Filtrar por estado"
              value={filters.status}
              onChange={(e) => updateFilter('status', e.target.value as 'ALL' | CardStatus)}
              className="h-10 w-full appearance-none rounded-xl border border-slate-200/90 bg-white pr-6 pl-8.5 text-[13px] font-medium text-[#0F2749] shadow-2xs focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              <option value="ALL">Todos los Estados</option>
              {CARD_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-slate-400">
              ▾
            </span>
          </div>

          <div className="relative">
            <DollarSign className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#0F2749]/75" />
            <select
              aria-label="Filtrar por moneda"
              value={filters.currency}
              onChange={(e) => updateFilter('currency', e.target.value as 'ALL' | Currency)}
              className="h-10 w-full appearance-none rounded-xl border border-slate-200/90 bg-white pr-6 pl-8.5 text-[13px] font-medium text-[#0F2749] shadow-2xs focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              <option value="ALL">Todas las Monedas</option>
              {CURRENCIES.map((cur) => (
                <option key={cur} value={cur}>
                  {cur}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-slate-400">
              ▾
            </span>
          </div>

          <div className="relative">
            <ArrowUpDown className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#0F2749]/75" />
            <select
              aria-label="Ordenar tarjetas"
              value={filters.sortBy}
              onChange={(e) => updateFilter('sortBy', e.target.value as CardSortOption)}
              className="h-10 w-full appearance-none rounded-xl border border-slate-200/90 bg-white pr-6 pl-8.5 text-[13px] font-medium text-[#0F2749] shadow-2xs focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-slate-400">
              ▾
            </span>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600">
            <span>
              Mostrando {filteredCards.length} de {cards.length} tarjetas
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 font-semibold text-[#1D63DC] hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              Limpiar filtros
            </button>
          </div>
        )}
      </div>

      {/* Master-Detail Split Layout */}
      {dataLoading ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
          <div className="space-y-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white/80"
              />
            ))}
          </div>
          <div className="h-[460px] animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      ) : filteredCards.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center shadow-xs">
          <p className="text-sm font-medium text-slate-600">
            {cards.length === 0
              ? 'Aún no tienes tarjetas registradas en tu cuenta.'
              : 'Ninguna tarjeta coincide con los filtros aplicados.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            {hasActiveFilters && (
              <Button onClick={resetFilters} variant="outline">
                Limpiar filtros
              </Button>
            )}
            <Button onClick={openCreate} variant="primary">
              <Plus className="h-4 w-4" />
              Registrar Nueva Tarjeta
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:items-start">
          {/* Left Column: Selectable Credit Cards Stack */}
          <div className="space-y-3" role="list" aria-label="Listado de tarjetas">
            {filteredCards.map((item) => (
              <div key={item.card.id} role="listitem">
                <MasterCardTile
                  item={item}
                  selected={item.card.id === activeSelectedId}
                  onSelect={() => {
                    setSelectedCardId(item.card.id);
                    if (window.innerWidth < 1024) {
                      inspectorRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'nearest',
                      });
                    }
                  }}
                />
              </div>
            ))}
          </div>

          {/* Right Column: Selected Card Inspector */}
          {selectedItem && (
            <div ref={inspectorRef} className="lg:sticky lg:top-20">
              <SelectedCardInspector
                item={selectedItem}
                onEdit={openEdit}
                onRequestStatusChange={(item, status) => setConfirmStatus({ item, status })}
                onRequestDelete={(item) => setConfirmDelete(item)}
                onOpenAuditDetails={(item) => openDetails(item, false)}
              />
            </div>
          )}
        </div>
      )}

      {/* Bottom Dismissible Tip Banner */}
      {!tipDismissed && (
        <div
          role="note"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-[#ECFDF5] px-4 py-3 text-sm text-[#065F46] shadow-2xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#16A34A] text-white">
              <Info className="h-3.5 w-3.5" />
            </span>
            <p className="text-xs sm:text-sm font-medium">
              <strong>Tip:</strong> Mantén tu utilización por debajo del 50% para tener mayor
              disponibilidad y evitar cargos por intereses.
            </p>
          </div>
          <button
            type="button"
            aria-label="Cerrar recomendación"
            onClick={() => setTipDismissed(true)}
            className="shrink-0 rounded-lg p-1 text-emerald-700 transition-colors hover:bg-emerald-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Create / Edit Modal */}
      <CardForm
        open={formOpen}
        onOpenChange={setFormOpen}
        editingCard={editingItem?.card ?? null}
        movementCount={editingItem?.movementCount ?? 0}
        onSubmit={handleSaveCard}
        onOpenAdjustBalance={(card) => {
          const match = cards.find((i) => i.card.id === card.id);
          if (match) openDetails(match, true);
        }}
      />

      {/* Audited Balance Adjustment & History Modal */}
      <CardDetails
        item={activeDetailItem}
        open={Boolean(activeDetailItem)}
        onOpenChange={(open) => {
          if (!open) {
            setDetailItemId(null);
            setDetailOpenAdjust(false);
          }
        }}
        defaultShowAdjust={detailOpenAdjust}
        localAdjustments={activeDetailItem ? localAdjustments[activeDetailItem.card.id] || [] : []}
        onEdit={openEdit}
        onRequestStatusChange={(item, status) => setConfirmStatus({ item, status })}
        onRequestDelete={(item) => setConfirmDelete(item)}
        onAdjustBalance={adjustOpeningBalance}
      />

      {/* Delete Card & Connected History Dialog */}
      <Dialog
        open={Boolean(confirmDelete)}
        onOpenChange={(o) => {
          if (!o && !processingAction) setConfirmDelete(null);
        }}
      >
        <DialogContent className="max-w-[560px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[#0F2749]">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-600">
                <AlertTriangle className="h-4 w-4" />
              </span>
              <span>
                {confirmDelete && confirmDelete.historySummary.totalConnectedRecords > 0
                  ? 'Eliminar tarjeta y su historial'
                  : 'Eliminar tarjeta definitivamente'}
              </span>
            </DialogTitle>
            <DialogDescription>
              {confirmDelete && confirmDelete.historySummary.totalConnectedRecords > 0 ? (
                <>
                  Al confirmar, se eliminará{' '}
                  <strong>
                    {confirmDelete.card.name} (••••{' '}
                    {confirmDelete.card.lastFourDigits || confirmDelete.card.lastFour})
                  </strong>{' '}
                  junto con todo su historial conectado en el sistema. Esta acción es permanente y no
                  se puede deshacer.
                </>
              ) : (
                <>
                  ¿Confirmas eliminar{' '}
                  <strong>
                    {confirmDelete?.card.name} (••••{' '}
                    {confirmDelete?.card.lastFourDigits || confirmDelete?.card.lastFour})
                  </strong>
                  ? Esta tarjeta no tiene historial conectado y esta acción no se puede deshacer.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          {confirmDelete &&
            (confirmDelete.historySummary.totalConnectedRecords > 0 ||
              confirmDelete.historySummary.linkedGeneralExpensesCount > 0) && (
              <div className="space-y-2.5 rounded-xl border border-rose-200/80 bg-rose-50/70 p-3.5 text-xs text-slate-700">
                <p className="font-semibold text-rose-900">
                  Registros conectados que se eliminarán:
                </p>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {confirmDelete.historySummary.transactionsCount > 0 && (
                    <div className="rounded-lg border border-rose-200/70 bg-white px-2.5 py-1.5">
                      <span className="block text-[11px] text-slate-500">Consumos</span>
                      <span className="font-bold text-[#0F2749] tabular-nums">
                        {confirmDelete.historySummary.transactionsCount} registro(s)
                      </span>
                    </div>
                  )}
                  {confirmDelete.historySummary.paymentsCount > 0 && (
                    <div className="rounded-lg border border-rose-200/70 bg-white px-2.5 py-1.5">
                      <span className="block text-[11px] text-slate-500">Pagos</span>
                      <span className="font-bold text-[#0F2749] tabular-nums">
                        {confirmDelete.historySummary.paymentsCount} registro(s)
                      </span>
                    </div>
                  )}
                  {confirmDelete.historySummary.statementsCount > 0 && (
                    <div className="rounded-lg border border-rose-200/70 bg-white px-2.5 py-1.5">
                      <span className="block text-[11px] text-slate-500">Estados de cuenta</span>
                      <span className="font-bold text-[#0F2749] tabular-nums">
                        {confirmDelete.historySummary.statementsCount} estado(s)
                      </span>
                    </div>
                  )}
                  {confirmDelete.historySummary.reservesCount > 0 && (
                    <div className="rounded-lg border border-rose-200/70 bg-white px-2.5 py-1.5">
                      <span className="block text-[11px] text-slate-500">Reservas de pago</span>
                      <span className="font-bold text-[#0F2749] tabular-nums">
                        {confirmDelete.historySummary.reservesCount} reserva(s)
                      </span>
                    </div>
                  )}
                  {confirmDelete.historySummary.notificationsCount > 0 && (
                    <div className="rounded-lg border border-rose-200/70 bg-white px-2.5 py-1.5">
                      <span className="block text-[11px] text-slate-500">Alertas</span>
                      <span className="font-bold text-[#0F2749] tabular-nums">
                        {confirmDelete.historySummary.notificationsCount} aviso(s)
                      </span>
                    </div>
                  )}
                  {confirmDelete.historySummary.adjustmentsCount > 0 && (
                    <div className="rounded-lg border border-rose-200/70 bg-white px-2.5 py-1.5">
                      <span className="block text-[11px] text-slate-500">Ajustes</span>
                      <span className="font-bold text-[#0F2749] tabular-nums">
                        {confirmDelete.historySummary.adjustmentsCount} ajuste(s)
                      </span>
                    </div>
                  )}
                </div>
                {confirmDelete.historySummary.linkedGeneralExpensesCount > 0 && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50/90 px-2.5 py-1.5 text-[11px] text-amber-900">
                    Además,{' '}
                    <strong>
                      {confirmDelete.historySummary.linkedGeneralExpensesCount} gasto(s) general(es)
                    </strong>{' '}
                    en el módulo Gastos conservarán su registro pero quedarán desvinculados de esta
                    tarjeta.
                  </p>
                )}
              </div>
            )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-nowrap sm:items-center">
              <Button
                variant="outline"
                className="w-full whitespace-nowrap sm:w-auto"
                disabled={processingAction}
                onClick={() => setConfirmDelete(null)}
              >
                Cancelar
              </Button>
              {confirmDelete && confirmDelete.historySummary.totalConnectedRecords > 0 && (
                <Button
                  variant="outline"
                  className="w-full whitespace-nowrap sm:w-auto"
                  disabled={processingAction}
                  onClick={() => {
                    const target = confirmDelete;
                    setConfirmDelete(null);
                    setConfirmStatus({ item: target, status: 'Inactiva' });
                  }}
                >
                  Solo desactivar
                </Button>
              )}
            </div>
            <Button
              variant="destructive"
              className="w-full whitespace-nowrap sm:w-auto"
              disabled={processingAction}
              onClick={() => void handleConfirmDelete()}
            >
              <Trash2 className="h-4 w-4 shrink-0" />
              {processingAction
                ? 'Eliminando...'
                : confirmDelete && confirmDelete.historySummary.totalConnectedRecords > 0
                  ? 'Eliminar tarjeta e historial'
                  : 'Eliminar definitivamente'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm Lifecycle Status Change Dialog */}
      <Dialog open={Boolean(confirmStatus)} onOpenChange={(o) => !o && setConfirmStatus(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cambiar estado a {confirmStatus?.status}</DialogTitle>
            <DialogDescription>
              {confirmStatus && confirmStatus.item.movementCount > 0 ? (
                <>
                  Esta tarjeta posee{' '}
                  <strong>{confirmStatus.item.movementCount} movimiento(s)</strong>, por lo que su
                  historial se conservará intacto. ¿Confirmas cambiar{' '}
                  <strong>{confirmStatus.item.card.name}</strong> a estado{' '}
                  <strong>{confirmStatus.status}</strong>?
                </>
              ) : (
                <>
                  ¿Confirmas actualizar el estado de{' '}
                  <strong>{confirmStatus?.item.card.name}</strong> a{' '}
                  <strong>{confirmStatus?.status}</strong>?
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmStatus(null)}>
              Cancelar
            </Button>
            <Button
              variant={
                confirmStatus?.status === 'Cancelada' || confirmStatus?.status === 'Bloqueada'
                  ? 'destructive'
                  : 'primary'
              }
              disabled={processingAction}
              onClick={() => void handleConfirmStatusChange()}
            >
              {processingAction ? 'Actualizando...' : 'Confirmar cambio'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
