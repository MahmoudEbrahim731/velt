import { formatJsonText } from './textIntelligence';
import type { ClipboardItem, ExportFormat } from './types';

export interface ExportFormatOption {
  format: ExportFormat;
  label: string;
  ext: string;
  filterName: string;
  hint?: string;
}

const CODE_EXTENSION_BY_HINT: Record<string, string> = {
  JavaScript: 'js',
  TypeScript: 'ts',
  Python: 'py',
  SQL: 'sql',
  HTML: 'html',
  CSS: 'css',
  Shell: 'sh',
  JSON: 'json',
};

export function resolveCodeExtension(languageHint?: string): string {
  if (!languageHint) return 'txt';
  return CODE_EXTENSION_BY_HINT[languageHint] ?? 'txt';
}

export function getAvailableExportFormats(item: ClipboardItem): ExportFormatOption[] {
  if (item.type === 'image') {
    return [
      { format: 'png', label: 'PNG Image', ext: 'png', filterName: 'PNG Image' },
      { format: 'jpg', label: 'JPG Image', ext: 'jpg', filterName: 'JPEG Image' },
      { format: 'webp', label: 'WebP Image', ext: 'webp', filterName: 'WebP Image' },
      { format: 'pdf', label: 'PDF Document', ext: 'pdf', filterName: 'PDF Document' },
      {
        format: 'txt',
        label: 'Extracted Text (OCR)',
        ext: 'txt',
        filterName: 'Plain Text',
        hint: item.ocrText ? 'Cached OCR' : 'Auto OCR',
      },
      {
        format: 'xlsx',
        label: 'Excel from OCR',
        ext: 'xlsx',
        filterName: 'Excel Workbook',
        hint: item.ocrText ? 'Cached OCR' : 'Auto OCR',
      },
    ];
  }

  if (item.type === 'files') {
    return [
      { format: 'txt', label: 'File Paths (.txt)', ext: 'txt', filterName: 'Plain Text' },
      { format: 'csv', label: 'CSV List (Excel UTF-8)', ext: 'csv', filterName: 'CSV File' },
      { format: 'xlsx', label: 'Excel Workbook', ext: 'xlsx', filterName: 'Excel Workbook' },
      { format: 'pdf', label: 'PDF Document', ext: 'pdf', filterName: 'PDF Document' },
      { format: 'md', label: 'Markdown', ext: 'md', filterName: 'Markdown' },
    ];
  }

  const text = item.text ?? '';
  const options: ExportFormatOption[] = [];

  const isValidJson = formatJsonText(text).ok;
  if (item.category === 'Code') {
    const codeExt = resolveCodeExtension(item.languageHint);
    if (codeExt !== 'txt' && codeExt !== 'json') {
      options.push({
        format: 'code',
        label: `${item.languageHint} File`,
        ext: codeExt,
        filterName: `${item.languageHint} Source`,
      });
    }
  }

  if (isValidJson) {
    options.push({
      format: 'json',
      label: 'Pretty JSON',
      ext: 'json',
      filterName: 'JSON File',
    });
  }

  options.push(
    { format: 'pdf', label: 'PDF Document', ext: 'pdf', filterName: 'PDF Document' },
    { format: 'xlsx', label: 'Excel Workbook', ext: 'xlsx', filterName: 'Excel Workbook' },
    { format: 'csv', label: 'CSV (UTF-8 BOM)', ext: 'csv', filterName: 'CSV File' },
    { format: 'txt', label: 'Plain Text', ext: 'txt', filterName: 'Plain Text' },
    { format: 'md', label: 'Markdown', ext: 'md', filterName: 'Markdown' }
  );

  return options;
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Parses tab-separated tables, multi-line CSV, or plain line-by-line text into 2D rows.
 */
export function parseTextToRows(rawText: string): string[][] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');
  while (rawLines.length > 1 && rawLines[rawLines.length - 1].trim() === '') {
    rawLines.pop();
  }
  if (rawLines.length === 0) return [['']];

  const nonEmpty = rawLines.filter((l) => l.trim().length > 0);
  if (nonEmpty.length === 0) return [['']];

  // 1. Tab-separated table (Excel / Google Sheets / HTML tables)
  if (nonEmpty.some((l) => l.includes('\t'))) {
    return nonEmpty.map((l) => l.split('\t').map((cell) => cell.trim()));
  }

  // 2. Comma-separated rows (consistent >= 2 columns across at least 2 lines)
  if (nonEmpty.length >= 2) {
    const parsedCsv = nonEmpty.map(parseCsvLine);
    const firstCols = parsedCsv[0].length;
    if (firstCols >= 2 && parsedCsv.every((row) => row.length === firstCols)) {
      return parsedCsv;
    }
  }

  // 3. Fallback: line-by-line single column
  return nonEmpty.map((l) => [l]);
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Serializes 2D rows as RFC 4180 CSV with UTF-8 BOM so Arabic opens cleanly in Excel.
 */
export function rowsToCsvWithBom(rows: string[][]): string {
  const lines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}`;
}
