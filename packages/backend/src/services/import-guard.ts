import { env } from '../config/env.js';

export class ImportBusyError extends Error {
  readonly status = 503;
  readonly code = 'IMPORT_BUSY';

  constructor(message = 'Server import sedang sibuk; silakan coba lagi sesaat.') {
    super(message);
    this.name = 'ImportBusyError';
  }
}

type Waiter = {
  resolve: () => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
};

let activeCount = 0;
const waitQueue: Waiter[] = [];

function releaseSlot(): void {
  activeCount = Math.max(0, activeCount - 1);
  const next = waitQueue.shift();
  if (next) {
    clearTimeout(next.timer);
    activeCount += 1;
    next.resolve();
  }
}

async function acquireSlot(): Promise<void> {
  const maxConcurrent = Math.max(1, env.IMPORT_MAX_CONCURRENT_OPS);
  if (activeCount < maxConcurrent) {
    activeCount += 1;
    return;
  }

  const maxQueue = Math.max(0, env.IMPORT_QUEUE_MAX);
  if (waitQueue.length >= maxQueue) {
    throw new ImportBusyError();
  }

  const timeoutMs = Math.max(100, env.IMPORT_QUEUE_TIMEOUT_MS);
  await new Promise<void>((resolve, reject) => {
    const waiter: Waiter = {
      resolve,
      reject,
      timer: setTimeout(() => {
        const idx = waitQueue.indexOf(waiter);
        if (idx !== -1) waitQueue.splice(idx, 1);
        reject(new ImportBusyError('Antrean import penuh atau waktu tunggu habis; silakan coba lagi.'));
      }, timeoutMs),
    };
    waitQueue.push(waiter);
  });
}

/**
 * Serializes or bounds concurrent heavy import operations (parse, preview, execute, bulk)
 * to protect Render Free memory/CPU headroom while guaranteeing slot release on failure.
 */
export async function withImportGuard<T>(fn: () => Promise<T>): Promise<T> {
  await acquireSlot();
  try {
    return await fn();
  } finally {
    releaseSlot();
  }
}

export function getImportGuardState() {
  return { activeCount, queuedCount: waitQueue.length };
}
