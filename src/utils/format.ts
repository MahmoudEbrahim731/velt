const fullDateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const relativeFormatter = new Intl.RelativeTimeFormat(undefined, {
  numeric: 'auto',
  style: 'narrow',
});

export function formatFullTimestamp(epochMs: number): string {
  return fullDateFormatter.format(epochMs);
}

export function formatRelativeTime(epochMs: number, nowMs: number = Date.now()): string {
  const diffSec = Math.round((epochMs - nowMs) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 45) return 'now';
  if (absSec < 3600) return relativeFormatter.format(Math.round(diffSec / 60), 'minute');
  if (absSec < 86400) return relativeFormatter.format(Math.round(diffSec / 3600), 'hour');
  if (absSec < 86400 * 30) return relativeFormatter.format(Math.round(diffSec / 86400), 'day');
  return fullDateFormatter.format(epochMs);
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function countWords(text?: string): number {
  if (!text) return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function getRootFolderSummary(paths: string[]): string {
  if (paths.length === 0) return '';
  const first = paths[0];
  const lastSep = Math.max(first.lastIndexOf('\\'), first.lastIndexOf('/'));
  if (lastSep <= 0) return first;
  const dir = first.slice(0, lastSep);
  return dir.length > 34 ? `…${dir.slice(-33)}` : dir;
}

export interface ParsedColorInfo {
  hex: string;
  rgbString: string;
  hslString: string;
  contrastWhite: number;
  contrastBlack: number;
}

function relativeLuminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function parseColorDetails(hexOrCss: string): ParsedColorInfo | null {
  const hexMatch = /^#([0-9a-f]{6})$/i.exec(hexOrCss.trim());
  if (!hexMatch) return null;
  const hex = `#${hexMatch[1].toUpperCase()}`;
  const r = parseInt(hexMatch[1].slice(0, 2), 16);
  const g = parseInt(hexMatch[1].slice(2, 4), 16);
  const b = parseInt(hexMatch[1].slice(4, 6), 16);

  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
  }

  const lum = relativeLuminance(r, g, b);
  const contrastWhite = Number(((1.05) / (lum + 0.05)).toFixed(2));
  const contrastBlack = Number(((lum + 0.05) / 0.05).toFixed(2));

  return {
    hex,
    rgbString: `rgb(${r}, ${g}, ${b})`,
    hslString: `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`,
    contrastWhite,
    contrastBlack,
  };
}
