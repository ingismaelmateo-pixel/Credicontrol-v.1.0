import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  History,
  Paperclip,
  Pencil,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { EXPENSE_CATEGORIES, type CreditCard, type ExpenseCategory } from '../types/finance';
import {
  RECEIPT_UPLOAD_LIMITS,
  type LedgerAuditEntry,
  type LedgerTransaction,
  type UnifiedLedgerEntry,
} from '../types/transaction';
import { subscribeToTransactionAuditLog } from '../services/TransactionService';
import { buildInstallmentSchedule } from '../utils/ledger';
import {
  formatReceiptFileSize,
  isImageReceipt,
  validateReceiptFile,
} from '../utils/receipts';
import { fromMinorUnits, parseMoneyInputToMinor } from '../utils/calculations';
import { formatCurrency, formatPeriodLabel, formatShortDate } from '../utils/finance';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';
import { Button } from './ui/button';
import { Input, Textarea } from './ui/input';
import { Label, Select } from './ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

interface LedgerDetailsModalProps {
  entry: UnifiedLedgerEntry | null;
  card?: CreditCard;
  initialMode?: 'view' | 'correct' | 'reverse';
  onClose: () => void;
}

const ACTION_LABELS: Record<LedgerAuditEntry['action'], string> = {
  created: 'Registrado',
  confirmed: 'Confirmado',
  corrected: 'Corregido',
  reversed: 'Revertido',
  installment_updated: 'Cuotas actualizadas',
  receipt_attached: 'Factura adjuntada',
  receipt_removed: 'Factura eliminada',
};

function formatAuditTime(ts: unknown): string {
  if (!ts) return '';
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? ts : d.toLocaleString('es-DO', { dateStyle: 'short', timeStyle: 'short' });
  }
  if (typeof (ts as { toDate?: () => Date })?.toDate === 'function') {
    return (ts as { toDate: () => Date })
      .toDate()
      .toLocaleString('es-DO', { dateStyle: 'short', timeStyle: 'short' });
  }
  return '';
}

export function LedgerDetailsModal({
  entry,
  card,
  initialMode = 'view',
  onClose,
}: LedgerDetailsModalProps) {
  const { user, isDemoMode } = useAuth();
  const {
    confirmTransaction,
    reverseTransaction,
    correctTransaction,
    setInstallmentsPaid,
    attachTransactionReceipt,
    removeTransactionReceipt,
    confirmPayment,
    reversePayment,
    localAuditLog,
  } = useApp();

  const receiptInputRef = useRef<HTMLInputElement>(null);
  const [auditEntries, setAuditEntries] = useState<LedgerAuditEntry[]>([]);
  const [mode, setMode] = useState<'view' | 'correct' | 'reverse'>('view');
  const [reason, setReason] = useState('');
  const [editMerchant, setEditMerchant] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editCategory, setEditCategory] = useState<ExpenseCategory>('Otros');
  const [editNotes, setEditNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [receiptBusy, setReceiptBusy] = useState(false);

  const tx: LedgerTransaction | undefined = entry?.transaction;
  const pay = entry?.payment;
  const isLegacyExpense = tx?.sourceCollection === 'expenses';

  useEffect(() => {
    setMode(initialMode);
    setReason('');
    if (tx) {
      setEditMerchant(tx.merchant);
      setEditDescription(tx.description);
      setEditAmount(fromMinorUnits(tx.amountMinor).toFixed(2));
      setEditCategory(tx.category);
      setEditNotes(tx.notes);
    }
  }, [entry, initialMode, tx]);

  useEffect(() => {
    if (!tx || isLegacyExpense) {
      setAuditEntries([]);
      return;
    }
    if (isDemoMode) {
      setAuditEntries(localAuditLog[tx.id] || []);
      return;
    }
    if (!user?.uid) return;
    return subscribeToTransactionAuditLog(user.uid, tx.id, setAuditEntries);
  }, [tx, isLegacyExpense, isDemoMode, localAuditLog, user?.uid]);

  const schedule = useMemo(() => {
    if (!tx || !card || tx.installmentCount <= 1) return [];
    return buildInstallmentSchedule(tx, card);
  }, [tx, card]);

  if (!entry) return null;

  const isNegative = entry.kind === 'payment' || tx?.direction === 'credit';

  const handleConfirm = async () => {
    setBusy(true);
    try {
      if (tx) {
        await confirmTransaction(tx, 'Confirmado desde historial de movimientos');
        toast.success('Movimiento confirmado y contabilizado en el balance.');
      } else if (pay) {
        await confirmPayment(pay);
        toast.success('Pago confirmado y aplicado al balance.');
      }
      onClose();
    } catch {
      toast.error('No se pudo confirmar el movimiento.');
    } finally {
      setBusy(false);
    }
  };

  const handleReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) {
      toast.error('Indica un motivo de reverso (mínimo 3 caracteres).');
      return;
    }
    setBusy(true);
    try {
      if (tx) {
        await reverseTransaction(tx, reason);
        toast.success('Movimiento revertido. El balance se recalculó con auditoría.');
      } else if (pay) {
        await reversePayment(pay, reason);
        toast.success('Pago revertido. El balance volvió a reflejar el importe.');
      }
      onClose();
    } catch {
      toast.error('No se pudo revertir el movimiento.');
    } finally {
      setBusy(false);
    }
  };

  const handleCorrect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tx) return;
    const nextMinor = parseMoneyInputToMinor(editAmount);
    if (!nextMinor || nextMinor <= 0) {
      toast.error('Ingresa un importe válido mayor que cero.');
      return;
    }
    if (reason.trim().length < 3) {
      toast.error('Indica el motivo de la corrección auditada (mínimo 3 caracteres).');
      return;
    }
    setBusy(true);
    try {
      await correctTransaction(
        tx,
        {
          merchant: editMerchant,
          description: editDescription,
          amountMinor: nextMinor,
          category: editCategory,
          notes: editNotes,
        },
        reason,
      );
      toast.success('Corrección guardada y registrada en el historial de auditoría.');
      onClose();
    } catch {
      toast.error('No se pudo guardar la corrección.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleInstallment = async (targetNumber: number) => {
    if (!tx || isLegacyExpense) return;
    const nextPaid = targetNumber <= tx.installmentsPaid ? targetNumber - 1 : targetNumber;
    setBusy(true);
    try {
      await setInstallmentsPaid(tx, nextPaid);
      toast.success(`Cuotas pagadas: ${nextPaid} de ${tx.installmentCount}.`);
    } catch {
      toast.error('No se pudo actualizar el progreso de cuotas.');
    } finally {
      setBusy(false);
    }
  };

  const handleReceiptSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !tx || isLegacyExpense) return;
    const err = validateReceiptFile(file);
    if (err) {
      toast.error(err);
      return;
    }
    setReceiptBusy(true);
    try {
      await attachTransactionReceipt(tx, file);
      toast.success(
        tx.receipt
          ? 'Factura reemplazada correctamente.'
          : 'Factura adjuntada al movimiento.',
      );
    } catch (uploadErr) {
      const msg =
        uploadErr instanceof Error ? uploadErr.message : 'No se pudo subir la factura.';
      toast.error(msg);
    } finally {
      setReceiptBusy(false);
    }
  };

  const handleRemoveReceipt = async () => {
    if (!tx || !tx.receipt || isLegacyExpense) return;
    setReceiptBusy(true);
    try {
      await removeTransactionReceipt(tx);
      toast.success('Factura eliminada del movimiento.');
    } catch {
      toast.error('No se pudo eliminar la factura adjunta.');
    } finally {
      setReceiptBusy(false);
    }
  };

  const statusTone =
    entry.status === 'Contabilizado'
      ? 'text-emerald-700'
      : entry.status === 'Pendiente'
        ? 'text-amber-700'
        : 'text-slate-500';

  return (
    <Dialog open={Boolean(entry)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{entry.merchant}</DialogTitle>
          <DialogDescription>
            {entry.typeLabel} · {formatShortDate(entry.date)} · Período{' '}
            {formatPeriodLabel(entry.billingPeriod)}
          </DialogDescription>
        </DialogHeader>

        {/* Main summary */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">Importe registrado</p>
              <p
                className={`mt-0.5 font-mono text-2xl font-semibold tracking-tight tabular-nums ${
                  entry.status === 'Revertido'
                    ? 'text-slate-400 line-through'
                    : isNegative
                      ? 'text-emerald-700'
                      : 'text-slate-900'
                }`}
              >
                {isNegative ? '-' : ''}
                {formatCurrency(fromMinorUnits(entry.amountMinor), entry.currency)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Estado</p>
              <p className={`mt-0.5 text-sm font-semibold ${statusTone}`}>{entry.status}</p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-3 text-xs sm:grid-cols-2">
            <div>
              <span className="text-slate-500">Tarjeta: </span>
              <span className="font-medium text-slate-800">
                {card ? `${card.name} (•••• ${card.lastFour})` : 'Tarjeta eliminada'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Categoría: </span>
              <span className="font-medium text-slate-800">{entry.category}</span>
            </div>
            {pay && (
              <>
                <div>
                  <span className="text-slate-500">Método: </span>
                  <span className="font-medium text-slate-800">{pay.method}</span>
                </div>
                <div>
                  <span className="text-slate-500">Cuenta origen: </span>
                  <span className="font-medium text-slate-800">{pay.sourceAccount}</span>
                </div>
                {pay.reference && (
                  <div className="sm:col-span-2">
                    <span className="text-slate-500">Referencia: </span>
                    <span className="font-mono font-medium text-slate-800">{pay.reference}</span>
                  </div>
                )}
              </>
            )}
            <div className="sm:col-span-2">
              <span className="text-slate-500">Descripción: </span>
              <span className="text-slate-800">{entry.description}</span>
            </div>
            {(tx?.notes || pay?.notes) && (
              <div className="sm:col-span-2">
                <span className="text-slate-500">Observaciones: </span>
                <span className="text-slate-700">{tx?.notes || pay?.notes}</span>
              </div>
            )}
          </div>
        </div>

        {/* Factura / Comprobante adjunto */}
        {tx && !isLegacyExpense && (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2749]">
                <Paperclip className="h-3.5 w-3.5 text-[#1D63DC]" />
                Factura / Comprobante
              </h3>
              {tx.receipt?.isLocalPreview && (
                <span className="text-[10.5px] font-medium text-amber-700">
                  Vista previa local (modo demo)
                </span>
              )}
            </div>

            <input
              ref={receiptInputRef}
              type="file"
              accept={RECEIPT_UPLOAD_LIMITS.ACCEPT_ATTR}
              onChange={(e) => void handleReceiptSelected(e)}
              className="sr-only"
            />

            {tx.receipt ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-3 rounded-lg border border-blue-100 bg-blue-50/40 p-2.5">
                  {isImageReceipt(tx.receipt) ? (
                    <img
                      src={tx.receipt.downloadUrl}
                      alt={tx.receipt.fileName}
                      className="h-14 w-14 shrink-0 rounded-lg border border-blue-200/80 bg-white object-cover"
                    />
                  ) : (
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600">
                      <FileText className="h-6 w-6" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-xs font-semibold text-[#0F2749]"
                      title={tx.receipt.fileName}
                    >
                      {tx.receipt.fileName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {formatReceiptFileSize(tx.receipt.sizeBytes)} ·{' '}
                      {isImageReceipt(tx.receipt) ? 'Imagen' : 'Documento PDF'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={tx.receipt.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D63DC] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#154EB3]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Ver / Descargar
                  </a>
                  {tx.status !== 'Revertido' && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy || receiptBusy}
                        onClick={() => receiptInputRef.current?.click()}
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {receiptBusy ? 'Subiendo...' : 'Reemplazar'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy || receiptBusy}
                        onClick={() => void handleRemoveReceipt()}
                        className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Eliminar
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2.5">
                <span className="text-xs text-slate-500">
                  Sin factura adjunta (PDF, JPG, PNG o WebP · máx. 10 MB)
                </span>
                {tx.status !== 'Revertido' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy || receiptBusy}
                    onClick={() => receiptInputRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5 text-[#1D63DC]" />
                    {receiptBusy ? 'Subiendo...' : 'Adjuntar factura'}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Installment schedule */}
        {schedule.length > 1 && tx && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-800">
                Plan de cuotas ({tx.installmentsPaid}/{tx.installmentCount} pagadas)
              </h3>
              <span className="text-[11px] text-slate-500">
                El principal no se duplica con las cuotas
              </span>
            </div>
            <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-medium text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Cuota</th>
                    <th className="px-3 py-2">Período</th>
                    <th className="px-3 py-2">Vencimiento</th>
                    <th className="px-3 py-2 text-right">Monto</th>
                    <th className="px-3 py-2 text-right">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {schedule.map((row) => (
                    <tr key={row.number}>
                      <td className="px-3 py-2 font-medium text-slate-800">
                        {row.number}/{row.totalInstallments}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-600">{row.period}</td>
                      <td className="px-3 py-2 font-mono text-slate-600">
                        {formatShortDate(row.dueDate)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatCurrency(fromMinorUnits(row.amountMinor), tx.currency)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          disabled={busy || isLegacyExpense || tx.status === 'Revertido'}
                          onClick={() => void handleToggleInstallment(row.number)}
                          className={`text-xs font-medium cursor-pointer disabled:opacity-50 ${
                            row.paid ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          {row.paid ? 'Pagada' : 'Marcar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Action Modes */}
        {mode === 'view' && entry.status !== 'Revertido' && !isLegacyExpense && (
          <div className="flex flex-wrap gap-2">
            {entry.status === 'Pendiente' && (
              <Button variant="success" size="sm" disabled={busy} onClick={() => void handleConfirm()}>
                <CheckCircle2 className="h-4 w-4" />
                Confirmar como contabilizado
              </Button>
            )}
            {tx && (
              <Button variant="outline" size="sm" disabled={busy} onClick={() => setMode('correct')}>
                <Pencil className="h-4 w-4" />
                Corregir (auditado)
              </Button>
            )}
            <Button variant="outline" size="sm" disabled={busy} onClick={() => setMode('reverse')}>
              <RotateCcw className="h-4 w-4 text-red-600" />
              Revertir movimiento
            </Button>
          </div>
        )}

        {isLegacyExpense && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Registro histórico migrado de Fase 1 (solo lectura en el libro mayor auditado).
          </p>
        )}

        {/* Audited correction form */}
        {mode === 'correct' && tx && (
          <form onSubmit={(e) => void handleCorrect(e)} className="space-y-3 rounded-lg border border-slate-200 p-4">
            <h3 className="text-xs font-semibold text-slate-900">Corrección auditada</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="cor-merchant">Establecimiento</Label>
                <Input
                  id="cor-merchant"
                  value={editMerchant}
                  onChange={(e) => setEditMerchant(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cor-amount">Nuevo importe ({tx.currency})</Label>
                <Input
                  id="cor-amount"
                  type="text"
                  inputMode="decimal"
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="cor-desc">Descripción</Label>
                <Input
                  id="cor-desc"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cor-cat">Categoría</Label>
                <Select
                  id="cor-cat"
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value as ExpenseCategory)}
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="cor-reason">Motivo del cambio *</Label>
                <Input
                  id="cor-reason"
                  placeholder="Ej. Ajuste por cargo duplicado"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="cor-notes">Observaciones</Label>
                <Textarea
                  id="cor-notes"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setMode('view')}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={busy}>
                Guardar corrección
              </Button>
            </div>
          </form>
        )}

        {/* Audited reversal form */}
        {mode === 'reverse' && (
          <form onSubmit={(e) => void handleReverse(e)} className="space-y-3 rounded-lg border border-red-200 bg-red-50/40 p-4">
            <h3 className="text-xs font-semibold text-red-900">
              Confirmar reverso de {entry.kind === 'payment' ? 'pago' : 'movimiento'}
            </h3>
            <p className="text-xs text-slate-600">
              El registro no se borra: cambia a estado <strong>Revertido</strong> y deja de afectar
              el balance contabilizado.
            </p>
            <div className="space-y-1">
              <Label htmlFor="rev-reason">Motivo del reverso *</Label>
              <Input
                id="rev-reason"
                placeholder="Ej. Reembolso aprobado por el banco"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setMode('view')}>
                Cancelar
              </Button>
              <Button type="submit" variant="destructive" size="sm" disabled={busy}>
                Confirmar reverso
              </Button>
            </div>
          </form>
        )}

        {/* Audit log timeline */}
        {tx && !isLegacyExpense && auditEntries.length > 0 && (
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <History className="h-3.5 w-3.5 text-slate-500" />
              Historial de auditoría
            </div>
            <ul className="space-y-2 text-xs">
              {auditEntries.map((a) => (
                <li
                  key={a.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2"
                >
                  <div>
                    <p className="font-medium text-slate-800">{ACTION_LABELS[a.action]}</p>
                    <p className="text-slate-600">{a.reason}</p>
                    {typeof a.previousAmountMinor === 'number' &&
                      typeof a.newAmountMinor === 'number' &&
                      a.previousAmountMinor !== a.newAmountMinor && (
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          {formatCurrency(fromMinorUnits(a.previousAmountMinor), tx.currency)} →{' '}
                          {formatCurrency(fromMinorUnits(a.newAmountMinor), tx.currency)}
                        </p>
                      )}
                  </div>
                  <span className="shrink-0 font-mono text-[11px] text-slate-400">
                    {formatAuditTime(a.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
