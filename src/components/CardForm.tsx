import React, { useEffect, useMemo, useState } from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import {
  CARD_BRANDS,
  CARD_COLORS,
  CARD_STATUSES,
  CURRENCIES,
  type CardBrand,
  type CardFormValues,
  type CardStatus,
  type CreditCard,
  type Currency,
} from '../types/finance';
import {
  calculateCardAvailabilityMinor,
  fromMinorUnits,
  parseMoneyInputToMinor,
  toMinorUnits,
  validateCardForm,
} from '../utils/calculations';
import { formatCurrency, generateSafeId } from '../utils/finance';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label, Select } from './ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';

interface CardFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingCard: CreditCard | null;
  movementCount: number;
  onSubmit: (
    card: Omit<CreditCard, 'ownerId' | 'createdAt' | 'updatedAt'>,
    isUpdate: boolean,
  ) => Promise<void>;
  onOpenAdjustBalance?: (card: CreditCard) => void;
}

const EMPTY_FORM: CardFormValues = {
  id: '',
  name: '',
  bank: '',
  brand: 'Visa',
  lastFourDigits: '',
  creditLimit: '',
  openingBalance: '0',
  cutoffDay: '15',
  paymentDueDay: '5',
  currency: 'DOP',
  annualInterestRate: '0',
  color: '#0F172A',
  status: 'Activa',
};

export function CardForm({
  open,
  onOpenChange,
  editingCard,
  movementCount,
  onSubmit,
  onOpenAdjustBalance,
}: CardFormProps) {
  const [form, setForm] = useState<CardFormValues>(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [allowSensitiveEdit, setAllowSensitiveEdit] = useState(false);
  const [saving, setSaving] = useState(false);

  const isEditing = Boolean(editingCard);
  const hasHistory = isEditing && movementCount > 0;
  const sensitiveLocked = hasHistory && !allowSensitiveEdit;

  useEffect(() => {
    if (!open) return;
    if (editingCard) {
      const limitMinor =
        typeof editingCard.creditLimitMinor === 'number'
          ? editingCard.creditLimitMinor
          : toMinorUnits(editingCard.creditLimit);
      const openingMinor =
        typeof editingCard.openingBalanceMinor === 'number'
          ? editingCard.openingBalanceMinor
          : toMinorUnits(editingCard.openingBalance);

      setForm({
        id: editingCard.id,
        name: editingCard.name,
        bank: editingCard.bank,
        brand: editingCard.brand,
        lastFourDigits: editingCard.lastFourDigits || editingCard.lastFour,
        creditLimit: fromMinorUnits(limitMinor).toFixed(2),
        openingBalance: fromMinorUnits(openingMinor).toFixed(2),
        cutoffDay: String(editingCard.cutoffDay),
        paymentDueDay: String(editingCard.paymentDueDay ?? editingCard.dueDay),
        currency: editingCard.currency,
        annualInterestRate: String(editingCard.annualInterestRate),
        color: editingCard.color,
        status: editingCard.status,
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setErrors({});
    setAllowSensitiveEdit(false);
  }, [editingCard, open]);

  const livePreview = useMemo(() => {
    const limitMinor = parseMoneyInputToMinor(form.creditLimit);
    const openingMinor =
      form.openingBalance.trim() === '' ? 0 : parseMoneyInputToMinor(form.openingBalance);
    if (limitMinor === null || limitMinor <= 0 || openingMinor === null || openingMinor < 0) {
      return null;
    }
    return calculateCardAvailabilityMinor(limitMinor, openingMinor);
  }, [form.creditLimit, form.openingBalance]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateCardForm({
      name: form.name,
      bank: form.bank,
      brand: form.brand,
      lastFourDigits: form.lastFourDigits,
      creditLimitRaw: form.creditLimit,
      openingBalanceRaw: form.openingBalance,
      currency: form.currency,
      cutoffDayRaw: form.cutoffDay,
      paymentDueDayRaw: form.paymentDueDay,
      annualInterestRateRaw: form.annualInterestRate,
      color: form.color,
      status: form.status,
    });

    setErrors(validation.errors);
    if (
      Object.keys(validation.errors).length > 0 ||
      validation.creditLimitMinor === null ||
      validation.openingBalanceMinor === null ||
      validation.cutoffDay === null ||
      validation.paymentDueDay === null ||
      validation.annualInterestRate === null
    ) {
      return;
    }

    // Preserve locked opening balance when card has movements during ordinary edits
    const finalOpeningMinor =
      hasHistory && editingCard
        ? typeof editingCard.openingBalanceMinor === 'number'
          ? editingCard.openingBalanceMinor
          : toMinorUnits(editingCard.openingBalance)
        : validation.openingBalanceMinor;

    const finalCurrency =
      sensitiveLocked && editingCard ? editingCard.currency : form.currency;
    const finalDigits =
      sensitiveLocked && editingCard
        ? editingCard.lastFourDigits || editingCard.lastFour
        : form.lastFourDigits.trim();

    setSaving(true);
    try {
      await onSubmit(
        {
          id: editingCard?.id || generateSafeId('card'),
          name: form.name.trim(),
          bank: form.bank.trim(),
          brand: form.brand,
          lastFour: finalDigits,
          lastFourDigits: finalDigits,
          creditLimit: fromMinorUnits(validation.creditLimitMinor),
          openingBalance: fromMinorUnits(finalOpeningMinor),
          creditLimitMinor: validation.creditLimitMinor,
          openingBalanceMinor: finalOpeningMinor,
          amountUnit: 'minor',
          cutoffDay: validation.cutoffDay,
          dueDay: validation.paymentDueDay,
          paymentDueDay: validation.paymentDueDay,
          currency: finalCurrency,
          annualInterestRate: validation.annualInterestRate,
          color: form.color,
          status: form.status,
        },
        isEditing,
      );
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Editar tarjeta de crédito' : 'Registrar nueva tarjeta'}
          </DialogTitle>
          <DialogDescription>
            Por seguridad, ingresa únicamente los últimos 4 dígitos numéricos. Nunca registres el
            número completo, CVV ni contraseñas bancarias.
          </DialogDescription>
        </DialogHeader>

        {hasHistory && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div className="space-y-1.5">
                <p className="font-semibold">
                  Tarjeta con {movementCount} movimiento(s) registrado(s)
                </p>
                <p>
                  El balance inicial está protegido en edición ordinaria. Para modificarlo usa un{' '}
                  <strong>ajuste auditado</strong>. Los últimos 4 dígitos y la moneda están
                  bloqueados para evitar inconsistencias.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <label className="inline-flex items-center gap-1.5 font-medium text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowSensitiveEdit}
                      onChange={(e) => setAllowSensitiveEdit(e.target.checked)}
                      className="rounded border-amber-400"
                    />
                    Desbloquear moneda y últimos 4 dígitos bajo mi responsabilidad
                  </label>
                  {onOpenAdjustBalance && editingCard && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        onOpenAdjustBalance(editingCard);
                      }}
                      className="font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      Ir a ajuste auditado de balance
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="card-name">Nombre personalizado</Label>
              <Input
                id="card-name"
                placeholder="Ej. Tarjeta Principal"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              {errors.name && <p className="text-xs text-red-600">{errors.name}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="card-bank">Banco emisor</Label>
              <Input
                id="card-bank"
                placeholder="Ej. Banco Popular"
                value={form.bank}
                onChange={(e) => setForm({ ...form, bank: e.target.value })}
              />
              {errors.bank && <p className="text-xs text-red-600">{errors.bank}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="card-brand">Marca</Label>
              <Select
                id="card-brand"
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value as CardBrand })}
              >
                {CARD_BRANDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </Select>
              {errors.brand && <p className="text-xs text-red-600">{errors.brand}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="card-last-four" className="flex items-center gap-1.5">
                Últimos 4 dígitos
                {sensitiveLocked && <Lock className="h-3 w-3 text-slate-400" />}
              </Label>
              <Input
                id="card-last-four"
                inputMode="numeric"
                maxLength={4}
                placeholder="4821"
                disabled={sensitiveLocked}
                value={form.lastFourDigits}
                onChange={(e) =>
                  setForm({
                    ...form,
                    lastFourDigits: e.target.value.replace(/\D/g, '').slice(0, 4),
                  })
                }
              />
              {errors.lastFourDigits && (
                <p className="text-xs text-red-600">{errors.lastFourDigits}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="card-currency" className="flex items-center gap-1.5">
                Moneda
                {sensitiveLocked && <Lock className="h-3 w-3 text-slate-400" />}
              </Label>
              <Select
                id="card-currency"
                disabled={sensitiveLocked}
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value as Currency })}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
              {errors.currency && <p className="text-xs text-red-600">{errors.currency}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="card-limit">Límite de crédito ({form.currency})</Label>
              <Input
                id="card-limit"
                type="number"
                min="0.01"
                step="0.01"
                placeholder="100000.00"
                value={form.creditLimit}
                onChange={(e) => setForm({ ...form, creditLimit: e.target.value })}
              />
              {errors.creditLimit && <p className="text-xs text-red-600">{errors.creditLimit}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="card-opening" className="flex items-center gap-1.5">
                Balance inicial ({form.currency})
                {hasHistory && <Lock className="h-3 w-3 text-slate-400" />}
              </Label>
              <Input
                id="card-opening"
                type="number"
                min="0"
                step="0.01"
                disabled={hasHistory}
                value={form.openingBalance}
                onChange={(e) => setForm({ ...form, openingBalance: e.target.value })}
              />
              {errors.openingBalance && (
                <p className="text-xs text-red-600">{errors.openingBalance}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="card-rate">Tasa de interés anual (%)</Label>
              <Input
                id="card-rate"
                type="number"
                min="0"
                max="200"
                step="0.01"
                value={form.annualInterestRate}
                onChange={(e) => setForm({ ...form, annualInterestRate: e.target.value })}
              />
              {errors.annualInterestRate && (
                <p className="text-xs text-red-600">{errors.annualInterestRate}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="card-cutoff">Día de corte (1-31)</Label>
              <Input
                id="card-cutoff"
                type="number"
                min="1"
                max="31"
                step="1"
                value={form.cutoffDay}
                onChange={(e) => setForm({ ...form, cutoffDay: e.target.value })}
              />
              {errors.cutoffDay && <p className="text-xs text-red-600">{errors.cutoffDay}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="card-due">Día habitual de pago (1-31)</Label>
              <Input
                id="card-due"
                type="number"
                min="1"
                max="31"
                step="1"
                value={form.paymentDueDay}
                onChange={(e) => setForm({ ...form, paymentDueDay: e.target.value })}
              />
              {errors.paymentDueDay && (
                <p className="text-xs text-red-600">{errors.paymentDueDay}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="card-status">Estado</Label>
              <Select
                id="card-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as CardStatus })}
              >
                {CARD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
              {errors.status && <p className="text-xs text-red-600">{errors.status}</p>}
            </div>

            <div className="space-y-1.5">
              <Label>Color identificador</Label>
              <div className="flex flex-wrap gap-2 pt-1">
                {CARD_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    aria-label={`Color ${c.name}`}
                    onClick={() => setForm({ ...form, color: c.hex })}
                    className={`h-7 w-7 rounded-full border-2 transition-transform cursor-pointer ${
                      form.color === c.hex ? 'scale-110 border-emerald-600 ring-2 ring-emerald-200' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
              {errors.color && <p className="text-xs text-red-600">{errors.color}</p>}
            </div>
          </div>

          {livePreview && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
              <div>
                <p className="text-slate-500">Crédito disponible estimado</p>
                <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(fromMinorUnits(livePreview.availableMinor), form.currency)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-slate-500">Utilización inicial</p>
                <p
                  className={`font-mono text-sm font-semibold tabular-nums ${
                    livePreview.availablePercent < 10 || livePreview.utilizationPercent > 80
                      ? 'text-red-700'
                      : livePreview.utilizationPercent > 50
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {livePreview.utilizationPercent.toFixed(1)}%
                </p>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Registrar tarjeta'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
