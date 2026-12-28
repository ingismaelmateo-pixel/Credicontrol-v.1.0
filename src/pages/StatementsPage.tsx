import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard as CreditCardIcon,
  Eye,
  FileEdit,
  FileText,
  Lock,
  Paperclip,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import type { SaveStatementInput } from '../services/StatementService';
import type { Currency } from '../types/finance';
import type { ReconciliationStatus, StatementRecord } from '../types/statement';
import { formatConsumoCompactMoney } from '../utils/consumosView';
import {
  buildStatementReviewItems,
  filterStatementHistoryRecords,
  formatShortMonthYearLabel,
  formatSlashDate,
  getStatementDisplayStatus,
  type StatementReviewItem,
} from '../utils/estadosCuentaView';
import { getCurrentPeriod } from '../utils/finance';
import { calculateStatementCycleMinor } from '../utils/statements';
import { StatementDetailModal } from '../components/StatementDetailModal';
import { StatementFormModal } from '../components/StatementFormModal';
import { StatementBreakdownCard } from '../components/estados/StatementBreakdownCard';
import { StatementHistoryCard } from '../components/estados/StatementHistoryCard';
import { StatementReconciliationCard } from '../components/estados/StatementReconciliationCard';
import { StatementReviewItemsCard } from '../components/estados/StatementReviewItemsCard';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog';

export function StatementsPage() {
  const navigate = useNavigate();
  const {
    cards,
    transactions,
    ledgerPayments,
    statementRecords,
    saveStatementRecord,
    attachStatementFile,
    deleteStatementRecord,
    confirmTransaction,
    confirmPayment,
  } = useApp();

  // Sort statements newest-first once for smart default selection
  const sortedStatements = useMemo(
    () =>
      [...statementRecords].sort(
        (a, b) => b.period.localeCompare(a.period) || b.cutoffDate.localeCompare(a.cutoffDate),
      ),
    [statementRecords],
  );

  // Top filter: 'all' or a specific card id
  const [cardFilter, setCardFilter] = useState<string>('all');
  const [selectedStatementOverride, setSelectedStatementOverride] = useState<{
    cardId: string;
    period: string;
  } | null>(null);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingStmt, setEditingStmt] = useState<StatementRecord | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailStmtId, setDetailStmtId] = useState<string | null>(null);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [reviewModalItem, setReviewModalItem] = useState<StatementReviewItem | null>(null);
  const [confirmingReview, setConfirmingReview] = useState(false);

  // Full history dialog filters
  const [historySearch, setHistorySearch] = useState('');
  const [historyCardFilter, setHistoryCardFilter] = useState('all');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'all' | ReconciliationStatus>('all');
  const [historyCurrencyFilter, setHistoryCurrencyFilter] = useState<'all' | Currency>('all');

  const cardMap = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  // Resolve active (card, period) cleanly
  const activeTarget = useMemo(() => {
    if (cards.length === 0) return null;

    if (
      selectedStatementOverride &&
      cardMap.has(selectedStatementOverride.cardId) &&
      (cardFilter === 'all' || cardFilter === selectedStatementOverride.cardId)
    ) {
      return selectedStatementOverride;
    }

    if (cardFilter !== 'all' && cardMap.has(cardFilter)) {
      const latestForCard = sortedStatements.find((s) => s.cardId === cardFilter);
      return {
        cardId: cardFilter,
        period: latestForCard?.period ?? getCurrentPeriod(),
      };
    }

    const latestOverall = sortedStatements.find((s) => cardMap.has(s.cardId));
    return {
      cardId: latestOverall?.cardId ?? cards[0].id,
      period: latestOverall?.period ?? getCurrentPeriod(),
    };
  }, [cardFilter, cardMap, cards, selectedStatementOverride, sortedStatements]);

  const activeCard = activeTarget ? cardMap.get(activeTarget.cardId) ?? null : null;
  const activePeriod = activeTarget?.period ?? getCurrentPeriod();

  const cycle = useMemo(() => {
    if (!activeCard) return null;
    return calculateStatementCycleMinor(
      activeCard,
      activePeriod,
      transactions,
      ledgerPayments,
      statementRecords,
    );
  }, [activeCard, activePeriod, ledgerPayments, statementRecords, transactions]);

  const previewHistoryStatements = useMemo(() => {
    if (cardFilter === 'all') return sortedStatements;
    return sortedStatements.filter((s) => s.cardId === cardFilter);
  }, [cardFilter, sortedStatements]);

  const filteredModalHistory = useMemo(
    () =>
      filterStatementHistoryRecords({
        statements: statementRecords,
        cardMap,
        cardId: historyCardFilter,
        status: historyStatusFilter,
        currency: historyCurrencyFilter,
        search: historySearch,
      }),
    [cardMap, historyCardFilter, historyCurrencyFilter, historySearch, historyStatusFilter, statementRecords],
  );

  const detailStatement = useMemo(
    () => (detailStmtId ? statementRecords.find((s) => s.id === detailStmtId) ?? null : null),
    [detailStmtId, statementRecords],
  );

  const detailCard = useMemo(
    () => (detailStatement ? cardMap.get(detailStatement.cardId) ?? null : null),
    [cardMap, detailStatement],
  );

  const detailSystemBalanceMinor = useMemo(() => {
    if (!detailStatement || !detailCard) return 0;
    return calculateStatementCycleMinor(
      detailCard,
      detailStatement.period,
      transactions,
      ledgerPayments,
      statementRecords,
    ).computedBalanceAtCutoffMinor;
  }, [detailCard, detailStatement, ledgerPayments, statementRecords, transactions]);

  const reviewItems = useMemo(() => {
    if (!cycle || !activeCard) return [];
    return buildStatementReviewItems(cycle, activeCard.currency);
  }, [activeCard, cycle]);

  const displayStatus = useMemo(() => {
    if (!cycle) return 'unregistered' as const;
    return getStatementDisplayStatus(cycle.statement, cycle.differenceMinor);
  }, [cycle]);

  if (!activeCard || !cycle) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-md shadow-blue-600/20">
            <FileText className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-[#0F2749]">
              Estados de Cuenta
            </h1>
            <p className="text-sm text-slate-600">
              Consulta y concilia los estados de cuenta de tus tarjetas.
            </p>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-10 text-center shadow-xs">
          <p className="text-sm font-semibold text-[#0F2749]">Aún no tienes tarjetas registradas</p>
          <p className="mt-1 text-xs text-slate-500">
            Registra primero una tarjeta de crédito para administrar estados de cuenta y ciclos de
            facturación.
          </p>
          <button
            type="button"
            onClick={() => navigate('/tarjetas')}
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-5 text-sm font-semibold text-white shadow-sm hover:brightness-105 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Ir a Mis Tarjetas</span>
          </button>
        </div>
      </div>
    );
  }

  const currency = activeCard.currency;
  const currentStmt = cycle.statement;

  const balanceAtCutoffMinor = currentStmt
    ? currentStmt.bankBalanceAtCutoffMinor
    : cycle.computedBalanceAtCutoffMinor;
  const minimumPaymentMinor = currentStmt?.minimumPaymentMinor ?? null;
  const fullPaymentMinor = currentStmt?.fullPaymentToAvoidInterestMinor ?? null;

  const handleTopCardFilterChange = (nextCardId: string) => {
    setCardFilter(nextCardId);
    setSelectedStatementOverride(null);
  };

  const handleSelectHistoryStatement = (stmt: StatementRecord) => {
    setSelectedStatementOverride({ cardId: stmt.cardId, period: stmt.period });
  };

  const openNewOrEditModal = (stmt: StatementRecord | null) => {
    setEditingStmt(stmt);
    setFormOpen(true);
  };

  const openDetailModal = (stmt: StatementRecord) => {
    setDetailStmtId(stmt.id);
    setDetailOpen(true);
  };

  const openFullHistory = () => {
    setHistoryCardFilter(cardFilter);
    setHistoryStatusFilter('all');
    setHistoryCurrencyFilter('all');
    setHistorySearch('');
    setHistoryModalOpen(true);
  };

  const handleSyncAction = () => {
    if (currentStmt) {
      openDetailModal(currentStmt);
    } else {
      openNewOrEditModal(null);
    }
  };

  const handleReviewItem = (item: StatementReviewItem) => {
    if (item.kind === 'unidentified' && currentStmt) {
      openDetailModal(currentStmt);
      return;
    }
    setReviewModalItem(item);
  };

  const handleConfirmPendingReview = async () => {
    if (!reviewModalItem) return;
    setConfirmingReview(true);
    try {
      if (reviewModalItem.kind === 'pending_tx') {
        const tx = transactions.find((t) => t.id === reviewModalItem.sourceId);
        if (!tx) throw new Error('No se encontró el consumo pendiente.');
        await confirmTransaction(tx, 'Confirmado desde Estados de Cuenta');
        toast.success('Consumo contabilizado correctamente.');
      } else if (reviewModalItem.kind === 'pending_payment') {
        const pay = ledgerPayments.find((p) => p.id === reviewModalItem.sourceId);
        if (!pay) throw new Error('No se encontró el pago pendiente.');
        await confirmPayment(pay);
        toast.success('Pago confirmado y aplicado correctamente.');
      }
      setReviewModalItem(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo confirmar el movimiento.');
    } finally {
      setConfirmingReview(false);
    }
  };

  const handleSaveStatement = async (
    input: SaveStatementInput,
    existing: StatementRecord | null,
    reason: string,
    pdfFile: File | null,
  ) => {
    const savedId = await saveStatementRecord(input, existing, reason);
    setSelectedStatementOverride({ cardId: input.cardId, period: input.period });

    if (pdfFile) {
      const targetRecord: StatementRecord = existing
        ? { ...existing, ...input, id: savedId }
        : {
            id: savedId,
            ownerId: 'local',
            cardId: input.cardId,
            period: input.period,
            currency: input.currency,
            cycleStartDate: input.cycleStartDate,
            cutoffDate: input.cutoffDate,
            dueDate: input.dueDate,
            datesConfirmedFromBank: input.datesConfirmedFromBank,
            previousBalanceMinor: input.previousBalanceMinor,
            bankPurchasesMinor: input.bankPurchasesMinor,
            bankPaymentsMinor: input.bankPaymentsMinor,
            bankCreditsMinor: input.bankCreditsMinor,
            bankInterestMinor: input.bankInterestMinor,
            bankFeesMinor: input.bankFeesMinor,
            bankBalanceAtCutoffMinor: input.bankBalanceAtCutoffMinor,
            minimumPaymentMinor: input.minimumPaymentMinor,
            fullPaymentToAvoidInterestMinor: input.fullPaymentToAvoidInterestMinor,
            reconciliationStatus: input.reconciliationStatus ?? 'pending',
            unidentifiedItems: [],
            attachment: null,
            reconciledSnapshot: null,
            reconciledAt: null,
            notes: input.notes,
            amountUnit: 'minor',
          };
      await attachStatementFile(targetRecord, pdfFile);
    }

    toast.success(
      existing ? 'Estado de cuenta actualizado correctamente.' : 'Estado de cuenta registrado.',
    );
  };

  const handleDelete = async (stmt: StatementRecord) => {
    if (stmt.reconciliationStatus === 'reconciled') {
      toast.error('No se puede eliminar un estado de cuenta conciliado.');
      return;
    }
    try {
      await deleteStatementRecord(stmt);
      toast.success('Estado de cuenta eliminado.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar el registro.');
    }
  };

  const modalStatusBadge = (status: ReconciliationStatus) => {
    if (status === 'reconciled') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D] whitespace-nowrap">
          <Lock className="h-3 w-3" />
          Conciliado
        </span>
      );
    }
    if (status === 'in_review') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 whitespace-nowrap">
          <AlertTriangle className="h-3 w-3" />
          En revisión
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#1D4ED8] whitespace-nowrap">
        <Clock className="h-3 w-3" />
        Pendiente
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Page Header matching reference mockup */}
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-md shadow-blue-600/20">
            <FileText className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-[26px] font-extrabold leading-tight tracking-tight text-[#0F2749] sm:text-[28px]">
              Estados de Cuenta
            </h1>
            <p className="text-sm text-slate-600">
              Consulta y concilia los estados de cuenta de tus tarjetas.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <select
              aria-label="Filtrar por tarjeta"
              value={cardFilter}
              onChange={(e) => handleTopCardFilterChange(e.target.value)}
              className="h-10 appearance-none rounded-xl border border-slate-200/90 bg-white pr-8 pl-3.5 text-sm font-semibold text-[#0F2749] shadow-2xs transition-colors hover:border-blue-300 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
            >
              <option value="all">Todas las Tarjetas</option>
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} •••• {c.lastFour}
                </option>
              ))}
            </select>
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-slate-500">
              ▾
            </span>
          </div>

          <button
            type="button"
            onClick={() => openNewOrEditModal(null)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-4.5 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition-all hover:brightness-105 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Nuevo Estado de Cuenta</span>
          </button>
        </div>
      </div>

      {/* Row 1: 4 Gradient KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#092356] via-[#0E3A85] to-[#1A5BC2] p-4 text-white shadow-sm">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CreditCardIcon className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-blue-100">Balance al Corte</p>
            <p className="mt-0.5 truncate font-mono text-[22px] font-extrabold leading-tight tracking-tight tabular-nums">
              {formatConsumoCompactMoney(balanceAtCutoffMinor, currency)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0D6E3B] via-[#118C4A] to-[#16A95A] p-4 text-white shadow-sm">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CheckCircle2 className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-emerald-100">Pago Mínimo</p>
            <p
              className={`mt-0.5 truncate leading-tight tracking-tight ${
                minimumPaymentMinor === null
                  ? 'text-[19px] font-bold text-emerald-50/95'
                  : 'font-mono text-[22px] font-extrabold tabular-nums'
              }`}
            >
              {minimumPaymentMinor === null
                ? 'No ingresado'
                : formatConsumoCompactMoney(minimumPaymentMinor, currency)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#4E1D96] via-[#6D28D9] to-[#7C3AED] p-4 text-white shadow-sm">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <ShieldCheck className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-purple-100">
              Pago Total (Evita Intereses)
            </p>
            <p
              className={`mt-0.5 truncate leading-tight tracking-tight ${
                fullPaymentMinor === null
                  ? 'text-[19px] font-bold text-purple-50/95'
                  : 'font-mono text-[22px] font-extrabold tabular-nums'
              }`}
            >
              {fullPaymentMinor === null
                ? 'No ingresado'
                : formatConsumoCompactMoney(fullPaymentMinor, currency)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0C718D] via-[#0891B2] to-[#06B6D4] p-4 text-white shadow-sm">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CalendarDays className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-cyan-100">Fecha Límite</p>
            <p className="mt-0.5 truncate font-mono text-[22px] font-extrabold leading-tight tracking-tight tabular-nums">
              {formatSlashDate(cycle.dueDate)}
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: Breakdown Card + Right Stack (History, Reconciliation, Review Items) */}
      <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
        <StatementBreakdownCard
          card={activeCard}
          cycle={cycle}
          displayStatus={displayStatus}
          onOpenDetail={openDetailModal}
          onOpenEdit={openNewOrEditModal}
        />

        <div className="flex flex-col gap-4">
          <StatementHistoryCard
            statements={previewHistoryStatements}
            activeStatementId={currentStmt?.id ?? null}
            onSelectStatement={handleSelectHistoryStatement}
            onViewAll={openFullHistory}
          />

          <StatementReconciliationCard
            cycle={cycle}
            currency={currency}
            onSyncAction={handleSyncAction}
          />

          <StatementReviewItemsCard items={reviewItems} onReviewItem={handleReviewItem} />
        </div>
      </div>

      {/* Restyled Interactive Statement Form Modal */}
      <StatementFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        cards={cards}
        existing={editingStmt}
        allStatements={statementRecords}
        defaultCardId={activeCard.id}
        defaultPeriod={activePeriod}
        suggestedPreviousMinor={cycle.previousBalanceMinor}
        suggestedPurchasesMinor={cycle.purchasesMinor + cycle.cashAdvancesMinor}
        suggestedPaymentsMinor={cycle.paymentsMinor}
        suggestedCreditsMinor={cycle.creditsMinor}
        suggestedInterestMinor={cycle.interestMinor}
        suggestedFeesMinor={cycle.feesMinor}
        suggestedBalanceAtCutoffMinor={cycle.computedBalanceAtCutoffMinor}
        onSave={handleSaveStatement}
      />

      {/* Existing Statement Detail / PDF / Lock / Audit Modal */}
      <StatementDetailModal
        open={detailOpen}
        onOpenChange={setDetailOpen}
        statement={detailStatement}
        card={detailCard}
        systemBalanceAtCutoffMinor={detailSystemBalanceMinor}
      />

      {/* Full History Modal (Ver todos →) */}
      <Dialog open={historyModalOpen} onOpenChange={setHistoryModalOpen}>
        <DialogContent className="flex max-h-[90dvh] max-w-4xl flex-col overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15 [&>button]:hover:text-white">
          <div className="shrink-0 bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 text-white sm:px-6">
            <div className="flex items-center gap-3 pr-8">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
                <FileText className="h-5 w-5" />
              </span>
              <div>
                <DialogTitle className="text-lg font-bold tracking-tight text-white">
                  Historial completo de estados de cuenta
                </DialogTitle>
                <DialogDescription className="text-xs text-blue-100/90">
                  Filtra, consulta, adjunta PDF o gestiona tus cortes registrados ({filteredModalHistory.length}).
                </DialogDescription>
              </div>
            </div>
          </div>

          <div className="shrink-0 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 sm:px-6">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  placeholder="Buscar banco, tarjeta o nota..."
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="h-9.5 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <select
                aria-label="Filtrar historial por tarjeta"
                value={historyCardFilter}
                onChange={(e) => setHistoryCardFilter(e.target.value)}
                className="h-9.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F2749] focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="all">Todas las tarjetas</option>
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.currency})
                  </option>
                ))}
              </select>
              <select
                aria-label="Filtrar historial por estado"
                value={historyStatusFilter}
                onChange={(e) =>
                  setHistoryStatusFilter(e.target.value as 'all' | ReconciliationStatus)
                }
                className="h-9.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F2749] focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="all">Todos los estados</option>
                <option value="reconciled">Conciliado</option>
                <option value="in_review">En revisión</option>
                <option value="pending">Pendiente</option>
              </select>
              <select
                aria-label="Filtrar historial por moneda"
                value={historyCurrencyFilter}
                onChange={(e) => setHistoryCurrencyFilter(e.target.value as 'all' | Currency)}
                className="h-9.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F2749] focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="all">Todas las monedas</option>
                <option value="DOP">DOP</option>
                <option value="USD">USD</option>
              </select>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
            {filteredModalHistory.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-500">
                No se encontraron estados de cuenta con los filtros actuales.
              </p>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[680px] text-xs">
                    <thead>
                      <tr className="bg-[#E6EFFC] text-left font-bold text-[#0F2749]">
                        <th className="rounded-l-lg px-3 py-2.5">Tarjeta / Período</th>
                        <th className="px-3 py-2.5">Corte / Vence</th>
                        <th className="px-3 py-2.5 text-right">Balance al Corte</th>
                        <th className="px-3 py-2.5 text-center">PDF</th>
                        <th className="px-3 py-2.5">Estado</th>
                        <th className="rounded-r-lg px-3 py-2.5 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredModalHistory.map((stmt) => {
                        const c = cardMap.get(stmt.cardId);
                        const locked = stmt.reconciliationStatus === 'reconciled';
                        return (
                          <tr key={stmt.id} className="hover:bg-slate-50/80">
                            <td className="px-3 py-3">
                              <button
                                type="button"
                                onClick={() => {
                                  handleSelectHistoryStatement(stmt);
                                  setHistoryModalOpen(false);
                                }}
                                className="text-left cursor-pointer"
                              >
                                <p className="font-bold text-[#0F2749] hover:text-[#1D63DC]">
                                  {c?.name || 'Tarjeta'} · {formatShortMonthYearLabel(stmt.period)}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {c?.bank || '—'} · {stmt.currency}
                                </p>
                              </button>
                            </td>
                            <td className="px-3 py-3 font-mono text-[11px] text-slate-600 tabular-nums">
                              <p>{formatSlashDate(stmt.cutoffDate)}</p>
                              <p className="text-slate-400">Vence {formatSlashDate(stmt.dueDate)}</p>
                            </td>
                            <td className="px-3 py-3 text-right font-mono font-bold text-[#0F2749] tabular-nums">
                              {formatConsumoCompactMoney(stmt.bankBalanceAtCutoffMinor, stmt.currency)}
                            </td>
                            <td className="px-3 py-3 text-center">
                              {stmt.attachment ? (
                                <Paperclip className="mx-auto h-4 w-4 text-emerald-600" />
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="px-3 py-3">{modalStatusBadge(stmt.reconciliationStatus)}</td>
                            <td className="px-3 py-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  title="Ver detalle y PDF"
                                  onClick={() => openDetailModal(stmt)}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-[#1D63DC] cursor-pointer"
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={locked}
                                  title={locked ? 'Reabre para editar' : 'Editar estado'}
                                  onClick={() => {
                                    setHistoryModalOpen(false);
                                    openNewOrEditModal(stmt);
                                  }}
                                  className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-[#1D63DC] disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                                >
                                  <FileEdit className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={locked}
                                  title={locked ? 'Bloqueado: conciliado' : 'Eliminar'}
                                  onClick={() => void handleDelete(stmt)}
                                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-35 cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="divide-y divide-slate-100 md:hidden">
                  {filteredModalHistory.map((stmt) => {
                    const c = cardMap.get(stmt.cardId);
                    const locked = stmt.reconciliationStatus === 'reconciled';
                    return (
                      <div key={stmt.id} className="space-y-2 py-3 first:pt-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[#0F2749]">
                              {c?.name || 'Tarjeta'} · {formatShortMonthYearLabel(stmt.period)}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">
                              Corte {formatSlashDate(stmt.cutoffDate)} · Vence{' '}
                              {formatSlashDate(stmt.dueDate)}
                            </p>
                          </div>
                          {modalStatusBadge(stmt.reconciliationStatus)}
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-500">Balance banco</span>
                          <span className="font-mono font-bold text-[#0F2749] tabular-nums">
                            {formatConsumoCompactMoney(stmt.bankBalanceAtCutoffMinor, stmt.currency)}
                          </span>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openDetailModal(stmt)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-[#0F2749] hover:bg-slate-50 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Ver
                          </button>
                          <button
                            type="button"
                            disabled={locked}
                            onClick={() => {
                              setHistoryModalOpen(false);
                              openNewOrEditModal(stmt);
                            }}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-semibold text-[#0F2749] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                          >
                            <FileEdit className="h-3.5 w-3.5" />
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={locked}
                            onClick={() => void handleDelete(stmt)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Pending Movement Quick Review Dialog */}
      <Dialog
        open={Boolean(reviewModalItem)}
        onOpenChange={(open) => {
          if (!open) setReviewModalItem(null);
        }}
      >
        <DialogContent className="max-w-md border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15 [&>button]:hover:text-white">
          <div className="bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#EA7614] px-5 py-4 text-white">
            <div className="flex items-center gap-3 pr-8">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <DialogTitle className="text-base font-bold text-white">
                  Revisar movimiento pendiente
                </DialogTitle>
                <DialogDescription className="text-xs text-amber-50/95">
                  Confirma si ya aparece contabilizado en tu banco.
                </DialogDescription>
              </div>
            </div>
          </div>

          {reviewModalItem && (
            <div className="space-y-4 p-5">
              <div className="rounded-xl border border-amber-200 bg-[#FEF2D6]/70 p-3.5">
                <p className="text-xs font-semibold text-amber-800">
                  {reviewModalItem.kind === 'pending_tx'
                    ? 'Consumo pendiente de contabilizar'
                    : 'Pago pendiente de aplicar'}
                </p>
                <p className="mt-1 text-sm font-bold text-[#0F2749]">{reviewModalItem.title}</p>
                <div className="mt-2.5 flex items-center justify-between text-xs">
                  <span className="font-mono text-slate-600">
                    Fecha: {formatSlashDate(reviewModalItem.date)}
                  </span>
                  <span className="font-mono text-base font-extrabold text-[#0F2749] tabular-nums">
                    {formatConsumoCompactMoney(reviewModalItem.amountMinor, reviewModalItem.currency)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                <button
                  type="button"
                  onClick={() => {
                    const target =
                      reviewModalItem.kind === 'pending_tx' ? '/consumos' : '/pagos';
                    setReviewModalItem(null);
                    navigate(target);
                  }}
                  className="inline-flex h-9.5 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-[#0F2749] hover:bg-slate-50 cursor-pointer"
                >
                  <span>
                    Ir a {reviewModalItem.kind === 'pending_tx' ? 'Consumos' : 'Pagos'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  disabled={confirmingReview}
                  onClick={() => void handleConfirmPendingReview()}
                  className="inline-flex h-9.5 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-4 text-xs font-semibold text-white shadow-sm hover:brightness-105 disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{confirmingReview ? 'Confirmando...' : 'Confirmar movimiento'}</span>
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
