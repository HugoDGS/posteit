import { describe, expect, it } from 'vitest';

import { ConfigError, loadConfig } from '../src/config.js';

const DB = 'mongodb://127.0.0.1:27021/profile';

describe('loadConfig', () => {
  it('lit la base et prend 127.0.0.1:50054 par défaut', () => {
    expect(loadConfig({ PROFILE_DB_URL: DB })).toEqual({
      databaseUrl: DB,
      grpcUrl: '127.0.0.1:50054',
    });
  });

  it('accepte un replica set et des options', () => {
    const url = 'mongodb://h1:27017,h2:27017/profile?replicaSet=rs0';

    expect(loadConfig({ PROFILE_DB_URL: url }).databaseUrl).toBe(url);
  });

  it('accepte une adresse gRPC hôte:port', () => {
    expect(loadConfig({ PROFILE_DB_URL: DB, PROFILE_GRPC_URL: '0.0.0.0:50054' }).grpcUrl).toBe(
      '0.0.0.0:50054',
    );
  });

  it.each([
    [undefined, /manquante/],
    ['', /manquante/],
    ['pas une url', /mongodb:\/\//],
    ['mongodb://', /mongodb:\/\//],
    ['postgres://127.0.0.1/profile', /mongodb:\/\//],
    ['mongodb://127.0.0.1:27021', /nommer la base/],
    ['mongodb://127.0.0.1:27021/', /nommer la base/],
    ['mongodb://127.0.0.1:27021/?replicaSet=rs0', /nommer la base/],
  ])('refuse PROFILE_DB_URL = %s', (value, message) => {
    expect(() => loadConfig({ PROFILE_DB_URL: value })).toThrow(message);
    expect(() => loadConfig({ PROFILE_DB_URL: value })).toThrow(ConfigError);
  });

  it.each(['50054', 'grpc://127.0.0.1:50054', '127.0.0.1:0', '127.0.0.1:65536', '127.0.0.1:port'])(
    'refuse PROFILE_GRPC_URL = %s',
    (value) => {
      expect(() => loadConfig({ PROFILE_DB_URL: DB, PROFILE_GRPC_URL: value })).toThrow(
        /hôte:port/,
      );
    },
  );
});
