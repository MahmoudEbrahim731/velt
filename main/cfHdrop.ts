import fs from 'node:fs';
import path from 'node:path';
import type { FileEntry } from '../shared/types';

/**
 * Parses a Windows CF_HDROP clipboard buffer (DROPFILES struct + null-terminated path list).
 */
export function parseCfHdrop(buffer: Buffer): string[] {
  if (!buffer || buffer.length < 20) return [];

  const pFiles = buffer.readUInt32LE(0);
  const fWide = buffer.readUInt32LE(16) !== 0;

  if (pFiles >= buffer.length) return [];

  const payload = buffer.subarray(pFiles);
  const paths: string[] = [];

  if (fWide) {
    const decoded = payload.toString('utf16le');
    const parts = decoded.split('\0');
    for (const part of parts) {
      if (part.length === 0) break;
      const trimmed = part.trim();
      if (trimmed) paths.push(trimmed);
    }
  } else {
    const decoded = payload.toString('latin1');
    const parts = decoded.split('\0');
    for (const part of parts) {
      if (part.length === 0) break;
      const trimmed = part.trim();
      if (trimmed) paths.push(trimmed);
    }
  }

  return paths;
}

/**
 * Serializes file paths into a Windows CF_HDROP buffer for Explorer paste compatibility.
 */
export function buildCfHdrop(paths: string[]): Buffer {
  const headerSize = 20;
  const header = Buffer.alloc(headerSize);
  header.writeUInt32LE(headerSize, 0); // pFiles
  header.writeInt32LE(0, 4); // pt.x
  header.writeInt32LE(0, 8); // pt.y
  header.writeUInt32LE(0, 12); // fNC
  header.writeUInt32LE(1, 16); // fWide = TRUE (UTF-16LE)

  const bodyStr = `${paths.join('\0')}\0\0`;
  const body = Buffer.from(bodyStr, 'utf16le');
  return Buffer.concat([header, body]);
}

/**
 * Resolves metadata (filename, directory flag, byte size) for copied Explorer paths.
 */
export async function inspectFileEntries(paths: string[]): Promise<FileEntry[]> {
  const slice = paths.slice(0, 100);
  const results = await Promise.all(
    slice.map(async (targetPath): Promise<FileEntry> => {
      const name = path.basename(targetPath) || targetPath;
      try {
        const stat = await fs.promises.stat(targetPath);
        const isDir = stat.isDirectory();
        return {
          path: targetPath,
          name,
          isDirectory: isDir,
          sizeBytes: isDir ? undefined : stat.size,
        };
      } catch {
        return {
          path: targetPath,
          name,
          isDirectory: false,
        };
      }
    })
  );
  return results;
}
