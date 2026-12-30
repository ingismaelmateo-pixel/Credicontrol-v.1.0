import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  CreditCard as CreditCardIcon,
  Handshake,
  Info,
  PiggyBank,
  Plus,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { CURRENCIES, type Currency } from '../types/finance';
import type { LedgerPayment } from '../types/transaction';
import { computeCardLedgerBalanceMinor } from '../utils/ledger';
import { getCurrentPeriod } from '../utils/finance';
import { formatConsumoCompactMoney, paginateItems } from '../utils/consumosView';
import {
  buildMonthlyPaymentsBarSeries,
  computePagosKpisMinor,
  filterPagosHistory,
} from '../utils/pagosView';
import { QuickPagoForm } from '../components/pagos/QuickPagoForm';
import { MonthlyPaymentsBarCard } from '../components/pagos/MonthlyPaymentsBarCard';
import { PagosHistoryTable } from '../components/pagos/PagosHistoryTable';
import { PaymentDetailsModal } from '../components/pagos/PaymentDetailsModal';
import { PaymentForm } from '../components/PaymentForm';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';

export function PaymentsPage() {
  const {
    cards,
    transactions,
    ledgerPayments,
    loans,
    loanPayments,
    saveLedgerPayment,
    confirmPayment,
    reversePayment,
  } = useApp();

  const currentPeriod = useMemo(() => getCurrentPeriod(), []);
  const [selectedCurrency, setSelectedCurrency] = useState<Currency>('DOP');
  const [selectedPeriod, setSelectedPeriod] = useState<string>(currentPeriod);
  const [periodScope, setPeriodScope] = useState<'month' | 'all'>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterCard, setFilterCard] = useState('ALL');
  const [filterMethod, setFilterMethod] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [page, setPage] = useState(1);

  const [infoVisible, setInfoVisible] = useState(true);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<LedgerPayment | null>(null);
  const [reverseTarget, setReverseTarget] = useState<LedgerPayment | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [busy, setBusy] = useState(false);

  const cardMap = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const loanMap = useMemo(() => new Map(loans.map((l) => [l.id, l])), [loans]);
  const currencyLoanPayments = useMemo(
    () =>
      loanPayments
        .filter((lp) => lp.currency === selectedCurrency)
        .slice(0, 6),
    [loanPayments, selectedCurrency],
  );

  const cardCountsByCurrency = useMemo(
    () => ({
      DOP: cards.filter((c) => c.currency === 'DOP').length,
      USD: cards.filter((c) => c.currency === 'USD').length,
    }),
    [cards],
  );

  const cardBalancesMinor = useMemo(() => {
    const map = new Map<string, number>();
    for (const card of cards) {
      map.set(
        card.id,
        computeCardLedgerBalanceMinor(card, transactions, ledgerPayments).postedBalanceMinor,
      );
    }
    return map;
  }, [cards, transactions, ledgerPayments]);

  const kpis = useMemo(
    () =>
      computePagosKpisMinor({
        cards,
        transactions,
        ledgerPayments,
        currency: selectedCurrency,
        period: selectedPeriod,
      }),
    [cards, ledgerPayments, selectedCurrency, selectedPeriod, transactions],
  );

  const monthlySeries = useMemo(
    () =>
      buildMonthlyPaymentsBarSeries({
        payments: ledgerPayments,
        currency: selectedCurrency,
        currentPeriod: selectedPeriod,
        monthsCount: 5,
      }),
    [ledgerPayments, selectedCurrency, selectedPeriod],
  );

  const filteredPayments = useMemo(
    () =>
      filterPagosHistory(
        ledgerPayments,
        {
          currency: selectedCurrency,
          period: periodScope === 'month' ? selectedPeriod : 'ALL',
          cardId: filterCard,
          method: filterMethod,
          status: filterStatus,
          search: searchTerm,
        },
        cardMap,
      ),
    [
      cardMap,
      filterCard,
      filterMethod,
      filterStatus,
      ledgerPayments,
      periodScope,
      searchTerm,
      selectedCurrency,
      selectedPeriod,
    ],
  );

  const pagination = useMemo(() => paginateItems(filteredPayments, page, 5), [filteredPayments, page]);

  const hasActiveFilters =
    periodScope === 'month' ||
    searchTerm.trim() !== '' ||
    filterCard !== 'ALL' ||
    filterMethod !== 'ALL' ||
    filterStatus !== 'ALL';

  const resetFilters = () => {
    setPeriodScope('all');
    setSearchTerm('');
    setFilterCard('ALL');
    setFilterMethod('ALL');
    setFilterStatus('ALL');
    setPage(1);
  };

  // Always read the live record so receipt attach/remove updates the open modal instantly
  const liveSelectedPayment = useMemo(() => {
    if (!selectedPayment) return null;
    return ledgerPayments.find((p) => p.id === selectedPayment.id) ?? selectedPayment;
  }, [ledgerPayments, selectedPayment]);

  const handleOpenCreateModal = () => {
    if (cards.length === 0) {
      toast.error('Primero debes registrar al menos una tarjeta.');
      return;
    }
    setPayModalOpen(true);
  };

  const handleConfirmPending = async (pay: LedgerPayment) => {
    setBusy(true);
    try {
      await confirmPayment(pay);
      toast.success('Pago confirmado y aplicado al balance.');
    } catch {
      toast.error('No se pudo confirmar el pago.');
    } finally {
      setBusy(false);
    }
  };

  const handleReverseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTarget) return;
    if (reverseReason.trim().length < 3) {
      toast.error('Indica un motivo de reverso (mínimo 3 caracteres).');
      return;
    }
    setBusy(true);
    try {
      await reversePayment(reverseTarget, reverseReason);
      toast.success('Pago revertido con registro auditado. La deuda volvió a reflejar el monto.');
      setReverseTarget(null);
      setReverseReason('');
    } catch {
      toast.error('No se pudo revertir el pago.');
    } finally {
      setBusy(false);
    }
  };

  const momPositive = kpis.momDeltaPercent !== null && kpis.momDeltaPercent > 0;
  const momNegative = kpis.momDeltaPercent !== null && kpis.momDeltaPercent < 0;

  return (
    <div className="space-y-4">
      {/* Header Row matching reference mockup */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3.5">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white shadow-sm"
            aria-hidden="true"
          >
            <Wallet className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F2749] sm:text-[28px]">
              Pagos
            </h1>
            <p className="text-sm text-slate-600">
              Registra y controla los pagos de tus tarjetas de crédito.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Currency Segmented Switch (DOP / USD strict isolation) */}
          <div
            role="tablist"
            aria-label="Seleccionar moneda"
            className="inline-flex rounded-xl bg-[#0F2749] p-1 text-xs font-semibold shadow-2xs"
          >
            {CURRENCIES.map((cur) => (
              <button
                key={cur}
                type="button"
                role="tab"
                aria-selected={selectedCurrency === cur}
                onClick={() => {
                  setSelectedCurrency(cur);
                  setFilterCard('ALL');
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  selectedCurrency === cur
                    ? 'bg-white text-[#0F2749] shadow-2xs'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                {cur} ({cardCountsByCurrency[cur]})
              </button>
            ))}
          </div>

          {/* Primary Action matching mockup: + Registrar Pago */}
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-4.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Registrar Pago</span>
          </button>
        </div>
      </div>

      {/* Row 1: 4 Gradient KPI Cards matching reference mockup */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Total Pagado (Mes) (Navy/Blue) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0F4CA8] via-[#0B3984] to-[#08265E] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CheckCircle2 className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-100/90">Total Pagado (Mes)</p>
            <p className="mt-0.5 whitespace-nowrap font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {formatConsumoCompactMoney(kpis.totalPaidCurrentMinor, selectedCurrency)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-blue-100/90 tabular-nums">
              {kpis.momDeltaPercent === null ? (
                <span>{kpis.paidCount} pago(s) aplicado(s)</span>
              ) : (
                <>
                  <span
                    className={`font-bold ${
                      momPositive ? 'text-emerald-300' : momNegative ? 'text-amber-300' : 'text-white'
                    }`}
                  >
                    {momPositive ? '↑' : momNegative ? '↓' : ''}{' '}
                    {Math.abs(kpis.momDeltaPercent).toFixed(0)}%
                  </span>{' '}
                  vs mes anterior
                </>
              )}
            </p>
          </div>
        </div>

        {/* Card 2: Saldo Pendiente (Emerald Green) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#16A34A] via-[#107A3A] to-[#0A4E28] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <CreditCardIcon className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-emerald-100/90">Saldo Pendiente</p>
            <p className="mt-0.5 whitespace-nowrap font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {formatConsumoCompactMoney(kpis.pendingBalanceMinor, selectedCurrency)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-emerald-100/90">
              En tus tarjetas {selectedCurrency}
            </p>
          </div>
        </div>

        {/* Card 3: Próximo Vencimiento (Purple) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#8B5CF6] via-[#6D28D9] to-[#4C1D95] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <Calendar className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-purple-100/90">Próximo Vencimiento</p>
            <p className="mt-0.5 truncate text-[17px] font-extrabold leading-snug tracking-tight">
              {kpis.nextDue ? kpis.nextDue.formattedDate : 'Sin vencimientos'}
            </p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-purple-100/90">
              {kpis.nextDue ? kpis.nextDue.cardName : `Agrega una tarjeta ${selectedCurrency}`}
            </p>
          </div>
        </div>

        {/* Card 4: Ahorro por Pagos a Tiempo (Teal/Cyan) */}
        <div className="flex items-center gap-3.5 rounded-2xl bg-gradient-to-br from-[#0EA5C6] via-[#0E7490] to-[#0C4A6E] p-4.5 text-white shadow-sm">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15">
            <PiggyBank className="h-6 w-6 text-white" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-medium text-cyan-100/90">Ahorro por Pagos a Tiempo</p>
            <p className="mt-0.5 whitespace-nowrap font-mono text-2xl font-extrabold tracking-tight tabular-nums">
              {formatConsumoCompactMoney(kpis.estimatedInterestSavingsMinor, selectedCurrency)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-cyan-100/90">
              Evita intereses
            </p>
          </div>
        </div>
      </div>

      {/* Row 2: Left Inline Registrar Pago | Right Monthly Bar Chart + Paginated History */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(360px,0.78fr)_minmax(0,1.38fr)] xl:items-stretch">
        <QuickPagoForm
          cards={cards}
          activeCurrency={selectedCurrency}
          cardBalancesMinor={cardBalancesMinor}
          onSubmitPayment={saveLedgerPayment}
          onSelectCurrency={(cur) => {
            setSelectedCurrency(cur);
            setFilterCard('ALL');
            setPage(1);
          }}
        />

        <div className="flex flex-col gap-4">
          <MonthlyPaymentsBarCard
            data={monthlySeries}
            currency={selectedCurrency}
            selectedPeriod={selectedPeriod}
            onSelectPeriod={(period) => {
              setSelectedPeriod(period);
              setPeriodScope('month');
              setPage(1);
            }}
          />

          <PagosHistoryTable
            pagination={pagination}
            cards={cards.filter((c) => c.currency === selectedCurrency)}
            cardMap={cardMap}
            filtersOpen={filtersOpen}
            onToggleFilters={() => setFiltersOpen((prev) => !prev)}
            search={searchTerm}
            onSearchChange={(val) => {
              setSearchTerm(val);
              setPage(1);
            }}
            filterCard={filterCard}
            onFilterCardChange={(val) => {
              setFilterCard(val);
              setPage(1);
            }}
            filterMethod={filterMethod}
            onFilterMethodChange={(val) => {
              setFilterMethod(val);
              setPage(1);
            }}
            filterStatus={filterStatus}
            onFilterStatusChange={(val) => {
              setFilterStatus(val);
              setPage(1);
            }}
            periodScope={periodScope}
            onPeriodScopeChange={(val) => {
              setPeriodScope(val);
              setPage(1);
            }}
            hasActiveFilters={hasActiveFilters}
            onResetFilters={resetFilters}
            onPageChange={setPage}
            onViewPayment={(pay) => setSelectedPayment(pay)}
            onConfirmPayment={(pay) => void handleConfirmPending(pay)}
            onReversePayment={(pay) => {
              setReverseTarget(pay);
              setReverseReason('');
            }}
            busy={busy}
            activeCurrency={selectedCurrency}
          />
        </div>
      </div>

      {/* Connected Loan Payments Summary Section */}
      {currencyLoanPayments.length > 0 && (
        <section
          aria-label="Pagos de Préstamos y Deudas"
          className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-[#1D63DC]">
                <Handshake className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-[15px] font-bold text-[#0F2749]">
                  Pagos de Préstamos y Deudas ({selectedCurrency})
                </h2>
                <p className="text-xs text-slate-500">
                  Abonos y cuotas sincronizados desde el módulo de Préstamos y Deudas.
                </p>
              </div>
            </div>
            <Link
              to="/prestamos"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#1D63DC] hover:text-[#0F2749]"
            >
              <span>Administrar préstamos</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {currencyLoanPayments.map((lp) => {
              const loan = loanMap.get(lp.loanId);
              return (
                <div
                  key={lp.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-[#0F2749]">
                      {loan?.name || 'Préstamo / Deuda'}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {lp.date} · {lp.paymentType} · {lp.paymentMethod}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
                      {formatConsumoCompactMoney(lp.amountMinor, lp.currency)}
                    </p>
                    <p className="text-[10px] text-slate-500 tabular-nums">
                      Cap: {formatConsumoCompactMoney(lp.principalPaidMinor, lp.currency)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Bottom Informational Reminder Banner matching mockup */}
      {infoVisible && (
        <div
          role="note"
          className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-2.5 text-xs text-[#0F2749]"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1D63DC] text-white">
              <Info className="h-3.5 w-3.5" />
            </span>
            <p className="font-medium text-[#1E3A8A]">
              <strong>Recuerda:</strong> Un pago reduce tu deuda, pero no elimina tus consumos del historial.
            </p>
          </div>
          <button
            type="button"
            aria-label="Ocultar aviso"
            onClick={() => setInfoVisible(false)}
            className="rounded-lg p-1 text-[#1E3A8A]/70 transition-colors hover:bg-blue-100 hover:text-[#0F2749] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Enhanced Registrar Pago Modal */}
      <PaymentForm
        open={payModalOpen}
        onOpenChange={setPayModalOpen}
        cards={cards}
        cardBalancesMinor={cardBalancesMinor}
        onSubmitPayment={saveLedgerPayment}
      />

      {/* Payment Details + Invoice Attachment Modal */}
      <PaymentDetailsModal
        payment={liveSelectedPayment}
        card={liveSelectedPayment ? cardMap.get(liveSelectedPayment.cardId) : undefined}
        onClose={() => setSelectedPayment(null)}
        onConfirmPayment={confirmPayment}
        onRequestReverse={(pay) => {
          setReverseTarget(pay);
          setReverseReason('');
        }}
      />

      {/* Audited Payment Reversal Dialog */}
      <Dialog open={Boolean(reverseTarget)} onOpenChange={(o) => !o && setReverseTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Revertir pago</DialogTitle>
            <DialogDescription>
              El pago no se elimina del historial: pasa a estado <strong>Revertido</strong> y el
              balance de la tarjeta vuelve a reflejar ese importe.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleReverseSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rev-pay-reason">Motivo del reverso *</Label>
              <Input
                id="rev-pay-reason"
                placeholder="Ej. Transferencia rechazada por el banco"
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setReverseTarget(null)}>
                Cancelar
              </Button>
              <Button type="submit" variant="destructive" disabled={busy}>
                Confirmar reverso
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
