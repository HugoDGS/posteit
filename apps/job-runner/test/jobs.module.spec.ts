import 'reflect-metadata';
import { WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { JobRunnerConfig } from '../src/config.js';
import type { ProcessorRegistry } from '../src/processors.js';

import { HealthMonitor } from '../src/health.js';
import { JobsModule } from '../src/jobs.module.js';
import { PROCESSORS } from '../src/processors.js';
import { QUEUE_NAMES } from '../src/queues.js';

// register() ne fait que décrire le module : pas besoin de Redis ici.
const config: JobRunnerConfig = {
  queues: ['matching', 'digest'],
  redis: { host: '127.0.0.1', port: 6379 },
};

class MatchingProcessor extends WorkerHost {
  process(): Promise<void> {
    return Promise.resolve();
  }
}

class NotificationsProcessor extends WorkerHost {
  process(): Promise<void> {
    return Promise.resolve();
  }
}

// Registre vide, et non le vrai PROCESSORS : ces tests ne doivent pas
// dépendre des processeurs que les lots y ajouteront.
const EMPTY: ProcessorRegistry = {
  'cv-parsing': [],
  digest: [],
  exports: [],
  maintenance: [],
  matching: [],
  notifications: [],
};

const byName = (a: string, b: string): number => a.localeCompare(b);

describe('JobsModule.register', () => {
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockReturnValue();
    vi.spyOn(Logger.prototype, 'log').mockReturnValue();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('ne charge que les processeurs des queues listées', () => {
    const module = JobsModule.register(config, {
      ...EMPTY,
      matching: [MatchingProcessor],
      notifications: [NotificationsProcessor],
    });

    expect(module.providers).toStrictEqual([
      MatchingProcessor,
      expect.objectContaining({ provide: HealthMonitor }),
    ]);
  });

  it('signale une queue listée sans processeur, et elle seule', () => {
    JobsModule.register(config, { ...EMPTY, matching: [MatchingProcessor] });

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('« digest »'));
  });
});

describe('PROCESSORS', () => {
  it('a une entrée pour chaque queue connue', () => {
    expect(Object.keys(PROCESSORS).toSorted(byName)).toStrictEqual(
      [...QUEUE_NAMES].toSorted(byName),
    );
  });
});
