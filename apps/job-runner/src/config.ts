import type { ConnectionOptions } from 'bullmq';

import { isQueueName, QUEUE_NAMES, type QueueName } from './queues.js';

export interface JobRunnerConfig {
  queues: QueueName[];
  redis: ConnectionOptions;
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

export function loadConfig(env: NodeJS.ProcessEnv): JobRunnerConfig {
  return {
    queues: parseJobQueues(env['JOB_QUEUES']),
    redis: parseRedisUrl(env['REDIS_URL']),
  };
}

/**
 * Lit `JOB_QUEUES`, une liste séparée par des virgules, par exemple
 * `matching,cv-parsing`. Chaque instance ne traite que ces queues : c'est ce qui
 * permet de multiplier les réplicas d'une queue sans toucher aux autres.
 */
export function parseJobQueues(raw: string | undefined): QueueName[] {
  const names = (raw ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');

  if (names.length === 0) {
    throw new ConfigError(`JOB_QUEUES est vide. Queues possibles : ${QUEUE_NAMES.join(', ')}.`);
  }

  const unknown = names.filter((name) => !isQueueName(name));

  if (unknown.length > 0) {
    throw new ConfigError(
      `JOB_QUEUES contient des queues inconnues : ${unknown.join(', ')}. ` +
        `Queues possibles : ${QUEUE_NAMES.join(', ')}.`,
    );
  }

  return [...new Set(names.filter((name) => isQueueName(name)))];
}

/** Lit `REDIS_URL` (`redis://[user:password@]host:port[/db]`). */
export function parseRedisUrl(raw: string | undefined): ConnectionOptions {
  if (raw === undefined || raw === '') {
    throw new ConfigError('REDIS_URL est manquante, par exemple redis://127.0.0.1:6379.');
  }

  let url: URL;

  try {
    url = new URL(raw);
  } catch {
    throw new ConfigError('REDIS_URL n’est pas une URL valide.');
  }
  if (url.protocol !== 'redis:' && url.protocol !== 'rediss:') {
    throw new ConfigError('REDIS_URL doit commencer par redis:// ou rediss://.');
  }

  const database = url.pathname.length > 1 ? Number(url.pathname.slice(1)) : 0;

  if (!Number.isInteger(database) || database < 0) {
    throw new ConfigError('REDIS_URL : le numéro de base doit être un entier positif ou nul.');
  }

  return {
    db: database,
    host: url.hostname,
    // BullMQ exige null pour les workers : une commande bloquante ne doit pas
    // échouer après un nombre fixe de tentatives pendant une coupure de Redis.
    // eslint-disable-next-line unicorn/no-null -- valeur imposée par ioredis
    maxRetriesPerRequest: null,
    port: url.port === '' ? 6379 : Number(url.port),
    ...(url.username === '' ? {} : { username: decodeURIComponent(url.username) }),
    ...(url.password === '' ? {} : { password: decodeURIComponent(url.password) }),
    ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
  };
}
