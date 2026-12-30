import type { CreditCard, Currency } from '../types/finance';
import type { IncomeRecord } from '../types/planning';
import type { LoanPaymentRecord, LoanRecord } from '../types/loan';
import type { LedgerPayment, LedgerTransaction } from '../types/transaction';
import type { GeneralExpenseRecord, TeamUserRecord } from '../types/workspace';
import { fromMinorUnits } from './calculations';
import { shiftPeriod } from './finance';
import type {
  BalanceEvolutionPoint,
  MonthlyConsumptionPoint,
  MonthlyPaymentPoint,
} from './analytics';

export interface MonthlyFlowBarPoint {
  period: string;
  label: string;
  consumos: number;
  pagos: number;
  consumosMinor: number;
  pagosMinor: number;
}

export interface PeriodDeltas {
  debtPercentDelta: number | null;
  availablePercentDelta: number | null;
  incomePercentDelta: number | null;
}

export interface RecentActivityItem {
  id: string;
  kind: 'expense' | 'payment' | 'income' | 'loan_payment';
  title: string;
  subtitle: string;
  date: string;
  category?: string;
  amountMinor: number;
  currency: Currency;
  route: string;
}

export interface QuickSearchResult {
  id: string;
  type:
    | 'module'
    | 'card'
    | 'transaction'
    | 'payment'
    | 'income'
    | 'generalExpense'
    | 'teamUser'
    | 'loan';
  title: string;
  subtitle: string;
  route: string;
  amountLabel?: string;
}

const SYSTEM_MODULES: Array<{ id: string; title: string; subtitle: string; route: string; keywords: string }> = [
  { id: 'mod_dash', title: 'Dashboard', subtitle: 'Vista general financiera', route: '/', keywords: 'inicio resumen principal dashboard' },
  { id: 'mod_cards', title: 'Mis Tarjetas', subtitle: 'Límites, balances y disponibilidad', route: '/tarjetas', keywords: 'tarjetas credito limite visa mastercard' },
  { id: 'mod_exp', title: 'Consumos', subtitle: 'Compras, cuotas y devoluciones', route: '/consumos', keywords: 'consumos gastos compras establecimientos cuotas' },
  { id: 'mod_pay', title: 'Pagos', subtitle: 'Registro y abonos a tarjetas', route: '/pagos', keywords: 'pagos abonos transferencias' },
  { id: 'mod_loans', title: 'Préstamos y Deudas', subtitle: 'Préstamos, deudas, cuotas y amortización', route: '/prestamos', keywords: 'prestamos deudas cuotas amortizacion financiamientos abonos' },
  { id: 'mod_cal', title: 'Calendario', subtitle: 'Fechas de corte y vencimiento', route: '/calendario', keywords: 'calendario corte vencimiento fechas limite' },
  { id: 'mod_stmt', title: 'Estados de Cuenta', subtitle: 'Conciliación bancaria por ciclo', route: '/estados-de-cuenta', keywords: 'estados cuenta conciliacion banco corte' },
  { id: 'mod_inc', title: 'Ingresos', subtitle: 'Salarios, honorarios y entradas', route: '/ingresos', keywords: 'ingresos salario entradas dinero' },
  { id: 'mod_res', title: 'Reserva de Pagos', subtitle: 'Fondos apartados para tarjetas', route: '/reservas', keywords: 'reservas fondos ahorro pagos metas' },
  { id: 'mod_bud', title: 'Presupuestos', subtitle: 'Topes mensuales por categoría', route: '/presupuestos', keywords: 'presupuestos limites categorias alertas' },
  { id: 'mod_rep', title: 'Reportes', subtitle: 'Filtros, PDF y Excel', route: '/reportes', keywords: 'reportes exportar pdf excel imprimir' },
  { id: 'mod_not', title: 'Notificaciones', subtitle: 'Alertas y recordatorios', route: '/notificaciones', keywords: 'notificaciones alertas avisos push' },
  { id: 'mod_cfg', title: 'Configuración', subtitle: 'Perfil, seguridad y respaldos JSON', route: '/configuracion', keywords: 'configuracion perfil respaldo seguridad pwa' },
  { id: 'mod_gas', title: 'Gastos', subtitle: 'Controla y analiza tus gastos', route: '/gastos', keywords: 'gastos efectivo debito servicios alimentacion transporte' },
  { id: 'mod_usr', title: 'Usuarios', subtitle: 'Administra los usuarios de tu cuenta', route: '/usuarios', keywords: 'usuarios roles permisos accesos administrador invitado' },
];

export function buildMonthlyConsumptionsVsPaymentsSeries(
  consumptions: MonthlyConsumptionPoint[],
  payments: MonthlyPaymentPoint[],
): MonthlyFlowBarPoint[] {
  const paymentMap = new Map(payments.map((p) => [p.period, p]));
  return consumptions.map((c) => {
    const p = paymentMap.get(c.period);
    return {
      period: c.period,
      label: c.label,
      consumos: c.consumos,
      pagos: p?.pagos ?? 0,
      consumosMinor: c.consumosMinor,
      pagosMinor: p?.pagosMinor ?? 0,
    };
  });
}

function calcPercentDelta(currentMinor: number, previousMinor: number): number | null {
  if (previousMinor <= 0) return null;
  const raw = ((currentMinor - previousMinor) / previousMinor) * 100;
  return Math.round(raw * 10) / 10;
}

export function computeDashboardDeltasMinor(params: {
  selectedPeriod: string;
  totalDebtMinor: number;
  totalLimitMinor: number;
  monthlyReceivedIncomesMinor: number;
  balanceEvolutionSeries: BalanceEvolutionPoint[];
  incomes: IncomeRecord[];
  currency: Currency;
}): PeriodDeltas {
  const {
    selectedPeriod,
    totalDebtMinor,
    totalLimitMinor,
    monthlyReceivedIncomesMinor,
    balanceEvolutionSeries,
    incomes,
    currency,
  } = params;

  const prevPeriod = shiftPeriod(selectedPeriod, -1);
  const prevBalancePoint = balanceEvolutionSeries.find((pt) => pt.period === prevPeriod);

  let debtPercentDelta: number | null = null;
  let availablePercentDelta: number | null = null;

  if (prevBalancePoint) {
    debtPercentDelta = calcPercentDelta(totalDebtMinor, prevBalancePoint.deudaCierreMinor);
    const prevAvailableMinor = Math.max(0, totalLimitMinor - prevBalancePoint.deudaCierreMinor);
    const currAvailableMinor = Math.max(0, totalLimitMinor - totalDebtMinor);
    availablePercentDelta = calcPercentDelta(currAvailableMinor, prevAvailableMinor);
  }

  const prevIncomeMinor = incomes
    .filter(
      (inc) =>
        inc.currency === currency &&
        inc.status === 'Recibido' &&
        inc.date.slice(0, 7) === prevPeriod,
    )
    .reduce((sum, inc) => sum + inc.amountMinor, 0);

  const incomePercentDelta = calcPercentDelta(monthlyReceivedIncomesMinor, prevIncomeMinor);

  return {
    debtPercentDelta,
    availablePercentDelta,
    incomePercentDelta,
  };
}

export function buildRecentActivityFeed(params: {
  transactions: LedgerTransaction[];
  payments: LedgerPayment[];
  incomes: IncomeRecord[];
  cards: CreditCard[];
  loans?: LoanRecord[];
  loanPayments?: LoanPaymentRecord[];
  currency: Currency;
  limit?: number;
}): RecentActivityItem[] {
  const {
    transactions,
    payments,
    incomes,
    cards,
    loans = [],
    loanPayments = [],
    currency,
    limit = 5,
  } = params;
  const cardMap = new Map(cards.map((c) => [c.id, c]));
  const loanMap = new Map(loans.map((l) => [l.id, l]));

  const items: Array<RecentActivityItem & { sortKey: string }> = [];

  for (const tx of transactions) {
    if (tx.currency !== currency || tx.status === 'Revertido') continue;
    const card = cardMap.get(tx.cardId);
    const title = tx.merchant?.trim() || tx.description?.trim() || `${tx.type} en ${card?.name || 'tarjeta'}`;
    items.push({
      id: `tx_${tx.id}`,
      kind: 'expense',
      title,
      subtitle: card ? `${card.name} · •••• ${card.lastFour}` : tx.category,
      date: tx.date,
      category: tx.category,
      amountMinor: tx.amountMinor,
      currency: tx.currency,
      route: '/consumos',
      sortKey: `${tx.date}_${String(tx.createdAt || '')}`,
    });
  }

  for (const pay of payments) {
    if (pay.currency !== currency || pay.status === 'Revertido') continue;
    const card = cardMap.get(pay.cardId);
    items.push({
      id: `pay_${pay.id}`,
      kind: 'payment',
      title: `Pago a ${card?.name || 'tarjeta'}`,
      subtitle: pay.method || 'Pago registrado',
      date: pay.date,
      amountMinor: pay.amountMinor,
      currency: pay.currency,
      route: '/pagos',
      sortKey: `${pay.date}_${String(pay.createdAt || '')}`,
    });
  }

  for (const lp of loanPayments) {
    if (lp.currency !== currency) continue;
    const loan = loanMap.get(lp.loanId);
    items.push({
      id: `lpay_${lp.id}`,
      kind: 'loan_payment',
      title: `${lp.paymentType}: ${loan?.name || 'Préstamo'}`,
      subtitle: `${lp.paymentMethod}${loan?.lender ? ` · ${loan.lender}` : ''}`,
      date: lp.date,
      amountMinor: lp.amountMinor,
      currency: lp.currency,
      route: '/prestamos',
      sortKey: `${lp.date}_${String(lp.createdAt || '')}`,
    });
  }

  for (const inc of incomes) {
    if (inc.currency !== currency) continue;
    items.push({
      id: `inc_${inc.id}`,
      kind: 'income',
      title: `Ingreso: ${inc.name}`,
      subtitle: inc.category,
      date: inc.date,
      category: inc.category,
      amountMinor: inc.amountMinor,
      currency: inc.currency,
      route: '/ingresos',
      sortKey: `${inc.date}_${String(inc.createdAt || '')}`,
    });
  }

  return items
    .sort((a, b) => b.sortKey.localeCompare(a.sortKey))
    .slice(0, limit)
    .map(({ sortKey: _sortKey, ...rest }) => rest);
}

export function formatActivityRelativeDate(isoDate: string, referenceIso: string): string {
  if (!isoDate) return '';
  if (isoDate === referenceIso) return 'Hoy';
  const refDate = new Date(`${referenceIso}T12:00:00Z`);
  const targetDate = new Date(`${isoDate}T12:00:00Z`);
  if (!Number.isNaN(refDate.getTime()) && !Number.isNaN(targetDate.getTime())) {
    const diffDays = Math.round((refDate.getTime() - targetDate.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays === 1) return 'Ayer';
  }
  const [y, m, d] = isoDate.split('-');
  const months = ['Ene.', 'Feb.', 'Mar.', 'Abr.', 'May.', 'Jun.', 'Jul.', 'Ago.', 'Sep.', 'Oct.', 'Nov.', 'Dic.'];
  const monthLabel = months[Number(m) - 1] || m;
  return `${d} ${monthLabel} ${y}`;
}

export function filterGlobalSystemSearch(params: {
  query: string;
  cards: CreditCard[];
  transactions: LedgerTransaction[];
  payments: LedgerPayment[];
  incomes: IncomeRecord[];
  generalExpenses?: GeneralExpenseRecord[];
  teamUsers?: TeamUserRecord[];
  loans?: LoanRecord[];
}): QuickSearchResult[] {
  const q = params.query.trim().toLowerCase();
  if (!q) return [];
  const results: QuickSearchResult[] = [];

  for (const mod of SYSTEM_MODULES) {
    if (
      mod.title.toLowerCase().includes(q) ||
      mod.subtitle.toLowerCase().includes(q) ||
      mod.keywords.includes(q)
    ) {
      results.push({
        id: mod.id,
        type: 'module',
        title: mod.title,
        subtitle: mod.subtitle,
        route: mod.route,
      });
    }
  }

  for (const card of params.cards) {
    if (
      card.name.toLowerCase().includes(q) ||
      card.bank.toLowerCase().includes(q) ||
      card.lastFour.includes(q) ||
      card.brand.toLowerCase().includes(q)
    ) {
      results.push({
        id: `search_card_${card.id}`,
        type: 'card',
        title: `${card.name} (•••• ${card.lastFour})`,
        subtitle: `${card.bank} · ${card.brand} · ${card.currency}`,
        route: '/tarjetas',
      });
    }
  }

  for (const tx of params.transactions) {
    if (tx.status === 'Revertido') continue;
    const label = `${tx.merchant} ${tx.description} ${tx.category}`.toLowerCase();
    if (label.includes(q)) {
      results.push({
        id: `search_tx_${tx.id}`,
        type: 'transaction',
        title: tx.merchant || tx.description,
        subtitle: `${tx.category} · ${tx.date}`,
        route: '/consumos',
        amountLabel: `${tx.currency} ${fromMinorUnits(tx.amountMinor).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      });
    }
    if (results.length >= 10) break;
  }

  for (const pay of params.payments) {
    if (pay.status === 'Revertido') continue;
    if (`${pay.method} ${pay.reference} ${pay.sourceAccount} pago`.toLowerCase().includes(q)) {
      results.push({
        id: `search_pay_${pay.id}`,
        type: 'payment',
        title: `Pago (${pay.method})`,
        subtitle: `${pay.date} · ${pay.reference || pay.sourceAccount}`,
        route: '/pagos',
        amountLabel: `${pay.currency} ${fromMinorUnits(pay.amountMinor).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      });
    }
    if (results.length >= 12) break;
  }

  for (const inc of params.incomes) {
    if (`${inc.name} ${inc.category} ingreso`.toLowerCase().includes(q)) {
      results.push({
        id: `search_inc_${inc.id}`,
        type: 'income',
        title: inc.name,
        subtitle: `${inc.category} · ${inc.date}`,
        route: '/ingresos',
        amountLabel: `${inc.currency} ${fromMinorUnits(inc.amountMinor).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      });
    }
    if (results.length >= 12) break;
  }

  for (const g of params.generalExpenses || []) {
    if (`${g.description} ${g.merchant} ${g.category} ${g.paymentMethod} gasto`.toLowerCase().includes(q)) {
      results.push({
        id: `search_gexp_${g.id}`,
        type: 'generalExpense',
        title: g.description,
        subtitle: `${g.category} · ${g.date}`,
        route: '/gastos',
        amountLabel: `${g.currency} ${fromMinorUnits(g.amountMinor).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      });
    }
    if (results.length >= 14) break;
  }

  for (const usr of params.teamUsers || []) {
    if (`${usr.name} ${usr.email} ${usr.role} ${usr.status} usuario`.toLowerCase().includes(q)) {
      results.push({
        id: `search_usr_${usr.id}`,
        type: 'teamUser',
        title: usr.name,
        subtitle: `${usr.role} · ${usr.email}`,
        route: '/usuarios',
      });
    }
    if (results.length >= 16) break;
  }

  for (const loan of params.loans || []) {
    if (`${loan.name} ${loan.lender} ${loan.category} ${loan.kind} ${loan.status} prestamo deuda`.toLowerCase().includes(q)) {
      results.push({
        id: `search_loan_${loan.id}`,
        type: 'loan',
        title: loan.name,
        subtitle: `${loan.category} · ${loan.lender || loan.status}`,
        route: '/prestamos',
        amountLabel: `${loan.currency} ${fromMinorUnits(loan.remainingBalanceMinor).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      });
    }
    if (results.length >= 18) break;
  }

  return results.slice(0, 8);
}
