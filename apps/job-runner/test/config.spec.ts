/* eslint-disable unicorn/no-null -- BullMQ impose maxRetriesPerRequest: null */
import { describe, expect, it } from 'vitest';

import { ConfigError, loadConfig, parseJobQueues, parseRedisUrl } from '../src/config.js';

describe('parseJobQueues', () => {
  it('lit une liste séparée par des virgules, espaces compris', () => {
    expect(parseJobQueues(' matching , cv-parsing')).toEqual(['matching', 'cv-parsing']);
  });

  it('ignore les doublons et les éléments vides', () => {
    expect(parseJobQueues('matching,,matching,')).toEqual(['matching']);
  });

  it.each([undefined, '', ' , '])('refuse une liste vide (%j)', (raw) => {
    expect(() => parseJobQueues(raw)).toThrow(ConfigError);
  });

  it('refuse une queue inconnue en la nommant, avec la liste des queues possibles', () => {
    expect(() => parseJobQueues('matching,mailing')).toThrow(
      /queues inconnues : mailing\. Queues possibles : cv-parsing, digest/,
    );
  });
});

describe('parseRedisUrl', () => {
  it('lit hôte et port, base 0 par défaut', () => {
    expect(parseRedisUrl('redis://127.0.0.1:6380')).toEqual({
      db: 0,
      host: '127.0.0.1',
      maxRetriesPerRequest: null,
      port: 6380,
    });
  });

  it('lit identifiants, base et TLS', () => {
    expect(parseRedisUrl('rediss://worker:p%40ss@redis:6379/2')).toEqual({
      db: 2,
      host: 'redis',
      maxRetriesPerRequest: null,
      password: 'p@ss',
      port: 6379,
      tls: {},
      username: 'worker',
    });
  });

  it('prend le port 6379 par défaut', () => {
    expect(parseRedisUrl('redis://redis')).toMatchObject({ port: 6379 });
  });

  it.each([
    [undefined, /manquante/],
    ['pas une url', /pas une URL valide/],
    // eslint-disable-next-line sonarjs/no-clear-text-protocols -- cas refusé exprès
    ['http://redis:6379', /redis:\/\//],
    ['redis://redis:6379/abc', /numéro de base/],
  ])('refuse %j', (raw, message) => {
    expect(() => parseRedisUrl(raw)).toThrow(message);
  });
});

describe('loadConfig', () => {
  it('assemble les deux variables', () => {
    expect(
      loadConfig({ JOB_QUEUES: 'notifications', REDIS_URL: 'redis://127.0.0.1:6379' }),
    ).toMatchObject({ queues: ['notifications'], redis: { host: '127.0.0.1' } });
  });
});
