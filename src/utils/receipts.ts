import { RECEIPT_UPLOAD_LIMITS, type TransactionReceipt } from '../types/transaction';

const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

function getLowerExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : '';
}

export function resolveReceiptMimeType(file: { name: string; type: string }): string | null {
  const normalizedType = file.type.trim().toLowerCase();
  if ((RECEIPT_UPLOAD_LIMITS.ALLOWED_MIMES as readonly string[]).includes(normalizedType)) {
    return normalizedType;
  }
  const ext = getLowerExtension(file.name);
  return MIME_BY_EXT[ext] ?? null;
}

export function validateReceiptFile(file: {
  name: string;
  type: string;
  size: number;
}): string | null {
  const mime = resolveReceiptMimeType(file);
  if (!mime) {
    return 'Formato no compatible. Sube una factura en PDF, JPG, PNG o WebP.';
  }
  if (file.size <= 0) {
    return 'El archivo seleccionado está vacío.';
  }
  if (file.size > RECEIPT_UPLOAD_LIMITS.MAX_BYTES) {
    return 'La factura supera el límite máximo permitido de 10 MB.';
  }
  return null;
}

export function sanitizeReceiptFileName(fileName: string, fallbackExt = '.pdf'): string {
  const ext = getLowerExtension(fileName);
  const validExt = ext in MIME_BY_EXT ? ext : fallbackExt;
  const baseName = ext ? fileName.slice(0, fileName.length - ext.length) : fileName;

  const cleanedBase = baseName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._\-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._\-]+|[._\-]+$/g, '')
    .slice(0, 80);

  return `${cleanedBase || 'factura'}${validExt}`;
}

export function formatReceiptFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function isImageReceipt(receipt: Pick<TransactionReceipt, 'contentType' | 'fileName'>): boolean {
  if (receipt.contentType.toLowerCase().startsWith('image/')) return true;
  const ext = getLowerExtension(receipt.fileName);
  return ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp';
}

export function buildFirestoreReceiptPayload(
  receipt: TransactionReceipt | null | undefined,
): Record<string, unknown> | null {
  if (!receipt || !receipt.downloadUrl || !receipt.fileName) return null;
  return {
    fileName: receipt.fileName.trim().slice(0, 160),
    storagePath: receipt.storagePath.trim().slice(0, 260),
    downloadUrl: receipt.downloadUrl.trim().slice(0, 1500),
    contentType: receipt.contentType.trim().toLowerCase(),
    sizeBytes: Math.max(1, Math.round(receipt.sizeBytes)),
    uploadedAt: receipt.uploadedAt.slice(0, 40),
  };
}
