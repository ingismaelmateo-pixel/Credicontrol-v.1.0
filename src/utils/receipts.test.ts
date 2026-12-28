import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFirestoreReceiptPayload,
  formatReceiptFileSize,
  isImageReceipt,
  resolveReceiptMimeType,
  sanitizeReceiptFileName,
  validateReceiptFile,
} from './receipts';

test('validateReceiptFile accepts PDF, JPG, PNG, and WebP up to 10 MB', () => {
  assert.equal(validateReceiptFile({ name: 'factura.pdf', type: 'application/pdf', size: 1200 }), null);
  assert.equal(validateReceiptFile({ name: 'recibo.jpg', type: 'image/jpeg', size: 5400 }), null);
  assert.equal(validateReceiptFile({ name: 'foto.png', type: 'image/png', size: 10 * 1024 * 1024 }), null);
  assert.equal(validateReceiptFile({ name: 'scan.webp', type: '', size: 2048 }), null);
});

test('validateReceiptFile rejects unsupported formats, empty files, and oversized files', () => {
  assert.match(
    validateReceiptFile({ name: 'virus.exe', type: 'application/x-msdownload', size: 500 }) ?? '',
    /Formato no compatible/,
  );
  assert.match(
    validateReceiptFile({ name: 'vacia.pdf', type: 'application/pdf', size: 0 }) ?? '',
    /vacío/,
  );
  assert.match(
    validateReceiptFile({ name: 'grande.jpg', type: 'image/jpeg', size: 10 * 1024 * 1024 + 1 }) ?? '',
    /10 MB/,
  );
});

test('sanitizeReceiptFileName removes accents and unsafe characters while keeping allowed extension', () => {
  assert.equal(
    sanitizeReceiptFileName('Factura Supermercado Dec 2026 (copia #1).JPG'),
    'Factura_Supermercado_Dec_2026_copia_1.jpg',
  );
  assert.equal(sanitizeReceiptFileName('áéí.pdf'), 'aei.pdf');
  assert.equal(sanitizeReceiptFileName('sin_extension', '.png'), 'sin_extension.png');
  assert.equal(sanitizeReceiptFileName('!!!.unknown'), 'factura.pdf');
});

test('formatReceiptFileSize, isImageReceipt, and resolveReceiptMimeType return clean metadata', () => {
  assert.equal(formatReceiptFileSize(0), '0 KB');
  assert.equal(formatReceiptFileSize(512), '1 KB');
  assert.equal(formatReceiptFileSize(128 * 1024), '128 KB');
  assert.equal(formatReceiptFileSize(2.4 * 1024 * 1024), '2.4 MB');

  assert.equal(isImageReceipt({ contentType: 'image/jpeg', fileName: 'a.jpg' }), true);
  assert.equal(isImageReceipt({ contentType: 'application/pdf', fileName: 'a.pdf' }), false);
  assert.equal(resolveReceiptMimeType({ name: 'doc.JPEG', type: '' }), 'image/jpeg');
});

test('buildFirestoreReceiptPayload strips local preview flags and caps lengths safely', () => {
  assert.equal(buildFirestoreReceiptPayload(null), null);
  const cleaned = buildFirestoreReceiptPayload({
    fileName: 'factura.jpg',
    storagePath: 'users/u1/transactions/tx_1/123_factura.jpg',
    downloadUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/y',
    contentType: 'image/jpeg',
    sizeBytes: 2450.4,
    uploadedAt: '2026-12-27T12:00:00.000Z',
    isLocalPreview: true,
  });
  assert.deepEqual(cleaned, {
    fileName: 'factura.jpg',
    storagePath: 'users/u1/transactions/tx_1/123_factura.jpg',
    downloadUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/y',
    contentType: 'image/jpeg',
    sizeBytes: 2450,
    uploadedAt: '2026-12-27T12:00:00.000Z',
  });
});
