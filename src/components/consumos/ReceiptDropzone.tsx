import React, { useEffect, useRef, useState } from 'react';
import { FileText, Paperclip, Upload, X } from 'lucide-react';
import { RECEIPT_UPLOAD_LIMITS } from '../../types/transaction';
import {
  formatReceiptFileSize,
  isImageReceipt,
  validateReceiptFile,
} from '../../utils/receipts';

interface ReceiptDropzoneProps {
  id?: string;
  file: File | null;
  onFileChange: (file: File | null) => void;
  compact?: boolean;
  disabled?: boolean;
  error?: string | null;
  onErrorChange?: (error: string | null) => void;
}

export function ReceiptDropzone({
  id = 'receipt-file-input',
  file,
  onFileChange,
  compact = false,
  disabled = false,
  error = null,
  onErrorChange,
}: ReceiptDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const displayedError = error ?? localError;
  const isImage = file
    ? isImageReceipt({ contentType: file.type, fileName: file.name })
    : false;

  useEffect(() => {
    if (!file || !isImage) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file, isImage]);

  const setValidationError = (msg: string | null) => {
    setLocalError(msg);
    onErrorChange?.(msg);
  };

  const applyFile = (candidate: File | null | undefined) => {
    if (!candidate) return;
    const validationErr = validateReceiptFile(candidate);
    if (validationErr) {
      setValidationError(validationErr);
      onFileChange(null);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    setValidationError(null);
    onFileChange(candidate);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    applyFile(picked);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (disabled) return;
    const dropped = e.dataTransfer.files?.[0];
    applyFile(dropped);
  };

  const handleRemove = () => {
    setValidationError(null);
    onFileChange(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const openPicker = () => {
    if (disabled) return;
    inputRef.current?.click();
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-[#0F2749]"
        >
          <Paperclip className="h-3.5 w-3.5 text-[#1D63DC]" />
          <span>Factura / Comprobante</span>
          <span className="font-normal text-slate-400">(opcional)</span>
        </label>
        {!file && (
          <span
            className={`text-[10px] text-slate-400 ${compact ? 'hidden min-[430px]:inline truncate' : 'hidden sm:inline'}`}
          >
            {compact ? 'PDF/IMG · máx. 10 MB' : 'PDF, JPG, PNG o WebP · máx. 10 MB'}
          </span>
        )}
      </div>

      <input
        ref={inputRef}
        id={id}
        type="file"
        disabled={disabled}
        accept={RECEIPT_UPLOAD_LIMITS.ACCEPT_ATTR}
        onChange={handleInputChange}
        className="sr-only"
      />

      {file ? (
        <div
          className={`flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50/50 transition-colors ${
            compact ? 'px-2.5 py-1.5' : 'p-2.5'
          }`}
        >
          {isImage && previewUrl ? (
            <img
              src={previewUrl}
              alt={file.name}
              className={`${
                compact ? 'h-9 w-9' : 'h-12 w-12'
              } shrink-0 rounded-lg border border-blue-200/80 object-cover bg-white`}
            />
          ) : (
            <span
              className={`${
                compact ? 'h-9 w-9' : 'h-12 w-12'
              } flex shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600`}
            >
              <FileText className={compact ? 'h-4.5 w-4.5' : 'h-5 w-5'} />
            </span>
          )}

          <div className="min-w-0 flex-1">
            <p
              className="truncate text-[12px] font-semibold text-[#0F2749]"
              title={file.name}
            >
              {file.name}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {formatReceiptFileSize(file.size)} · {isImage ? 'Imagen' : 'PDF'} listo para guardar
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              disabled={disabled}
              onClick={openPicker}
              className="rounded-lg px-2 py-1 text-[11px] font-semibold text-[#1D4ED8] transition-colors hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
            >
              Cambiar
            </button>
            <button
              type="button"
              disabled={disabled}
              aria-label="Quitar factura adjunta"
              title="Quitar factura"
              onClick={handleRemove}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-100 hover:text-rose-600 disabled:opacity-50 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-label="Adjuntar factura o comprobante"
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              openPicker();
            }
          }}
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!disabled) setDragActive(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!disabled) setDragActive(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setDragActive(false);
          }}
          onDrop={handleDrop}
          className={`flex w-full items-center justify-center gap-2 rounded-xl border border-dashed text-center transition-all select-none ${
            compact ? 'px-3 py-1.5' : 'px-4 py-3.5'
          } ${
            disabled
              ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
              : dragActive
                ? 'cursor-pointer border-[#1D63DC] bg-blue-50 text-[#1D4ED8] ring-2 ring-blue-500/15'
                : displayedError
                  ? 'cursor-pointer border-rose-300 bg-rose-50/40 text-rose-700 hover:bg-rose-50'
                  : 'cursor-pointer border-slate-300/90 bg-slate-50/70 text-slate-600 hover:border-[#1D63DC]/70 hover:bg-blue-50/40 hover:text-[#0F2749]'
          }`}
        >
          <span
            className={`flex shrink-0 items-center justify-center rounded-lg ${
              compact ? 'h-6 w-6' : 'h-8 w-8'
            } ${dragActive ? 'bg-[#1D63DC] text-white' : 'bg-white text-[#1D63DC] shadow-2xs ring-1 ring-slate-200/80'}`}
          >
            <Upload className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
          </span>
          <span className="text-[12px]">
            <strong className="font-semibold text-[#1D4ED8]">Adjuntar factura</strong>
            <span className="text-slate-500"> o arrastra el archivo aquí</span>
          </span>
        </div>
      )}

      {displayedError && (
        <p className="text-[11px] font-medium text-rose-600" role="alert">
          {displayedError}
        </p>
      )}
    </div>
  );
}
