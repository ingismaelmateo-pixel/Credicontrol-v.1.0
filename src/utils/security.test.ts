import assert from 'node:assert/strict';
import test from 'node:test';
import { detectSensitiveFinancialData, isValidLuhn } from './security.ts';

test('isValidLuhn identifies valid payment card numbers and rejects invalid ones', () => {
  assert.equal(isValidLuhn('4532015112830366'), true);
  assert.equal(isValidLuhn('5425233430109903'), true);
  assert.equal(isValidLuhn('378282246310005'), true);
  assert.equal(isValidLuhn('4532015112830367'), false);
  assert.equal(isValidLuhn('123456'), false);
});

test('detectSensitiveFinancialData flags formatted or Luhn-valid full PANs', () => {
  assert.equal(detectSensitiveFinancialData('Visa 4532 0151 1283 0366').hasSensitiveData, true);
  assert.equal(detectSensitiveFinancialData('Amex 3782-822463-10005').hasSensitiveData, true);
  assert.equal(detectSensitiveFinancialData('4532015112830366').hasSensitiveData, true);
  assert.equal(detectSensitiveFinancialData('4111-1111-1111-1112').hasSensitiveData, true);
});

test('detectSensitiveFinancialData flags CVV, PIN, and banking password mentions', () => {
  assert.equal(detectSensitiveFinancialData('CVV 842').hasSensitiveData, true);
  assert.equal(detectSensitiveFinancialData('clave bancaria 9912').hasSensitiveData, true);
  assert.equal(detectSensitiveFinancialData('PIN tarjeta 1234').hasSensitiveData, true);
});

test('detectSensitiveFinancialData allows legitimate bank transfer references and last-4 digits', () => {
  assert.equal(detectSensitiveFinancialData('Visa Gold · 4821').hasSensitiveData, false);
  assert.equal(detectSensitiveFinancialData('LBTR-20260415-88421').hasSensitiveData, false);
  assert.equal(detectSensitiveFinancialData('ACH984512309').hasSensitiveData, false);
  assert.equal(detectSensitiveFinancialData('Compra en supermercado por RD$ 3,450.00').hasSensitiveData, false);
});
