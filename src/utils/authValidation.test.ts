import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordStrength,
  isValidEmail,
  mapSupabaseAuthError,
  sanitizePostLoginRedirect,
  validateLoginForm,
  validateRegisterForm,
  validateResetEmailForm,
} from './authValidation';

test('isValidEmail validates standard formats and rejects malformed addresses', () => {
  assert.equal(isValidEmail('usuario@banco.do'), true);
  assert.equal(isValidEmail('bad-email'), false);
  assert.equal(isValidEmail('missing@domain'), false);
});

test('validateLoginForm catches invalid email and short password', () => {
  const errs = validateLoginForm('invalid', '123');
  assert.ok(errs.email);
  assert.ok(errs.password);
  assert.deepEqual(validateLoginForm('user@example.com', 'secret12'), {});
});

test('validateRegisterForm enforces name, email, password strength, and confirmation', () => {
  const bad = validateRegisterForm('A', 'bad', 'onlyletters', 'mismatch');
  assert.ok(bad.displayName);
  assert.ok(bad.email);
  assert.ok(bad.password);
  assert.ok(bad.confirmPassword);

  const ok = validateRegisterForm('Ismael Mateo', 'ismael@example.com', 'Clave2026', 'Clave2026');
  assert.deepEqual(ok, {});
});

test('validateResetEmailForm validates reset address', () => {
  assert.ok(validateResetEmailForm('').email);
  assert.deepEqual(validateResetEmailForm('user@example.com'), {});
});

test('evaluatePasswordStrength scores empty, weak, good, and strong passwords accurately', () => {
  const empty = evaluatePasswordStrength('');
  assert.equal(empty.score, 0);
  assert.equal(empty.label, 'Sin definir');

  const weak = evaluatePasswordStrength('abc');
  assert.equal(weak.score, 1);
  assert.equal(weak.checks.minLength, false);

  const good = evaluatePasswordStrength('clave123');
  assert.equal(good.score, 3);
  assert.equal(good.label, 'Buena');
  assert.equal(good.checks.minLength, true);
  assert.equal(good.checks.hasLetter, true);
  assert.equal(good.checks.hasNumber, true);

  const strong = evaluatePasswordStrength('Finanzas2026!');
  assert.equal(strong.score, 4);
  assert.equal(strong.label, 'Muy segura');
  assert.equal(strong.checks.hasUpperOrSymbol, true);
});

test('sanitizePostLoginRedirect preserves safe app routes and blocks external or auth loops', () => {
  assert.equal(sanitizePostLoginRedirect('/tarjetas'), '/tarjetas');
  assert.equal(sanitizePostLoginRedirect('/estados-de-cuenta?tab=1'), '/estados-de-cuenta?tab=1');
  assert.equal(sanitizePostLoginRedirect('/login'), '/');
  assert.equal(sanitizePostLoginRedirect('/registro'), '/');
  assert.equal(sanitizePostLoginRedirect('https://evil.example.com'), '/');
  assert.equal(sanitizePostLoginRedirect('//evil.example.com'), '/');
  assert.equal(sanitizePostLoginRedirect(undefined), '/');
});

test('mapSupabaseAuthError translates common Supabase Auth errors cleanly to Spanish', () => {
  assert.match(mapSupabaseAuthError('Invalid login credentials'), /incorrectos/i);
  assert.match(mapSupabaseAuthError('User already registered'), /Ya existe/i);
  assert.match(mapSupabaseAuthError('Email not confirmed'), /confirmar/i);
  assert.match(mapSupabaseAuthError('Unsupported provider: provider is not enabled'), /habilitado/i);
  assert.match(mapSupabaseAuthError('Failed to fetch'), /Error de red/i);
});
