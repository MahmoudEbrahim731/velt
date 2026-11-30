import { BrowserWindow, nativeImage } from 'electron';
import fs from 'node:fs';
import {
  getAvailableExportFormats,
  parseTextToRows,
  rowsToCsvWithBom,
} from '../shared/exportFormats';
import { formatJsonText } from '../shared/textIntelligence';
import type { ClipboardItem, ExportFormat } from '../shared/types';
import { recognizePngBuffer } from './ocr';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hasArabicScript(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

export function buildDefaultExportFilename(item: ClipboardItem, ext: string): string {
  const stamp = new Date().toISOString().slice(0, 10);
  let base = 'velt-clip';
  if (item.isSnippet && item.snippetTitle) {
    base = item.snippetTitle;
  } else if (item.type === 'image') {
    base = 'velt-image';
  } else if (item.type === 'color' && item.colorHex) {
    base = `velt-color-${item.colorHex.replace('#', '')}`;
  } else if (item.type === 'code' && item.languageHint) {
    base = `velt-${item.languageHint.toLowerCase()}`;
  } else if (item.type === 'link') {
    try {
      const host = new URL((item.text ?? '').trim()).hostname.replace(/^www\./, '');
      if (host) base = `velt-${host}`;
    } catch {
      base = 'velt-link';
    }
  } else if (item.type === 'files') {
    base = 'velt-files';
  }

  const cleanBase = base
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);

  return `${cleanBase || 'velt-export'}-${stamp}.${ext}`;
}

async function runWithHiddenWindow<T>(fn: (win: BrowserWindow) => Promise<T>): Promise<T> {
  const win = new BrowserWindow({
    show: false,
    width: 960,
    height: 720,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  try {
    return await fn(win);
  } finally {
    if (!win.isDestroyed()) {
      win.destroy();
    }
  }
}

async function convertPngToWebp(pngBuffer: Buffer): Promise<Buffer> {
  const pngDataUrl = `data:image/png;base64,${pngBuffer.toString('base64')}`;
  return runWithHiddenWindow(async (win) => {
    await win.loadURL('data:text/html;charset=utf-8,<!doctype html><html><body></body></html>');
    const webpDataUrl = (await win.webContents.executeJavaScript(`
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth || img.width;
          c.height = img.naturalHeight || img.height;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0);
          resolve(c.toDataURL('image/webp', 0.92));
        };
        img.onerror = () => reject(new Error('Failed to decode PNG for WebP conversion'));
        img.src = ${JSON.stringify(pngDataUrl)};
      })
    `)) as string;

    const commaIdx = webpDataUrl.indexOf(',');
    if (commaIdx === -1) {
      throw new Error('Failed to encode WebP image');
    }
    return Buffer.from(webpDataUrl.slice(commaIdx + 1), 'base64');
  });
}

async function renderHtmlToPdf(html: string): Promise<Buffer> {
  return runWithHiddenWindow(async (win) => {
    const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
    await win.loadURL(dataUrl);
    return win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.4, bottom: 0.4, left: 0.4, right: 0.4 },
    });
  });
}

function buildPdfDocumentTitle(item: ClipboardItem): string {
  const dateStr = new Date(item.updatedAt || Date.now()).toISOString().slice(0, 10);
  let label: string = item.category || 'Clipboard';
  if (item.isSnippet && item.snippetTitle) {
    label = item.snippetTitle;
  } else if (item.type === 'image') {
    label = 'Image';
  } else if (item.type === 'color' && item.colorHex) {
    label = item.colorHex;
  } else if (item.type === 'code' && item.languageHint) {
    label = item.languageHint;
  } else if (item.type === 'text') {
    label = 'Text';
  }
  return escapeHtml(`Velt Export — ${label} (${dateStr})`);
}

function buildImagePdfHtml(pngDataUrl: string, item: ClipboardItem): string {
  const docTitle = buildPdfDocumentTitle(item);
  const caption = escapeHtml(
    `${item.imageWidth ?? ''}×${item.imageHeight ?? ''} px · ${item.sourceApp}`.replace(/^×\s*px\s*·\s*/, '')
  );
  return `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <title>${docTitle}</title>
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-height: 100vh;
        padding: 16px;
        color: #4b5563;
      }
      img {
        max-width: 100%;
        max-height: 92vh;
        object-fit: contain;
        border-radius: 6px;
      }
      .cap {
        margin-top: 10px;
        font-size: 11px;
        color: #6b7280;
      }
    </style>
  </head>
  <body>
    <img src="${pngDataUrl}" alt="Exported clipboard image" />
    <div class="cap">${caption}</div>
  </body>
</html>`;
}

function buildTextPdfHtml(item: ClipboardItem, text: string): string {
  const rtl = item.type !== 'code' && hasArabicScript(text);
  const docTitle = buildPdfDocumentTitle(item);
  const title = escapeHtml(
    item.isSnippet && item.snippetTitle
      ? item.snippetTitle
      : item.languageHint ?? item.category
  );
  const meta = escapeHtml(
    `${item.sourceApp} · ${new Date(item.updatedAt).toLocaleString()}`
  );
  const bodyHtml =
    item.type === 'code'
      ? `<pre dir="ltr">${escapeHtml(text)}</pre>`
      : `<div class="prose" dir="${rtl ? 'rtl' : 'auto'}">${escapeHtml(text)}</div>`;

  const colorBanner =
    item.type === 'color' && item.colorHex
      ? `<div class="swatch" style="background:${escapeHtml(item.colorHex)}"><span>${escapeHtml(text.trim())}</span></div>`
      : '';

  return `<!doctype html>
<html dir="${rtl ? 'rtl' : 'ltr'}">
  <head>
    <meta charset="UTF-8" />
    <title>${docTitle}</title>
    <style>
      * { box-sizing: border-box; }
      body {
        font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
        color: #111827;
        line-height: 1.65;
        padding: 20px 24px;
        font-size: 13px;
      }
      header {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        border-bottom: 1px solid #e5e7eb;
        padding-bottom: 10px;
        margin-bottom: 16px;
      }
      .title { font-size: 14px; font-weight: 700; color: #1f2937; }
      .meta { font-size: 11px; color: #6b7280; }
      .swatch {
        height: 84px;
        border-radius: 10px;
        display: flex;
        align-items: flex-end;
        padding: 12px;
        margin-bottom: 14px;
        border: 1px solid rgba(0,0,0,0.1);
      }
      .swatch span {
        background: rgba(0,0,0,0.65);
        color: #fff;
        padding: 3px 8px;
        border-radius: 5px;
        font-family: Consolas, monospace;
        font-size: 12px;
      }
      .prose {
        white-space: pre-wrap;
        word-break: break-word;
      }
      pre {
        white-space: pre-wrap;
        word-break: break-word;
        font-family: 'Cascadia Code', Consolas, monospace;
        font-size: 11.5px;
        line-height: 1.55;
        background: #f8fafc;
        border: 1px solid #e5e7eb;
        border-radius: 8px;
        padding: 14px;
      }
    </style>
  </head>
  <body>
    <header>
      <div class="title">${title}</div>
      <div class="meta">${meta}</div>
    </header>
    ${colorBanner}
    ${bodyHtml}
  </body>
</html>`;
}

async function writeRowsToXlsx(rows: string[][], targetPath: string): Promise<void> {
  // Strictly lazy-loaded on export (zero startup overhead, zero node-gyp)
  const mod = await import('write-excel-file/node');
  const writeXlsxFile = mod.default;

  const colCount = Math.max(1, ...rows.map((r) => r.length));
  const hasArabic = rows.some((r) => r.some((cell) => hasArabicScript(cell)));
  const hasMultiColumnHeader = colCount > 1 && rows.length > 1;

  const colWidths = Array.from({ length: colCount }, (_, colIdx) => {
    let maxLen = 10;
    for (const row of rows) {
      const val = row[colIdx] ?? '';
      if (val.length > maxLen) maxLen = val.length;
    }
    return { width: Math.min(60, Math.max(12, maxLen + 3)) };
  });

  const sheetData = rows.map((row, rowIdx) =>
    Array.from({ length: colCount }, (_unused, colIdx) => ({
      type: String,
      value: row[colIdx] ?? '',
      fontWeight: hasMultiColumnHeader && rowIdx === 0 ? ('bold' as const) : undefined,
      align: hasArabic ? ('right' as const) : undefined,
    }))
  );

  await writeXlsxFile(sheetData, {
    columns: colWidths,
    rightToLeft: hasArabic,
    sheet: 'Velt Export',
  }).toFile(targetPath);
}

function getExportableText(item: ClipboardItem): string {
  if (item.type === 'files' && item.files) {
    return item.files.map((f) => f.path).join('\n');
  }
  return item.text ?? '';
}

export async function exportClipboardItem(params: {
  item: ClipboardItem;
  format: ExportFormat;
  targetPath: string;
  srcAssetPath?: string | null;
}): Promise<{ ocrText?: string }> {
  const { item, format, targetPath, srcAssetPath } = params;
  const allowed = getAvailableExportFormats(item);
  if (!allowed.some((entry) => entry.format === format)) {
    throw new Error(`Unsupported export format "${format}" for ${item.type}`);
  }

  if (item.type === 'image') {
    if (!srcAssetPath || !fs.existsSync(srcAssetPath)) {
      throw new Error('Image asset missing on disk');
    }

    if (format === 'png') {
      await fs.promises.copyFile(srcAssetPath, targetPath);
      return {};
    }

    if (format === 'jpg') {
      const img = nativeImage.createFromPath(srcAssetPath);
      if (img.isEmpty()) throw new Error('Failed to load image');
      await fs.promises.writeFile(targetPath, img.toJPEG(92));
      return {};
    }

    if (format === 'webp') {
      const pngBuf = await fs.promises.readFile(srcAssetPath);
      const webpBuf = await convertPngToWebp(pngBuf);
      await fs.promises.writeFile(targetPath, webpBuf);
      return {};
    }

    if (format === 'pdf') {
      const pngBuf = await fs.promises.readFile(srcAssetPath);
      const pngDataUrl = `data:image/png;base64,${pngBuf.toString('base64')}`;
      const pdfBuf = await renderHtmlToPdf(buildImagePdfHtml(pngDataUrl, item));
      await fs.promises.writeFile(targetPath, pdfBuf);
      return {};
    }

    if (format === 'txt' || format === 'xlsx') {
      let ocrText = item.ocrText?.trim() ?? '';
      let extractedNow = false;
      if (!ocrText) {
        const pngBuf = await fs.promises.readFile(srcAssetPath);
        ocrText = await recognizePngBuffer(pngBuf);
        extractedNow = true;
      }
      if (!ocrText) {
        throw new Error('No text detected in image');
      }
      if (format === 'txt') {
        await fs.promises.writeFile(targetPath, ocrText, 'utf8');
      } else {
        await writeRowsToXlsx(parseTextToRows(ocrText), targetPath);
      }
      return extractedNow ? { ocrText } : {};
    }
  }

  const text = getExportableText(item);

  if (format === 'pdf') {
    const pdfBuf = await renderHtmlToPdf(buildTextPdfHtml(item, text));
    await fs.promises.writeFile(targetPath, pdfBuf);
    return {};
  }

  if (format === 'xlsx') {
    await writeRowsToXlsx(parseTextToRows(text), targetPath);
    return {};
  }

  if (format === 'csv') {
    const csvContent = rowsToCsvWithBom(parseTextToRows(text));
    await fs.promises.writeFile(targetPath, csvContent, 'utf8');
    return {};
  }

  if (format === 'json') {
    const formatted = formatJsonText(text);
    const content = formatted.ok ? formatted.result : text;
    await fs.promises.writeFile(targetPath, content, 'utf8');
    return {};
  }

  // txt, md, or code
  await fs.promises.writeFile(targetPath, text, 'utf8');
  return {};
}
