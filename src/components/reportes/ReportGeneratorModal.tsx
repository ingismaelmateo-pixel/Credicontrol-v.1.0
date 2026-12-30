import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Database,
  FileSpreadsheet,
  FileText,
  Printer,
  RotateCcw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { useApp } from '../../context/AppContext';
import { CURRENCIES, EXPENSE_CATEGORIES, type Currency } from '../../types/finance';
import {
  LEDGER_STATUSES,
  TRANSACTION_TYPES,
  type LedgerPayment,
  type LedgerStatus,
  type LedgerTransaction,
  type UnifiedLedgerEntry,
} from '../../types/transaction';
import {
  createDefaultReportFilters,
  dedupeIncomesByKey,
  filterPaymentsByReport,
  filterTransactionsByReport,
  matchesDateBounds,
  resolveFilterDateBounds,
  type ReportFilterState,
  type ReportPeriodMode,
} from '../../utils/analytics';
import { fromMinorUnits } from '../../utils/calculations';
import { formatConsumoCompactMoney } from '../../utils/consumosView';
import {
  exportReportToExcel,
  exportReportToPdf,
  type ExportSummaryItem,
  type ExportTableColumn,
} from '../../utils/exportReports';
import { formatCurrency, formatShortDate, getDueDateForPeriod } from '../../utils/finance';
import { buildUnifiedLedgerEntries, computeCardLedgerBalanceMinor } from '../../utils/ledger';
import { calculateStatementCycleMinor } from '../../utils/statements';
import {
  fetchPaginatedPayments,
  fetchPaginatedTransactions,
  fetchServerReportAggregates,
  REPORT_PAGE_SIZE,
  type ReportCursor,
  type ServerCurrencyAggregateResult,
} from '../../services/ReportsService';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

export type DetailedReportType =
  | 'movimientos'
  | 'consumos'
  | 'pagos'
  | 'deudas'
  | 'endeudamiento'
  | 'categoria'
  | 'tarjeta'
  | 'banco'
  | 'ingresos'
  | 'estados'
  | 'calendario';

export interface ReportModalLaunchConfig {
  open: boolean;
  reportType: DetailedReportType;
  currency: Currency;
  month: string;
  category?: string;
}

interface ReportGeneratorModalProps {
  launch: ReportModalLaunchConfig;
  onOpenChange: (open: boolean) => void;
}

const REPORT_OPTIONS: { value: DetailedReportType; label: string }[] = [
  { value: 'movimientos', label: 'Reporte general (movimientos)' },
  { value: 'endeudamiento', label: 'Reporte de endeudamiento (préstamos y tarjetas)' },
  { value: 'categoria', label: 'Gastos por categoría' },
  { value: 'ingresos', label: 'Ingresos y flujo' },
  { value: 'calendario', label: 'Calendario de vencimientos y reservas' },
  { value: 'consumos', label: 'Detalle de consumos' },
  { value: 'pagos', label: 'Historial de pagos' },
  { value: 'deudas', label: 'Deudas por tarjeta' },
  { value: 'tarjeta', label: 'Resumen por tarjeta' },
  { value: 'banco', label: 'Resumen por banco' },
  { value: 'estados', label: 'Estados de cuenta' },
];

export function ReportGeneratorModal({ launch, onOpenChange }: ReportGeneratorModalProps) {
  const {
    user,
    isDemoMode,
    cards,
    transactions,
    ledgerPayments,
    incomes,
    reserves,
    statementRecords,
    loans,
  } = useApp();

  const [reportType, setReportType] = useState<DetailedReportType>(launch.reportType);
  const [filters, setFilters] = useState<ReportFilterState>(() => ({
    ...createDefaultReportFilters(launch.currency),
    month: launch.month,
    category: launch.category || 'ALL',
  }));

  const [pageIndex, setPageIndex] = useState(0);
  const [txCursors, setTxCursors] = useState<(ReportCursor | null)[]>([null]);
  const [payCursors, setPayCursors] = useState<(ReportCursor | null)[]>([null]);
  const [firestoreTxPage, setFirestoreTxPage] = useState<LedgerTransaction[] | null>(null);
  const [firestorePayPage, setFirestorePayPage] = useState<LedgerPayment[] | null>(null);
  const [firestoreHasMore, setFirestoreHasMore] = useState(false);
  const [loadingPage, setLoadingPage] = useState(false);
  const [serverAggregates, setServerAggregates] = useState<ServerCurrencyAggregateResult | null>(
    null,
  );

  // Sync launch configuration whenever modal opens
  useEffect(() => {
    if (!launch.open) return;
    setReportType(launch.reportType);
    setPageIndex(0);
    setTxCursors([null]);
    setPayCursors([null]);
    setFilters({
      ...createDefaultReportFilters(launch.currency),
      month: launch.month,
      category: launch.category || 'ALL',
    });
  }, [launch.category, launch.currency, launch.month, launch.open, launch.reportType]);

  const cardMap = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const currencyCards = useMemo(
    () => cards.filter((c) => c.currency === filters.currency),
    [cards, filters.currency],
  );

  const distinctBanks = useMemo(
    () =>
      Array.from(new Set(currencyCards.map((c) => c.bank.trim()).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'es'),
      ),
    [currencyCards],
  );

  const distinctYears = useMemo(() => {
    const years = new Set<string>([new Date().getFullYear().toString()]);
    for (const tx of transactions) {
      if (tx.date?.length >= 4) years.add(tx.date.slice(0, 4));
    }
    for (const p of ledgerPayments) {
      if (p.date?.length >= 4) years.add(p.date.slice(0, 4));
    }
    for (const inc of incomes) {
      if (inc.date?.length >= 4) years.add(inc.date.slice(0, 4));
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [incomes, ledgerPayments, transactions]);

  const bounds = useMemo(() => resolveFilterDateBounds(filters), [filters]);

  const updateFilter = useCallback(<K extends keyof ReportFilterState>(key: K, val: ReportFilterState[K]) => {
    setPageIndex(0);
    setTxCursors([null]);
    setPayCursors([null]);
    setFilters((prev) => {
      const next = { ...prev, [key]: val };
      if (key === 'currency') {
        next.cardId = 'ALL';
        next.bank = 'ALL';
      }
      return next;
    });
  }, []);

  const handleResetFilters = () => {
    setPageIndex(0);
    setTxCursors([null]);
    setPayCursors([null]);
    setFilters({
      ...createDefaultReportFilters(launch.currency),
      month: launch.month,
    });
  };

  // Query Firestore server-side aggregates for authenticated users
  useEffect(() => {
    if (!launch.open || !user || isDemoMode) {
      setServerAggregates(null);
      return;
    }
    let cancelled = false;
    void fetchServerReportAggregates({ userId: user.uid, filters }).then((res) => {
      if (!cancelled) setServerAggregates(res);
    });
    return () => {
      cancelled = true;
    };
  }, [filters, isDemoMode, launch.open, user]);

  // Query Firestore paginated page when browsing ledger tables
  useEffect(() => {
    const isLedgerMode =
      reportType === 'movimientos' || reportType === 'consumos' || reportType === 'pagos';
    if (!launch.open || !user || isDemoMode || !isLedgerMode) {
      setFirestoreTxPage(null);
      setFirestorePayPage(null);
      setFirestoreHasMore(false);
      setLoadingPage(false);
      return;
    }

    let cancelled = false;
    setLoadingPage(true);

    const run = async () => {
      const txNeeded =
        reportType === 'consumos' ||
        (reportType === 'movimientos' && filters.movementType !== 'Pago');
      const payNeeded =
        reportType === 'pagos' ||
        (reportType === 'movimientos' &&
          (filters.movementType === 'ALL' || filters.movementType === 'Pago') &&
          filters.category === 'ALL');

      const [txRes, payRes] = await Promise.all([
        txNeeded
          ? fetchPaginatedTransactions({
              userId: user.uid,
              filters,
              cards,
              pageSize: REPORT_PAGE_SIZE,
              cursor: txCursors[pageIndex] ?? null,
            })
          : Promise.resolve(null),
        payNeeded
          ? fetchPaginatedPayments({
              userId: user.uid,
              filters,
              cards,
              pageSize: REPORT_PAGE_SIZE,
              cursor: payCursors[pageIndex] ?? null,
            })
          : Promise.resolve(null),
      ]);

      if (cancelled) return;

      const txOk = txRes && txRes.source === 'supabase-paginated';
      const payOk = payRes && payRes.source === 'supabase-paginated';

      setFirestoreTxPage(txOk ? txRes.items : null);
      setFirestorePayPage(payOk ? payRes.items : null);
      setFirestoreHasMore(Boolean((txOk && txRes.hasMore) || (payOk && payRes.hasMore)));

      if (txOk && txRes.lastCursor) {
        setTxCursors((prev) => {
          const copy = [...prev];
          copy[pageIndex + 1] = txRes.lastCursor;
          return copy;
        });
      }
      if (payOk && payRes.lastCursor) {
        setPayCursors((prev) => {
          const copy = [...prev];
          copy[pageIndex + 1] = payRes.lastCursor;
          return copy;
        });
      }
      setLoadingPage(false);
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [cards, filters, isDemoMode, launch.open, pageIndex, payCursors, reportType, txCursors, user]);

  const filteredTransactions = useMemo(
    () => filterTransactionsByReport(transactions, cards, filters),
    [cards, filters, transactions],
  );

  const filteredPayments = useMemo(
    () => filterPaymentsByReport(ledgerPayments, cards, filters),
    [cards, filters, ledgerPayments],
  );

  const filteredIncomes = useMemo(
    () =>
      dedupeIncomesByKey(incomes).filter((inc) => {
        if (inc.currency !== filters.currency) return false;
        return matchesDateBounds(inc.date, bounds.startDate, bounds.endDate);
      }),
    [bounds.endDate, bounds.startDate, filters.currency, incomes],
  );

  const summaryStats = useMemo(() => {
    let chargesMinor = 0;
    let creditsMinor = 0;
    for (const tx of filteredTransactions) {
      if (tx.status === 'Revertido') continue;
      if (filters.statusFilter === 'Contabilizado' && tx.status !== 'Contabilizado') continue;
      if (tx.direction === 'credit') creditsMinor += tx.amountMinor;
      else chargesMinor += tx.amountMinor;
    }

    let paymentsMinor = 0;
    for (const pay of filteredPayments) {
      if (pay.status === 'Revertido') continue;
      if (filters.statusFilter === 'Contabilizado' && pay.status !== 'Contabilizado') continue;
      paymentsMinor += pay.amountMinor;
    }

    let receivedIncomesMinor = 0;
    for (const inc of filteredIncomes) {
      if (inc.status === 'Recibido') receivedIncomesMinor += inc.amountMinor;
    }

    const canUseServer =
      serverAggregates &&
      filters.bank === 'ALL' &&
      filters.category === 'ALL' &&
      filters.movementType === 'ALL' &&
      filters.statusFilter === 'Contabilizado';

    const finalCharges = canUseServer ? serverAggregates.chargesMinor : chargesMinor;
    const finalCredits = canUseServer ? serverAggregates.creditsMinor : creditsMinor;
    const finalPayments = canUseServer ? serverAggregates.paymentsMinor : paymentsMinor;
    const finalIncomes = canUseServer ? serverAggregates.receivedIncomesMinor : receivedIncomesMinor;

    return {
      netConsumptionsMinor: Math.max(0, finalCharges - finalCredits),
      paymentsMinor: finalPayments,
      receivedIncomesMinor: finalIncomes,
      totalMovementsCount: canUseServer
        ? serverAggregates.chargesCount + serverAggregates.creditsCount + serverAggregates.paymentsCount
        : filteredTransactions.length + filteredPayments.length,
      sourceLabel: canUseServer ? 'Agregación Supabase' : 'Cálculo exacto del libro',
    };
  }, [
    filteredIncomes,
    filteredPayments,
    filteredTransactions,
    filters.bank,
    filters.category,
    filters.movementType,
    filters.statusFilter,
    serverAggregates,
  ]);

  const { title, columns, allRows, chartData, isPaginatedReport } = useMemo<{
    title: string;
    columns: ExportTableColumn[];
    allRows: Record<string, string | number>[];
    chartData: { name: string; total: number }[];
    isPaginatedReport: boolean;
  }>(() => {
    const cur = filters.currency;

    if (reportType === 'movimientos') {
      const cols: ExportTableColumn[] = [
        { header: 'Fecha', key: 'fecha' },
        { header: 'Tarjeta', key: 'tarjeta' },
        { header: 'Establecimiento / Origen', key: 'comercio' },
        { header: 'Categoría', key: 'categoria' },
        { header: 'Tipo', key: 'tipo' },
        { header: 'Estado', key: 'estado' },
        { header: 'Importe', key: 'importe' },
      ];
      const unified: UnifiedLedgerEntry[] = buildUnifiedLedgerEntries(
        filteredTransactions,
        filteredPayments,
      );
      const rows = unified.map((entry) => {
        const c = cardMap.get(entry.cardId);
        const signedAmt =
          entry.kind === 'payment'
            ? -entry.amountMinor
            : entry.transaction?.direction === 'credit'
              ? -entry.amountMinor
              : entry.amountMinor;
        return {
          fecha: formatShortDate(entry.date),
          tarjeta: c ? `${c.name} (${c.lastFour})` : 'N/A',
          comercio: entry.merchant,
          categoria: entry.category,
          tipo: entry.typeLabel,
          estado: entry.status,
          importe: formatCurrency(fromMinorUnits(signedAmt), cur),
        };
      });
      return {
        title: 'Reporte General de Movimientos',
        columns: cols,
        allRows: rows,
        chartData: [],
        isPaginatedReport: true,
      };
    }

    if (reportType === 'calendario') {
      const targetPeriod = filters.periodMode === 'month' ? filters.month : launch.month;
      const cols: ExportTableColumn[] = [
        { header: 'Fecha', key: 'fecha' },
        { header: 'Tipo', key: 'tipo' },
        { header: 'Concepto / Tarjeta', key: 'concepto' },
        { header: 'Banco', key: 'banco' },
        { header: 'Monto', key: 'monto' },
        { header: 'Estado', key: 'estado' },
      ];
      const rows: Record<string, string | number>[] = [];

      for (const c of currencyCards) {
        if (filters.cardId !== 'ALL' && c.id !== filters.cardId) continue;
        if (filters.bank !== 'ALL' && c.bank.toLowerCase() !== filters.bank.toLowerCase()) continue;
        const ledger = computeCardLedgerBalanceMinor(c, transactions, ledgerPayments);
        const dueDate = getDueDateForPeriod(targetPeriod, c.cutoffDay, c.paymentDueDay ?? c.dueDay);
        rows.push({
          fecha: formatShortDate(dueDate),
          tipo: 'Vencimiento',
          concepto: `${c.name} (•••• ${c.lastFour})`,
          banco: c.bank,
          monto: formatCurrency(fromMinorUnits(Math.max(0, ledger.postedBalanceMinor)), cur),
          estado: ledger.postedBalanceMinor <= 0 ? 'Saldada' : 'Por pagar',
        });
      }

      for (const res of reserves) {
        if (res.currency !== cur) continue;
        if (filters.cardId !== 'ALL' && res.cardId !== filters.cardId) continue;
        const c = cardMap.get(res.cardId);
        rows.push({
          fecha: formatShortDate(res.targetDate),
          tipo: 'Reserva',
          concepto: res.name,
          banco: c?.bank || '—',
          monto: formatCurrency(fromMinorUnits(res.targetAmountMinor), cur),
          estado:
            res.accumulatedAmountMinor >= res.targetAmountMinor ? 'Cubierta' : res.status,
        });
      }

      return {
        title: 'Calendario de Vencimientos y Reservas',
        columns: cols,
        allRows: rows,
        chartData: [],
        isPaginatedReport: false,
      };
    }

    if (reportType === 'consumos') {
      const cols: ExportTableColumn[] = [
        { header: 'Fecha', key: 'fecha' },
        { header: 'Establecimiento', key: 'establecimiento' },
        { header: 'Categoría', key: 'categoria' },
        { header: 'Tipo', key: 'tipo' },
        { header: 'Estado', key: 'estado' },
        { header: 'Tarjeta', key: 'tarjeta' },
        { header: 'Importe', key: 'importe' },
      ];
      const rows = [...filteredTransactions]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((tx) => {
          const c = cardMap.get(tx.cardId);
          const signedMinor = tx.direction === 'credit' ? -tx.amountMinor : tx.amountMinor;
          return {
            fecha: formatShortDate(tx.date),
            establecimiento: tx.merchant,
            categoria: tx.category,
            tipo: tx.type,
            estado: tx.status,
            tarjeta: c ? `${c.name} (${c.lastFour})` : 'N/A',
            importe: formatCurrency(fromMinorUnits(signedMinor), cur),
          };
        });
      return {
        title: 'Detalle de Consumos y Cargos',
        columns: cols,
        allRows: rows,
        chartData: [],
        isPaginatedReport: true,
      };
    }

    if (reportType === 'pagos') {
      const cols: ExportTableColumn[] = [
        { header: 'Fecha', key: 'fecha' },
        { header: 'Tarjeta', key: 'tarjeta' },
        { header: 'Método', key: 'metodo' },
        { header: 'Referencia', key: 'referencia' },
        { header: 'Estado', key: 'estado' },
        { header: 'Importe', key: 'importe' },
      ];
      const rows = [...filteredPayments]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((p) => {
          const c = cardMap.get(p.cardId);
          return {
            fecha: formatShortDate(p.date),
            tarjeta: c ? `${c.name} (${c.lastFour})` : 'N/A',
            metodo: p.method,
            referencia: p.reference || '—',
            estado: p.status,
            importe: formatCurrency(fromMinorUnits(p.amountMinor), cur),
          };
        });
      return {
        title: 'Historial de Pagos Aplicados',
        columns: cols,
        allRows: rows,
        chartData: [],
        isPaginatedReport: true,
      };
    }

    if (reportType === 'endeudamiento') {
      const cols: ExportTableColumn[] = [
        { header: 'Tipo / Categoría', key: 'tipo' },
        { header: 'Descripción', key: 'nombre' },
        { header: 'Institución', key: 'institucion' },
        { header: 'Capital / Límite', key: 'original' },
        { header: 'Saldo actual', key: 'saldo' },
        { header: 'Cuota / Tasa', key: 'cuota' },
        { header: 'Estado', key: 'estado' },
      ];
      const currencyLoans = loans.filter((l) => l.currency === cur);
      const loanRows = currencyLoans.map((l) => ({
        tipo: l.category,
        nombre: l.name,
        institucion: l.lender || 'Personal',
        original: formatCurrency(fromMinorUnits(l.principalMinor), cur),
        saldo: formatCurrency(fromMinorUnits(l.remainingBalanceMinor), cur),
        cuota: `${formatCurrency(fromMinorUnits(l.installmentAmountMinor), cur)} (${l.annualInterestRate.toFixed(1)}%)`,
        estado: l.status,
      }));
      const cardRows = currencyCards
        .filter((c) => c.status !== 'Cancelada')
        .map((c) => {
          const ledger = computeCardLedgerBalanceMinor(c, transactions, ledgerPayments);
          const limitVal =
            typeof c.creditLimitMinor === 'number'
              ? fromMinorUnits(c.creditLimitMinor)
              : c.creditLimit;
          return {
            tipo: 'Tarjeta de Crédito',
            nombre: `${c.name} (•••• ${c.lastFour})`,
            institucion: c.bank,
            original: formatCurrency(limitVal, cur),
            saldo: formatCurrency(fromMinorUnits(Math.max(0, ledger.postedBalanceMinor)), cur),
            cuota: `Util. ${ledger.utilizationPercent.toFixed(1)}%`,
            estado: c.status,
          };
        });
      const chart = [
        ...currencyLoans
          .filter((l) => l.remainingBalanceMinor > 0)
          .map((l) => ({
            name: l.name.length > 16 ? `${l.name.slice(0, 14)}…` : l.name,
            total: fromMinorUnits(l.remainingBalanceMinor),
          })),
        ...currencyCards
          .filter((c) => c.status !== 'Cancelada')
          .map((c) => {
            const ledger = computeCardLedgerBalanceMinor(c, transactions, ledgerPayments);
            return {
              name: c.name.length > 16 ? `${c.name.slice(0, 14)}…` : c.name,
              total: Math.max(0, fromMinorUnits(ledger.postedBalanceMinor)),
            };
          })
          .filter((x) => x.total > 0),
      ];
      return {
        title: 'Reporte de Endeudamiento Consolidado',
        columns: cols,
        allRows: [...loanRows, ...cardRows],
        chartData: chart.slice(0, 10),
        isPaginatedReport: false,
      };
    }

    if (reportType === 'deudas') {
      const cols: ExportTableColumn[] = [
        { header: 'Tarjeta', key: 'tarjeta' },
        { header: 'Banco', key: 'banco' },
        { header: 'Límite', key: 'limite' },
        { header: 'Deuda actual', key: 'deuda' },
        { header: 'Disponible', key: 'disponible' },
        { header: 'Utilización', key: 'utilizacion' },
      ];
      const targetCards = currencyCards.filter(
        (c) =>
          (filters.cardId === 'ALL' || c.id === filters.cardId) &&
          (filters.bank === 'ALL' || c.bank.toLowerCase() === filters.bank.toLowerCase()),
      );
      const rows = targetCards.map((c) => {
        const ledger = computeCardLedgerBalanceMinor(c, transactions, ledgerPayments);
        const limitVal =
          typeof c.creditLimitMinor === 'number'
            ? fromMinorUnits(c.creditLimitMinor)
            : c.creditLimit;
        return {
          tarjeta: `${c.name} (•••• ${c.lastFour})`,
          banco: c.bank,
          limite: formatCurrency(limitVal, cur),
          deuda: formatCurrency(fromMinorUnits(ledger.postedBalanceMinor), cur),
          disponible: formatCurrency(fromMinorUnits(ledger.availableCreditMinor), cur),
          utilizacion: `${ledger.utilizationPercent.toFixed(1)}%`,
        };
      });
      const chart = targetCards.map((c) => {
        const ledger = computeCardLedgerBalanceMinor(c, transactions, ledgerPayments);
        return {
          name: c.name,
          total: Math.max(0, fromMinorUnits(ledger.postedBalanceMinor)),
        };
      });
      return {
        title: 'Deudas y Disponibilidad por Tarjeta',
        columns: cols,
        allRows: rows,
        chartData: chart,
        isPaginatedReport: false,
      };
    }

    if (reportType === 'ingresos') {
      const cols: ExportTableColumn[] = [
        { header: 'Fecha', key: 'fecha' },
        { header: 'Concepto', key: 'nombre' },
        { header: 'Categoría', key: 'categoria' },
        { header: 'Frecuencia', key: 'frecuencia' },
        { header: 'Estado', key: 'estado' },
        { header: 'Importe', key: 'importe' },
      ];
      const sorted = [...filteredIncomes].sort((a, b) => b.date.localeCompare(a.date));
      const rows = sorted.map((inc) => ({
        fecha: formatShortDate(inc.date),
        nombre: inc.name,
        categoria: inc.category,
        frecuencia: inc.frequency,
        estado: inc.status,
        importe: formatCurrency(fromMinorUnits(inc.amountMinor), cur),
      }));
      const byCat = new Map<string, number>();
      for (const inc of sorted) {
        if (inc.status === 'Recibido') {
          byCat.set(inc.category, (byCat.get(inc.category) ?? 0) + inc.amountMinor);
        }
      }
      const chart = [...byCat.entries()].map(([name, minor]) => ({
        name,
        total: fromMinorUnits(minor),
      }));
      return {
        title: 'Ingresos y Flujo del Período',
        columns: cols,
        allRows: rows,
        chartData: chart,
        isPaginatedReport: false,
      };
    }

    if (reportType === 'estados') {
      const cols: ExportTableColumn[] = [
        { header: 'Período', key: 'periodo' },
        { header: 'Tarjeta', key: 'tarjeta' },
        { header: 'Corte', key: 'corte' },
        { header: 'Calculado', key: 'calculado' },
        { header: 'Estado banco', key: 'bancoSaldo' },
        { header: 'Conciliación', key: 'estado' },
      ];
      const matchingStmts = statementRecords
        .filter((st) => {
          if (st.currency !== cur) return false;
          if (filters.cardId !== 'ALL' && st.cardId !== filters.cardId) return false;
          const card = cardMap.get(st.cardId);
          if (filters.bank !== 'ALL' && (!card || card.bank.toLowerCase() !== filters.bank.toLowerCase())) {
            return false;
          }
          if (!matchesDateBounds(st.cutoffDate, bounds.startDate, bounds.endDate)) return false;
          return true;
        })
        .sort((a, b) => b.period.localeCompare(a.period));

      const rows = matchingStmts.map((st) => {
        const card = cardMap.get(st.cardId);
        const calc = card
          ? calculateStatementCycleMinor(card, st.period, transactions, ledgerPayments, statementRecords)
          : null;
        return {
          periodo: st.period,
          tarjeta: card ? `${card.name} (${card.lastFour})` : st.cardId,
          corte: formatShortDate(st.cutoffDate),
          calculado: calc
            ? formatCurrency(fromMinorUnits(calc.computedBalanceAtCutoffMinor), cur)
            : '—',
          bancoSaldo: formatCurrency(fromMinorUnits(st.bankBalanceAtCutoffMinor), cur),
          estado:
            st.reconciliationStatus === 'reconciled'
              ? 'Conciliado'
              : st.reconciliationStatus === 'in_review'
                ? 'En revisión'
                : 'Pendiente',
        };
      });
      return {
        title: 'Estados de Cuenta Bancarios',
        columns: cols,
        allRows: rows,
        chartData: [],
        isPaginatedReport: false,
      };
    }

    // Grouped aggregations: categoria, tarjeta, banco
    const groups = new Map<string, { count: number; totalMinor: number }>();
    for (const tx of filteredTransactions) {
      const card = cardMap.get(tx.cardId);
      const key =
        reportType === 'categoria'
          ? tx.category
          : reportType === 'tarjeta'
            ? card
              ? `${card.name} (${card.lastFour})`
              : 'Sin tarjeta'
            : card?.bank || 'Sin banco';
      const curGroup = groups.get(key) || { count: 0, totalMinor: 0 };
      curGroup.count += 1;
      curGroup.totalMinor += tx.direction === 'credit' ? -tx.amountMinor : tx.amountMinor;
      groups.set(key, curGroup);
    }

    const sorted = [...groups.entries()].sort((a, b) => b[1].totalMinor - a[1].totalMinor);
    const keyLabel =
      reportType === 'categoria'
        ? 'Categoría'
        : reportType === 'tarjeta'
          ? 'Tarjeta'
          : 'Banco';

    const cols: ExportTableColumn[] = [
      { header: keyLabel, key: 'nombre' },
      { header: 'Movimientos', key: 'cantidad' },
      { header: 'Total neto', key: 'total' },
    ];
    const rows = sorted.map(([name, val]) => ({
      nombre: name,
      cantidad: val.count,
      total: formatCurrency(fromMinorUnits(val.totalMinor), cur),
    }));
    const chart = sorted.slice(0, 8).map(([name, val]) => ({
      name: name.length > 16 ? `${name.slice(0, 14)}…` : name,
      total: Math.max(0, fromMinorUnits(val.totalMinor)),
    }));

    return {
      title: `Resumen por ${keyLabel.toLowerCase()}`,
      columns: cols,
      allRows: rows,
      chartData: chart,
      isPaginatedReport: false,
    };
  }, [
    bounds.endDate,
    bounds.startDate,
    cardMap,
    currencyCards,
    filteredIncomes,
    filteredPayments,
    filteredTransactions,
    filters.bank,
    filters.cardId,
    filters.currency,
    filters.month,
    filters.periodMode,
    launch.month,
    ledgerPayments,
    loans,
    reportType,
    reserves,
    statementRecords,
    transactions,
  ]);

  const { visibleRows, totalPages, usingFirestoreSlice } = useMemo<{
    visibleRows: Record<string, string | number>[];
    totalPages: number;
    usingFirestoreSlice: boolean;
  }>(() => {
    if (!isPaginatedReport) {
      return {
        visibleRows: allRows,
        totalPages: 1,
        usingFirestoreSlice: false,
      };
    }

    if (
      user &&
      !isDemoMode &&
      ((reportType === 'consumos' && firestoreTxPage !== null) ||
        (reportType === 'pagos' && firestorePayPage !== null) ||
        (reportType === 'movimientos' && (firestoreTxPage !== null || firestorePayPage !== null)))
    ) {
      const cur = filters.currency;
      if (reportType === 'consumos' && firestoreTxPage) {
        const rows = firestoreTxPage.map((tx) => {
          const c = cardMap.get(tx.cardId);
          const signedMinor = tx.direction === 'credit' ? -tx.amountMinor : tx.amountMinor;
          return {
            fecha: formatShortDate(tx.date),
            establecimiento: tx.merchant,
            categoria: tx.category,
            tipo: tx.type,
            estado: tx.status,
            tarjeta: c ? `${c.name} (${c.lastFour})` : 'N/A',
            importe: formatCurrency(fromMinorUnits(signedMinor), cur),
          };
        });
        return {
          visibleRows: rows,
          totalPages: firestoreHasMore ? pageIndex + 2 : pageIndex + 1,
          usingFirestoreSlice: true,
        };
      }

      if (reportType === 'pagos' && firestorePayPage) {
        const rows = firestorePayPage.map((p) => {
          const c = cardMap.get(p.cardId);
          return {
            fecha: formatShortDate(p.date),
            tarjeta: c ? `${c.name} (${c.lastFour})` : 'N/A',
            metodo: p.method,
            referencia: p.reference || '—',
            estado: p.status,
            importe: formatCurrency(fromMinorUnits(p.amountMinor), cur),
          };
        });
        return {
          visibleRows: rows,
          totalPages: firestoreHasMore ? pageIndex + 2 : pageIndex + 1,
          usingFirestoreSlice: true,
        };
      }

      if (reportType === 'movimientos') {
        const unified = buildUnifiedLedgerEntries(
          firestoreTxPage ?? [],
          firestorePayPage ?? [],
        );
        const rows = unified.slice(0, REPORT_PAGE_SIZE).map((entry) => {
          const c = cardMap.get(entry.cardId);
          const signedAmt =
            entry.kind === 'payment'
              ? -entry.amountMinor
              : entry.transaction?.direction === 'credit'
                ? -entry.amountMinor
                : entry.amountMinor;
          return {
            fecha: formatShortDate(entry.date),
            tarjeta: c ? `${c.name} (${c.lastFour})` : 'N/A',
            comercio: entry.merchant,
            categoria: entry.category,
            tipo: entry.typeLabel,
            estado: entry.status,
            importe: formatCurrency(fromMinorUnits(signedAmt), cur),
          };
        });
        return {
          visibleRows: rows,
          totalPages: firestoreHasMore ? pageIndex + 2 : pageIndex + 1,
          usingFirestoreSlice: true,
        };
      }
    }

    const totalP = Math.max(1, Math.ceil(allRows.length / REPORT_PAGE_SIZE));
    const safePage = Math.min(pageIndex, totalP - 1);
    const start = safePage * REPORT_PAGE_SIZE;
    return {
      visibleRows: allRows.slice(start, start + REPORT_PAGE_SIZE),
      totalPages: totalP,
      usingFirestoreSlice: false,
    };
  }, [
    allRows,
    cardMap,
    filters.currency,
    firestoreHasMore,
    firestorePayPage,
    firestoreTxPage,
    isDemoMode,
    isPaginatedReport,
    pageIndex,
    reportType,
    user,
  ]);

  const exportSummary: ExportSummaryItem[] = useMemo(
    () => [
      {
        label: `Consumos netos (${filters.currency})`,
        value: formatCurrency(fromMinorUnits(summaryStats.netConsumptionsMinor), filters.currency),
      },
      {
        label: `Pagos (${filters.currency})`,
        value: formatCurrency(fromMinorUnits(summaryStats.paymentsMinor), filters.currency),
      },
      {
        label: `Ingresos recibidos (${filters.currency})`,
        value: formatCurrency(fromMinorUnits(summaryStats.receivedIncomesMinor), filters.currency),
      },
      {
        label: 'Registros totales',
        value: String(allRows.length),
      },
    ],
    [allRows.length, filters.currency, summaryStats],
  );

  const handleExportPdf = () => {
    exportReportToPdf(
      title,
      `${bounds.label} · Moneda: ${filters.currency}`,
      columns,
      allRows,
      `credicontrol_${reportType}_${filters.currency}.pdf`,
      exportSummary,
    );
    toast.success('Reporte PDF exportado.');
  };

  const handleExportExcel = async () => {
    try {
      await exportReportToExcel(
        title,
        columns,
        allRows,
        `credicontrol_${reportType}_${filters.currency}.xlsx`,
        exportSummary,
      );
      toast.success('Reporte Excel (.xlsx) exportado.');
    } catch {
      toast.error('No se pudo generar el archivo Excel (.xlsx).');
    }
  };

  const canGoPrev = pageIndex > 0;
  const canGoNext = usingFirestoreSlice
    ? firestoreHasMore
    : pageIndex + 1 < totalPages;

  return (
    <Dialog open={launch.open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] max-w-4xl flex-col overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15">
        {/* Navy-Blue Gradient Header */}
        <div className="shrink-0 bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 text-white sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
                <FileText className="h-5 w-5" />
              </span>
              <div>
                <DialogTitle className="text-lg font-bold tracking-tight text-white">
                  {title}
                </DialogTitle>
                <DialogDescription className="text-xs text-blue-100/90">
                  {bounds.label} · {filters.currency} · {summaryStats.totalMovementsCount} movimientos
                </DialogDescription>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white/15 px-2.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restablecer
              </button>
              <button
                type="button"
                disabled={allRows.length === 0}
                onClick={handleExportPdf}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-bold text-[#0F2749] shadow-2xs hover:bg-blue-50 disabled:opacity-45 cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 text-rose-600" />
                PDF
              </button>
              <button
                type="button"
                disabled={allRows.length === 0}
                onClick={() => void handleExportExcel()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-bold text-[#0F2749] shadow-2xs hover:bg-blue-50 disabled:opacity-45 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                Excel
              </button>
              <button
                type="button"
                disabled={allRows.length === 0}
                onClick={() => window.print()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0F2749] px-3 text-xs font-bold text-white ring-1 ring-white/25 hover:bg-[#091C3B] disabled:opacity-45 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir
              </button>
            </div>
          </div>

          {/* Live Summary Strip */}
          <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
              <p className="text-[10px] font-medium uppercase tracking-wide text-blue-100/80">
                Consumos netos
              </p>
              <p className="font-mono text-sm font-extrabold text-white tabular-nums">
                {formatConsumoCompactMoney(summaryStats.netConsumptionsMinor, filters.currency)}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
              <p className="text-[10px] font-medium uppercase tracking-wide text-blue-100/80">
                Ingresos recibidos
              </p>
              <p className="font-mono text-sm font-extrabold text-emerald-200 tabular-nums">
                {formatConsumoCompactMoney(summaryStats.receivedIncomesMinor, filters.currency)}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
              <p className="text-[10px] font-medium uppercase tracking-wide text-blue-100/80">
                Pagos aplicados
              </p>
              <p className="font-mono text-sm font-extrabold text-white tabular-nums">
                {formatConsumoCompactMoney(summaryStats.paymentsMinor, filters.currency)}
              </p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15">
              <p className="text-[10px] font-medium uppercase tracking-wide text-blue-100/80">
                Fuente de datos
              </p>
              <p className="mt-0.5 flex items-center gap-1 truncate text-xs font-bold text-blue-50">
                <Database className="h-3.5 w-3.5 shrink-0" />
                {summaryStats.sourceLabel}
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Filters + Visualization + Data Table */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#F8FAFC] p-5 sm:p-6">
          {/* Interactive Filter Controls */}
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <label htmlFor="rep-type" className="block text-[11px] font-bold text-[#0F2749]">
                  Tipo de reporte
                </label>
                <select
                  id="rep-type"
                  value={reportType}
                  onChange={(e) => {
                    setPageIndex(0);
                    setTxCursors([null]);
                    setPayCursors([null]);
                    setReportType(e.target.value as DetailedReportType);
                  }}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-semibold text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none cursor-pointer"
                >
                  {REPORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="rep-cur" className="block text-[11px] font-bold text-[#0F2749]">
                  Moneda
                </label>
                <select
                  id="rep-cur"
                  value={filters.currency}
                  onChange={(e) => updateFilter('currency', e.target.value as Currency)}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-semibold text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none cursor-pointer"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="rep-period-mode"
                  className="block text-[11px] font-bold text-[#0F2749]"
                >
                  Período
                </label>
                <select
                  id="rep-period-mode"
                  value={filters.periodMode}
                  onChange={(e) => updateFilter('periodMode', e.target.value as ReportPeriodMode)}
                  className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-semibold text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none cursor-pointer"
                >
                  <option value="month">Por mes</option>
                  <option value="year">Por año</option>
                  <option value="custom">Rango personalizado</option>
                  <option value="all">Histórico completo</option>
                </select>
              </div>

              {filters.periodMode === 'month' && (
                <div className="space-y-1">
                  <label htmlFor="rep-month" className="block text-[11px] font-bold text-[#0F2749]">
                    Mes
                  </label>
                  <input
                    id="rep-month"
                    type="month"
                    value={filters.month}
                    onChange={(e) => updateFilter('month', e.target.value)}
                    className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-semibold text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {filters.periodMode === 'year' && (
                <div className="space-y-1">
                  <label htmlFor="rep-year" className="block text-[11px] font-bold text-[#0F2749]">
                    Año
                  </label>
                  <select
                    id="rep-year"
                    value={filters.year}
                    onChange={(e) => updateFilter('year', e.target.value)}
                    className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-semibold text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none"
                  >
                    {distinctYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {filters.periodMode === 'custom' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="rep-start" className="block text-[11px] font-bold text-[#0F2749]">
                    Fecha inicial
                  </label>
                  <input
                    id="rep-start"
                    type="date"
                    value={filters.startDate}
                    onChange={(e) => updateFilter('startDate', e.target.value)}
                    className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-semibold text-[#0F2749]"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="rep-end" className="block text-[11px] font-bold text-[#0F2749]">
                    Fecha final
                  </label>
                  <input
                    id="rep-end"
                    type="date"
                    value={filters.endDate}
                    onChange={(e) => updateFilter('endDate', e.target.value)}
                    className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2.5 text-xs font-semibold text-[#0F2749]"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1">
                <label htmlFor="rep-card" className="block text-[11px] font-bold text-[#0F2749]">
                  Tarjeta
                </label>
                <select
                  id="rep-card"
                  value={filters.cardId}
                  onChange={(e) => updateFilter('cardId', e.target.value)}
                  className="h-8.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2 text-xs font-medium text-[#0F2749]"
                >
                  <option value="ALL">Todas ({currencyCards.length})</option>
                  {currencyCards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (•••• {c.lastFour})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="rep-bank" className="block text-[11px] font-bold text-[#0F2749]">
                  Banco
                </label>
                <select
                  id="rep-bank"
                  value={filters.bank}
                  onChange={(e) => updateFilter('bank', e.target.value)}
                  className="h-8.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2 text-xs font-medium text-[#0F2749]"
                >
                  <option value="ALL">Todos</option>
                  {distinctBanks.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="rep-cat" className="block text-[11px] font-bold text-[#0F2749]">
                  Categoría
                </label>
                <select
                  id="rep-cat"
                  value={filters.category}
                  onChange={(e) => updateFilter('category', e.target.value)}
                  className="h-8.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2 text-xs font-medium text-[#0F2749]"
                >
                  <option value="ALL">Todas</option>
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="rep-mov-type"
                  className="block text-[11px] font-bold text-[#0F2749]"
                >
                  Tipo
                </label>
                <select
                  id="rep-mov-type"
                  value={filters.movementType}
                  onChange={(e) =>
                    updateFilter('movementType', e.target.value as ReportFilterState['movementType'])
                  }
                  className="h-8.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2 text-xs font-medium text-[#0F2749]"
                >
                  <option value="ALL">Todos</option>
                  <option value="Pago">Pagos</option>
                  {TRANSACTION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="rep-status" className="block text-[11px] font-bold text-[#0F2749]">
                  Estado
                </label>
                <select
                  id="rep-status"
                  value={filters.statusFilter}
                  onChange={(e) =>
                    updateFilter('statusFilter', e.target.value as 'Contabilizado' | 'ALL' | LedgerStatus)
                  }
                  className="h-8.5 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-2 text-xs font-medium text-[#0F2749]"
                >
                  <option value="Contabilizado">Contabilizados</option>
                  <option value="ALL">Todos</option>
                  {LEDGER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Chart for Grouped Views */}
          {chartData.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="h-52 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#0F2749' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} width={56} />
                    <Tooltip formatter={(value) => formatCurrency(Number(value ?? 0), filters.currency)} />
                    <Bar dataKey="total" fill="#0D63F3" radius={[6, 6, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Data Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5">
              <span className="text-xs font-bold text-[#0F2749]">
                {allRows.length} {allRows.length === 1 ? 'registro encontrado' : 'registros encontrados'}
              </span>
              {reportType === 'calendario' && (
                <Link
                  to="/calendario"
                  onClick={() => onOpenChange(false)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63DC] hover:underline"
                >
                  Abrir Calendario completo
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>

            {loadingPage ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Consultando registros...
              </div>
            ) : visibleRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No hay registros que coincidan con los filtros seleccionados.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-[#E6EFFC] font-bold text-[#0F2749]">
                      {columns.map((c) => (
                        <th key={c.key} className="whitespace-nowrap px-4 py-2.5">
                          {c.header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleRows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-blue-50/35">
                        {columns.map((c) => (
                          <td
                            key={c.key}
                            className="whitespace-nowrap px-4 py-2.5 font-mono text-[11.5px] font-medium text-[#0F2749] tabular-nums"
                          >
                            {row[c.key]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {isPaginatedReport && (canGoPrev || canGoNext) && (
              <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5">
                <span className="text-[11px] font-medium text-slate-500">
                  Página {pageIndex + 1}
                  {usingFirestoreSlice ? '' : ` de ${totalPages}`}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!canGoPrev || loadingPage}
                    onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0F2749] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Anterior
                  </button>
                  <button
                    type="button"
                    disabled={!canGoNext || loadingPage}
                    onClick={() => setPageIndex((p) => p + 1)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#0F2749] hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Siguiente
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
