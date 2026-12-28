import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatBackupDateTime,
  formatMemberSinceLabel,
  getUiSettingsStorageKey,
  validateAvatarImageFile,
} from './configuracionView';

test('formatBackupDateTime respects selected date formats and Santo Domingo timezone', () => {
  const iso = '2026-12-26T12:45:00Z'; // 08:45 AM AST
  assert.equal(formatBackupDateTime(iso, 'DD/MM/YYYY'), '26/12/2026 - 08:45 AM');
  assert.equal(formatBackupDateTime(iso, 'MM/DD/YYYY'), '12/26/2026 - 08:45 AM');
  assert.equal(formatBackupDateTime(iso, 'YYYY-MM-DD'), '2026-12-26 - 08:45 AM');
  assert.equal(formatBackupDateTime(null, 'DD/MM/YYYY'), 'Aún no se ha creado respaldo');
});

test('formatMemberSinceLabel formats creation timestamp cleanly', () => {
  assert.equal(formatMemberSinceLabel('2026-12-01T10:00:00Z'), 'Dic. 2026');
  assert.equal(formatMemberSinceLabel('2025-03-15T00:00:00Z'), 'Mar. 2025');
  assert.equal(formatMemberSinceLabel(undefined), 'Dic. 2026');
});

test('getUiSettingsStorageKey and validateAvatarImageFile validate cleanly', () => {
  assert.equal(getUiSettingsStorageKey('u123'), 'credicontrol_ui_settings_v1_u123');

  const okFile = new File([new Uint8Array(1024)], 'avatar.png', { type: 'image/png' });
  assert.equal(validateAvatarImageFile(okFile), null);

  const badType = new File([new Uint8Array(1024)], 'avatar.pdf', { type: 'application/pdf' });
  assert.ok(validateAvatarImageFile(badType));

  const tooBig = new File([new Uint8Array(500 * 1024)], 'big.jpg', { type: 'image/jpeg' });
  assert.ok(validateAvatarImageFile(tooBig));
});
