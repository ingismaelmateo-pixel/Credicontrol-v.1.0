import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FileUp,
  History,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { subscribeToStatementAuditLog } from '../services/StatementService';
import type { CreditCard } from '../types/finance';
import {
  RECONCILIATION_STATUS_LABELS,
  STATEMENT_AUDIT_ACTION_LABELS,
  type ReconciliationStatus,
  type StatementAuditEntry,
  type StatementRecord,
  type UnidentifiedMovement,
} from '../types/statement';
import { fromMinorUnits, parseMoneyInputToMinor } from '../utils/calculations';
import {
  formatCurrency,
  formatPeriodLabel,
  formatShortDate,
  generateSafeId,
} from '../utils/finance';
import { computeUnidentifiedTotals, validatePdfFile } from '../utils/statements';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Input } from './ui/input';
import { Label, Select } from './ui/label';

interface StatementDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  statement: StatementRecord | null;
  card: CreditCard | null;
  systemBalanceAtCutoffMinor: number;
}

function formatDateTime(ts: unknown): string {
  if (!ts) return '—';
  let date: Date | null = null;
  if (typeof (ts as { toDate?: () => Date })?.toDate === 'function') {
    date = (ts as { toDate: () => Date }).toDate();
  } else if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    if (!Number.isNaN(parsed)) date = new Date(parsed);
  }
  if (!date) return '—';
  return date.toLocaleString('es-DO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function StatementDetailModal({
  open,
  onOpenChange,
  statement,
  card,
  systemBalanceAtCutoffMinor,
}: StatementDetailModalProps) {
  const {
    user,
    isDemoMode,
    localStatementAuditLog,
    updateStatementReconciliation,
    saveStatementUnidentifiedItems,
    attachStatementFile,
    removeStatementFile,
  } = useApp();

  const [auditEntries, setAuditEntries] = useState<StatementAuditEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [statusReason, setStatusReason] = useState('');

  // Unidentified item form state
  const [showAddItem, setShowAddItem] = useState(false);
  const [newDesc, setNewDesc] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newDir, setNewDir] = useState<'charge' | 'credit'>('charge');
  const [newNotes, setNewNotes] = useState('');

  useEffect(() => {
    if (!open || !statement) {
      setAuditEntries([]);
      return;
    }
    setNewDate(statement.cutoffDate);
    setStatusReason('');
    setShowAddItem(false);

    if (isDemoMode || !user?.uid) {
      const list = [...(localStatementAuditLog[statement.id] || [])].sort((a, b) => {
        const msA = typeof a.createdAt === 'string' ? Date.parse(a.createdAt) : 0;
        const msB = typeof b.createdAt === 'string' ? Date.parse(b.createdAt) : 0;
        return msB - msA;
      });
      setAuditEntries(list);
      return;
    }

    return subscribeToStatementAuditLog(user.uid, statement.id, setAuditEntries);
  }, [isDemoMode, localStatementAuditLog, open, statement, user?.uid]);

  if (!statement || !card) return null;

  const isReconciled = statement.reconciliationStatus === 'reconciled';
  const currency = statement.currency;
  const fmt = (minor: number | null | undefined) =>
    minor === null || minor === undefined ? 'No ingresado' : formatCurrency(fromMinorUnits(minor), currency);

  const liveDiffMinor = statement.bankBalanceAtCutoffMinor - systemBalanceAtCutoffMinor;
  const unidentifiedTotals = computeUnidentifiedTotals(statement.unidentifiedItems);
  const unexplainedMinor = liveDiffMinor - unidentifiedTotals.netMinor;
  const snapshot = statement.reconciledSnapshot;

  const handleStatusChange = async (nextStatus: ReconciliationStatus) => {
    const defaultReason =
      nextStatus === 'reconciled'
        ? 'Conciliación cerrada y respaldada con instantánea histórica'
        : nextStatus === 'in_review'
          ? 'Marcado en investigación de diferencias'
          : 'Reabierto para revisión adicional';
    setBusy(true);
    try {
      await updateStatementReconciliation(
        statement,
        nextStatus,
        systemBalanceAtCutoffMinor,
        statusReason.trim() || defaultReason,
      );
      toast.success(`Estado actualizado a ${RECONCILIATION_STATUS_LABELS[nextStatus]}.`);
      setStatusReason('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo actualizar la conciliación.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddUnidentified = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedDesc = newDesc.trim();
    const amtMinor = parseMoneyInputToMinor(newAmount);
    if (!trimmedDesc) {
      toast.error('Describe la partida no identificada.');
      return;
    }
    if (!newDate) {
      toast.error('Selecciona la fecha del cargo o crédito.');
      return;
    }
    if (amtMinor === null || amtMinor <= 0) {
      toast.error('Ingresa un importe válido mayor a 0.');
      return;
    }

    const item: UnidentifiedMovement = {
      id: generateSafeId('ui'),
      description: trimmedDesc.slice(0, 160),
      date: newDate,
      amountMinor: amtMinor,
      direction: newDir,
      status: 'pending_investigation',
      notes: newNotes.trim().slice(0, 240),
    };

    setBusy(true);
    try {
      await saveStatementUnidentifiedItems(
        statement,
        [...statement.unidentifiedItems, item],
        `Partida agregada: ${trimmedDesc}`,
      );
      setNewDesc('');
      setNewAmount('');
      setNewNotes('');
      setShowAddItem(false);
      toast.success('Partida no identificada registrada (sin alterar tus movimientos).');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar la partida.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleItemStatus = async (itemId: string) => {
    const next = statement.unidentifiedItems.map((it) =>
      it.id === itemId
        ? {
            ...it,
            status:
              it.status === 'pending_investigation'
                ? ('resolved' as const)
                : ('pending_investigation' as const),
          }
        : it,
    );
    const target = next.find((it) => it.id === itemId);
    setBusy(true);
    try {
      await saveStatementUnidentifiedItems(
        statement,
        next,
        `Partida "${target?.description ?? ''}" marcada como ${target?.status === 'resolved' ? 'resuelta' : 'en investigación'}`,
      );
      toast.success('Estado de la partida actualizado.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo actualizar la partida.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveItem = async (itemId: string) => {
    const target = statement.unidentifiedItems.find((it) => it.id === itemId);
    const next = statement.unidentifiedItems.filter((it) => it.id !== itemId);
    setBusy(true);
    try {
      await saveStatementUnidentifiedItems(
        statement,
        next,
        `Partida removida: ${target?.description ?? itemId}`,
      );
      toast.success('Partida eliminada de la lista.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar la partida.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validatePdfFile(file);
    if (err) {
      toast.error(err);
      return;
    }
    setPdfBusy(true);
    try {
      await attachStatementFile(statement, file);
      toast.success(
        isDemoMode
          ? 'PDF cargado como vista previa local.'
          : 'PDF adjuntado de forma privada en Supabase Storage.',
      );
    } catch (uploadErr) {
      toast.error(uploadErr instanceof Error ? uploadErr.message : 'No se pudo subir el PDF.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleRemovePdf = async () => {
    setPdfBusy(true);
    try {
      await removeStatementFile(statement);
      toast.success('Documento PDF removido.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo eliminar el PDF.');
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>
              {card.name} — {formatPeriodLabel(statement.period)}
            </DialogTitle>
            <span
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ${
                isReconciled
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : statement.reconciliationStatus === 'in_review'
                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              {isReconciled ? (
                <Lock className="h-3 w-3" />
              ) : (
                <AlertCircle className="h-3 w-3" />
              )}
              {RECONCILIATION_STATUS_LABELS[statement.reconciliationStatus]}
            </span>
          </div>
          <DialogDescription>
            {card.bank} (•••• {card.lastFour}) · Ciclo {formatShortDate(statement.cycleStartDate)} al{' '}
            {formatShortDate(statement.cutoffDate)} · Vence {formatShortDate(statement.dueDate)} ·{' '}
            {statement.datesConfirmedFromBank
              ? 'Fechas oficiales del banco'
              : 'Fechas estimadas'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Immutable Reconciled Snapshot */}
          {snapshot && (
            <section className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-emerald-950">
                  <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  Respaldo histórico conciliado (instantánea inmutable)
                </h3>
                <span className="text-xs text-emerald-800">
                  Capturado: {formatDateTime(snapshot.capturedAt)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-emerald-800/80">Balance banco (corte)</p>
                  <p className="font-mono font-semibold text-emerald-950 tabular-nums">
                    {fmt(snapshot.bankBalanceAtCutoffMinor)}
                  </p>
                </div>
                <div>
                  <p className="text-emerald-800/80">Balance sistema (corte)</p>
                  <p className="font-mono font-semibold text-emerald-950 tabular-nums">
                    {fmt(snapshot.systemBalanceAtCutoffMinor)}
                  </p>
                </div>
                <div>
                  <p className="text-emerald-800/80">Pago mínimo oficial</p>
                  <p className="font-mono font-medium text-emerald-950 tabular-nums">
                    {fmt(snapshot.minimumPaymentMinor)}
                  </p>
                </div>
                <div>
                  <p className="text-emerald-800/80">Pago total (sin intereses)</p>
                  <p className="font-mono font-medium text-emerald-950 tabular-nums">
                    {fmt(snapshot.fullPaymentToAvoidInterestMinor)}
                  </p>
                </div>
              </div>
              {snapshot.systemBalanceAtCutoffMinor !== systemBalanceAtCutoffMinor && (
                <p className="border-t border-emerald-200/80 pt-2 text-xs text-amber-900">
                  Nota: el cálculo actual del sistema para este rango es{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {fmt(systemBalanceAtCutoffMinor)}
                  </span>{' '}
                  (cambió tras el cierre), pero el respaldo histórico original se mantiene intacto.
                </p>
              )}
            </section>
          )}

          {/* Live comparison summary */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Balance al corte (banco)</p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {fmt(statement.bankBalanceAtCutoffMinor)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="text-xs text-slate-500">Balance al corte (sistema)</p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {fmt(systemBalanceAtCutoffMinor)}
              </p>
            </div>
            <div
              className={`rounded-lg border p-3 ${
                unexplainedMinor === 0
                  ? 'border-emerald-200 bg-emerald-50/50'
                  : 'border-amber-200 bg-amber-50/50'
              }`}
            >
              <p className="text-xs text-slate-600">Diferencia sin explicar</p>
              <p className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                {unexplainedMinor > 0 ? '+' : ''}
                {fmt(unexplainedMinor)}
              </p>
            </div>
          </section>

          {/* PDF Document Section */}
          <section className="rounded-lg border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <FileText className="h-4 w-4 text-slate-600" />
                Documento PDF del estado de cuenta
              </h3>
              {isDemoMode && (
                <span className="text-xs font-medium text-amber-700">
                  Vista previa local (sesión demo)
                </span>
              )}
            </div>

            {statement.attachment ? (
              <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {statement.attachment.fileName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatBytes(statement.attachment.sizeBytes)} · Subido{' '}
                    {formatDateTime(statement.attachment.uploadedAt)}
                    {statement.attachment.isLocalPreview ? ' · Solo en esta pestaña' : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={statement.attachment.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir PDF
                  </a>
                  <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
                    <FileUp className="h-3.5 w-3.5" />
                    Reemplazar
                    <input
                      type="file"
                      accept="application/pdf,.pdf"
                      className="sr-only"
                      disabled={pdfBusy}
                      onChange={(e) => void handleUploadPdf(e)}
                    />
                  </label>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 px-2.5 text-xs text-red-700 hover:bg-red-50"
                    disabled={pdfBusy}
                    onClick={() => void handleRemovePdf()}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-start justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50/70 p-3 sm:flex-row sm:items-center">
                <p className="text-xs text-slate-600">
                  Adjunta el PDF privado emitido por {card.bank} (máx. 15 MB). Solo tu cuenta podrá
                  acceder a este archivo.
                </p>
                <label className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800">
                  <FileUp className="h-3.5 w-3.5" />
                  {pdfBusy ? 'Subiendo...' : 'Subir PDF'}
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    className="sr-only"
                    disabled={pdfBusy}
                    onChange={(e) => void handleUploadPdf(e)}
                  />
                </label>
              </div>
            )}
          </section>

          {/* Unidentified Movements Manager */}
          <section className="rounded-lg border border-slate-200 p-4 space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900">
                  Partidas no identificadas ({statement.unidentifiedItems.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Registra cargos o abonos que aparecen en el banco pero aún no en tus movimientos,
                  sin alterar tu historial original.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                className="h-8 shrink-0 self-start text-xs whitespace-nowrap"
                onClick={() => setShowAddItem((v) => !v)}
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar partida
              </Button>
            </div>

            {showAddItem && (
              <form
                onSubmit={(e) => void handleAddUnidentified(e)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="ui-desc">Descripción</Label>
                    <Input
                      id="ui-desc"
                      placeholder="Ej.: Cargo de seguro no reconocido"
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ui-date">Fecha</Label>
                    <Input
                      id="ui-date"
                      type="date"
                      value={newDate}
                      onChange={(e) => setNewDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ui-dir">Tipo</Label>
                    <Select
                      id="ui-dir"
                      value={newDir}
                      onChange={(e) =>
                        setNewDir(e.target.value === 'credit' ? 'credit' : 'charge')
                      }
                    >
                      <option value="charge">Cargo (+)</option>
                      <option value="credit">Crédito / abono (-)</option>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ui-amount">Importe ({currency})</Label>
                    <Input
                      id="ui-amount"
                      type="text"
                      inputMode="decimal"
                      placeholder="0.00"
                      className="font-mono tabular-nums"
                      value={newAmount}
                      onChange={(e) => setNewAmount(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ui-notes">Notas</Label>
                    <Input
                      id="ui-notes"
                      placeholder="Referencia o seguimiento..."
                      value={newNotes}
                      onChange={(e) => setNewNotes(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 text-xs"
                    onClick={() => setShowAddItem(false)}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" variant="primary" className="h-8 text-xs" disabled={busy}>
                    Guardar partida
                  </Button>
                </div>
              </form>
            )}

            {statement.unidentifiedItems.length === 0 ? (
              <p className="py-2 text-xs text-slate-500">
                No hay partidas no identificadas registradas para este estado de cuenta.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-md border border-slate-200">
                {statement.unidentifiedItems.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {item.description}
                        </p>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                            item.status === 'resolved'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {item.status === 'resolved' ? 'Resuelto' : 'En investigación'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {formatShortDate(item.date)}
                        {item.notes ? ` · ${item.notes}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          item.direction === 'credit' ? 'text-emerald-700' : 'text-slate-900'
                        }`}
                      >
                        {item.direction === 'credit' ? '-' : '+'}
                        {fmt(item.amountMinor)}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleItemStatus(item.id)}
                        className="rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {item.status === 'resolved' ? 'Reabrir' : 'Resolver'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label="Eliminar partida"
                        onClick={() => void handleRemoveItem(item.id)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Reconciliation Actions */}
          <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Control de conciliación</h3>
            <div className="space-y-2">
              <Label htmlFor="detail-reason">Nota o motivo (opcional, queda en auditoría)</Label>
              <Input
                id="detail-reason"
                type="text"
                placeholder="Ej.: Verificado contra PDF oficial del banco"
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {!isReconciled ? (
                <>
                  {statement.reconciliationStatus !== 'in_review' && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void handleStatusChange('in_review')}
                    >
                      <Clock className="h-4 w-4 text-amber-600" />
                      Marcar en investigación
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="primary"
                    disabled={busy}
                    onClick={() => void handleStatusChange('reconciled')}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Cerrar y conciliar (respaldar snapshot)
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void handleStatusChange('in_review')}
                >
                  <RotateCcw className="h-4 w-4 text-slate-600" />
                  Reabrir para revisión
                </Button>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Conciliar no modifica ni elimina consumos ni pagos originales; congela una copia
              histórica y bloquea la eliminación accidental del estado de cuenta.
            </p>
          </section>

          {/* Audit Timeline */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <History className="h-4 w-4 text-slate-600" />
              Historial de auditoría ({auditEntries.length})
            </h3>
            {auditEntries.length === 0 ? (
              <p className="text-xs text-slate-500">Sin eventos registrados aún.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {auditEntries.map((entry) => (
                  <li key={entry.id} className="px-3.5 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        {STATEMENT_AUDIT_ACTION_LABELS[entry.action] || entry.action}
                      </span>
                      <span className="text-slate-400">{formatDateTime(entry.createdAt)}</span>
                    </div>
                    <p className="mt-0.5 text-slate-600">{entry.reason}</p>
                    {(entry.previousStatus !== undefined || entry.newStatus !== undefined) &&
                      entry.previousStatus !== entry.newStatus && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Estado:{' '}
                          {entry.previousStatus
                            ? RECONCILIATION_STATUS_LABELS[entry.previousStatus]
                            : '—'}{' '}
                          →{' '}
                          {entry.newStatus
                            ? RECONCILIATION_STATUS_LABELS[entry.newStatus]
                            : '—'}
                        </p>
                      )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
