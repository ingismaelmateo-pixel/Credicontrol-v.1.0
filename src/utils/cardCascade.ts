import type {
  CardBalanceAdjustment,
  CreditCard,
  Expense,
} from '../types/finance';
import type { NotificationRecord } from '../types/notification';
import type { ReserveMovementRecord, ReserveRecord } from '../types/planning';
import type { StatementAuditEntry, StatementRecord } from '../types/statement';
import type { LedgerAuditEntry, LedgerPayment, LedgerTransaction } from '../types/transaction';
import type { GeneralExpenseRecord } from '../types/workspace';

export interface CardConnectedHistorySummary {
  transactionsCount: number;
  paymentsCount: number;
  statementsCount: number;
  reservesCount: number;
  reservesAccumulatedMinor: number;
  notificationsCount: number;
  linkedGeneralExpensesCount: number;
  adjustmentsCount: number;
  totalConnectedRecords: number;
}

export interface CardCascadeStateSnapshot {
  cards: CreditCard[];
  canonicalTransactions: LedgerTransaction[];
  legacyExpenses: Expense[];
  ledgerPayments: LedgerPayment[];
  statementRecords: StatementRecord[];
  reserves: ReserveRecord[];
  localAuditLog: Record<string, LedgerAuditEntry[]>;
  localStatementAuditLog: Record<string, StatementAuditEntry[]>;
  localReserveMovements: Record<string, ReserveMovementRecord[]>;
  notifications: NotificationRecord[];
  generalExpenses: GeneralExpenseRecord[];
  localAdjustments: Record<string, CardBalanceAdjustment[]>;
}

export function summarizeCardConnectedHistory(
  cardId: string,
  params: {
    transactions: LedgerTransaction[];
    ledgerPayments: LedgerPayment[];
    statements: Pick<StatementRecord, 'cardId'>[];
    reserves: ReserveRecord[];
    notifications: NotificationRecord[];
    generalExpenses: GeneralExpenseRecord[];
    adjustmentsCount?: number;
  },
): CardConnectedHistorySummary {
  const transactionsCount = params.transactions.filter((t) => t.cardId === cardId).length;
  const linkedPayments = params.ledgerPayments.filter((p) => p.cardId === cardId);
  const paymentsCount = linkedPayments.length;
  const statementsCount = params.statements.filter((s) => s.cardId === cardId).length;
  const linkedReserves = params.reserves.filter((r) => r.cardId === cardId);
  const reservesCount = linkedReserves.length;
  const reservesAccumulatedMinor = linkedReserves.reduce(
    (sum, r) => sum + Math.max(0, Math.round(r.accumulatedAmountMinor || 0)),
    0,
  );
  const linkedReserveIds = new Set(linkedReserves.map((r) => r.id));
  const linkedPaymentIds = new Set(linkedPayments.map((p) => p.id));
  const notificationsCount = params.notifications.filter(
    (n) =>
      (n.entityType === 'card' && n.entityId === cardId) ||
      (n.entityType === 'reserve' && linkedReserveIds.has(n.entityId)) ||
      (n.entityType === 'payment' && linkedPaymentIds.has(n.entityId)),
  ).length;
  const linkedGeneralExpensesCount = params.generalExpenses.filter(
    (g) => g.cardId === cardId,
  ).length;
  const adjustmentsCount = Math.max(0, Math.round(params.adjustmentsCount ?? 0));

  return {
    transactionsCount,
    paymentsCount,
    statementsCount,
    reservesCount,
    reservesAccumulatedMinor,
    notificationsCount,
    linkedGeneralExpensesCount,
    adjustmentsCount,
    totalConnectedRecords:
      transactionsCount +
      paymentsCount +
      statementsCount +
      reservesCount +
      notificationsCount +
      adjustmentsCount,
  };
}

function omitKeys<T>(record: Record<string, T>, keysToRemove: Set<string>): Record<string, T> {
  const next: Record<string, T> = {};
  for (const [k, v] of Object.entries(record)) {
    if (!keysToRemove.has(k)) {
      next[k] = v;
    }
  }
  return next;
}

export function applyCardCascadeDeleteToState(
  cardId: string,
  state: CardCascadeStateSnapshot,
): CardCascadeStateSnapshot {
  const deletedTxIds = new Set(
    state.canonicalTransactions.filter((t) => t.cardId === cardId).map((t) => t.id),
  );
  const deletedPaymentIds = new Set(
    state.ledgerPayments.filter((p) => p.cardId === cardId).map((p) => p.id),
  );
  const deletedStatementIds = new Set(
    state.statementRecords.filter((s) => s.cardId === cardId).map((s) => s.id),
  );
  const deletedReserveIds = new Set(
    state.reserves.filter((r) => r.cardId === cardId).map((r) => r.id),
  );
  const deletedCardKeys = new Set([cardId]);

  return {
    cards: state.cards.filter((c) => c.id !== cardId),
    canonicalTransactions: state.canonicalTransactions.filter((t) => t.cardId !== cardId),
    legacyExpenses: state.legacyExpenses.filter((e) => e.cardId !== cardId),
    ledgerPayments: state.ledgerPayments.filter((p) => p.cardId !== cardId),
    statementRecords: state.statementRecords.filter((s) => s.cardId !== cardId),
    reserves: state.reserves.filter((r) => r.cardId !== cardId),
    localAuditLog: omitKeys(state.localAuditLog, deletedTxIds),
    localStatementAuditLog: omitKeys(state.localStatementAuditLog, deletedStatementIds),
    localReserveMovements: omitKeys(state.localReserveMovements, deletedReserveIds),
    notifications: state.notifications.filter(
      (n) =>
        !(n.entityType === 'card' && n.entityId === cardId) &&
        !(n.entityType === 'reserve' && deletedReserveIds.has(n.entityId)) &&
        !(n.entityType === 'payment' && deletedPaymentIds.has(n.entityId)),
    ),
    generalExpenses: state.generalExpenses.map((g) =>
      g.cardId === cardId ? { ...g, cardId: undefined } : g,
    ),
    localAdjustments: omitKeys(state.localAdjustments, deletedCardKeys),
  };
}

export function chunkOperations<T>(items: T[], maxBatchSize = 450): T[][] {
  if (items.length === 0) return [];
  const size = Math.max(1, Math.floor(maxBatchSize));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}
