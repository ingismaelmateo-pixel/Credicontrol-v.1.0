import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { AppUser as User } from '../lib/supabase';
import { toast } from 'sonner';
import {
  deleteBudgetDoc,
  deleteCardDoc,
  deleteExpenseDoc,
  deletePaymentDoc,
  deleteStatementDoc,
  restoreUserBackup,
  saveBudgetDoc,
  saveCardDoc,
  saveExpenseDoc,
  savePaymentDoc,
  savePreferencesDoc,
  saveStatementDoc,
  subscribeToUserData,
} from '../services/firestoreService';
import type { CrediControlBackupPayloadV2 } from '../utils/backup';
import {
  confirmPendingPayment,
  confirmPendingTransaction,
  correctTransactionAudited,
  createPaymentIdempotent,
  createTransactionIdempotent,
  deleteTransactionReceiptFile,
  reversePaymentAudited,
  reverseTransactionAudited,
  setPaymentReceiptAtomic,
  setTransactionReceiptAtomic,
  updateInstallmentsPaid,
  uploadPaymentReceipt,
  uploadTransactionReceipt,
  type CreatePaymentInput,
  type CreateTransactionInput,
} from '../services/TransactionService';
import {
  createIncomeIdempotent,
  createOrUpdateReserveDoc,
  deleteIncomeIfUnreconciled,
  deleteReserveIfEmpty,
  recordReserveCashflowAtomic,
  updateIncomeAudited,
  utilizeReserveForCardPaymentAtomic,
  type SaveIncomeInput,
  type SaveReserveInput,
} from '../services/PlanningService';
import {
  deleteStatementIfUnreconciled,
  deleteStatementPdf,
  saveStatementAtomic,
  saveStatementUnidentifiedItemsAtomic,
  setStatementAttachmentAtomic,
  updateStatementReconciliationAtomic,
  uploadStatementPdf,
  type SaveStatementInput,
} from '../services/StatementService';
import type {
  BankStatement,
  CreditCard,
  Expense,
  ExpenseCategory,
  MonthlyBudget,
  Payment,
  UserPreferences,
} from '../types/finance';
import type { LedgerAuditEntry, LedgerPayment, LedgerTransaction } from '../types/transaction';
import type {
  IncomeAuditEntry,
  IncomeRecord,
  ReserveMovementRecord,
  ReserveRecord,
  ReserveStatus,
} from '../types/planning';
import type {
  ReconciliationStatus,
  StatementAuditEntry,
  StatementRecord,
  UnidentifiedMovement,
} from '../types/statement';
import {
  expenseToLedgerTransaction,
  ledgerPaymentToCompatPayment,
  ledgerTransactionToCompatExpense,
  paymentToLedgerPayment,
} from '../utils/ledger';
import { computeBillingPeriod, generateSafeId } from '../utils/finance';
import {
  deleteNotificationDoc,
  detectPushEnvironment,
  markAllNotificationsReadDocs,
  markNotificationReadDoc,
  registerCurrentDeviceForPush,
  removeNotificationDevice,
  subscribeToForegroundPushMessages,
  subscribeToNotificationDevices,
  subscribeToNotifications,
  syncClientPreviewAlerts,
  type RegisterPushResult,
} from '../services/NotificationService';
import type {
  NotificationDeviceRecord,
  NotificationRecord,
  PushDeliveryStatus,
} from '../types/notification';
import {
  evaluateFinancialAlerts,
  getSantoDomingoNow,
  isWithinAllowedHours,
  resolveAlertPreferences,
} from '../utils/alerts';
import {
  buildStatementSnapshot,
  statementRecordToLegacy,
  validatePdfFile,
} from '../utils/statements';
import {
  createUserActivityDoc,
  deleteGeneralExpenseDoc,
  deleteTeamUserDoc,
  saveGeneralExpenseDoc,
  saveTeamUserDoc,
  subscribeToWorkspaceCollections,
  type CreateUserActivityInput,
  type SaveGeneralExpenseInput,
  type SaveTeamUserInput,
} from '../services/WorkspaceService';
import type {
  GeneralExpenseRecord,
  GeneralPaymentMethod,
  TeamUserRecord,
  UserActivityRecord,
} from '../types/workspace';
import {
  deleteLoanDoc,
  deleteLoanPaymentAtomic,
  recordLoanPaymentAtomic,
  saveLoanDoc,
  subscribeToLoanCollections,
  type SaveLoanInput,
} from '../services/LoanService';
import type {
  LoanPaymentRecord,
  LoanPaymentType,
  LoanRecord,
} from '../types/loan';
import { buildUserInitials } from '../utils/usuariosView';
import { applyCardCascadeDeleteToState } from '../utils/cardCascade';
import { resolveReceiptMimeType, validateReceiptFile } from '../utils/receipts';
import { useAuth } from './AuthContext';

export interface AppContextValue {
  user: User | null;
  authReady: boolean;
  isDemoMode: boolean;
  dataLoading: boolean;
  cards: CreditCard[];
  /** Legacy-compatible list derived strictly from posted ('Contabilizado') transactions. */
  expenses: Expense[];
  /** Canonical Phase 3 auditable transactions (canonical + legacy converted). */
  transactions: LedgerTransaction[];
  /** Legacy-compatible list derived strictly from posted ('Contabilizado') payments. */
  payments: Payment[];
  /** Canonical Phase 3 auditable payments. */
  ledgerPayments: LedgerPayment[];
  /** In-memory demo audit log entries keyed by transactionId. */
  localAuditLog: Record<string, LedgerAuditEntry[]>;
  statements: BankStatement[];
  statementRecords: StatementRecord[];
  localStatementAuditLog: Record<string, StatementAuditEntry[]>;
  budgets: MonthlyBudget[];
  // Phase 4 financial planning state
  incomes: IncomeRecord[];
  reserves: ReserveRecord[];
  localIncomeAuditLog: Record<string, IncomeAuditEntry[]>;
  localReserveMovements: Record<string, ReserveMovementRecord[]>;
  preferences: UserPreferences;
  hasSavedPreferences: boolean;
  signInWithGoogle: () => Promise<boolean>;
  logout: () => Promise<void>;
  saveCard: (card: Omit<CreditCard, 'ownerId' | 'createdAt' | 'updatedAt'>, isUpdate: boolean) => Promise<void>;
  deleteCard: (cardId: string) => Promise<void>;
  saveExpense: (expense: Omit<Expense, 'ownerId' | 'createdAt' | 'updatedAt'>, isUpdate: boolean) => Promise<void>;
  deleteExpense: (expenseId: string) => Promise<void>;
  savePayment: (payment: Omit<Payment, 'ownerId' | 'createdAt' | 'updatedAt'>, isUpdate: boolean) => Promise<void>;
  deletePayment: (paymentId: string) => Promise<void>;
  // Phase 3 auditable ledger operations
  saveTransaction: (input: CreateTransactionInput) => Promise<{ id: string; duplicate: boolean }>;
  confirmTransaction: (tx: LedgerTransaction, reason?: string) => Promise<void>;
  reverseTransaction: (tx: LedgerTransaction, reason: string) => Promise<void>;
  correctTransaction: (
    tx: LedgerTransaction,
    patch: {
      merchant: string;
      description: string;
      amountMinor: number;
      category: ExpenseCategory;
      notes: string;
    },
    reason: string,
  ) => Promise<void>;
  setInstallmentsPaid: (tx: LedgerTransaction, paidCount: number) => Promise<void>;
  attachTransactionReceipt: (tx: LedgerTransaction, file: File) => Promise<void>;
  removeTransactionReceipt: (tx: LedgerTransaction) => Promise<void>;
  saveLedgerPayment: (input: CreatePaymentInput) => Promise<{ id: string; duplicate: boolean }>;
  confirmPayment: (payment: LedgerPayment) => Promise<void>;
  reversePayment: (payment: LedgerPayment, reason: string) => Promise<void>;
  attachPaymentReceipt: (payment: LedgerPayment, file: File) => Promise<void>;
  removePaymentReceipt: (payment: LedgerPayment) => Promise<void>;
  saveStatement: (statement: Omit<BankStatement, 'ownerId' | 'createdAt' | 'updatedAt'>, isUpdate: boolean) => Promise<void>;
  deleteStatement: (statementId: string) => Promise<void>;
  // Phase 5 canonical statement & reconciliation actions
  saveStatementRecord: (
    input: SaveStatementInput,
    existing: StatementRecord | null,
    reason?: string,
  ) => Promise<string>;
  updateStatementReconciliation: (
    existing: StatementRecord,
    nextStatus: ReconciliationStatus,
    systemBalanceAtCutoffMinor: number,
    reason: string,
  ) => Promise<void>;
  saveStatementUnidentifiedItems: (
    existing: StatementRecord,
    items: UnidentifiedMovement[],
    reason: string,
  ) => Promise<void>;
  attachStatementFile: (existing: StatementRecord, file: File) => Promise<void>;
  removeStatementFile: (existing: StatementRecord) => Promise<void>;
  deleteStatementRecord: (statement: StatementRecord) => Promise<void>;
  saveBudget: (budget: Omit<MonthlyBudget, 'ownerId' | 'createdAt' | 'updatedAt'>, isUpdate: boolean) => Promise<void>;
  deleteBudget: (budgetId: string) => Promise<void>;
  // Phase 4 financial planning actions
  saveIncome: (
    input: SaveIncomeInput,
    existing?: IncomeRecord,
    reason?: string,
  ) => Promise<{ id: string; duplicate: boolean }>;
  deleteIncome: (income: IncomeRecord) => Promise<void>;
  saveReserve: (input: SaveReserveInput, isUpdate: boolean) => Promise<string>;
  deleteReserve: (reserve: ReserveRecord) => Promise<void>;
  recordReserveMovement: (
    reserve: ReserveRecord,
    type: 'contribution' | 'withdrawal',
    amountMinor: number,
    date: string,
    notes: string,
    idempotencyKey: string,
  ) => Promise<{ duplicate: boolean }>;
  payCardFromReserve: (params: {
    reserve: ReserveRecord;
    cardId: string;
    cardCutoffDay: number;
    amountMinor: number;
    date: string;
    reference: string;
    notes: string;
    idempotencyKey: string;
  }) => Promise<{ duplicate: boolean; paymentId: string }>;
  // Phase 6 notifications & FCM devices
  notifications: NotificationRecord[];
  notificationDevices: NotificationDeviceRecord[];
  unreadNotificationsCount: number;
  evaluateAndSyncAlerts: () => Promise<{ created: number; total: number }>;
  markNotificationRead: (id: string, read: boolean) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
  registerPushDevice: (label?: string) => Promise<RegisterPushResult>;
  removePushDevice: (deviceId: string) => Promise<void>;
  savePreferences: (prefs: Omit<UserPreferences, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  restoreBackup: (backup: CrediControlBackupPayloadV2) => Promise<{ imported: number; skipped: number }>;
  // General expenses & Team user management
  generalExpenses: GeneralExpenseRecord[];
  teamUsers: TeamUserRecord[];
  userActivities: UserActivityRecord[];
  saveGeneralExpense: (
    input: SaveGeneralExpenseInput,
    existing: GeneralExpenseRecord | null,
  ) => Promise<{ id: string; duplicate: boolean }>;
  deleteGeneralExpense: (expenseId: string) => Promise<void>;
  saveTeamUser: (
    input: SaveTeamUserInput,
    existing: TeamUserRecord | null,
    activityLabel?: string,
  ) => Promise<string>;
  deleteTeamUser: (member: TeamUserRecord) => Promise<void>;
  logUserActivity: (input: CreateUserActivityInput) => Promise<void>;
  // Préstamos y Deudas
  loans: LoanRecord[];
  loanPayments: LoanPaymentRecord[];
  loansMigrationPending: boolean;
  saveLoan: (
    input: SaveLoanInput,
    existing: LoanRecord | null,
    options?: { syncDisbursementToIncome?: boolean },
  ) => Promise<{ id: string; duplicate: boolean; storedLocally: boolean; record: LoanRecord }>;
  deleteLoan: (loanId: string) => Promise<void>;
  recordLoanPayment: (input: {
    loan: LoanRecord;
    date: string;
    amountMinor: number;
    paymentType: LoanPaymentType;
    paymentMethod: GeneralPaymentMethod;
    reference: string;
    notes: string;
    syncToExpenses: boolean;
    idempotencyKey: string;
  }) => Promise<{ id: string; duplicate: boolean; payment: LoanPaymentRecord }>;
  deleteLoanPayment: (payment: LoanPaymentRecord) => Promise<void>;
}

const DEFAULT_PREFS: UserPreferences = {
  ownerId: 'local',
  displayName: 'Usuario',
  primaryCurrency: 'DOP',
  alertDaysBeforeDue: 7,
  lowAvailabilityThreshold: 25,
  notifyBudget80: true,
  notifyBudget100: true,
  notifyDueDate: true,
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady, signInWithGoogle, logout: authLogout } = useAuth();
  const isDemoMode = false;

  const [dataLoading, setDataLoading] = useState(false);
  const [cards, setCards] = useState<CreditCard[]>([]);
  const [legacyExpenses, setLegacyExpenses] = useState<Expense[]>([]);
  const [canonicalTransactions, setCanonicalTransactions] = useState<LedgerTransaction[]>([]);
  const [ledgerPayments, setLedgerPayments] = useState<LedgerPayment[]>([]);
  const [localAuditLog, setLocalAuditLog] = useState<Record<string, LedgerAuditEntry[]>>({});
  const [statementRecords, setStatementRecords] = useState<StatementRecord[]>([]);
  const [localStatementAuditLog, setLocalStatementAuditLog] = useState<
    Record<string, StatementAuditEntry[]>
  >({});
  const [budgets, setBudgets] = useState<MonthlyBudget[]>([]);
  const [incomes, setIncomes] = useState<IncomeRecord[]>([]);
  const [reserves, setReserves] = useState<ReserveRecord[]>([]);
  const [localIncomeAuditLog, setLocalIncomeAuditLog] = useState<Record<string, IncomeAuditEntry[]>>({});
  const [localReserveMovements, setLocalReserveMovements] = useState<Record<string, ReserveMovementRecord[]>>({});
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFS);
  const [hasSavedPreferences, setHasSavedPreferences] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [notificationDevices, setNotificationDevices] = useState<NotificationDeviceRecord[]>([]);
  const [generalExpenses, setGeneralExpenses] = useState<GeneralExpenseRecord[]>([]);
  const [teamUsers, setTeamUsers] = useState<TeamUserRecord[]>([]);
  const [userActivities, setUserActivities] = useState<UserActivityRecord[]>([]);
  const [loans, setLoans] = useState<LoanRecord[]>([]);
  const [loanPayments, setLoanPayments] = useState<LoanPaymentRecord[]>([]);
  const [loansMigrationPending, setLoansMigrationPending] = useState(false);

  const resetLocalState = useCallback(() => {
    setCards([]);
    setLegacyExpenses([]);
    setCanonicalTransactions([]);
    setLedgerPayments([]);
    setLocalAuditLog({});
    setStatementRecords([]);
    setLocalStatementAuditLog({});
    setBudgets([]);
    setIncomes([]);
    setReserves([]);
    setLocalIncomeAuditLog({});
    setLocalReserveMovements({});
    setPreferences(DEFAULT_PREFS);
    setHasSavedPreferences(false);
    setNotifications([]);
    setNotificationDevices([]);
    setGeneralExpenses([]);
    setTeamUsers([]);
    setUserActivities([]);
    setLoans([]);
    setLoanPayments([]);
    setLoansMigrationPending(false);
  }, []);

  // Clear state when signed out
  useEffect(() => {
    if (authReady && !user) {
      resetLocalState();
      setDataLoading(false);
    }
  }, [authReady, user, resetLocalState]);

  // Subscribe to real Firestore collections when authenticated
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    setDataLoading(true);
    let cardsSeen = false;
    const unsub = subscribeToUserData(uid, {
      onCards: (items) => {
        setCards(items);
        if (!cardsSeen) {
          cardsSeen = true;
          setDataLoading(false);
        }
      },
      onExpenses: (items) => setLegacyExpenses(items),
      onTransactions: (items) => setCanonicalTransactions(items),
      onPayments: () => {
        // Legacy callback preserved; canonical state uses onLedgerPayments.
      },
      onLedgerPayments: (items) => setLedgerPayments(items),
      onStatements: () => {
        // Legacy callback preserved; canonical state uses onStatementRecords.
      },
      onStatementRecords: (items) => setStatementRecords(items),
      onBudgets: (items) => setBudgets(items),
      onIncomes: (items) => setIncomes(items),
      onReserves: (items) => setReserves(items),
      onPreferences: (prefs) => {
        if (prefs) {
          setPreferences(prefs);
          setHasSavedPreferences(true);
        } else {
          setHasSavedPreferences(false);
          setPreferences({
            ...DEFAULT_PREFS,
            ownerId: uid,
            displayName: user?.displayName || 'Usuario',
          });
        }
      },
    });
    const unsubNotifs = subscribeToNotifications(uid, setNotifications);
    const unsubDevices = subscribeToNotificationDevices(uid, setNotificationDevices);
    const unsubWorkspace = subscribeToWorkspaceCollections(uid, {
      onGeneralExpenses: setGeneralExpenses,
      onTeamUsers: setTeamUsers,
      onUserActivities: setUserActivities,
    });
    const unsubLoans = subscribeToLoanCollections(uid, {
      onLoans: setLoans,
      onLoanPayments: setLoanPayments,
      onMigrationStatus: setLoansMigrationPending,
    });
    const unsubForeground = subscribeToForegroundPushMessages((payload) => {
      toast.info(`${payload.title}: ${payload.body}`);
    });
    return () => {
      unsub();
      unsubNotifs();
      unsubDevices();
      unsubWorkspace();
      unsubLoans();
      unsubForeground();
    };
  }, [authReady, uid, user?.displayName]);

  // Merge canonical transactions + legacy Phase 1 expenses (deduplicated by idempotencyKey/id)
  const transactions = useMemo<LedgerTransaction[]>(() => {
    const seen = new Set<string>();
    const out: LedgerTransaction[] = [];
    for (const tx of canonicalTransactions) {
      const k = tx.idempotencyKey || tx.id;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(tx);
    }
    for (const exp of legacyExpenses) {
      const converted = expenseToLedgerTransaction(exp);
      const k = converted.idempotencyKey || converted.id;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(converted);
    }
    return out.sort((a, b) => b.date.localeCompare(a.date));
  }, [canonicalTransactions, legacyExpenses]);

  // Compatibility arrays strictly containing ONLY posted ('Contabilizado') entries
  const expenses = useMemo<Expense[]>(
    () =>
      transactions
        .filter((tx) => tx.status === 'Contabilizado')
        .map(ledgerTransactionToCompatExpense),
    [transactions],
  );

  const payments = useMemo<Payment[]>(
    () =>
      ledgerPayments
        .filter((pay) => pay.status === 'Contabilizado')
        .map(ledgerPaymentToCompatPayment),
    [ledgerPayments],
  );

  const statements = useMemo<BankStatement[]>(
    () => statementRecords.map(statementRecordToLegacy),
    [statementRecords],
  );

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const appendLocalStatementAudit = useCallback(
    (statementId: string, entry: Omit<StatementAuditEntry, 'id'>) => {
      setLocalStatementAuditLog((prev) => ({
        ...prev,
        [statementId]: [{ id: generateSafeId('aud'), ...entry }, ...(prev[statementId] || [])],
      }));
    },
    [],
  );

  const appendLocalAudit = useCallback((txId: string, entry: Omit<LedgerAuditEntry, 'id'>) => {
    setLocalAuditLog((prev) => ({
      ...prev,
      [txId]: [{ id: generateSafeId('aud'), ...entry }, ...(prev[txId] || [])],
    }));
  }, []);

  const logout = useCallback(async () => {
    await authLogout();
    resetLocalState();
  }, [authLogout, resetLocalState]);

  const saveCard = useCallback(
    async (card: Omit<CreditCard, 'ownerId' | 'createdAt' | 'updatedAt'>, isUpdate: boolean) => {
      if (isDemoMode) {
        const record: CreditCard = { ...card, ownerId: 'demo_user' };
        setCards((prev) =>
          isUpdate ? prev.map((c) => (c.id === card.id ? record : c)) : [record, ...prev],
        );
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      const existing = isUpdate ? cards.find((c) => c.id === card.id) : undefined;
      await saveCardDoc(uid, card, isUpdate, existing?.createdAt);
    },
    [cards, isDemoMode, uid],
  );

  const deleteCard = useCallback(
    async (cardId: string) => {
      if (isDemoMode) {
        const next = applyCardCascadeDeleteToState(cardId, {
          cards,
          canonicalTransactions,
          legacyExpenses,
          ledgerPayments,
          statementRecords,
          reserves,
          localAuditLog,
          localStatementAuditLog,
          localReserveMovements,
          notifications,
          generalExpenses,
          localAdjustments: {},
        });
        setCards(next.cards);
        setCanonicalTransactions(next.canonicalTransactions);
        setLegacyExpenses(next.legacyExpenses);
        setLedgerPayments(next.ledgerPayments);
        setStatementRecords(next.statementRecords);
        setReserves(next.reserves);
        setLocalAuditLog(next.localAuditLog);
        setLocalStatementAuditLog(next.localStatementAuditLog);
        setLocalReserveMovements(next.localReserveMovements);
        setNotifications(next.notifications);
        setGeneralExpenses(next.generalExpenses);
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await deleteCardDoc(uid, cardId);
    },
    [
      canonicalTransactions,
      cards,
      generalExpenses,
      isDemoMode,
      ledgerPayments,
      legacyExpenses,
      localAuditLog,
      localReserveMovements,
      localStatementAuditLog,
      notifications,
      reserves,
      statementRecords,
      uid,
    ],
  );

  // Legacy compat methods
  const saveExpense = useCallback(
    async (expense: Omit<Expense, 'ownerId' | 'createdAt' | 'updatedAt'>, isUpdate: boolean) => {
      if (isDemoMode) {
        const record = expenseToLedgerTransaction({ ...expense, ownerId: 'demo_user' });
        setCanonicalTransactions((prev) =>
          isUpdate ? prev.map((e) => (e.id === expense.id ? record : e)) : [record, ...prev],
        );
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await saveExpenseDoc(uid, expense, isUpdate);
    },
    [isDemoMode, uid],
  );

  const deleteExpense = useCallback(
    async (expenseId: string) => {
      if (isDemoMode) {
        setCanonicalTransactions((prev) => prev.filter((e) => e.id !== expenseId));
        setLegacyExpenses((prev) => prev.filter((e) => e.id !== expenseId));
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await deleteExpenseDoc(uid, expenseId);
    },
    [isDemoMode, uid],
  );

  const savePayment = useCallback(
    async (payment: Omit<Payment, 'ownerId' | 'createdAt' | 'updatedAt'>, isUpdate: boolean) => {
      if (isDemoMode) {
        const record = paymentToLedgerPayment({ ...payment, ownerId: 'demo_user' });
        setLedgerPayments((prev) =>
          isUpdate ? prev.map((p) => (p.id === payment.id ? record : p)) : [record, ...prev],
        );
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await savePaymentDoc(uid, payment, isUpdate);
    },
    [isDemoMode, uid],
  );

  const deletePayment = useCallback(
    async (paymentId: string) => {
      if (isDemoMode) {
        setLedgerPayments((prev) => prev.filter((p) => p.id !== paymentId));
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await deletePaymentDoc(uid, paymentId);
    },
    [isDemoMode, uid],
  );

  // ---- Phase 3 Canonical Auditable Ledger Methods ----

  const saveTransaction = useCallback(
    async (input: CreateTransactionInput): Promise<{ id: string; duplicate: boolean }> => {
      const docId = input.idempotencyKey.startsWith('tx_')
        ? input.idempotencyKey
        : `tx_${input.idempotencyKey}`;

      if (isDemoMode) {
        const already = canonicalTransactions.some((t) => t.id === docId || t.idempotencyKey === docId);
        if (already) return { id: docId, duplicate: true };
        const nowIso = new Date().toISOString();
        let demoReceipt = input.receipt ?? null;
        if (input.receiptFile) {
          const validationError = validateReceiptFile(input.receiptFile);
          if (validationError) throw new Error(validationError);
          demoReceipt = {
            fileName: input.receiptFile.name,
            storagePath: '',
            downloadUrl: URL.createObjectURL(input.receiptFile),
            contentType: resolveReceiptMimeType(input.receiptFile) ?? 'application/pdf',
            sizeBytes: input.receiptFile.size,
            uploadedAt: nowIso,
            isLocalPreview: true,
          };
        }
        const record: LedgerTransaction = {
          id: docId,
          ownerId: 'demo_user',
          cardId: input.cardId,
          date: input.date,
          billingPeriod: input.billingPeriod,
          merchant: input.merchant.trim(),
          description: input.description.trim(),
          category: input.category,
          amountMinor: Math.round(input.amountMinor),
          currency: input.currency,
          type: input.type,
          direction: input.direction,
          status: input.status,
          installmentCount: Math.max(1, Math.round(input.installmentCount)),
          installmentsPaid: 0,
          idempotencyKey: docId,
          relatedTransactionId: input.relatedTransactionId,
          receipt: demoReceipt,
          notes: input.notes.trim(),
          amountUnit: 'minor',
          sourceCollection: 'transactions',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setCanonicalTransactions((prev) => [record, ...prev]);
        appendLocalAudit(docId, {
          ownerId: 'demo_user',
          entityId: docId,
          action: 'created',
          reason: demoReceipt
            ? `Registro inicial (${input.type} · ${input.status}) con factura adjunta: ${demoReceipt.fileName}`.slice(0, 240)
            : `Registro inicial (${input.type} · ${input.status})`,
          newStatus: input.status,
          newAmountMinor: Math.round(input.amountMinor),
          createdAt: nowIso,
        });
        return { id: docId, duplicate: false };
      }

      if (!uid) throw new Error('Debes iniciar sesión.');
      return createTransactionIdempotent(uid, input);
    },
    [appendLocalAudit, canonicalTransactions, isDemoMode, uid],
  );

  const confirmTransaction = useCallback(
    async (tx: LedgerTransaction, reason = 'Confirmado como contabilizado') => {
      if (isDemoMode) {
        setCanonicalTransactions((prev) =>
          prev.map((item) =>
            item.id === tx.id
              ? { ...item, status: 'Contabilizado', updatedAt: new Date().toISOString() }
              : item,
          ),
        );
        appendLocalAudit(tx.id, {
          ownerId: 'demo_user',
          entityId: tx.id,
          action: 'confirmed',
          reason,
          previousStatus: tx.status,
          newStatus: 'Contabilizado',
          createdAt: new Date().toISOString(),
        });
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await confirmPendingTransaction(uid, tx, reason);
    },
    [appendLocalAudit, isDemoMode, uid],
  );

  const reverseTransaction = useCallback(
    async (tx: LedgerTransaction, reason: string) => {
      if (isDemoMode) {
        setCanonicalTransactions((prev) =>
          prev.map((item) =>
            item.id === tx.id
              ? { ...item, status: 'Revertido', updatedAt: new Date().toISOString() }
              : item,
          ),
        );
        appendLocalAudit(tx.id, {
          ownerId: 'demo_user',
          entityId: tx.id,
          action: 'reversed',
          reason,
          previousStatus: tx.status,
          newStatus: 'Revertido',
          previousAmountMinor: tx.amountMinor,
          newAmountMinor: 0,
          createdAt: new Date().toISOString(),
        });
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await reverseTransactionAudited(uid, tx, reason);
    },
    [appendLocalAudit, isDemoMode, uid],
  );

  const correctTransaction = useCallback(
    async (
      tx: LedgerTransaction,
      patch: {
        merchant: string;
        description: string;
        amountMinor: number;
        category: ExpenseCategory;
        notes: string;
      },
      reason: string,
    ) => {
      if (isDemoMode) {
        setCanonicalTransactions((prev) =>
          prev.map((item) =>
            item.id === tx.id
              ? {
                  ...item,
                  merchant: patch.merchant.trim(),
                  description: patch.description.trim(),
                  amountMinor: Math.round(patch.amountMinor),
                  category: patch.category,
                  notes: patch.notes.trim(),
                  updatedAt: new Date().toISOString(),
                }
              : item,
          ),
        );
        appendLocalAudit(tx.id, {
          ownerId: 'demo_user',
          entityId: tx.id,
          action: 'corrected',
          reason,
          previousAmountMinor: tx.amountMinor,
          newAmountMinor: Math.round(patch.amountMinor),
          createdAt: new Date().toISOString(),
        });
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await correctTransactionAudited(uid, tx, patch, reason);
    },
    [appendLocalAudit, isDemoMode, uid],
  );

  const setInstallmentsPaid = useCallback(
    async (tx: LedgerTransaction, paidCount: number) => {
      const bounded = Math.min(tx.installmentCount, Math.max(0, Math.round(paidCount)));
      if (isDemoMode) {
        setCanonicalTransactions((prev) =>
          prev.map((item) =>
            item.id === tx.id
              ? { ...item, installmentsPaid: bounded, updatedAt: new Date().toISOString() }
              : item,
          ),
        );
        appendLocalAudit(tx.id, {
          ownerId: 'demo_user',
          entityId: tx.id,
          action: 'installment_updated',
          reason: `Cuotas pagadas actualizadas: ${bounded} de ${tx.installmentCount}`,
          createdAt: new Date().toISOString(),
        });
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await updateInstallmentsPaid(uid, tx, bounded);
    },
    [appendLocalAudit, isDemoMode, uid],
  );

  const attachTransactionReceipt = useCallback(
    async (tx: LedgerTransaction, file: File): Promise<void> => {
      const validationError = validateReceiptFile(file);
      if (validationError) throw new Error(validationError);

      if (isDemoMode) {
        if (tx.receipt?.isLocalPreview && tx.receipt.downloadUrl) {
          URL.revokeObjectURL(tx.receipt.downloadUrl);
        }
        const nowIso = new Date().toISOString();
        const receipt = {
          fileName: file.name,
          storagePath: '',
          downloadUrl: URL.createObjectURL(file),
          contentType: resolveReceiptMimeType(file) ?? 'application/pdf',
          sizeBytes: file.size,
          uploadedAt: nowIso,
          isLocalPreview: true,
        };
        setCanonicalTransactions((prev) =>
          prev.map((item) =>
            item.id === tx.id ? { ...item, receipt, updatedAt: nowIso } : item,
          ),
        );
        appendLocalAudit(tx.id, {
          ownerId: 'demo_user',
          entityId: tx.id,
          action: 'receipt_attached',
          reason: `Factura adjuntada (vista previa local): ${file.name}`.slice(0, 240),
          createdAt: nowIso,
        });
        return;
      }

      if (!uid) throw new Error('Debes iniciar sesión.');
      const previousPath = tx.receipt?.storagePath;
      const uploaded = await uploadTransactionReceipt(uid, tx.id, file);
      try {
        await setTransactionReceiptAtomic(
          uid,
          tx,
          uploaded,
          `Factura adjuntada: ${file.name}`.slice(0, 240),
        );
      } catch (err) {
        await deleteTransactionReceiptFile(uploaded.storagePath);
        throw err;
      }
      if (previousPath) {
        await deleteTransactionReceiptFile(previousPath);
      }
    },
    [appendLocalAudit, isDemoMode, uid],
  );

  const removeTransactionReceipt = useCallback(
    async (tx: LedgerTransaction): Promise<void> => {
      if (!tx.receipt) return;
      if (isDemoMode) {
        if (tx.receipt.isLocalPreview && tx.receipt.downloadUrl) {
          URL.revokeObjectURL(tx.receipt.downloadUrl);
        }
        const nowIso = new Date().toISOString();
        const oldName = tx.receipt.fileName;
        setCanonicalTransactions((prev) =>
          prev.map((item) =>
            item.id === tx.id ? { ...item, receipt: null, updatedAt: nowIso } : item,
          ),
        );
        appendLocalAudit(tx.id, {
          ownerId: 'demo_user',
          entityId: tx.id,
          action: 'receipt_removed',
          reason: `Factura removida: ${oldName}`.slice(0, 240),
          createdAt: nowIso,
        });
        return;
      }

      if (!uid) throw new Error('Debes iniciar sesión.');
      const storagePath = tx.receipt.storagePath;
      const oldName = tx.receipt.fileName;
      await setTransactionReceiptAtomic(
        uid,
        tx,
        null,
        `Factura eliminada: ${oldName}`.slice(0, 240),
      );
      if (storagePath) {
        await deleteTransactionReceiptFile(storagePath);
      }
    },
    [appendLocalAudit, isDemoMode, uid],
  );

  const saveLedgerPayment = useCallback(
    async (input: CreatePaymentInput): Promise<{ id: string; duplicate: boolean }> => {
      const docId = input.idempotencyKey.startsWith('pay_')
        ? input.idempotencyKey
        : `pay_${input.idempotencyKey}`;

      if (isDemoMode) {
        const already = ledgerPayments.some((p) => p.id === docId || p.idempotencyKey === docId);
        if (already) return { id: docId, duplicate: true };
        let demoReceipt = input.receipt ?? null;
        if (input.receiptFile) {
          const validationError = validateReceiptFile(input.receiptFile);
          if (validationError) throw new Error(validationError);
          demoReceipt = {
            fileName: input.receiptFile.name.trim().slice(0, 160),
            storagePath: `demo/payments/${docId}/${input.receiptFile.name}`,
            downloadUrl: URL.createObjectURL(input.receiptFile),
            contentType: resolveReceiptMimeType(input.receiptFile) ?? 'application/pdf',
            sizeBytes: input.receiptFile.size,
            uploadedAt: new Date().toISOString(),
            isLocalPreview: true,
          };
        }
        const record: LedgerPayment = {
          id: docId,
          ownerId: 'demo_user',
          cardId: input.cardId,
          date: input.date,
          billingPeriod: input.billingPeriod,
          amountMinor: Math.round(input.amountMinor),
          currency: input.currency,
          method: input.method.trim(),
          sourceAccount: input.sourceAccount.trim(),
          reference: input.reference.trim(),
          status: input.status,
          idempotencyKey: docId,
          receipt: demoReceipt,
          notes: input.notes.trim(),
          amountUnit: 'minor',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setLedgerPayments((prev) => [record, ...prev]);
        return { id: docId, duplicate: false };
      }

      if (!uid) throw new Error('Debes iniciar sesión.');
      return createPaymentIdempotent(uid, input);
    },
    [isDemoMode, ledgerPayments, uid],
  );

  const confirmPayment = useCallback(
    async (payment: LedgerPayment) => {
      if (isDemoMode) {
        setLedgerPayments((prev) =>
          prev.map((item) =>
            item.id === payment.id
              ? { ...item, status: 'Contabilizado', updatedAt: new Date().toISOString() }
              : item,
          ),
        );
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await confirmPendingPayment(uid, payment);
    },
    [isDemoMode, uid],
  );

  const reversePayment = useCallback(
    async (payment: LedgerPayment, reason: string) => {
      if (isDemoMode) {
        const nextNotes = payment.notes
          ? `${payment.notes} | Revertido: ${reason.trim()}`
          : `Revertido: ${reason.trim()}`;
        setLedgerPayments((prev) =>
          prev.map((item) =>
            item.id === payment.id
              ? { ...item, status: 'Revertido', notes: nextNotes, updatedAt: new Date().toISOString() }
              : item,
          ),
        );
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await reversePaymentAudited(uid, payment, reason);
    },
    [isDemoMode, uid],
  );

  const attachPaymentReceipt = useCallback(
    async (payment: LedgerPayment, file: File) => {
      const validationError = validateReceiptFile(file);
      if (validationError) throw new Error(validationError);

      if (isDemoMode) {
        if (payment.receipt?.isLocalPreview && payment.receipt.downloadUrl.startsWith('blob:')) {
          URL.revokeObjectURL(payment.receipt.downloadUrl);
        }
        const nextReceipt = {
          fileName: file.name.trim().slice(0, 160),
          storagePath: `demo/payments/${payment.id}/${file.name}`,
          downloadUrl: URL.createObjectURL(file),
          contentType: resolveReceiptMimeType(file) ?? 'application/pdf',
          sizeBytes: file.size,
          uploadedAt: new Date().toISOString(),
          isLocalPreview: true,
        };
        setLedgerPayments((prev) =>
          prev.map((item) =>
            item.id === payment.id
              ? { ...item, receipt: nextReceipt, updatedAt: new Date().toISOString() }
              : item,
          ),
        );
        return;
      }

      if (!uid) throw new Error('Debes iniciar sesión.');
      const previousPath = payment.receipt?.storagePath;
      const uploaded = await uploadPaymentReceipt(uid, payment.id, file);
      try {
        await setPaymentReceiptAtomic(uid, payment, uploaded);
      } catch (err) {
        await deleteTransactionReceiptFile(uploaded.storagePath);
        throw err;
      }
      if (previousPath && previousPath !== uploaded.storagePath) {
        await deleteTransactionReceiptFile(previousPath);
      }
    },
    [isDemoMode, uid],
  );

  const removePaymentReceipt = useCallback(
    async (payment: LedgerPayment) => {
      if (!payment.receipt) return;

      if (isDemoMode) {
        if (payment.receipt.isLocalPreview && payment.receipt.downloadUrl.startsWith('blob:')) {
          URL.revokeObjectURL(payment.receipt.downloadUrl);
        }
        setLedgerPayments((prev) =>
          prev.map((item) =>
            item.id === payment.id
              ? { ...item, receipt: null, updatedAt: new Date().toISOString() }
              : item,
          ),
        );
        return;
      }

      if (!uid) throw new Error('Debes iniciar sesión.');
      const previousPath = payment.receipt.storagePath;
      await setPaymentReceiptAtomic(uid, payment, null);
      if (previousPath) {
        await deleteTransactionReceiptFile(previousPath);
      }
    },
    [isDemoMode, uid],
  );

  const saveStatement = useCallback(
    async (
      statement: Omit<BankStatement, 'ownerId' | 'createdAt' | 'updatedAt'>,
      isUpdate: boolean,
    ) => {
      if (isDemoMode) {
        const existing = statementRecords.find((s) => s.id === statement.id) ?? null;
        const next: StatementRecord = {
          id: statement.id,
          ownerId: 'demo_user',
          cardId: statement.cardId,
          period: statement.period,
          currency: statement.currency,
          cycleStartDate: existing?.cycleStartDate ?? statement.cutoffDate,
          cutoffDate: statement.cutoffDate,
          dueDate: statement.dueDate,
          datesConfirmedFromBank: existing?.datesConfirmedFromBank ?? false,
          previousBalanceMinor: Math.round(statement.previousBalance * 100),
          bankPurchasesMinor: existing?.bankPurchasesMinor ?? 0,
          bankPaymentsMinor: existing?.bankPaymentsMinor ?? 0,
          bankCreditsMinor: Math.round(statement.bankCredits * 100),
          bankInterestMinor: Math.round(statement.bankInterest * 100),
          bankFeesMinor: Math.round(statement.bankFees * 100),
          bankBalanceAtCutoffMinor: Math.round(statement.bankBalanceAtCutoff * 100),
          minimumPaymentMinor:
            statement.minimumPayment > 0 ? Math.round(statement.minimumPayment * 100) : null,
          fullPaymentToAvoidInterestMinor:
            statement.fullPaymentToAvoidInterest > 0
              ? Math.round(statement.fullPaymentToAvoidInterest * 100)
              : null,
          reconciliationStatus: existing?.reconciliationStatus ?? 'pending',
          unidentifiedItems: existing?.unidentifiedItems ?? [],
          attachment: existing?.attachment ?? null,
          reconciledSnapshot: existing?.reconciledSnapshot ?? null,
          reconciledAt: existing?.reconciledAt ?? null,
          notes: statement.notes,
          amountUnit: 'minor',
        };
        setStatementRecords((prev) =>
          isUpdate ? prev.map((s) => (s.id === next.id ? next : s)) : [next, ...prev],
        );
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await saveStatementDoc(uid, statement, isUpdate);
    },
    [isDemoMode, statementRecords, uid],
  );

  const deleteStatement = useCallback(
    async (statementId: string) => {
      if (isDemoMode) {
        setStatementRecords((prev) => prev.filter((s) => s.id !== statementId));
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await deleteStatementDoc(uid, statementId);
    },
    [isDemoMode, uid],
  );

  // ---- Phase 5 Canonical Statement & Reconciliation Methods ----

  const saveStatementRecord = useCallback(
    async (
      input: SaveStatementInput,
      existing: StatementRecord | null,
      reason = 'Registro de estado de cuenta bancario',
    ): Promise<string> => {
      if (isDemoMode) {
        const docId = existing?.id || input.id || generateSafeId('stmt');
        const datesChanged = Boolean(
          existing &&
            (existing.cycleStartDate !== input.cycleStartDate ||
              existing.cutoffDate !== input.cutoffDate ||
              existing.dueDate !== input.dueDate),
        );
        const nowIso = new Date().toISOString();
        const record: StatementRecord = {
          id: docId,
          ownerId: 'demo_user',
          cardId: existing?.cardId ?? input.cardId,
          period: input.period,
          currency: existing?.currency ?? input.currency,
          cycleStartDate: input.cycleStartDate,
          cutoffDate: input.cutoffDate,
          dueDate: input.dueDate,
          datesConfirmedFromBank: Boolean(input.datesConfirmedFromBank),
          previousBalanceMinor: Math.round(input.previousBalanceMinor),
          bankPurchasesMinor: Math.round(input.bankPurchasesMinor),
          bankPaymentsMinor: Math.round(input.bankPaymentsMinor),
          bankCreditsMinor: Math.round(input.bankCreditsMinor),
          bankInterestMinor: Math.round(input.bankInterestMinor),
          bankFeesMinor: Math.round(input.bankFeesMinor),
          bankBalanceAtCutoffMinor: Math.round(input.bankBalanceAtCutoffMinor),
          minimumPaymentMinor:
            input.minimumPaymentMinor === null ? null : Math.round(input.minimumPaymentMinor),
          fullPaymentToAvoidInterestMinor:
            input.fullPaymentToAvoidInterestMinor === null
              ? null
              : Math.round(input.fullPaymentToAvoidInterestMinor),
          reconciliationStatus:
            input.reconciliationStatus ?? existing?.reconciliationStatus ?? 'pending',
          unidentifiedItems: input.unidentifiedItems ?? existing?.unidentifiedItems ?? [],
          attachment: input.attachment !== undefined ? input.attachment : existing?.attachment ?? null,
          reconciledSnapshot:
            input.reconciledSnapshot !== undefined
              ? input.reconciledSnapshot
              : existing?.reconciledSnapshot ?? null,
          reconciledAt:
            input.reconciledAt !== undefined ? input.reconciledAt : existing?.reconciledAt ?? null,
          notes: input.notes.trim(),
          amountUnit: 'minor',
          createdAt: existing?.createdAt ?? nowIso,
          updatedAt: nowIso,
        };
        setStatementRecords((prev) =>
          existing ? prev.map((s) => (s.id === docId ? record : s)) : [record, ...prev],
        );
        appendLocalStatementAudit(docId, {
          ownerId: 'demo_user',
          statementId: docId,
          action: !existing ? 'created' : datesChanged ? 'dates_adjusted' : 'updated',
          reason: reason.trim().slice(0, 240) || 'Actualización del estado de cuenta',
          previousStatus: existing?.reconciliationStatus,
          newStatus: record.reconciliationStatus,
          previousBalanceMinor: existing?.bankBalanceAtCutoffMinor,
          newBalanceMinor: record.bankBalanceAtCutoffMinor,
          previousCutoffDate: existing?.cutoffDate,
          newCutoffDate: record.cutoffDate,
          createdAt: nowIso,
        });
        return docId;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      return saveStatementAtomic(uid, input, existing, reason);
    },
    [appendLocalStatementAudit, isDemoMode, uid],
  );

  const updateStatementReconciliation = useCallback(
    async (
      existing: StatementRecord,
      nextStatus: ReconciliationStatus,
      systemBalanceAtCutoffMinor: number,
      reason: string,
    ): Promise<void> => {
      const snapshot =
        nextStatus === 'reconciled'
          ? buildStatementSnapshot(existing, systemBalanceAtCutoffMinor)
          : null;
      if (isDemoMode) {
        const nowIso = new Date().toISOString();
        setStatementRecords((prev) =>
          prev.map((s) =>
            s.id === existing.id
              ? {
                  ...s,
                  reconciliationStatus: nextStatus,
                  reconciledSnapshot:
                    nextStatus === 'reconciled' ? snapshot : s.reconciledSnapshot,
                  reconciledAt: nextStatus === 'reconciled' ? nowIso : s.reconciledAt,
                  updatedAt: nowIso,
                }
              : s,
          ),
        );
        appendLocalStatementAudit(existing.id, {
          ownerId: 'demo_user',
          statementId: existing.id,
          action:
            nextStatus === 'reconciled'
              ? 'reconciled'
              : existing.reconciliationStatus === 'reconciled'
                ? 'reopened'
                : 'updated',
          reason: reason.trim().slice(0, 240),
          previousStatus: existing.reconciliationStatus,
          newStatus: nextStatus,
          previousBalanceMinor: existing.bankBalanceAtCutoffMinor,
          newBalanceMinor: existing.bankBalanceAtCutoffMinor,
          createdAt: nowIso,
        });
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await updateStatementReconciliationAtomic(uid, existing, nextStatus, snapshot, reason);
    },
    [appendLocalStatementAudit, isDemoMode, uid],
  );

  const saveStatementUnidentifiedItems = useCallback(
    async (
      existing: StatementRecord,
      items: UnidentifiedMovement[],
      reason: string,
    ): Promise<void> => {
      if (isDemoMode) {
        const nowIso = new Date().toISOString();
        setStatementRecords((prev) =>
          prev.map((s) =>
            s.id === existing.id ? { ...s, unidentifiedItems: items, updatedAt: nowIso } : s,
          ),
        );
        appendLocalStatementAudit(existing.id, {
          ownerId: 'demo_user',
          statementId: existing.id,
          action: 'unidentified_updated',
          reason: reason.trim().slice(0, 240),
          previousStatus: existing.reconciliationStatus,
          newStatus: existing.reconciliationStatus,
          createdAt: nowIso,
        });
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await saveStatementUnidentifiedItemsAtomic(uid, existing, items, reason);
    },
    [appendLocalStatementAudit, isDemoMode, uid],
  );

  const attachStatementFile = useCallback(
    async (existing: StatementRecord, file: File): Promise<void> => {
      const validationError = validatePdfFile(file);
      if (validationError) throw new Error(validationError);

      if (isDemoMode) {
        if (existing.attachment?.isLocalPreview && existing.attachment.downloadUrl) {
          URL.revokeObjectURL(existing.attachment.downloadUrl);
        }
        const nowIso = new Date().toISOString();
        const localUrl = URL.createObjectURL(file);
        const attachment = {
          fileName: file.name,
          storagePath: '',
          downloadUrl: localUrl,
          contentType: 'application/pdf',
          sizeBytes: file.size,
          uploadedAt: nowIso,
          isLocalPreview: true,
        };
        setStatementRecords((prev) =>
          prev.map((s) => (s.id === existing.id ? { ...s, attachment, updatedAt: nowIso } : s)),
        );
        appendLocalStatementAudit(existing.id, {
          ownerId: 'demo_user',
          statementId: existing.id,
          action: 'document_attached',
          reason: `Vista previa local adjuntada: ${file.name}`.slice(0, 240),
          createdAt: nowIso,
        });
        return;
      }

      if (!uid) throw new Error('Debes iniciar sesión.');
      const previousPath = existing.attachment?.storagePath;
      const uploaded = await uploadStatementPdf(uid, existing.id, file);
      await setStatementAttachmentAtomic(
        uid,
        existing,
        uploaded,
        `Documento PDF adjuntado: ${file.name}`,
      );
      if (previousPath) {
        await deleteStatementPdf(previousPath);
      }
    },
    [appendLocalStatementAudit, isDemoMode, uid],
  );

  const removeStatementFile = useCallback(
    async (existing: StatementRecord): Promise<void> => {
      if (!existing.attachment) return;
      if (isDemoMode) {
        if (existing.attachment.isLocalPreview && existing.attachment.downloadUrl) {
          URL.revokeObjectURL(existing.attachment.downloadUrl);
        }
        const nowIso = new Date().toISOString();
        const oldName = existing.attachment.fileName;
        setStatementRecords((prev) =>
          prev.map((s) =>
            s.id === existing.id ? { ...s, attachment: null, updatedAt: nowIso } : s,
          ),
        );
        appendLocalStatementAudit(existing.id, {
          ownerId: 'demo_user',
          statementId: existing.id,
          action: 'document_removed',
          reason: `Documento removido: ${oldName}`.slice(0, 240),
          createdAt: nowIso,
        });
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      const storagePath = existing.attachment.storagePath;
      const oldName = existing.attachment.fileName;
      await setStatementAttachmentAtomic(
        uid,
        existing,
        null,
        `Documento PDF eliminado: ${oldName}`,
      );
      if (storagePath) {
        await deleteStatementPdf(storagePath);
      }
    },
    [appendLocalStatementAudit, isDemoMode, uid],
  );

  const deleteStatementRecord = useCallback(
    async (statement: StatementRecord): Promise<void> => {
      if (statement.reconciliationStatus === 'reconciled') {
        throw new Error('No se puede eliminar un estado de cuenta conciliado.');
      }
      if (isDemoMode) {
        if (statement.attachment?.isLocalPreview && statement.attachment.downloadUrl) {
          URL.revokeObjectURL(statement.attachment.downloadUrl);
        }
        setStatementRecords((prev) => prev.filter((s) => s.id !== statement.id));
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await deleteStatementIfUnreconciled(uid, statement);
    },
    [isDemoMode, uid],
  );

  const saveBudget = useCallback(
    async (budget: Omit<MonthlyBudget, 'ownerId' | 'createdAt' | 'updatedAt'>, isUpdate: boolean) => {
      if (isDemoMode) {
        const record: MonthlyBudget = { ...budget, ownerId: 'demo_user' };
        setBudgets((prev) =>
          isUpdate ? prev.map((b) => (b.id === budget.id ? record : b)) : [record, ...prev],
        );
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await saveBudgetDoc(uid, budget, isUpdate);
    },
    [isDemoMode, uid],
  );

  const deleteBudget = useCallback(
    async (budgetId: string) => {
      if (isDemoMode) {
        setBudgets((prev) => prev.filter((b) => b.id !== budgetId));
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await deleteBudgetDoc(uid, budgetId);
    },
    [isDemoMode, uid],
  );

  // ---- Phase 4 Financial Planning Methods ----

  const appendLocalIncomeAudit = useCallback(
    (incomeId: string, entry: Omit<IncomeAuditEntry, 'id'>) => {
      setLocalIncomeAuditLog((prev) => ({
        ...prev,
        [incomeId]: [{ id: generateSafeId('aud'), ...entry }, ...(prev[incomeId] || [])],
      }));
    },
    [],
  );

  const saveIncome = useCallback(
    async (
      input: SaveIncomeInput,
      existing?: IncomeRecord,
      reason = 'Actualización manual del registro',
    ): Promise<{ id: string; duplicate: boolean }> => {
      if (existing) {
        if (isDemoMode) {
          const action =
            input.reconciled && !existing.reconciled
              ? 'reconciled'
              : input.status === 'Recibido' && existing.status !== 'Recibido'
                ? 'received'
                : 'updated';
          const updated: IncomeRecord = {
            ...existing,
            name: input.name.trim(),
            category: input.category,
            amountMinor: Math.round(input.amountMinor),
            currency: input.currency,
            date: input.date,
            billingPeriod: input.date.slice(0, 7),
            frequency: input.frequency,
            description: input.description.trim(),
            status: input.status,
            reconciled: Boolean(input.reconciled ?? existing.reconciled),
            updatedAt: new Date().toISOString(),
          };
          setIncomes((prev) => prev.map((inc) => (inc.id === existing.id ? updated : inc)));
          appendLocalIncomeAudit(existing.id, {
            ownerId: 'demo_user',
            entityId: existing.id,
            action,
            reason: reason.trim().slice(0, 240),
            previousStatus: existing.status,
            newStatus: input.status,
            previousAmountMinor: existing.amountMinor,
            newAmountMinor: Math.round(input.amountMinor),
            createdAt: new Date().toISOString(),
          });
          return { id: existing.id, duplicate: false };
        }
        if (!uid) throw new Error('Debes iniciar sesión.');
        await updateIncomeAudited(uid, existing, input, reason);
        return { id: existing.id, duplicate: false };
      }

      const docId = input.idempotencyKey.startsWith('inc_')
        ? input.idempotencyKey
        : `inc_${input.idempotencyKey}`;

      if (isDemoMode) {
        const already = incomes.some((i) => i.id === docId || i.idempotencyKey === docId);
        if (already) return { id: docId, duplicate: true };
        const created: IncomeRecord = {
          id: docId,
          ownerId: 'demo_user',
          name: input.name.trim(),
          category: input.category,
          amountMinor: Math.round(input.amountMinor),
          currency: input.currency,
          date: input.date,
          billingPeriod: input.date.slice(0, 7),
          frequency: input.frequency,
          description: input.description.trim(),
          status: input.status,
          reconciled: Boolean(input.reconciled),
          idempotencyKey: docId,
          amountUnit: 'minor',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setIncomes((prev) => [created, ...prev]);
        appendLocalIncomeAudit(docId, {
          ownerId: 'demo_user',
          entityId: docId,
          action: 'created',
          reason: `Ingreso registrado (${input.category} · ${input.status})`,
          newStatus: input.status,
          newAmountMinor: Math.round(input.amountMinor),
          createdAt: new Date().toISOString(),
        });
        return { id: docId, duplicate: false };
      }

      if (!uid) throw new Error('Debes iniciar sesión.');
      return createIncomeIdempotent(uid, input);
    },
    [appendLocalIncomeAudit, incomes, isDemoMode, uid],
  );

  const deleteIncome = useCallback(
    async (income: IncomeRecord) => {
      if (income.reconciled) {
        throw new Error('No se puede eliminar un ingreso que ya ha sido conciliado.');
      }
      if (isDemoMode) {
        setIncomes((prev) => prev.filter((i) => i.id !== income.id));
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await deleteIncomeIfUnreconciled(uid, income);
    },
    [isDemoMode, uid],
  );

  const saveReserve = useCallback(
    async (input: SaveReserveInput, isUpdate: boolean): Promise<string> => {
      if (isDemoMode) {
        const docId = input.id || generateSafeId('res');
        if (isUpdate) {
          setReserves((prev) =>
            prev.map((r) =>
              r.id === docId
                ? {
                    ...r,
                    name: input.name.trim(),
                    cardId: input.cardId,
                    targetAmountMinor: Math.round(input.targetAmountMinor),
                    targetDate: input.targetDate,
                    status: input.status,
                    notes: input.notes.trim(),
                    updatedAt: new Date().toISOString(),
                  }
                : r,
            ),
          );
        } else {
          const created: ReserveRecord = {
            id: docId,
            ownerId: 'demo_user',
            name: input.name.trim(),
            cardId: input.cardId,
            targetAmountMinor: Math.round(input.targetAmountMinor),
            accumulatedAmountMinor: 0,
            currency: input.currency,
            targetDate: input.targetDate,
            status: input.status,
            notes: input.notes.trim(),
            amountUnit: 'minor',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          setReserves((prev) => [created, ...prev]);
        }
        return docId;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      return createOrUpdateReserveDoc(uid, input, isUpdate);
    },
    [isDemoMode, uid],
  );

  const deleteReserve = useCallback(
    async (reserve: ReserveRecord) => {
      if (reserve.accumulatedAmountMinor > 0) {
        throw new Error('Retira o utiliza los fondos acumulados antes de eliminar esta reserva.');
      }
      if (isDemoMode) {
        setReserves((prev) => prev.filter((r) => r.id !== reserve.id));
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await deleteReserveIfEmpty(uid, reserve);
    },
    [isDemoMode, uid],
  );

  const recordReserveMovement = useCallback(
    async (
      reserve: ReserveRecord,
      type: 'contribution' | 'withdrawal',
      amountMinor: number,
      date: string,
      notes: string,
      idempotencyKey: string,
    ): Promise<{ duplicate: boolean }> => {
      const movId = idempotencyKey.startsWith('rmov_') ? idempotencyKey : `rmov_${idempotencyKey}`;
      if (isDemoMode) {
        const existingMovs = localReserveMovements[reserve.id] || [];
        if (existingMovs.some((m) => m.id === movId || m.idempotencyKey === movId)) {
          return { duplicate: true };
        }
        const delta = Math.round(amountMinor);
        if (type === 'withdrawal' && delta > reserve.accumulatedAmountMinor) {
          throw new Error('El retiro supera el monto acumulado en la reserva.');
        }
        const nextAcc =
          type === 'contribution'
            ? reserve.accumulatedAmountMinor + delta
            : reserve.accumulatedAmountMinor - delta;
        const nextStatus: ReserveStatus =
          reserve.status === 'Cerrada'
            ? 'Cerrada'
            : nextAcc >= reserve.targetAmountMinor && reserve.targetAmountMinor > 0
              ? 'Completada'
              : 'Activa';
        setReserves((prev) =>
          prev.map((r) =>
            r.id === reserve.id
              ? {
                  ...r,
                  accumulatedAmountMinor: nextAcc,
                  status: nextStatus,
                  updatedAt: new Date().toISOString(),
                }
              : r,
          ),
        );
        const mov: ReserveMovementRecord = {
          id: movId,
          ownerId: 'demo_user',
          reserveId: reserve.id,
          type,
          amountMinor: delta,
          currency: reserve.currency,
          date,
          cardId: reserve.cardId,
          idempotencyKey: movId,
          notes: notes.trim(),
          amountUnit: 'minor',
          createdAt: new Date().toISOString(),
        };
        setLocalReserveMovements((prev) => ({
          ...prev,
          [reserve.id]: [mov, ...(prev[reserve.id] || [])],
        }));
        return { duplicate: false };
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      return recordReserveCashflowAtomic(uid, reserve.id, type, amountMinor, date, notes, idempotencyKey);
    },
    [isDemoMode, localReserveMovements, uid],
  );

  const payCardFromReserve = useCallback(
    async (params: {
      reserve: ReserveRecord;
      cardId: string;
      cardCutoffDay: number;
      amountMinor: number;
      date: string;
      reference: string;
      notes: string;
      idempotencyKey: string;
    }): Promise<{ duplicate: boolean; paymentId: string }> => {
      const payId = params.idempotencyKey.startsWith('pay_')
        ? params.idempotencyKey
        : `pay_${params.idempotencyKey}`;
      const movId = `rmov_${payId}`;

      if (isDemoMode) {
        if (ledgerPayments.some((p) => p.id === payId || p.idempotencyKey === payId)) {
          return { duplicate: true, paymentId: payId };
        }
        const delta = Math.round(params.amountMinor);
        if (delta <= 0 || delta > params.reserve.accumulatedAmountMinor) {
          throw new Error('Fondos insuficientes en la reserva para realizar este pago.');
        }
        const nextAcc = params.reserve.accumulatedAmountMinor - delta;
        const nextStatus: ReserveStatus =
          nextAcc >= params.reserve.targetAmountMinor && params.reserve.targetAmountMinor > 0
            ? 'Completada'
            : 'Activa';
        const billingPeriod = computeBillingPeriod(params.date, params.cardCutoffDay);
        const nowIso = new Date().toISOString();

        setReserves((prev) =>
          prev.map((r) =>
            r.id === params.reserve.id
              ? { ...r, accumulatedAmountMinor: nextAcc, status: nextStatus, updatedAt: nowIso }
              : r,
          ),
        );
        const mov: ReserveMovementRecord = {
          id: movId,
          ownerId: 'demo_user',
          reserveId: params.reserve.id,
          type: 'utilization',
          amountMinor: delta,
          currency: params.reserve.currency,
          date: params.date,
          cardId: params.cardId,
          paymentId: payId,
          idempotencyKey: movId,
          notes:
            params.notes.trim() ||
            `Pago aplicado a tarjeta desde reserva "${params.reserve.name}"`,
          amountUnit: 'minor',
          createdAt: nowIso,
        };
        setLocalReserveMovements((prev) => ({
          ...prev,
          [params.reserve.id]: [mov, ...(prev[params.reserve.id] || [])],
        }));
        const payment: LedgerPayment = {
          id: payId,
          ownerId: 'demo_user',
          cardId: params.cardId,
          date: params.date,
          billingPeriod,
          amountMinor: delta,
          currency: params.reserve.currency,
          method: 'Reserva financiera',
          sourceAccount: `Reserva: ${params.reserve.name}`.slice(0, 80),
          reference: (params.reference.trim() || `RES-${payId.slice(-6).toUpperCase()}`).slice(0, 80),
          status: 'Contabilizado',
          idempotencyKey: payId,
          notes:
            params.notes.trim() ||
            `Utilización de reserva "${params.reserve.name}"`,
          amountUnit: 'minor',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setLedgerPayments((prev) => [payment, ...prev]);
        return { duplicate: false, paymentId: payId };
      }

      if (!uid) throw new Error('Debes iniciar sesión.');
      return utilizeReserveForCardPaymentAtomic(uid, {
        reserveId: params.reserve.id,
        cardId: params.cardId,
        cardCutoffDay: params.cardCutoffDay,
        amountMinor: params.amountMinor,
        date: params.date,
        reference: params.reference,
        notes: params.notes,
        idempotencyKey: params.idempotencyKey,
      });
    },
    [isDemoMode, ledgerPayments, uid],
  );

  const savePreferences = useCallback(
    async (prefs: Omit<UserPreferences, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => {
      if (isDemoMode) {
        setPreferences({ ...prefs, ownerId: 'demo_user' });
        setHasSavedPreferences(true);
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await savePreferencesDoc(uid, prefs, hasSavedPreferences);
    },
    [hasSavedPreferences, isDemoMode, uid],
  );

  const evaluateAndSyncAlerts = useCallback(async (): Promise<{ created: number; total: number }> => {
    const resolvedPrefs = resolveAlertPreferences(preferences);
    const effectiveUserId = isDemoMode ? 'demo_user' : uid;
    if (!effectiveUserId) throw new Error('Debes iniciar sesión.');

    const candidates = evaluateFinancialAlerts({
      userId: effectiveUserId,
      cards,
      transactions,
      payments: ledgerPayments,
      statements: statementRecords,
      budgets,
      reserves,
      loans,
      preferences,
      source: 'client_preview',
    });

    const existingIds = new Set(notifications.map((n) => n.id));
    if (isDemoMode) {
      const fresh = candidates.filter((c) => !existingIds.has(c.id));
      if (fresh.length > 0) {
        setNotifications((prev) => [...fresh, ...prev]);
      }
      return { created: fresh.length, total: candidates.length };
    }

    const pushEnv = detectPushEnvironment();
    const sdNow = getSantoDomingoNow();
    let pushStatus: Exclude<PushDeliveryStatus, 'sent' | 'failed'> = 'not_requested';
    let pushDetail =
      'Evaluación ejecutada desde el navegador. El envío push automático en segundo plano requiere Cloud Functions desplegadas.';

    if (!resolvedPrefs.pushNotificationsEnabled) {
      pushStatus = 'skipped_disabled';
      pushDetail = 'Notificaciones push desactivadas en tus preferencias.';
    } else if (
      !isWithinAllowedHours(
        sdNow.hour,
        sdNow.minute,
        resolvedPrefs.allowedHoursStart,
        resolvedPrefs.allowedHoursEnd,
      )
    ) {
      pushStatus = 'skipped_quiet_hours';
      pushDetail = `Fuera del horario permitido (${resolvedPrefs.allowedHoursStart}–${resolvedPrefs.allowedHoursEnd} AST).`;
    } else if (!pushEnv.hasVapidKey || pushEnv.permission !== 'granted') {
      pushStatus = 'skipped_no_permission';
      pushDetail = pushEnv.statusMessage;
    } else if (notificationDevices.filter((d) => d.active).length === 0) {
      pushStatus = 'skipped_no_tokens';
      pushDetail = 'No hay dispositivos vinculados para push.';
    }

    const created = await syncClientPreviewAlerts(
      effectiveUserId,
      candidates,
      existingIds,
      pushStatus,
      pushDetail,
    );
    return { created, total: candidates.length };
  }, [
    budgets,
    cards,
    isDemoMode,
    ledgerPayments,
    loans,
    notificationDevices,
    notifications,
    preferences,
    reserves,
    statementRecords,
    transactions,
    uid,
  ]);

  const markNotificationRead = useCallback(
    async (id: string, read: boolean) => {
      const readAt = read ? new Date().toISOString() : null;
      if (isDemoMode) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, read, readAt } : n)),
        );
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await markNotificationReadDoc(uid, id, read);
    },
    [isDemoMode, uid],
  );

  const markAllNotificationsRead = useCallback(async () => {
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    if (unreadIds.length === 0) return;
    if (isDemoMode) {
      const nowIso = new Date().toISOString();
      setNotifications((prev) =>
        prev.map((n) => (n.read ? n : { ...n, read: true, readAt: nowIso })),
      );
      return;
    }
    if (!uid) throw new Error('Debes iniciar sesión.');
    await markAllNotificationsReadDocs(uid, unreadIds);
  }, [isDemoMode, notifications, uid]);

  const deleteNotification = useCallback(
    async (id: string) => {
      if (isDemoMode) {
        setNotifications((prev) => prev.filter((n) => n.id !== id));
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await deleteNotificationDoc(uid, id);
    },
    [isDemoMode, uid],
  );

  const registerPushDevice = useCallback(
    async (label?: string): Promise<RegisterPushResult> => {
      if (isDemoMode) {
        return {
          ok: false,
          error:
            'El registro de dispositivos push (FCM) requiere iniciar sesión con tu cuenta real.',
        };
      }
      if (!uid) {
        return { ok: false, error: 'Debes iniciar sesión.' };
      }
      return registerCurrentDeviceForPush(uid, label);
    },
    [isDemoMode, uid],
  );

  const removePushDevice = useCallback(
    async (deviceId: string) => {
      if (isDemoMode) {
        setNotificationDevices((prev) => prev.filter((d) => d.id !== deviceId));
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await removeNotificationDevice(uid, deviceId);
    },
    [isDemoMode, uid],
  );

  const restoreBackup = useCallback(
    async (backup: CrediControlBackupPayloadV2): Promise<{ imported: number; skipped: number }> => {
      if (isDemoMode) {
        let imported = 0;
        let skipped = 0;

        const existingCardIds = new Set(cards.map((c) => c.id));
        const newCards: CreditCard[] = [];
        for (const c of backup.cards) {
          if (existingCardIds.has(c.id)) {
            skipped++;
          } else {
            newCards.push({ ...c, ownerId: 'demo_user' });
            imported++;
          }
        }
        if (newCards.length > 0) {
          setCards((prev) => [...newCards, ...prev]);
        }

        if (!hasSavedPreferences) {
          setPreferences({ ...backup.preferences, ownerId: 'demo_user' });
          setHasSavedPreferences(true);
          imported++;
        } else {
          skipped++;
        }

        const existingBudgetIds = new Set(budgets.map((b) => b.id));
        const newBudgets: MonthlyBudget[] = [];
        for (const b of backup.budgets) {
          if (existingBudgetIds.has(b.id)) {
            skipped++;
          } else {
            newBudgets.push({ ...b, ownerId: 'demo_user' });
            imported++;
          }
        }
        if (newBudgets.length > 0) {
          setBudgets((prev) => [...newBudgets, ...prev]);
        }

        const existingIncomeIds = new Set(incomes.map((i) => i.id));
        const newIncomes: IncomeRecord[] = [];
        for (const inc of backup.incomes) {
          if (existingIncomeIds.has(inc.id)) {
            skipped++;
          } else {
            newIncomes.push({ ...inc, ownerId: 'demo_user' });
            imported++;
          }
        }
        if (newIncomes.length > 0) {
          setIncomes((prev) => [...newIncomes, ...prev]);
        }

        const existingTxIds = new Set(canonicalTransactions.map((t) => t.id));
        const newTxs: LedgerTransaction[] = [];
        for (const tx of backup.transactions) {
          if (existingTxIds.has(tx.id)) {
            skipped++;
          } else {
            newTxs.push({ ...tx, ownerId: 'demo_user' });
            imported++;
          }
        }
        if (newTxs.length > 0) {
          setCanonicalTransactions((prev) => [...newTxs, ...prev]);
        }

        const existingPayIds = new Set(ledgerPayments.map((p) => p.id));
        const newPays: LedgerPayment[] = [];
        for (const p of backup.payments) {
          if (existingPayIds.has(p.id)) {
            skipped++;
          } else {
            newPays.push({ ...p, ownerId: 'demo_user' });
            imported++;
          }
        }
        if (newPays.length > 0) {
          setLedgerPayments((prev) => [...newPays, ...prev]);
        }

        const existingStmtIds = new Set(statementRecords.map((s) => s.id));
        const newStmts: StatementRecord[] = [];
        for (const s of backup.statementRecords) {
          if (existingStmtIds.has(s.id)) {
            skipped++;
          } else {
            newStmts.push({ ...s, ownerId: 'demo_user' });
            imported++;
          }
        }
        if (newStmts.length > 0) {
          setStatementRecords((prev) => [...newStmts, ...prev]);
        }

        const existingReserveIds = new Set(reserves.map((r) => r.id));
        const newReserves: ReserveRecord[] = [];
        for (const r of backup.reserves) {
          if (existingReserveIds.has(r.id)) {
            skipped++;
          } else {
            newReserves.push({ ...r, ownerId: 'demo_user' });
            imported++;
          }
        }
        if (newReserves.length > 0) {
          setReserves((prev) => [...newReserves, ...prev]);
        }

        return { imported, skipped };
      }

      if (!uid || !user) {
        throw new Error('Debes iniciar sesión para restaurar un respaldo.');
      }
      if (!user.emailVerified) {
        throw new Error(
          'Verifica tu correo electrónico antes de restaurar registros en la nube.',
        );
      }
      return restoreUserBackup(uid, backup);
    },
    [
      budgets,
      canonicalTransactions,
      cards,
      hasSavedPreferences,
      incomes,
      isDemoMode,
      ledgerPayments,
      reserves,
      statementRecords,
      uid,
      user,
    ],
  );

  const logUserActivity = useCallback(
    async (input: CreateUserActivityInput): Promise<void> => {
      const nowIso = input.timestampIso || new Date().toISOString();
      if (isDemoMode) {
        const entry: UserActivityRecord = {
          id: generateSafeId('act'),
          ownerId: 'demo_user',
          actorName: input.actorName.trim(),
          actionLabel: input.actionLabel.trim(),
          kind: input.kind,
          targetUserId: input.targetUserId,
          timestampIso: nowIso,
          createdAt: nowIso,
        };
        setUserActivities((prev) => [entry, ...prev]);
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await createUserActivityDoc(uid, { ...input, timestampIso: nowIso });
    },
    [isDemoMode, uid],
  );

  const saveGeneralExpense = useCallback(
    async (
      input: SaveGeneralExpenseInput,
      existing: GeneralExpenseRecord | null,
    ): Promise<{ id: string; duplicate: boolean }> => {
      const rawKey = input.idempotencyKey || input.id || generateSafeId('gexp');
      const docId = existing?.id || (rawKey.startsWith('gexp_') ? rawKey : `gexp_${rawKey}`);
      if (isDemoMode) {
        if (!existing && generalExpenses.some((g) => g.id === docId)) {
          return { id: docId, duplicate: true };
        }
        const nowIso = new Date().toISOString();
        const record: GeneralExpenseRecord = {
          id: docId,
          ownerId: 'demo_user',
          date: input.date,
          billingPeriod: input.date.slice(0, 7),
          description: input.description.trim(),
          merchant: input.merchant.trim(),
          category: input.category,
          amountMinor: Math.round(input.amountMinor),
          currency: input.currency,
          paymentMethod: input.paymentMethod,
          cardId:
            input.paymentMethod === 'Tarjeta de Crédito' && input.cardId
              ? input.cardId
              : undefined,
          recurrence: input.recurrence,
          status: input.status,
          notes: input.notes.trim(),
          attachmentName: input.attachmentName?.trim() || undefined,
          idempotencyKey: docId,
          amountUnit: 'minor',
          createdAt: existing?.createdAt ?? nowIso,
          updatedAt: nowIso,
        };
        setGeneralExpenses((prev) =>
          existing
            ? prev.map((item) => (item.id === docId ? record : item))
            : [record, ...prev],
        );
        return { id: docId, duplicate: false };
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      return saveGeneralExpenseDoc(uid, input, existing);
    },
    [generalExpenses, isDemoMode, uid],
  );

  const deleteGeneralExpense = useCallback(
    async (expenseId: string): Promise<void> => {
      if (isDemoMode) {
        setGeneralExpenses((prev) => prev.filter((g) => g.id !== expenseId));
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await deleteGeneralExpenseDoc(uid, expenseId);
    },
    [isDemoMode, uid],
  );

  const saveTeamUser = useCallback(
    async (
      input: SaveTeamUserInput,
      existing: TeamUserRecord | null,
      activityLabel?: string,
    ): Promise<string> => {
      const docId = existing?.id || input.id || generateSafeId('usr');
      const nowIso = new Date().toISOString();
      if (isDemoMode) {
        const record: TeamUserRecord = {
          id: docId,
          ownerId: 'demo_user',
          name: input.name.trim(),
          email: input.email.trim().toLowerCase(),
          role: input.role,
          status: input.status,
          avatarColor: input.avatarColor,
          avatarInitials: buildUserInitials(input.name),
          photoUrl: input.photoUrl?.trim() || undefined,
          permissions: { ...input.permissions },
          lastActiveAt: existing?.lastActiveAt || nowIso,
          notes: input.notes.trim(),
          isPrimaryOwner: Boolean(existing?.isPrimaryOwner ?? input.isPrimaryOwner),
          createdAt: existing?.createdAt ?? nowIso,
          updatedAt: nowIso,
        };
        setTeamUsers((prev) =>
          existing
            ? prev.map((u) => (u.id === docId ? record : u))
            : [...prev, record],
        );
        const label =
          activityLabel ||
          (existing ? 'actualizó su perfil' : `se unió con rol ${input.role}`);
        await logUserActivity({
          actorName: record.name,
          actionLabel: label,
          kind: existing ? 'profile' : 'status',
          targetUserId: docId,
          timestampIso: nowIso,
        });
        return docId;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      const savedId = await saveTeamUserDoc(uid, input, existing);
      const label =
        activityLabel ||
        (existing ? 'actualizó su perfil' : `fue registrado como ${input.role}`);
      await createUserActivityDoc(uid, {
        actorName: input.name.trim(),
        actionLabel: label,
        kind: existing ? 'profile' : 'status',
        targetUserId: savedId,
        timestampIso: nowIso,
      });
      return savedId;
    },
    [isDemoMode, logUserActivity, uid],
  );

  const deleteTeamUser = useCallback(
    async (member: TeamUserRecord): Promise<void> => {
      if (member.isPrimaryOwner) {
        throw new Error('No se puede eliminar al administrador principal de la cuenta.');
      }
      if (isDemoMode) {
        setTeamUsers((prev) => prev.filter((u) => u.id !== member.id));
        await logUserActivity({
          actorName: member.name,
          actionLabel: 'fue removido de la cuenta',
          kind: 'status',
          targetUserId: member.id,
        });
        return;
      }
      if (!uid) throw new Error('Debes iniciar sesión.');
      await deleteTeamUserDoc(uid, member);
      await createUserActivityDoc(uid, {
        actorName: member.name,
        actionLabel: 'fue removido de la cuenta',
        kind: 'status',
        targetUserId: member.id,
      });
    },
    [isDemoMode, logUserActivity, uid],
  );

  const saveLoan = useCallback(
    async (
      input: SaveLoanInput,
      existing: LoanRecord | null,
      options?: { syncDisbursementToIncome?: boolean },
    ): Promise<{ id: string; duplicate: boolean; storedLocally: boolean; record: LoanRecord }> => {
      if (!uid) throw new Error('Debes iniciar sesión.');
      const res = await saveLoanDoc(uid, input, existing);
      if (res.storedLocally) {
        setLoansMigrationPending(true);
      }
      if (!res.duplicate) {
        setLoans((prev) =>
          existing
            ? prev.map((item) => (item.id === res.record.id ? res.record : item))
            : [res.record, ...prev.filter((item) => item.id !== res.record.id)],
        );
      }
      if (!existing && !res.duplicate && options?.syncDisbursementToIncome) {
        const disbId = `inc_loandisb_${res.record.id}`;
        await saveIncome({
          name: `Desembolso: ${res.record.name}`,
          category: 'Otros',
          amountMinor: res.record.principalMinor,
          currency: res.record.currency,
          date: res.record.startDate,
          frequency: 'Único',
          description: `Desembolso de ${res.record.category} (${res.record.lender || res.record.name})`,
          status: 'Recibido',
          reconciled: false,
          idempotencyKey: disbId,
        });
        const nowIso = new Date().toISOString();
        setIncomes((prev) => {
          if (prev.some((i) => i.id === disbId)) return prev;
          return [
            {
              id: disbId,
              ownerId: uid,
              name: `Desembolso: ${res.record.name}`,
              category: 'Otros',
              amountMinor: res.record.principalMinor,
              currency: res.record.currency,
              date: res.record.startDate,
              billingPeriod: res.record.startDate.slice(0, 7),
              frequency: 'Único',
              description: `Desembolso de ${res.record.category} (${res.record.lender || res.record.name})`,
              status: 'Recibido',
              reconciled: false,
              idempotencyKey: disbId,
              amountUnit: 'minor',
              createdAt: nowIso,
              updatedAt: nowIso,
            },
            ...prev,
          ];
        });
      }
      return res;
    },
    [saveIncome, uid],
  );

  const deleteLoan = useCallback(
    async (loanId: string): Promise<void> => {
      if (!uid) throw new Error('Debes iniciar sesión.');
      const linkedExpenseIds = Array.from(
        new Set(
          loanPayments
            .filter((p) => p.loanId === loanId && p.linkedExpenseId)
            .map((p) => p.linkedExpenseId as string),
        ),
      );
      const res = await deleteLoanDoc(uid, loanId);
      if (res.storedLocally) {
        setLoansMigrationPending(true);
      }
      setLoans((prev) => prev.filter((item) => item.id !== loanId));
      setLoanPayments((prev) => prev.filter((p) => p.loanId !== loanId));
      if (linkedExpenseIds.length > 0) {
        const linkedSet = new Set(linkedExpenseIds);
        setGeneralExpenses((prev) => prev.filter((g) => !linkedSet.has(g.id)));
        for (const expenseId of linkedExpenseIds) {
          await deleteGeneralExpense(expenseId).catch(() => {});
        }
      }
    },
    [deleteGeneralExpense, loanPayments, uid],
  );

  const recordLoanPayment = useCallback(
    async (input: {
      loan: LoanRecord;
      date: string;
      amountMinor: number;
      paymentType: LoanPaymentType;
      paymentMethod: GeneralPaymentMethod;
      reference: string;
      notes: string;
      syncToExpenses: boolean;
      idempotencyKey: string;
    }): Promise<{ id: string; duplicate: boolean; payment: LoanPaymentRecord }> => {
      if (!uid) throw new Error('Debes iniciar sesión.');
      const payId = input.idempotencyKey.startsWith('lpay_')
        ? input.idempotencyKey
        : `lpay_${input.idempotencyKey}`;
      const linkedExpenseId = input.syncToExpenses ? `gexp_loan_${payId}` : undefined;

      const res = await recordLoanPaymentAtomic(uid, {
        loan: input.loan,
        date: input.date,
        amountMinor: input.amountMinor,
        paymentType: input.paymentType,
        paymentMethod: input.paymentMethod,
        reference: input.reference,
        notes: input.notes,
        linkedExpenseId,
        idempotencyKey: payId,
      });

      if (res.storedLocally) {
        setLoansMigrationPending(true);
      }

      if (!res.duplicate) {
        setLoanPayments((prev) => [
          res.payment,
          ...prev.filter((p) => p.id !== res.payment.id),
        ]);
        setLoans((prev) =>
          prev.map((l) => (l.id === res.updatedLoan.id ? res.updatedLoan : l)),
        );

        if (input.syncToExpenses && linkedExpenseId) {
          const expensePayload: SaveGeneralExpenseInput = {
            id: linkedExpenseId,
            idempotencyKey: linkedExpenseId,
            date: input.date,
            description: `${input.paymentType}: ${input.loan.name}`,
            merchant: input.loan.lender || input.loan.name,
            category: 'Otros',
            amountMinor: res.payment.amountMinor,
            currency: input.loan.currency,
            paymentMethod: input.paymentMethod,
            recurrence: 'Único',
            status: 'Pagado',
            notes:
              input.notes.trim() ||
              `Pago registrado desde Préstamos y Deudas (${input.loan.category})`,
          };
          await saveGeneralExpense(expensePayload, null);
          const nowIso = new Date().toISOString();
          setGeneralExpenses((prev) => {
            if (prev.some((g) => g.id === linkedExpenseId)) return prev;
            return [
              {
                id: linkedExpenseId,
                ownerId: uid,
                date: expensePayload.date,
                billingPeriod: expensePayload.date.slice(0, 7),
                description: expensePayload.description,
                merchant: expensePayload.merchant,
                category: expensePayload.category,
                amountMinor: expensePayload.amountMinor,
                currency: expensePayload.currency,
                paymentMethod: expensePayload.paymentMethod,
                recurrence: expensePayload.recurrence,
                status: expensePayload.status,
                notes: expensePayload.notes,
                idempotencyKey: linkedExpenseId,
                amountUnit: 'minor',
                createdAt: nowIso,
                updatedAt: nowIso,
              },
              ...prev,
            ];
          });
        }
      }

      return { id: res.id, duplicate: res.duplicate, payment: res.payment };
    },
    [saveGeneralExpense, uid],
  );

  const deleteLoanPayment = useCallback(
    async (payment: LoanPaymentRecord): Promise<void> => {
      if (!uid) throw new Error('Debes iniciar sesión.');
      const targetLoan = loans.find((l) => l.id === payment.loanId);
      const res = await deleteLoanPaymentAtomic(uid, payment, targetLoan);
      if (res.storedLocally) {
        setLoansMigrationPending(true);
      }
      setLoanPayments((prev) => prev.filter((p) => p.id !== payment.id));
      if (res.restoredLoan) {
        const restored = res.restoredLoan;
        setLoans((prev) => prev.map((l) => (l.id === restored.id ? restored : l)));
      }
      if (payment.linkedExpenseId) {
        const linkedId = payment.linkedExpenseId;
        setGeneralExpenses((prev) => prev.filter((g) => g.id !== linkedId));
        await deleteGeneralExpense(linkedId).catch(() => {});
      }
    },
    [deleteGeneralExpense, loans, uid],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      authReady,
      isDemoMode,
      dataLoading,
      cards,
      expenses,
      transactions,
      payments,
      ledgerPayments,
      localAuditLog,
      statements,
      statementRecords,
      localStatementAuditLog,
      budgets,
      incomes,
      reserves,
      localIncomeAuditLog,
      localReserveMovements,
      preferences,
      hasSavedPreferences,
      signInWithGoogle,
      logout,
      saveCard,
      deleteCard,
      saveExpense,
      deleteExpense,
      savePayment,
      deletePayment,
      saveTransaction,
      confirmTransaction,
      reverseTransaction,
      correctTransaction,
      setInstallmentsPaid,
      attachTransactionReceipt,
      removeTransactionReceipt,
      saveLedgerPayment,
      confirmPayment,
      reversePayment,
      attachPaymentReceipt,
      removePaymentReceipt,
      saveStatement,
      deleteStatement,
      saveStatementRecord,
      updateStatementReconciliation,
      saveStatementUnidentifiedItems,
      attachStatementFile,
      removeStatementFile,
      deleteStatementRecord,
      saveBudget,
      deleteBudget,
      saveIncome,
      deleteIncome,
      saveReserve,
      deleteReserve,
      recordReserveMovement,
      payCardFromReserve,
      notifications,
      notificationDevices,
      unreadNotificationsCount,
      evaluateAndSyncAlerts,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      registerPushDevice,
      removePushDevice,
      savePreferences,
      restoreBackup,
      generalExpenses,
      teamUsers,
      userActivities,
      saveGeneralExpense,
      deleteGeneralExpense,
      saveTeamUser,
      deleteTeamUser,
      logUserActivity,
      loans,
      loanPayments,
      loansMigrationPending,
      saveLoan,
      deleteLoan,
      recordLoanPayment,
      deleteLoanPayment,
    }),
    [
      user,
      authReady,
      isDemoMode,
      dataLoading,
      cards,
      expenses,
      transactions,
      payments,
      ledgerPayments,
      localAuditLog,
      statements,
      statementRecords,
      localStatementAuditLog,
      budgets,
      incomes,
      reserves,
      localIncomeAuditLog,
      localReserveMovements,
      preferences,
      hasSavedPreferences,
      signInWithGoogle,
      logout,
      saveCard,
      deleteCard,
      saveExpense,
      deleteExpense,
      savePayment,
      deletePayment,
      saveTransaction,
      confirmTransaction,
      reverseTransaction,
      correctTransaction,
      setInstallmentsPaid,
      attachTransactionReceipt,
      removeTransactionReceipt,
      saveLedgerPayment,
      confirmPayment,
      reversePayment,
      attachPaymentReceipt,
      removePaymentReceipt,
      saveStatement,
      deleteStatement,
      saveStatementRecord,
      updateStatementReconciliation,
      saveStatementUnidentifiedItems,
      attachStatementFile,
      removeStatementFile,
      deleteStatementRecord,
      saveBudget,
      deleteBudget,
      saveIncome,
      deleteIncome,
      saveReserve,
      deleteReserve,
      recordReserveMovement,
      payCardFromReserve,
      notifications,
      notificationDevices,
      unreadNotificationsCount,
      evaluateAndSyncAlerts,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      registerPushDevice,
      removePushDevice,
      savePreferences,
      restoreBackup,
      generalExpenses,
      teamUsers,
      userActivities,
      saveGeneralExpense,
      deleteGeneralExpense,
      saveTeamUser,
      deleteTeamUser,
      logUserActivity,
      loans,
      loanPayments,
      loansMigrationPending,
      saveLoan,
      deleteLoan,
      recordLoanPayment,
      deleteLoanPayment,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe utilizarse dentro de AppProvider');
  return ctx;
}
