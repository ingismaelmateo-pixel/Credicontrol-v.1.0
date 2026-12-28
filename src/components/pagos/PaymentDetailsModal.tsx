import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Paperclip,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import type { CreditCard } from '../../types/finance';
import { RECEIPT_UPLOAD_LIMITS, type LedgerPayment } from '../../types/transaction';
import { useApp } from '../../context/AppContext';
import { fromMinorUnits } from '../../utils/calculations';
import { formatCurrency, formatPeriodLabel, formatShortDate } from '../../utils/finance';
import {
  formatReceiptFileSize,
  isImageReceipt,
  validateReceiptFile,
} from '../../utils/receipts';
import { InlineCardBrandChip } from '../consumos/CategoryVisuals';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';

interface PaymentDetailsModalProps {
  payment: LedgerPayment | null;
  card?: CreditCard;
  onClose: () => void;
  onConfirmPayment: (payment: LedgerPayment) => Promise<void>;
  onRequestReverse: (payment: LedgerPayment) => void;
}

export function PaymentDetailsModal({
  payment,
  card,
  onClose,
  onConfirmPayment,
  onRequestReverse,
}: PaymentDetailsModalProps) {
  const { attachPaymentReceipt, removePaymentReceipt } = useApp();
  const receiptInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [receiptBusy, setReceiptBusy] = useState(false);

  if (!payment) return null;

  const statusTone =
    payment.status === 'Contabilizado'
      ? 'text-emerald-700'
      : payment.status === 'Pendiente'
        ? 'text-amber-700'
        : 'text-slate-500';
  const statusLabel =
    payment.status === 'Contabilizado' ? 'Completado' : payment.status;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirmPayment(payment);
      toast.success('Pago confirmado y aplicado al balance.');
    } catch {
      toast.error('No se pudo confirmar el pago.');
    } finally {
      setBusy(false);
    }
  };

  const handleReceiptSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateReceiptFile(file);
    if (err) {
      toast.error(err);
      return;
    }
    setReceiptBusy(true);
    try {
      await attachPaymentReceipt(payment, file);
      toast.success(
        payment.receipt
          ? 'Factura de pago reemplazada correctamente.'
          : 'Factura de pago adjuntada correctamente.',
      );
    } catch (uploadErr) {
      const msg =
        uploadErr instanceof Error ? uploadErr.message : 'No se pudo subir el comprobante.';
      toast.error(msg);
    } finally {
      setReceiptBusy(false);
    }
  };

  const handleRemoveReceipt = async () => {
    if (!payment.receipt) return;
    setReceiptBusy(true);
    try {
      await removePaymentReceipt(payment);
      toast.success('Factura de pago eliminada.');
    } catch {
      toast.error('No se pudo eliminar la factura adjunta.');
    } finally {
      setReceiptBusy(false);
    }
  };

  return (
    <Dialog open={Boolean(payment)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[#0F2749]">
            {card && <InlineCardBrandChip brand={card.brand} />}
            <span>
              Pago a {card ? `${card.name} (•••• ${card.lastFour})` : 'tarjeta'}
            </span>
          </DialogTitle>
          <DialogDescription>
            {payment.method} · {formatShortDate(payment.date)} · Período{' '}
            {formatPeriodLabel(payment.billingPeriod)}
          </DialogDescription>
        </DialogHeader>

        {/* Summary Card */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500">Importe pagado</p>
              <p
                className={`mt-0.5 font-mono text-2xl font-bold tracking-tight tabular-nums ${
                  payment.status === 'Revertido'
                    ? 'text-slate-400 line-through'
                    : 'text-[#0F2749]'
                }`}
              >
                {formatCurrency(fromMinorUnits(payment.amountMinor), payment.currency)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">Estado</p>
              <p className={`mt-0.5 text-sm font-semibold ${statusTone}`}>{statusLabel}</p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-3 text-xs sm:grid-cols-2">
            <div>
              <span className="text-slate-500">Método: </span>
              <span className="font-medium text-slate-800">{payment.method}</span>
            </div>
            <div>
              <span className="text-slate-500">Cuenta origen: </span>
              <span className="font-medium text-slate-800">{payment.sourceAccount}</span>
            </div>
            <div className="sm:col-span-2">
              <span className="text-slate-500">Referencia: </span>
              <span className="font-mono font-medium text-slate-800">
                {payment.reference || '—'}
              </span>
            </div>
            {payment.notes && (
              <div className="sm:col-span-2">
                <span className="text-slate-500">Observaciones: </span>
                <span className="text-slate-700">{payment.notes}</span>
              </div>
            )}
          </div>
        </div>

        {/* Factura / Comprobante de pago */}
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2749]">
              <Paperclip className="h-3.5 w-3.5 text-[#1D63DC]" />
              Factura / Comprobante de pago
            </h3>
            {payment.receipt?.isLocalPreview && (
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

          {payment.receipt ? (
            <div className="space-y-2.5">
              <div className="flex items-center gap-3 rounded-lg border border-blue-100 bg-blue-50/40 p-2.5">
                {isImageReceipt(payment.receipt) ? (
                  <img
                    src={payment.receipt.downloadUrl}
                    alt={payment.receipt.fileName}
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
                    title={payment.receipt.fileName}
                  >
                    {payment.receipt.fileName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {formatReceiptFileSize(payment.receipt.sizeBytes)} ·{' '}
                    {isImageReceipt(payment.receipt) ? 'Imagen' : 'Documento PDF'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={payment.receipt.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1D63DC] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#154EB3]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Ver / Descargar
                </a>
                {payment.status !== 'Revertido' && (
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
              {payment.status !== 'Revertido' && (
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

        {/* Footer actions */}
        {payment.status !== 'Revertido' && (
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {payment.status === 'Pendiente' && (
              <Button
                type="button"
                variant="success"
                size="sm"
                disabled={busy || receiptBusy}
                onClick={() => void handleConfirm()}
              >
                <CheckCircle2 className="h-4 w-4" />
                Confirmar pago
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy || receiptBusy}
              onClick={() => {
                onClose();
                onRequestReverse(payment);
              }}
            >
              <RotateCcw className="h-4 w-4 text-rose-600" />
              Revertir pago
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
