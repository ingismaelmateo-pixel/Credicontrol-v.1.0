import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  History,
  Lock,
  Repeat,
  Save,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { subscribeToIncomeAuditLog } from '../services/PlanningService';
import { CURRENCIES, type Currency } from '../types/finance';
import {
  INCOME_CATEGORIES,
  INCOME_FREQUENCIES,
  type IncomeAuditEntry,
  type IncomeCategory,
  type IncomeFrequency,
  type IncomeRecord,
  type IncomeStatus,
} from '../types/planning';
import { fromMinorUnits, parseMoneyInputToMinor } from '../utils/calculations';
import { formatConsumoCompactMoney } from '../utils/consumosView';
import { formatCurrency, formatShortDate, generateSafeId, getTodayIso } from '../utils/finance';
import { validateIncomeForm } from '../utils/planning';
import { INCOME_CATEGORY_META, IncomeCategoryBadge } from './ingresos/IncomeCategoryVisuals';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog';

interface IncomeFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingIncome?: IncomeRecord | null;
  defaultCurrency?: Currency;
  defaultCategory?: IncomeCategory;
}

const AUDIT_ACTION_LABELS: Record<IncomeAuditEntry['action'], string> = {
  created: 'Creado',
  updated: 'Editado',
  received: 'Marcado recibido',
  reconciled: 'Conciliado',
};

function formatAuditDate(ts: unknown): string {
  if (!ts) return 'Reciente';
  if (typeof (ts as { toDate?: () => Date })?.toDate === 'function') {
    const d = (ts as { toDate: () => Date }).toDate();
    return d.toLocaleString('es-DO', { dateStyle: 'short', timeStyle: 'short' });
  }
  if (typeof ts === 'string') {
    const ms = Date.parse(ts);
    if (!Number.isNaN(ms)) {
      return new Date(ms).toLocaleString('es-DO', { dateStyle: 'short', timeStyle: 'short' });
    }
  }
  return 'Reciente';
}

export function IncomeForm({
  open,
  onOpenChange,
  editingIncome,
  defaultCurrency = 'DOP',
  defaultCategory = 'Salario',
}: IncomeFormProps) {
  const { user, isDemoMode, localIncomeAuditLog, saveIncome } = useApp();

  const [name, setName] = useState('');
  const [category, setCategory] = useState<IncomeCategory>(defaultCategory);
  const [amountRaw, setAmountRaw] = useState('');
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [date, setDate] = useState(getTodayIso());
  const [frequency, setFrequency] = useState<IncomeFrequency>('Mensual');
  const [status, setStatus] = useState<IncomeStatus>('Recibido');
  const [reconciled, setReconciled] = useState(false);
  const [description, setDescription] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateSafeId('inc'));
  const [remoteAudit, setRemoteAudit] = useState<IncomeAuditEntry[]>([]);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setReason('');
    setIdempotencyKey(generateSafeId('inc'));
    if (editingIncome) {
      setName(editingIncome.name);
      setCategory(editingIncome.category);
      setAmountRaw(fromMinorUnits(editingIncome.amountMinor).toFixed(2));
      setCurrency(editingIncome.currency);
      setDate(editingIncome.date);
      setFrequency(editingIncome.frequency);
      setStatus(editingIncome.status);
      setReconciled(editingIncome.reconciled);
      setDescription(editingIncome.description);
    } else {
      setName('');
      setCategory(defaultCategory);
      setAmountRaw('');
      setCurrency(defaultCurrency);
      setDate(getTodayIso());
      setFrequency(defaultCategory === 'Salario' ? 'Mensual' : 'Único');
      setStatus('Recibido');
      setReconciled(false);
      setDescription('');
    }
  }, [defaultCategory, defaultCurrency, editingIncome, open]);

  useEffect(() => {
    if (!open || !editingIncome || isDemoMode || !user?.uid) {
      setRemoteAudit([]);
      return;
    }
    const unsub = subscribeToIncomeAuditLog(user.uid, editingIncome.id, setRemoteAudit);
    return unsub;
  }, [editingIncome, isDemoMode, open, user?.uid]);

  const auditEntries = editingIncome
    ? isDemoMode
      ? localIncomeAuditLog[editingIncome.id] || []
      : remoteAudit
    : [];

  const liveAmountMinor = useMemo(() => {
    const parsed = parseMoneyInputToMinor(amountRaw);
    return parsed !== null && parsed > 0 ? parsed : 0;
  }, [amountRaw]);

  const currencyPrefix = currency === 'DOP' ? 'RD$' : 'US$';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const { errors: validationErrors, amountMinor } = validateIncomeForm({
      name,
      category,
      amountRaw,
      currency,
      date,
      frequency,
      status,
      description,
    });

    if (editingIncome && !reason.trim()) {
      validationErrors.reason = 'Indica el motivo del cambio para mantener la auditoría.';
    }

    if (Object.keys(validationErrors).length > 0 || amountMinor === null) {
      setErrors(validationErrors);
      toast.error('Revisa los campos marcados antes de guardar.');
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      const effectiveReconciled = status === 'Recibido' ? reconciled : false;
      const result = await saveIncome(
        {
          name,
          category,
          amountMinor,
          currency,
          date,
          frequency,
          description,
          status,
          reconciled: effectiveReconciled,
          idempotencyKey,
        },
        editingIncome ?? undefined,
        editingIncome ? reason.trim() : undefined,
      );

      if (result.duplicate) {
        toast.info('Este ingreso ya fue registrado anteriormente.');
      } else if (editingIncome) {
        toast.success('Ingreso actualizado y auditado.');
      } else {
        toast.success(
          status === 'Recibido'
            ? 'Ingreso registrado como recibido en tu control financiero.'
            : 'Ingreso pendiente registrado (aún no suma al dinero disponible).',
        );
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo guardar el ingreso.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92dvh] max-w-xl flex-col overflow-hidden border-slate-200/80 p-0 shadow-2xl sm:p-0 [&>button]:text-white/90 [&>button]:hover:bg-white/15 [&>button]:hover:text-white">
        {/* Navy-Blue Gradient Header matching cohesive palette */}
        <div className="shrink-0 bg-gradient-to-r from-[#091C3B] via-[#123882] to-[#1D63DC] px-5 py-4 text-white sm:px-6">
          <div className="flex items-center gap-3 pr-8">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <TrendingUp className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-bold tracking-tight text-white">
                {editingIncome ? 'Editar ingreso' : 'Nuevo Ingreso'}
              </DialogTitle>
              <DialogDescription className="text-xs text-blue-100/90">
                {editingIncome
                  ? 'Cada ajuste queda respaldado en el historial de auditoría.'
                  : 'Registra tu ingreso y visualiza al instante su impacto en tu disponibilidad.'}
              </DialogDescription>
            </div>
          </div>

          {/* Dynamic Live Preview Strip */}
          <div className="mt-3.5 rounded-xl bg-white/10 p-3 ring-1 ring-white/15">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <IncomeCategoryBadge category={category} compact />
                <span className="truncate text-xs font-semibold text-white">
                  {name.trim() || 'Ingreso sin título'}
                </span>
              </div>
              {status === 'Recibido' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100 ring-1 ring-emerald-300/40">
                  <CheckCircle2 className="h-3 w-3" />
                  Suma al disponible
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/25 px-2.5 py-0.5 text-[11px] font-bold text-amber-100 ring-1 ring-amber-300/40">
                  <Clock className="h-3 w-3" />
                  Pendiente de recibir
                </span>
              )}
            </div>

            <div className="mt-2.5 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[10.5px] font-medium uppercase tracking-wide text-blue-100/80">
                  Monto proyectado
                </p>
                <p className="font-mono text-2xl font-extrabold leading-tight text-white tabular-nums">
                  {formatConsumoCompactMoney(liveAmountMinor, currency)}
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-semibold text-blue-100">
                <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1">
                  <Repeat className="h-3 w-3" />
                  {frequency}
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1">
                  <Calendar className="h-3 w-3" />
                  {date ? formatShortDate(date) : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Body + Sticky Footer */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="flex min-h-0 flex-1 flex-col bg-[#F8FAFC]"
        >
          <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-4 sm:px-6">
            {/* Section 1: Interactive Category Chips */}
            <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <p className="text-xs font-bold text-[#0F2749]">
                Tipo de ingreso <span className="text-rose-500">*</span>
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {INCOME_CATEGORIES.map((cat) => {
                  const meta = INCOME_CATEGORY_META[cat];
                  const Icon = meta.Icon;
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? meta.activeChipClass
                          : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-blue-300 hover:bg-white'
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${active ? meta.iconClass : 'text-slate-400'}`} />
                      <span className="truncate">{meta.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
              {errors.category && <p className="text-[11px] text-rose-600">{errors.category}</p>}
            </div>

            {/* Section 2: Name + Amount & Currency */}
            <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="space-y-1">
                <label htmlFor="inc-name" className="block text-xs font-semibold text-[#0F2749]">
                  Nombre del ingreso <span className="text-rose-500">*</span>
                </label>
                <input
                  id="inc-name"
                  type="text"
                  placeholder="Ej. Sueldo mensual, Servicios profesionales..."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-9.5 w-full rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 text-sm font-medium text-[#0F2749] placeholder:font-normal placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                {errors.name && <p className="text-[11px] text-rose-600">{errors.name}</p>}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1.6fr_1fr]">
                <div className="space-y-1">
                  <label htmlFor="inc-amount" className="block text-xs font-semibold text-[#0F2749]">
                    Monto <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex h-10 overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50/60 focus-within:border-[#1D63DC] focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20">
                    <span className="flex items-center border-r border-slate-200 bg-[#0F2749] px-3 font-mono text-xs font-bold text-white">
                      {currencyPrefix}
                    </span>
                    <input
                      id="inc-amount"
                      type="text"
                      inputMode="decimal"
                      placeholder="0.00"
                      value={amountRaw}
                      onChange={(e) => setAmountRaw(e.target.value)}
                      className="w-full min-w-0 bg-transparent px-3 font-mono text-base font-extrabold text-[#0F2749] tabular-nums placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
                    />
                  </div>
                  {errors.amount && <p className="text-[11px] text-rose-600">{errors.amount}</p>}
                </div>

                <div className="space-y-1">
                  <span className="block text-xs font-semibold text-[#0F2749]">Moneda</span>
                  <div className="grid h-10 grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
                    {CURRENCIES.map((cur) => (
                      <button
                        key={cur}
                        type="button"
                        disabled={Boolean(editingIncome)}
                        onClick={() => setCurrency(cur)}
                        className={`rounded-lg text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                          currency === cur
                            ? 'bg-[#1D63DC] text-white shadow-2xs'
                            : 'text-slate-600 hover:bg-white hover:text-[#0F2749]'
                        }`}
                      >
                        {cur}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Section 3: Date, Frequency & Status */}
            <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="inc-date" className="block text-xs font-semibold text-[#0F2749]">
                    Fecha <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="inc-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="h-9.5 w-full rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 text-sm font-medium text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {errors.date && <p className="text-[11px] text-rose-600">{errors.date}</p>}
                </div>

                <div className="space-y-1">
                  <label htmlFor="inc-frequency" className="block text-xs font-semibold text-[#0F2749]">
                    Frecuencia
                  </label>
                  <select
                    id="inc-frequency"
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as IncomeFrequency)}
                    className="h-9.5 w-full rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 text-sm font-medium text-[#0F2749] focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                  >
                    {INCOME_FREQUENCIES.map((freq) => (
                      <option key={freq} value={freq}>
                        {freq}
                      </option>
                    ))}
                  </select>
                  {errors.frequency && (
                    <p className="text-[11px] text-rose-600">{errors.frequency}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#0F2749]">Estado</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setStatus('Recibido')}
                    className={`flex h-9.5 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      status === 'Recibido'
                        ? 'border-emerald-500 bg-[#DCFCE7] text-[#15803D] ring-2 ring-emerald-500/20'
                        : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Recibido
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatus('Pendiente');
                      setReconciled(false);
                    }}
                    className={`flex h-9.5 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      status === 'Pendiente'
                        ? 'border-amber-500 bg-amber-100 text-amber-800 ring-2 ring-amber-500/20'
                        : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-white'
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    Pendiente
                  </button>
                </div>
              </div>

              {status === 'Recibido' && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-blue-200/80 bg-blue-50/55 px-3 py-2.5 text-xs text-[#1E3A8A]">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-blue-300 text-[#1D63DC] focus:ring-blue-500"
                    checked={reconciled}
                    onChange={(e) => setReconciled(e.target.checked)}
                  />
                  <span>
                    <span className="font-bold text-[#0F2749]">Marcar como conciliado</span>
                    <span className="mt-0.5 block text-[11px] text-slate-600">
                      Protege este ingreso contra eliminación accidental.
                    </span>
                  </span>
                </label>
              )}
            </div>

            {/* Section 4: Description & Edit Audit Reason */}
            <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
              <div className="space-y-1">
                <label htmlFor="inc-desc" className="block text-xs font-semibold text-[#0F2749]">
                  Descripción (opcional)
                </label>
                <textarea
                  id="inc-desc"
                  rows={2}
                  placeholder="Detalle adicional, cliente o referencia del ingreso..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                {errors.description && (
                  <p className="text-[11px] text-rose-600">{errors.description}</p>
                )}
              </div>

              {editingIncome && (
                <div className="space-y-1">
                  <label htmlFor="inc-reason" className="block text-xs font-semibold text-[#0F2749]">
                    Motivo de la modificación (auditoría) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="inc-reason"
                    type="text"
                    placeholder="Ej. Ajuste por retención o confirmación de depósito"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="h-9.5 w-full rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  {errors.reason && <p className="text-[11px] text-rose-600">{errors.reason}</p>}
                </div>
              )}
            </div>

            {editingIncome && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-[#0F2749]">
                  <History className="h-3.5 w-3.5 text-[#1D63DC]" />
                  Historial de auditoría
                  {editingIncome.reconciled && (
                    <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                      <Lock className="h-3 w-3" />
                      Conciliado
                    </span>
                  )}
                </div>
                {auditEntries.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Sin cambios posteriores registrados para {formatShortDate(editingIncome.date)}.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {auditEntries.map((entry) => (
                      <li
                        key={entry.id}
                        className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#0F2749]">
                            {AUDIT_ACTION_LABELS[entry.action] || entry.action}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {formatAuditDate(entry.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-slate-600">{entry.reason}</p>
                        {typeof entry.newAmountMinor === 'number' && (
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                            {typeof entry.previousAmountMinor === 'number'
                              ? `${formatCurrency(fromMinorUnits(entry.previousAmountMinor), editingIncome.currency)} → `
                              : ''}
                            {formatCurrency(fromMinorUnits(entry.newAmountMinor), editingIncome.currency)}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Sticky White Footer */}
          <div className="shrink-0 flex flex-col-reverse gap-2.5 border-t border-slate-200/80 bg-white px-5 py-3 sm:flex-row sm:items-center sm:justify-end sm:px-6">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="inline-flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-[#0F2749] transition-colors hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#1D4ED8] px-6 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>
                {saving
                  ? 'Guardando...'
                  : editingIncome
                    ? 'Guardar cambios'
                    : 'Guardar ingreso'}
              </span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
