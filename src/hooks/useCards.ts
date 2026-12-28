import { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type {
  CardBalanceAdjustment,
  CardFilterState,
  CardStatus,
  CreditCard,
} from '../types/finance';
import {
  calculateCardAvailabilityMinor,
  filterAndSortCards,
  fromMinorUnits,
  getCardTotalsByCurrencyMinor,
  getUtilizationWarnings,
  toMinorUnits,
  type UtilizationWarning,
} from '../utils/calculations';
import {
  summarizeCardConnectedHistory,
  type CardConnectedHistorySummary,
} from '../utils/cardCascade';
import { computeCardLedgerBalanceMinor } from '../utils/ledger';
import { calculateCardMetrics, type CardMetrics } from '../utils/finance';
import {
  recordCardBalanceAdjustment,
  updateCardStatus,
} from '../services/CardService';

export interface EnrichedCardItem {
  card: CreditCard;
  metrics: CardMetrics;
  limitMinor: number;
  usedMinor: number;
  availableMinor: number;
  utilizationPercent: number;
  availablePercent: number;
  pendingCount: number;
  warnings: UtilizationWarning[];
  movementCount: number;
  expenseCount: number;
  paymentCount: number;
  statementCount: number;
  historySummary: CardConnectedHistorySummary;
}

const DEFAULT_FILTERS: CardFilterState = {
  search: '',
  bank: 'ALL',
  status: 'ALL',
  currency: 'ALL',
  sortBy: 'name_asc',
};

export function useCards() {
  const { user } = useAuth();
  const {
    cards,
    expenses,
    payments,
    transactions,
    ledgerPayments,
    statements,
    reserves,
    notifications,
    generalExpenses,
    saveCard,
    deleteCard,
    dataLoading,
  } = useApp();
  const [filters, setFilters] = useState<CardFilterState>(DEFAULT_FILTERS);
  const [localAdjustments, setLocalAdjustments] = useState<Record<string, CardBalanceAdjustment[]>>({});

  const enrichedCards = useMemo<EnrichedCardItem[]>(() => {
    return cards.map((card) => {
      const historySummary = summarizeCardConnectedHistory(card.id, {
        transactions,
        ledgerPayments,
        statements,
        reserves,
        notifications,
        generalExpenses,
        adjustmentsCount: localAdjustments[card.id]?.length ?? 0,
      });

      const expenseCount = historySummary.transactionsCount;
      const paymentCount = historySummary.paymentsCount;
      const statementCount = historySummary.statementsCount;
      const movementCount = expenseCount + paymentCount + statementCount;

      const ledger = computeCardLedgerBalanceMinor(card, transactions, ledgerPayments);
      const metrics = calculateCardMetrics(card, expenses, payments);
      const limitMinor =
        typeof card.creditLimitMinor === 'number'
          ? Math.round(card.creditLimitMinor)
          : toMinorUnits(card.creditLimit);
      const usedMinor = ledger.postedBalanceMinor;
      const avail = calculateCardAvailabilityMinor(limitMinor, usedMinor);
      const warnings = getUtilizationWarnings(limitMinor, usedMinor);

      return {
        card,
        metrics: {
          ...metrics,
          usedBalance: fromMinorUnits(usedMinor),
          availableCredit: fromMinorUnits(avail.availableMinor),
          utilizationPercent: avail.utilizationPercent,
        },
        limitMinor,
        usedMinor,
        availableMinor: avail.availableMinor,
        utilizationPercent: avail.utilizationPercent,
        availablePercent: avail.availablePercent,
        pendingCount: ledger.pendingCount,
        warnings,
        movementCount,
        expenseCount,
        paymentCount,
        statementCount,
        historySummary,
      };
    });
  }, [
    cards,
    expenses,
    generalExpenses,
    ledgerPayments,
    localAdjustments,
    notifications,
    payments,
    reserves,
    statements,
    transactions,
  ]);

  const banks = useMemo(() => {
    const unique = new Set<string>();
    for (const c of cards) {
      if (c.bank.trim()) unique.add(c.bank.trim());
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'es'));
  }, [cards]);

  const filteredCards = useMemo(
    () => filterAndSortCards(enrichedCards, filters),
    [enrichedCards, filters],
  );

  const totalsByCurrency = useMemo(
    () => getCardTotalsByCurrencyMinor(enrichedCards),
    [enrichedCards],
  );

  const updateFilter = useCallback(
    <K extends keyof CardFilterState>(key: K, value: CardFilterState[K]) => {
      setFilters((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
  }, []);

  const createOrUpdateCard = useCallback(
    async (
      payload: Omit<CreditCard, 'ownerId' | 'createdAt' | 'updatedAt'>,
      isUpdate: boolean,
    ) => {
      await saveCard(payload, isUpdate);
      toast.success(isUpdate ? 'Tarjeta actualizada correctamente.' : 'Tarjeta registrada correctamente.');
    },
    [saveCard],
  );

  const changeCardStatus = useCallback(
    async (card: CreditCard, newStatus: CardStatus) => {
      if (!user?.uid) {
        throw new Error('Debes iniciar sesión.');
      }
      await updateCardStatus(user.uid, card.id, newStatus);
      toast.success(`Estado de "${card.name}" actualizado a ${newStatus}.`);
    },
    [user?.uid],
  );

  const adjustOpeningBalance = useCallback(
    async (card: CreditCard, newBalanceMinor: number, reason: string) => {
      if (!user?.uid) throw new Error('Debes iniciar sesión.');
      const adj = await recordCardBalanceAdjustment(user.uid, card, newBalanceMinor, reason);
      toast.success('Ajuste auditado guardado en Cloud Firestore.');
      return adj;
    },
    [user?.uid],
  );

  const removeCardSafely = useCallback(
    async (item: EnrichedCardItem) => {
      await deleteCard(item.card.id);
      setLocalAdjustments((prev) => {
        if (!(item.card.id in prev)) return prev;
        const next = { ...prev };
        delete next[item.card.id];
        return next;
      });
      const total = item.historySummary.totalConnectedRecords;
      toast.success(
        total > 0
          ? `Tarjeta "${item.card.name}" y su historial (${total} registro(s)) eliminados definitivamente.`
          : `Tarjeta "${item.card.name}" eliminada definitivamente.`,
      );
      return true;
    },
    [deleteCard],
  );

  return {
    cards: enrichedCards,
    filteredCards,
    banks,
    totalsByCurrency,
    filters,
    updateFilter,
    resetFilters,
    dataLoading,
    localAdjustments,
    createOrUpdateCard,
    changeCardStatus,
    adjustOpeningBalance,
    removeCardSafely,
  };
}
