export type SensitiveKind = 'Credit Card' | 'API Key / Token';

export interface SensitiveDetection {
  sensitive: boolean;
  kind?: SensitiveKind;
}

const CARD_CANDIDATE_RE = /(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g;

const SECRET_PATTERNS: RegExp[] = [
  /\bsk-(?:proj-|ant-|live_|test_)?[A-Za-z0-9_-]{20,}\b/,
  /\brk_live_[A-Za-z0-9]{16,}\b/,
  /\bwhsec_[A-Za-z0-9]{20,}\b/,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{30,}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/,
];

export function isValidLuhn(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  if (/^(\d)\1+$/.test(digits)) return false;

  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = digits.charCodeAt(i) - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectSensitiveContent(text: string): SensitiveDetection {
  const sample = text.slice(0, 8000);

  for (const pattern of SECRET_PATTERNS) {
    if (pattern.test(sample)) {
      return { sensitive: true, kind: 'API Key / Token' };
    }
  }

  const cardMatches = sample.match(CARD_CANDIDATE_RE);
  if (cardMatches) {
    for (const candidate of cardMatches) {
      const digits = candidate.replace(/[ -]/g, '');
      if (isValidLuhn(digits)) {
        return { sensitive: true, kind: 'Credit Card' };
      }
    }
  }

  return { sensitive: false };
}
