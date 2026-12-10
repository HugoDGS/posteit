import { describe, expect, it } from 'vitest';

import { ConfigError, loadConfig } from '../src/config.js';

const DB = 'mongodb://127.0.0.1:27019/offer';

describe('loadConfig', () => {
  it('lit la base et prend 127.0.0.1:50052 par défaut', () => {
    expect(loadConfig({ OFFER_DB_URL: DB })).toEqual({
      databaseUrl: DB,
      grpcUrl: '127.0.0.1:50052',
    });
  });

  it('accepte un replica set et des options', () => {
    const url = 'mongodb://h1:27017,h2:27017/offer?replicaSet=rs0';

    expect(loadConfig({ OFFER_DB_URL: url }).databaseUrl).toBe(url);
  });

  it('accepte une adresse gRPC hôte:port', () => {
    expect(loadConfig({ OFFER_DB_URL: DB, OFFER_GRPC_URL: '0.0.0.0:50052' }).grpcUrl).toBe(
      '0.0.0.0:50052',
    );
  });

  it.each([
    [undefined, /manquante/],
    ['', /manquante/],
    ['pas une url', /mongodb:\/\//],
    ['mongodb://', /mongodb:\/\//],
    ['postgres://127.0.0.1/offer', /mongodb:\/\//],
    ['mongodb://127.0.0.1:27019', /nommer la base/],
    ['mongodb://127.0.0.1:27019/', /nommer la base/],
    ['mongodb://127.0.0.1:27019/?replicaSet=rs0', /nommer la base/],
  ])('refuse OFFER_DB_URL = %s', (value, message) => {
    expect(() => loadConfig({ OFFER_DB_URL: value })).toThrow(message);
    expect(() => loadConfig({ OFFER_DB_URL: value })).toThrow(ConfigError);
  });

  it.each(['50052', 'grpc://127.0.0.1:50052', '127.0.0.1:0', '127.0.0.1:65536', '127.0.0.1:port'])(
    'refuse OFFER_GRPC_URL = %s',
    (value) => {
      expect(() => loadConfig({ OFFER_DB_URL: DB, OFFER_GRPC_URL: value })).toThrow(/hôte:port/);
    },
  );
});
