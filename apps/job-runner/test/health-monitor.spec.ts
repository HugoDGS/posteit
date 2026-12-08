import type { Queue } from 'bullmq';

import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { HealthMonitor } from '../src/health.js';

// Écriture du fichier témoin ralentie à 50 ms : l'arrêt peut tomber au milieu.
vi.mock('node:fs/promises', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs/promises')>();

  return {
    ...fs,
    writeFile: async (...arguments_: Parameters<typeof fs.writeFile>) => {
      await sleep(50);
      await fs.writeFile(...arguments_);
    },
  };
});

const readyQueue = {
  getBackend: () => ({ blockingClient: undefined, client: Promise.resolve({ status: 'ready' }) }),
} as unknown as Queue;

describe('HealthMonitor', () => {
  let directory: string;

  beforeAll(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'job-runner-monitor-'));
  });

  afterAll(async () => {
    await rm(directory, { force: true, recursive: true });
  });

  it('retire le fichier témoin même si l’arrêt tombe pendant une écriture', async () => {
    const file = path.join(directory, 'health');
    const monitor = new HealthMonitor(file, [readyQueue], []);
    const checking = monitor.check();

    await sleep(10);
    await monitor.onApplicationShutdown();
    await checking;

    await expect(access(file)).rejects.toThrow();
  });
});
