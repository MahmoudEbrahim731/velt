export type LayoutDirection = 'auto' | 'en-to-ar' | 'ar-to-en';
export type CaseTransformMode = 'upper' | 'lower' | 'title' | 'camel' | 'snake';

const EN_TO_AR_MAP: Record<string, string> = {
  // Number row & unshifted punctuation
  '`': 'ذ',
  '~': 'ّ',
  // QWERTY row
  q: 'ض',
  w: 'ص',
  e: 'ث',
  r: 'ق',
  t: 'ف',
  y: 'غ',
  u: 'ع',
  i: 'ه',
  o: 'خ',
  p: 'ح',
  '[': 'ج',
  ']': 'د',
  // ASDF row
  a: 'ش',
  s: 'س',
  d: 'ي',
  f: 'ب',
  g: 'ل',
  h: 'ا',
  j: 'ت',
  k: 'ن',
  l: 'م',
  ';': 'ك',
  "'": 'ط',
  // ZXCV row
  z: 'ئ',
  x: 'ء',
  c: 'ؤ',
  v: 'ر',
  b: 'لا',
  n: 'ى',
  m: 'ة',
  ',': 'و',
  '.': 'ز',
  '/': 'ظ',
  // Shift layer QWERTY row
  Q: 'َ',
  W: 'ً',
  E: 'ُ',
  R: 'ٌ',
  T: 'لإ',
  Y: 'إ',
  U: '‘',
  I: '÷',
  O: '×',
  P: '؛',
  '{': '<',
  '}': '>',
  // Shift layer ASDF row
  A: 'ِ',
  S: 'ٍ',
  D: ']',
  F: '[',
  G: 'لأ',
  H: 'أ',
  J: 'ـ',
  K: '،',
  L: '/',
  ':': ':',
  '"': '"',
  // Shift layer ZXCV row
  Z: '~',
  X: 'ْ',
  C: '}',
  V: '{',
  B: 'لآ',
  N: 'آ',
  M: '’',
  '<': ',',
  '>': '.',
  '?': '؟',
};

const AR_TO_EN_SINGLE: Record<string, string> = {
  ذ: '`',
  'ّ': '~',
  ض: 'q',
  ص: 'w',
  ث: 'e',
  ق: 'r',
  ف: 't',
  غ: 'y',
  ع: 'u',
  ه: 'i',
  خ: 'o',
  ح: 'p',
  ج: '[',
  د: ']',
  ش: 'a',
  س: 's',
  ي: 'd',
  ب: 'f',
  ل: 'g',
  ا: 'h',
  ت: 'j',
  ن: 'k',
  م: 'l',
  ك: ';',
  ط: "'",
  ئ: 'z',
  ء: 'x',
  ؤ: 'c',
  ر: 'v',
  ى: 'n',
  ة: 'm',
  و: ',',
  ز: '.',
  ظ: '/',
  'َ': 'Q',
  'ً': 'W',
  'ُ': 'E',
  'ٌ': 'R',
  إ: 'Y',
  '‘': 'U',
  '÷': 'I',
  '×': 'O',
  '؛': 'P',
  '<': '{',
  '>': '}',
  'ِ': 'A',
  'ٍ': 'S',
  ']': 'D',
  '[': 'F',
  أ: 'H',
  'ـ': 'J',
  '،': 'K',
  '/': 'L',
  '~': 'Z',
  'ْ': 'X',
  '}': 'C',
  '{': 'V',
  آ: 'N',
  '’': 'M',
  ',': '<',
  '.': '>',
  '؟': '?',
};

export function detectLayoutDirection(text: string): 'en-to-ar' | 'ar-to-en' {
  const arabicCount = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const latinCount = (text.match(/[a-zA-Z]/g) || []).length;
  return arabicCount > latinCount ? 'ar-to-en' : 'en-to-ar';
}

export function convertArEnLayout(
  text: string,
  direction: LayoutDirection = 'auto'
): { converted: string; appliedDirection: 'en-to-ar' | 'ar-to-en' } {
  const resolved = direction === 'auto' ? detectLayoutDirection(text) : direction;

  if (resolved === 'en-to-ar') {
    let out = '';
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      out += EN_TO_AR_MAP[ch] ?? ch;
    }
    return { converted: out, appliedDirection: 'en-to-ar' };
  }

  // Arabic -> English: handle 2-code-unit lam-alef ligatures before single chars
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const pair = text.slice(i, i + 2);
    if (pair === 'لآ') {
      out += 'B';
      i += 1;
      continue;
    }
    if (pair === 'لأ') {
      out += 'G';
      i += 1;
      continue;
    }
    if (pair === 'لإ') {
      out += 'T';
      i += 1;
      continue;
    }
    if (pair === 'لا') {
      out += 'b';
      i += 1;
      continue;
    }
    const ch = text[i];
    out += AR_TO_EN_SINGLE[ch] ?? ch;
  }
  return { converted: out, appliedDirection: 'ar-to-en' };
}

/**
 * Strips Arabic diacritics (tashkeel), tatweel, extra spaces, and excessive blank lines.
 */
export function cleanArabicText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/\u0640/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t\u00A0]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const LIST_ITEM_RE = /^(?:[-*•‣▪]|\d+[.)]|[أ-ي][.)])\s+/;

/**
 * Repairs hard-wrapped PDF line breaks while preserving paragraph boundaries and list items.
 */
export function fixPdfLineBreaks(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return '';

  const paragraphs = normalized.split(/\n\s*\n/);
  const fixedParagraphs = paragraphs.map((para) => {
    const lines = para
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length <= 1) return lines.join('');

    let result = lines[0];
    for (let i = 1; i < lines.length; i += 1) {
      const next = lines[i];
      if (LIST_ITEM_RE.test(next)) {
        result += `\n${next}`;
      } else if (/[a-zA-Z]-$/.test(result) && /^[a-zA-Z]/.test(next)) {
        result = result.slice(0, -1) + next;
      } else {
        result += ` ${next}`;
      }
    }
    return result;
  });

  return fixedParagraphs.join('\n\n');
}

export function formatJsonText(
  text: string
): { ok: true; result: string } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(text.trim());
    return { ok: true, result: JSON.stringify(parsed, null, 2) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON syntax',
    };
  }
}

export function transformCase(text: string, mode: CaseTransformMode): string {
  switch (mode) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return text.replace(/\b([a-zA-Z])([a-zA-Z']*)/g, (_m, first: string, rest: string) => {
        return first.toUpperCase() + rest.toLowerCase();
      });
    case 'camel': {
      const words = text
        .trim()
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .split(/[\s_-]+/)
        .filter(Boolean);
      if (words.length === 0) return text;
      return words
        .map((w, idx) => {
          const lower = w.toLowerCase();
          return idx === 0 ? lower : lower.charAt(0).toUpperCase() + lower.slice(1);
        })
        .join('');
    }
    case 'snake': {
      const words = text
        .trim()
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .split(/[\s_-]+/)
        .filter(Boolean);
      return words.map((w) => w.toLowerCase()).join('_');
    }
  }
}

const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'yclid',
  '_ga',
  '_gl',
  'ref_src',
  'hsctatracking',
  'mkt_tok',
  'spm',
  '_hsenc',
  '_hsmi',
]);

export function cleanTrackingUrl(rawUrl: string): {
  cleanedUrl: string;
  removedCount: number;
} {
  const url = new URL(rawUrl.trim());
  let removedCount = 0;
  const keys = Array.from(url.searchParams.keys());
  for (const key of keys) {
    const lower = key.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) {
      url.searchParams.delete(key);
      removedCount += 1;
    }
  }
  return { cleanedUrl: url.toString(), removedCount };
}

export function toggleHexRgbColor(rawText: string): string | null {
  const trimmed = rawText.trim();
  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgb(${r}, ${g}, ${b})`;
  }

  const rgbMatch =
    /^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*[0-9.]+%?)?\s*\)$/i.exec(
      trimmed
    );
  if (rgbMatch) {
    const r = Math.min(255, Number(rgbMatch[1]));
    const g = Math.min(255, Number(rgbMatch[2]));
    const b = Math.min(255, Number(rgbMatch[3]));
    const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  return null;
}

export function resolveSnippetPlaceholders(
  text: string,
  options: { now?: Date; clipboardText?: string } = {}
): string {
  const now = options.now ?? new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  const clip = options.clipboardText ?? '';

  return text
    .replace(/\{date\}/gi, `${yyyy}-${mm}-${dd}`)
    .replace(/\{time\}/gi, `${hh}:${min}`)
    .replace(/\{clipboard\}/gi, () => clip);
}

const EASTERN_ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/**
 * Converts numerals bidirectionally between Eastern Arabic/Hindi (٠-٩) and Western (0-9).
 */
export function convertNumerals(text: string): {
  converted: string;
  direction: 'ar-to-en' | 'en-to-ar';
} {
  const hasArabicDigits = /[\u0660-\u0669\u06F0-\u06F9]/.test(text);
  if (hasArabicDigits) {
    const converted = text
      .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
    return { converted, direction: 'ar-to-en' };
  }

  const converted = text.replace(/[0-9]/g, (ch) => EASTERN_ARABIC_DIGITS[Number(ch)]);
  return { converted, direction: 'en-to-ar' };
}

/**
 * Strips zero-width spaces, soft hyphens, and directional control characters without
 * altering normal Arabic/English spacing.
 */
export function stripInvisibleChars(text: string): string {
  return text.replace(
    /[\u00AD\u061C\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g,
    ''
  );
}

const URL_EXTRACT_RE = /https?:\/\/[^\s<>"'`)\]}]+/gi;
const EMAIL_EXTRACT_RE = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
const NUMBER_EXTRACT_RE = /[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g;

export function extractUrls(text: string): string[] {
  const rawMatches = text.match(URL_EXTRACT_RE) ?? [];
  const seen = new Set<string>();
  const out: string[] = [];

  for (const raw of rawMatches) {
    const cleaned = raw.replace(/[.,;:!?]+$/, '');
    try {
      const parsed = new URL(cleaned);
      if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !seen.has(cleaned)) {
        seen.add(cleaned);
        out.push(cleaned);
      }
    } catch {
      // skip invalid URL match
    }
  }
  return out;
}

export function extractEmails(text: string): string[] {
  const rawMatches = text.match(EMAIL_EXTRACT_RE) ?? [];
  const seen = new Set<string>();
  const out: string[] = [];

  for (const email of rawMatches) {
    const key = email.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(email);
    }
  }
  return out;
}

export function extractNumbers(text: string): string[] {
  const normalized = text
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
  const rawMatches = normalized.match(NUMBER_EXTRACT_RE) ?? [];
  const seen = new Set<string>();
  const out: string[] = [];

  for (const num of rawMatches) {
    if (!seen.has(num)) {
      seen.add(num);
      out.push(num);
    }
  }
  return out;
}

export { PERSIAN_DIGITS };
