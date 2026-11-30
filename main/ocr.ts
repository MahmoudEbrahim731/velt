import { app } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { Worker } from 'tesseract.js';

const IDLE_TERMINATE_MS = 60_000;

let activeWorker: Worker | null = null;
let workerInitPromise: Promise<Worker> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

function resolveTessdataDir(): string {
  const candidates = [
    path.join(process.resourcesPath ?? '', 'tessdata'),
    path.resolve(app.getAppPath(), 'resources', 'tessdata'),
    path.resolve(__dirname, '..', '..', 'resources', 'tessdata'),
  ];
  for (const candidate of candidates) {
    if (
      candidate &&
      fs.existsSync(path.join(candidate, 'eng.traineddata')) &&
      fs.existsSync(path.join(candidate, 'ara.traineddata'))
    ) {
      return candidate;
    }
  }
  return candidates[1];
}

function resetIdleTimer(): void {
  if (idleTimer) {
    clearTimeout(idleTimer);
  }
  idleTimer = setTimeout(() => {
    void terminateOcrWorker();
  }, IDLE_TERMINATE_MS);
}

async function getWorker(): Promise<Worker> {
  if (activeWorker) {
    resetIdleTimer();
    return activeWorker;
  }
  if (workerInitPromise) {
    return workerInitPromise;
  }

  workerInitPromise = (async () => {
    const tessdataDir = resolveTessdataDir();
    if (!fs.existsSync(path.join(tessdataDir, 'eng.traineddata'))) {
      throw new Error(`Missing eng.traineddata in ${tessdataDir}`);
    }
    if (!fs.existsSync(path.join(tessdataDir, 'ara.traineddata'))) {
      throw new Error(`Missing ara.traineddata in ${tessdataDir}`);
    }

    // Strictly lazy-loaded on first OCR invocation (zero startup cost)
    const tesseract = await import('tesseract.js');
    const worker = await tesseract.createWorker(['ara', 'eng'], 1, {
      langPath: tessdataDir,
      gzip: false,
      cacheMethod: 'none',
    });

    activeWorker = worker;
    workerInitPromise = null;
    resetIdleTimer();
    return worker;
  })().catch((err) => {
    workerInitPromise = null;
    throw err;
  });

  return workerInitPromise;
}

export async function recognizePngBuffer(pngBuffer: Buffer): Promise<string> {
  const worker = await getWorker();
  resetIdleTimer();
  const result = await worker.recognize(pngBuffer);
  resetIdleTimer();
  return (result.data?.text ?? '').trim();
}

export async function terminateOcrWorker(): Promise<void> {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  if (workerInitPromise) {
    try {
      const pending = await workerInitPromise;
      await pending.terminate();
    } catch {
      // ignore init failure during shutdown
    }
    workerInitPromise = null;
  }
  if (activeWorker) {
    const w = activeWorker;
    activeWorker = null;
    try {
      await w.terminate();
    } catch {
      // ignore terminate errors
    }
  }
  try {
    (globalThis as { gc?: () => void }).gc?.();
  } catch {
    // ignore if --expose-gc is not set
  }
}
