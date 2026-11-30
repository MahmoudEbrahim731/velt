import { nativeImage } from 'electron';

function bgraToRgba(bgra: Buffer): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(bgra.length);
  for (let i = 0; i < bgra.length; i += 4) {
    rgba[i] = bgra[i + 2];     // R
    rgba[i + 1] = bgra[i + 1]; // G
    rgba[i + 2] = bgra[i];     // B
    rgba[i + 3] = bgra[i + 3]; // A
  }
  return rgba;
}

async function decodeNativeImageQr(img: Electron.NativeImage): Promise<string | null> {
  if (img.isEmpty()) return null;
  const { width, height } = img.getSize();
  if (width < 16 || height < 16) return null;

  const bgra = img.toBitmap();
  if (!bgra || bgra.length < width * height * 4) return null;

  const rgba = bgraToRgba(bgra);
  // Strictly lazy-loaded on QR scan (zero startup cost)
  const mod = await import('jsqr');
  const jsQR = mod.default;
  const result = jsQR(rgba, width, height, { inversionAttempts: 'attemptBoth' });
  const text = result?.data?.trim();
  return text && text.length > 0 ? text : null;
}

export async function decodeQrFromPngBuffer(pngBuffer: Buffer): Promise<string | null> {
  try {
    const img = nativeImage.createFromBuffer(pngBuffer);
    return await decodeNativeImageQr(img);
  } catch {
    return null;
  }
}

export async function decodeQrFromFile(filePath: string): Promise<string | null> {
  try {
    const img = nativeImage.createFromPath(filePath);
    return await decodeNativeImageQr(img);
  } catch {
    return null;
  }
}
