import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { HEALTH_MAX_AGE_MS, isFresh, unhealthyReasons } from '../src/health.js';

describe('unhealthyReasons', () => {
  const running = { queue: 'digest', running: true };

  it('rend une liste vide si Redis est prêt et les workers tournent', () => {
    expect(unhealthyReasons({ redis: ['ready', 'ready'], workers: [running] })).toEqual([]);
  });

  it('rend une liste vide sans worker : seul Redis compte', () => {
    expect(unhealthyReasons({ redis: ['ready'], workers: [] })).toEqual([]);
  });

  it.each(['reconnecting', 'connecting', 'close', 'end'])(
    'signale Redis dès qu’une connexion est « %s »',
    (status) => {
      expect(unhealthyReasons({ redis: ['ready', status], workers: [running] })).toEqual([
        'Redis injoignable',
      ]);
    },
  );

  it('nomme chaque worker arrêté, après Redis', () => {
    expect(
      unhealthyReasons({
        redis: ['reconnecting'],
        workers: [running, { queue: 'matching', running: false }],
      }),
    ).toEqual(['Redis injoignable', 'worker de la queue « matching » arrêté']);
  });
});

describe('isFresh', () => {
  let directory: string;
  let file: string;

  beforeAll(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'job-runner-health-'));
    file = path.join(directory, 'health');
    await writeFile(file, '');
  });

  afterAll(async () => {
    await rm(directory, { force: true, recursive: true });
  });

  it('accepte un fichier témoin récent', async () => {
    await expect(isFresh(file, HEALTH_MAX_AGE_MS)).resolves.toBe(true);
  });

  it('refuse un fichier témoin trop vieux : le processus est bloqué', async () => {
    const old = new Date(Date.now() - HEALTH_MAX_AGE_MS - 1000);

    await utimes(file, old, old);
    await expect(isFresh(file, HEALTH_MAX_AGE_MS)).resolves.toBe(false);
  });

  it('refuse un fichier témoin absent', async () => {
    await expect(isFresh(path.join(directory, 'absent'), HEALTH_MAX_AGE_MS)).resolves.toBe(false);
  });
});
