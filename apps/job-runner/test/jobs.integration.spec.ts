import 'reflect-metadata';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { type ConnectionOptions, type Job, Queue } from 'bullmq';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { ProcessorRegistry } from '../src/processors.js';
import type { QueueName } from '../src/queues.js';

import { parseRedisUrl } from '../src/config.js';
import { HealthMonitor } from '../src/health.js';
import { JobsModule } from '../src/jobs.module.js';

// Ces tests ont besoin d'un vrai Redis : `pnpm infra`, puis REDIS_URL.
// La base 15 les isole des données de développement.
// Ils ne sont sautés qu'en local : en CI, un REDIS_URL absent les fait
// échouer, au lieu de laisser passer une CI verte sans eux.
const redisUrl = process.env['REDIS_URL'];
const skipWithoutRedis = redisUrl === undefined && process.env['CI'] === undefined;
const JOB_DURATION_MS = 400;

const seen: { finished: boolean; queue: string }[] = [];

@Processor('digest')
class DigestProcessor extends WorkerHost {
  override process(): Promise<string> {
    seen.push({ finished: true, queue: 'digest' });

    return Promise.resolve('ok');
  }
}

@Processor('maintenance')
class MaintenanceProcessor extends WorkerHost {
  override async process(job: Job<{ slow?: boolean }>): Promise<string> {
    const entry = { finished: false, queue: 'maintenance' };

    seen.push(entry);
    if (job.data.slow === true) await sleep(JOB_DURATION_MS);
    entry.finished = true;

    return 'ok';
  }
}

const registry: ProcessorRegistry = {
  'cv-parsing': [],
  digest: [DigestProcessor],
  exports: [],
  maintenance: [MaintenanceProcessor],
  matching: [],
  notifications: [],
};

let healthFile: string;

async function exists(file: string): Promise<boolean> {
  return access(file).then(
    () => true,
    () => false,
  );
}

async function startRunner(connection: ConnectionOptions, queues: QueueName[]) {
  @Module({ imports: [JobsModule.register({ queues, redis: connection }, registry, healthFile)] })
  class TestModule {}

  // Un contexte sans serveur HTTP, comme NestFactory.createApplicationContext.
  const moduleReference = await Test.createTestingModule({ imports: [TestModule] }).compile();

  await moduleReference.init();

  return moduleReference;
}

async function waitFor(
  condition: () => boolean | Promise<boolean>,
  timeoutMs = 5000,
): Promise<void> {
  const start = Date.now();

  while (!(await condition())) {
    if (Date.now() - start > timeoutMs) throw new Error('délai dépassé');
    await sleep(20);
  }
}

describe.skipIf(skipWithoutRedis)('job-runner sur Redis', () => {
  let connection: ConnectionOptions;
  const opened: Queue[] = [];

  function queue(name: QueueName): Queue {
    const created = new Queue(name, { connection });

    opened.push(created);

    return created;
  }

  beforeAll(async () => {
    connection = { ...parseRedisUrl(redisUrl), db: 15 };
    healthFile = path.join(await mkdtemp(path.join(tmpdir(), 'job-runner-')), 'health');
  });

  afterAll(async () => {
    await rm(path.dirname(healthFile), { force: true, recursive: true });
  });

  afterEach(async () => {
    seen.length = 0;
    for (const created of opened.splice(0)) {
      await created.obliterate({ force: true });
      await created.close();
    }
  });

  it('traite un job de test', async () => {
    const app = await startRunner(connection, ['maintenance']);
    const job = await queue('maintenance').add('ping', {});

    await waitFor(() => seen.some((entry) => entry.finished));
    await app.close();

    expect(await job.getState()).toBe('completed');
  });

  it('ne traite que les queues listées dans JOB_QUEUES', async () => {
    const app = await startRunner(connection, ['maintenance']);
    const ignored = await queue('digest').add('ping', {});

    await queue('maintenance').add('ping', {});

    await waitFor(() => seen.some((entry) => entry.queue === 'maintenance'));
    await sleep(200);
    await app.close();

    expect(seen.map((entry) => entry.queue)).toEqual(['maintenance']);
    expect(await ignored.getState()).toBe('waiting');
  });

  it('laisse finir le job en cours quand on arrête l’instance', async () => {
    const app = await startRunner(connection, ['maintenance']);
    const job = await queue('maintenance').add('slow', { slow: true });

    await waitFor(() => seen.length === 1);
    expect(seen[0]?.finished).toBe(false);
    await app.close();

    expect(seen[0]?.finished).toBe(true);
    expect(await job.getState()).toBe('completed');
  });

  it('écrit le fichier témoin une fois démarré, et le retire à l’arrêt', async () => {
    const app = await startRunner(connection, ['digest', 'maintenance']);

    await waitFor(() => exists(healthFile));
    await app.close();

    expect(await exists(healthFile)).toBe(false);
  });

  it('passe malade, et retire le fichier témoin, quand un worker s’arrête', async () => {
    const app = await startRunner(connection, ['digest', 'maintenance']);

    await waitFor(() => exists(healthFile));
    await app.get(DigestProcessor).worker.close();

    expect(await app.get(HealthMonitor).check()).toEqual(['worker de la queue « digest » arrêté']);
    expect(await exists(healthFile)).toBe(false);
    await app.close();
  });
});
