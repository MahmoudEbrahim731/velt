import type { ItemCategory, ItemType } from '../shared/types';

export interface ClassificationResult {
  type: ItemType;
  category: ItemCategory;
  colorHex?: string;
  languageHint?: string;
  previewText: string;
  charCount: number;
  lineCount: number;
}

const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB_COLOR_RE =
  /^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/i;
const HSL_COLOR_RE =
  /^hsla?\(\s*(-?\d+(?:\.\d+)?)(?:deg)?\s*[,\s]\s*(\d+(?:\.\d+)?)%\s*[,\s]\s*(\d+(?:\.\d+)?)%(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/i;
const OKLCH_COLOR_RE =
  /^oklch\(\s*([0-9.]+%?)\s+([0-9.]+)\s+([0-9.]+(?:deg)?)(?:\s*\/\s*([0-9.]+%?))?\s*\)$/i;

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function toHexByte(n: number): string {
  return clampByte(n).toString(16).padStart(2, '0').toUpperCase();
}

function hslToHex(h: number, s: number, l: number): string {
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hp >= 0 && hp < 1) [r1, g1, b1] = [c, x, 0];
  else if (hp < 2) [r1, g1, b1] = [x, c, 0];
  else if (hp < 3) [r1, g1, b1] = [0, c, x];
  else if (hp < 4) [r1, g1, b1] = [0, x, c];
  else if (hp < 5) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  const m = ln - c / 2;
  return `#${toHexByte((r1 + m) * 255)}${toHexByte((g1 + m) * 255)}${toHexByte((b1 + m) * 255)}`;
}

function detectColor(trimmed: string): string | undefined {
  if (trimmed.length > 64 || trimmed.includes('\n')) return undefined;

  const hexMatch = HEX_COLOR_RE.exec(trimmed);
  if (hexMatch) {
    const raw = hexMatch[1];
    if (raw.length === 3 || raw.length === 4) {
      const r = raw[0] + raw[0];
      const g = raw[1] + raw[1];
      const b = raw[2] + raw[2];
      return `#${r}${g}${b}`.toUpperCase();
    }
    return `#${raw.slice(0, 6)}`.toUpperCase();
  }

  const rgbMatch = RGB_COLOR_RE.exec(trimmed);
  if (rgbMatch) {
    const r = Number(rgbMatch[1]);
    const g = Number(rgbMatch[2]);
    const b = Number(rgbMatch[3]);
    if (r <= 255 && g <= 255 && b <= 255) {
      return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
    }
  }

  const hslMatch = HSL_COLOR_RE.exec(trimmed);
  if (hslMatch) {
    return hslToHex(Number(hslMatch[1]), Number(hslMatch[2]), Number(hslMatch[3]));
  }

  if (OKLCH_COLOR_RE.test(trimmed)) {
    return trimmed;
  }

  return undefined;
}

function isUrl(trimmed: string): boolean {
  if (trimmed.length > 2048 || /\s/.test(trimmed)) return false;
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function detectCode(text: string): string | undefined {
  const sample = text.slice(0, 4000).trim();
  if (!sample) return undefined;

  if (
    (sample.startsWith('{') && sample.endsWith('}')) ||
    (sample.startsWith('[') && sample.endsWith(']'))
  ) {
    try {
      JSON.parse(sample);
      return 'JSON';
    } catch {
      // fall through to heuristic scoring
    }
  }

  const lines = sample.split(/\r?\n/);
  let score = 0;
  let languageHint = 'Code';

  if (/^#!\/(usr\/bin|bin)\//.test(sample)) {
    score += 3;
    languageHint = 'Shell';
  }
  if (/^\s*(import\s+.+\s+from\s+|export\s+(default\s+)?(function|const|class|interface|type)\s+)/m.test(sample)) {
    score += 3;
    languageHint = /:\s*(string|number|boolean|Record|Promise|React)/.test(sample)
      ? 'TypeScript'
      : 'JavaScript';
  }
  if (/^\s*(const|let|var)\s+[a-zA-Z_$][\w$]*\s*=/.test(sample) || /=>\s*\{/.test(sample)) {
    score += 2;
    if (languageHint === 'Code') languageHint = 'JavaScript';
  }
  if (/^\s*(def|class|async def)\s+[a-zA-Z_]\w*\s*\(.*\)\s*:/m.test(sample) || /^\s*from\s+\S+\s+import\s+/m.test(sample)) {
    score += 3;
    languageHint = 'Python';
  }
  if (/^\s*(SELECT|INSERT\s+INTO|UPDATE\s+\S+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE)\b/im.test(sample)) {
    score += 3;
    languageHint = 'SQL';
  }
  if (/^<([a-zA-Z][\w-]*)(\s+[^>]*)?>[\s\S]*<\/\1>\s*$/.test(sample) || /<\/[a-zA-Z][\w-]*>/.test(sample)) {
    score += 2;
    languageHint = 'HTML';
  }
  if (/^\s*[.#@]?[\w-]+\s*\{[^}]*:[^}]+;\s*\}/m.test(sample)) {
    score += 2;
    languageHint = 'CSS';
  }
  if (/^\s*(npm|npx|pnpm|yarn|git|docker|kubectl|python|pip|cargo|go|powershell|curl)\s+\S+/m.test(sample) && lines.length <= 5) {
    score += 2;
    languageHint = 'Shell';
  }

  const hasBraces = /[{}]/.test(sample);
  const hasSemicolonLines = lines.filter((l) => /;\s*$/.test(l)).length >= 2;
  const hasIndentedBlock = lines.length >= 3 && lines.filter((l) => /^\s{2,}\S/.test(l)).length >= 2;
  const hasComments = /^\s*(\/\/|\/\*|#\s|<!--|--\s)/m.test(sample);

  if (hasBraces && (hasSemicolonLines || hasIndentedBlock)) score += 2;
  if (hasComments && lines.length >= 2) score += 1;

  return score >= 2 ? languageHint : undefined;
}

export function classifyText(text: string): ClassificationResult {
  const trimmed = text.trim();
  const charCount = text.length;
  const lineCount = text.length === 0 ? 0 : text.split(/\r?\n/).length;
  const previewText = trimmed.replace(/\s+/g, ' ').slice(0, 180);

  const colorHex = detectColor(trimmed);
  if (colorHex) {
    return {
      type: 'color',
      category: 'Colors',
      colorHex,
      previewText: trimmed,
      charCount,
      lineCount,
    };
  }

  if (isUrl(trimmed)) {
    return {
      type: 'link',
      category: 'Links',
      previewText: trimmed,
      charCount,
      lineCount,
    };
  }

  const languageHint = detectCode(text);
  if (languageHint) {
    return {
      type: 'code',
      category: 'Code',
      languageHint,
      previewText,
      charCount,
      lineCount,
    };
  }

  return {
    type: 'text',
    category: 'Snippets',
    previewText,
    charCount,
    lineCount,
  };
}
