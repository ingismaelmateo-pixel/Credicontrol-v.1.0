import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCardCascadeDeleteToState,
  chunkOperations,
  summarizeCardConnectedHistory,
  type CardCascadeStateSnapshot,
} from './cardCascade';

function createFixtureState(): CardCascadeStateSnapshot {
  return {
    cards: [
      {
        id: 'card_1',
        ownerId: 'u1',
        name: 'Popular Oro',
        bank: 'Banco Popular',
        brand: 'Visa',
        lastFour: '4821',
        lastFourDigits: '4821',
        creditLimit: 120000,
        openingBalance: 18500,
        creditLimitMinor: 12000000,
        openingBalanceMinor: 1850000,
        amountUnit: 'minor',
        cutoffDay: 15,
        dueDay: 5,
        paymentDueDay: 5,
        currency: 'DOP',
        annualInterestRate: 60,
        color: '#0F172A',
        status: 'Activa',
      },
      {
        id: 'card_2',
        ownerId: 'u1',
        name: 'BHD Platinum',
        bank: 'Banco BHD',
        brand: 'Mastercard',
        lastFour: '7319',
        lastFourDigits: '7319',
        creditLimit: 85000,
        openingBalance: 0,
        creditLimitMinor: 8500000,
        openingBalanceMinor: 0,
        amountUnit: 'minor',
        cutoffDay: 22,
        dueDay: 12,
        paymentDueDay: 12,
        currency: 'DOP',
        annualInterestRate: 58,
        color: '#065F46',
        status: 'Activa',
      },
    ],
    canonicalTransactions: [
      {
        id: 'tx_1',
        ownerId: 'u1',
        cardId: 'card_1',
        date: '2026-12-03',
        billingPeriod: '2026-12',
        merchant: 'Nacional',
        description: 'Despensa',
        category: 'Alimentación',
        amountMinor: 1245000,
        currency: 'DOP',
        type: 'Compra',
        direction: 'charge',
        status: 'Contabilizado',
        installmentCount: 1,
        installmentsPaid: 0,
        idempotencyKey: 'tx_1',
        notes: '',
        amountUnit: 'minor',
      },
      {
        id: 'tx_2',
        ownerId: 'u1',
        cardId: 'card_2',
        date: '2026-12-05',
        billingPeriod: '2026-12',
        merchant: 'Shell',
        description: 'Combustible',
        category: 'Combustible',
        amountMinor: 350000,
        currency: 'DOP',
        type: 'Compra',
        direction: 'charge',
        status: 'Contabilizado',
        installmentCount: 1,
        installmentsPaid: 0,
        idempotencyKey: 'tx_2',
        notes: '',
        amountUnit: 'minor',
      },
    ],
    legacyExpenses: [
      {
        id: 'leg_1',
        ownerId: 'u1',
        cardId: 'card_1',
        date: '2026-11-01',
        billingPeriod: '2026-11',
        merchant: 'Claro',
        description: 'Internet',
        category: 'Servicios',
        amount: 2000,
        currency: 'DOP',
        type: 'Compra',
        installments: 1,
        notes: '',
      },
    ],
    ledgerPayments: [
      {
        id: 'pay_1',
        ownerId: 'u1',
        cardId: 'card_1',
        date: '2026-12-04',
        billingPeriod: '2026-12',
        amountMinor: 1000000,
        currency: 'DOP',
        method: 'Transferencia',
        sourceAccount: 'Cuenta Corriente',
        reference: 'REF-1',
        status: 'Contabilizado',
        idempotencyKey: 'pay_1',
        notes: '',
        amountUnit: 'minor',
      },
      {
        id: 'pay_2',
        ownerId: 'u1',
        cardId: 'card_2',
        date: '2026-12-06',
        billingPeriod: '2026-12',
        amountMinor: 250000,
        currency: 'DOP',
        method: 'Transferencia',
        sourceAccount: 'Cuenta Corriente',
        reference: 'REF-2',
        status: 'Contabilizado',
        idempotencyKey: 'pay_2',
        notes: '',
        amountUnit: 'minor',
      },
    ],
    statementRecords: [
      {
        id: 'stmt_1',
        ownerId: 'u1',
        cardId: 'card_1',
        period: '2026-11',
        currency: 'DOP',
        cycleStartDate: '2026-10-16',
        cutoffDate: '2026-11-15',
        dueDate: '2026-12-05',
        datesConfirmedFromBank: true,
        previousBalanceMinor: 0,
        bankPurchasesMinor: 1245000,
        bankPaymentsMinor: 1000000,
        bankCreditsMinor: 0,
        bankInterestMinor: 0,
        bankFeesMinor: 0,
        bankBalanceAtCutoffMinor: 245000,
        minimumPaymentMinor: 50000,
        fullPaymentToAvoidInterestMinor: 245000,
        reconciliationStatus: 'reconciled',
        unidentifiedItems: [],
        attachment: null,
        reconciledSnapshot: null,
        reconciledAt: '2026-11-16T10:00:00.000Z',
        notes: '',
        amountUnit: 'minor',
      },
    ],
    reserves: [
      {
        id: 'res_1',
        ownerId: 'u1',
        name: 'Pago Popular Oro',
        cardId: 'card_1',
        targetAmountMinor: 1500000,
        accumulatedAmountMinor: 750000,
        currency: 'DOP',
        targetDate: '2027-01-05',
        status: 'Activa',
        notes: '',
        amountUnit: 'minor',
      },
      {
        id: 'res_2',
        ownerId: 'u1',
        name: 'Pago BHD',
        cardId: 'card_2',
        targetAmountMinor: 800000,
        accumulatedAmountMinor: 200000,
        currency: 'DOP',
        targetDate: '2027-01-12',
        status: 'Activa',
        notes: '',
        amountUnit: 'minor',
      },
    ],
    localAuditLog: {
      tx_1: [
        {
          id: 'aud_1',
          ownerId: 'u1',
          entityId: 'tx_1',
          action: 'created',
          reason: 'Registro',
        },
      ],
      tx_2: [
        {
          id: 'aud_2',
          ownerId: 'u1',
          entityId: 'tx_2',
          action: 'created',
          reason: 'Registro',
        },
      ],
    },
    localStatementAuditLog: {
      stmt_1: [
        {
          id: 'saud_1',
          ownerId: 'u1',
          statementId: 'stmt_1',
          action: 'reconciled',
          reason: 'Conciliado',
        },
      ],
    },
    localReserveMovements: {
      res_1: [
        {
          id: 'rmov_1',
          ownerId: 'u1',
          reserveId: 'res_1',
          type: 'contribution',
          amountMinor: 750000,
          currency: 'DOP',
          date: '2026-12-01',
          cardId: 'card_1',
          idempotencyKey: 'rmov_1',
          notes: '',
          amountUnit: 'minor',
        },
      ],
      res_2: [
        {
          id: 'rmov_2',
          ownerId: 'u1',
          reserveId: 'res_2',
          type: 'contribution',
          amountMinor: 200000,
          currency: 'DOP',
          date: '2026-12-01',
          cardId: 'card_2',
          idempotencyKey: 'rmov_2',
          notes: '',
          amountUnit: 'minor',
        },
      ],
    },
    notifications: [
      {
        id: 'notif_card_1',
        ownerId: 'u1',
        dedupeKey: 'k1',
        type: 'due_soon',
        severity: 'warning',
        title: 'Próximo pago Popular Oro',
        message: 'Vence pronto',
        entityType: 'card',
        entityId: 'card_1',
        period: '2026-12',
        referenceDate: '2026-12-05',
        actionRoute: '/pagos',
        read: false,
        source: 'client_preview',
        pushStatus: 'not_requested',
      },
      {
        id: 'notif_res_1',
        ownerId: 'u1',
        dedupeKey: 'k3',
        type: 'reserve_incomplete',
        severity: 'warning',
        title: 'Reserva incompleta',
        message: 'Falta aporte',
        entityType: 'reserve',
        entityId: 'res_1',
        period: '2026-12',
        referenceDate: '2026-12-05',
        actionRoute: '/reservas',
        read: false,
        source: 'client_preview',
        pushStatus: 'not_requested',
      },
      {
        id: 'notif_budget_1',
        ownerId: 'u1',
        dedupeKey: 'k2',
        type: 'budget_80',
        severity: 'info',
        title: 'Presupuesto',
        message: '80% alcanzado',
        entityType: 'budget',
        entityId: 'bud_1',
        period: '2026-12',
        referenceDate: '2026-12-05',
        actionRoute: '/presupuestos',
        read: false,
        source: 'client_preview',
        pushStatus: 'not_requested',
      },
    ],
    generalExpenses: [
      {
        id: 'gexp_1',
        ownerId: 'u1',
        date: '2026-12-10',
        billingPeriod: '2026-12',
        description: 'Supermercado',
        merchant: 'Bravo',
        category: 'Alimentación',
        amountMinor: 245000,
        currency: 'DOP',
        paymentMethod: 'Tarjeta de Crédito',
        cardId: 'card_1',
        recurrence: 'Único',
        status: 'Pagado',
        notes: '',
        idempotencyKey: 'gexp_1',
        amountUnit: 'minor',
      },
      {
        id: 'gexp_2',
        ownerId: 'u1',
        date: '2026-12-11',
        billingPeriod: '2026-12',
        description: 'Metro',
        merchant: 'OPRET',
        category: 'Transporte',
        amountMinor: 15000,
        currency: 'DOP',
        paymentMethod: 'Efectivo',
        recurrence: 'Único',
        status: 'Pagado',
        notes: '',
        idempotencyKey: 'gexp_2',
        amountUnit: 'minor',
      },
    ],
    localAdjustments: {
      card_1: [
        {
          id: 'adj_1',
          ownerId: 'u1',
          cardId: 'card_1',
          previousBalanceMinor: 1500000,
          newBalanceMinor: 1850000,
          deltaMinor: 350000,
          currency: 'DOP',
          reason: 'Ajuste inicial',
        },
      ],
      card_2: [],
    },
  };
}

test('summarizeCardConnectedHistory counts every linked record accurately', () => {
  const state = createFixtureState();
  const summary = summarizeCardConnectedHistory('card_1', {
    transactions: state.canonicalTransactions,
    ledgerPayments: state.ledgerPayments,
    statements: state.statementRecords,
    reserves: state.reserves,
    notifications: state.notifications,
    generalExpenses: state.generalExpenses,
    adjustmentsCount: state.localAdjustments.card_1.length,
  });

  assert.equal(summary.transactionsCount, 1);
  assert.equal(summary.paymentsCount, 1);
  assert.equal(summary.statementsCount, 1);
  assert.equal(summary.reservesCount, 1);
  assert.equal(summary.reservesAccumulatedMinor, 750000);
  assert.equal(summary.notificationsCount, 2);
  assert.equal(summary.linkedGeneralExpensesCount, 1);
  assert.equal(summary.adjustmentsCount, 1);
  assert.equal(summary.totalConnectedRecords, 7);

  const emptySummary = summarizeCardConnectedHistory('card_unknown', {
    transactions: state.canonicalTransactions,
    ledgerPayments: state.ledgerPayments,
    statements: state.statementRecords,
    reserves: state.reserves,
    notifications: state.notifications,
    generalExpenses: state.generalExpenses,
  });
  assert.equal(emptySummary.totalConnectedRecords, 0);
  assert.equal(emptySummary.linkedGeneralExpensesCount, 0);
});

test('applyCardCascadeDeleteToState deletes card and all connected history without affecting other cards', () => {
  const initial = createFixtureState();
  const next = applyCardCascadeDeleteToState('card_1', initial);

  assert.deepEqual(
    next.cards.map((c) => c.id),
    ['card_2'],
  );
  assert.deepEqual(
    next.canonicalTransactions.map((t) => t.id),
    ['tx_2'],
  );
  assert.equal(next.legacyExpenses.length, 0);
  assert.deepEqual(
    next.ledgerPayments.map((p) => p.id),
    ['pay_2'],
  );
  assert.equal(next.statementRecords.length, 0);
  assert.deepEqual(
    next.reserves.map((r) => r.id),
    ['res_2'],
  );
  assert.equal('tx_1' in next.localAuditLog, false);
  assert.equal('tx_2' in next.localAuditLog, true);
  assert.equal('stmt_1' in next.localStatementAuditLog, false);
  assert.equal('res_1' in next.localReserveMovements, false);
  assert.equal('res_2' in next.localReserveMovements, true);
  assert.deepEqual(
    next.notifications.map((n) => n.id),
    ['notif_budget_1'],
  );
  assert.equal(next.generalExpenses.length, 2);
  assert.equal(next.generalExpenses[0].cardId, undefined);
  assert.equal('card_1' in next.localAdjustments, false);
  assert.equal('card_2' in next.localAdjustments, true);
});

test('chunkOperations splits write operations safely for Firestore batch limits', () => {
  assert.deepEqual(chunkOperations([]), []);
  assert.equal(chunkOperations([1, 2, 3], 450).length, 1);

  const many = Array.from({ length: 901 }, (_, idx) => idx);
  const chunks = chunkOperations(many, 450);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].length, 450);
  assert.equal(chunks[1].length, 450);
  assert.equal(chunks[2].length, 1);
});
