/**
 * Preprocesses an image URL in pure HTML5 Canvas / OffscreenCanvas (2x upscale,
 * grayscale, auto dark-mode invert, and contrast/threshold boost) for offline Tesseract OCR.
 */
export async function preprocessImageUrlForOcr(imageUrl: string): Promise<Uint8Array> {
  const img = new Image();
  img.crossOrigin = 'anonymous';

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load image for OCR'));
    img.src = imageUrl;
  });

  const outW = Math.max(1, img.naturalWidth * 2);
  const outH = Math.max(1, img.naturalHeight * 2);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, outW, outH);

    const imgData = ctx.getImageData(0, 0, outW, outH);
    const data = imgData.data;
    const pixelCount = outW * outH;
    const grays = new Uint8Array(pixelCount);
    let lumSum = 0;

    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      grays[p] = lum;
      lumSum += lum;
    }

    const isDarkBg = lumSum / Math.max(1, pixelCount) < 128;
    const contrast = 1.48;

    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      let v = isDarkBg ? 255 - grays[p] : grays[p];
      v = (v - 128) * contrast + 128;
      if (v > 215) v = 255;
      else if (v < 45) v = 0;
      else v = Math.max(0, Math.min(255, Math.round(v)));

      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }

    ctx.putImageData(imgData, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) {
      throw new Error('Failed to encode OCR PNG');
    }

    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    img.src = '';
  }
}
