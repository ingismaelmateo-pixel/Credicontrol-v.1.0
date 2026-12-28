/**
 * Security & privacy validators for CrediControl.
 * Ensures full payment card numbers (PAN), CVV/CVC codes, PINs,
 * and banking passwords are never entered or persisted anywhere.
 */

const CARD_BLOCK_REGEX = /\b\d{4}[\s-]\d{4}[\s-]\d{4}[\s-]\d{3,4}\b/;
const AMEX_BLOCK_REGEX = /\b\d{4}[\s-]\d{6}[\s-]\d{5}\b/;
const SENSITIVE_KEYWORD_REGEX =
  /\b(cvv|cvc|cid|pin\s*(?:de\s*)?(?:tarjeta|bancario|cajero)|clave\s*(?:bancaria|internet|acceso)|contrase[ñn]a\s*bancaria)\b/i;

/**
 * Standard Luhn checksum for validating whether a 13-19 digit string
 * matches a real payment card PAN structure.
 */
export function isValidLuhn(digitsOnly: string): boolean {
  if (!/^\d{13,19}$/.test(digitsOnly)) return false;
  let sum = 0;
  let alternate = false;
  for (let i = digitsOnly.length - 1; i >= 0; i -= 1) {
    let n = Number(digitsOnly[i]);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return sum % 10 === 0;
}

export interface SensitiveDataDetectionResult {
  hasSensitiveData: boolean;
  reason?: string;
}

/**
 * Inspects user-supplied text (card labels, notes, references, descriptions)
 * for accidental full card numbers, CVV/CVC codes, PINs, or banking passwords.
 * Designed to avoid false positives on short bank transfer reference IDs.
 */
export function detectSensitiveFinancialData(raw: string): SensitiveDataDetectionResult {
  const value = raw.trim();
  if (!value) return { hasSensitiveData: false };

  if (SENSITIVE_KEYWORD_REGEX.test(value)) {
    return {
      hasSensitiveData: true,
      reason:
        'Por seguridad, no ingreses códigos CVV/CVC, PIN ni contraseñas bancarias en ningún campo.',
    };
  }

  if (CARD_BLOCK_REGEX.test(value) || AMEX_BLOCK_REGEX.test(value)) {
    return {
      hasSensitiveData: true,
      reason:
        'Por seguridad, no ingreses números completos de tarjeta. Usa únicamente los últimos 4 dígitos.',
    };
  }

  // Check contiguous or separator-grouped 13-19 digit candidates against Luhn
  const candidateMatches = value.match(/(?:\d[\s-]?){13,19}/g);
  if (candidateMatches) {
    for (const candidate of candidateMatches) {
      const digits = candidate.replace(/\D/g, '');
      if (digits.length >= 13 && digits.length <= 19 && isValidLuhn(digits)) {
        return {
          hasSensitiveData: true,
          reason:
            'Se detectó un posible número completo de tarjeta. Por seguridad, guarda solo los últimos 4 dígitos.',
        };
      }
    }
  }

  return { hasSensitiveData: false };
}
