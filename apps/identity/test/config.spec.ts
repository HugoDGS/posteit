import { describe, expect, it } from 'vitest';

import { ConfigError, loadConfig } from '../src/config.js';

const DB = 'mongodb://127.0.0.1:27018/identity';
const KEY = '../../.secrets/jwt-private.pem';
const ENV = { IDENTITY_DB_URL: DB, JWT_PRIVATE_KEY_FILE: KEY };

describe('loadConfig', () => {
  it('lit la base et prend 127.0.0.1:50051 par défaut', () => {
    expect(loadConfig(ENV)).toEqual({
      databaseUrl: DB,
      grpcUrl: '127.0.0.1:50051',
      jwtPrivateKeyFile: KEY,
    });
  });

  it('accepte un replica set et des options', () => {
    const url = 'mongodb://h1:27017,h2:27017/identity?replicaSet=rs0';

    expect(loadConfig({ ...ENV, IDENTITY_DB_URL: url }).databaseUrl).toBe(url);
  });

  it('accepte une adresse gRPC hôte:port', () => {
    expect(loadConfig({ ...ENV, IDENTITY_GRPC_URL: '0.0.0.0:50051' }).grpcUrl).toBe(
      '0.0.0.0:50051',
    );
  });

  it.each([undefined, ''])(
    'exige JWT_PRIVATE_KEY_FILE (%s) et dit comment créer la clé',
    (value) => {
      expect(() => loadConfig({ ...ENV, JWT_PRIVATE_KEY_FILE: value })).toThrow(/pnpm keys:jwt/);
    },
  );

  it.each([
    [undefined, /manquante/],
    ['', /manquante/],
    ['pas une url', /mongodb:\/\//],
    ['mongodb://', /mongodb:\/\//],
    ['postgres://127.0.0.1/identity', /mongodb:\/\//],
    ['mongodb://127.0.0.1:27018', /nommer la base/],
    ['mongodb://127.0.0.1:27018/', /nommer la base/],
    ['mongodb://127.0.0.1:27018/?replicaSet=rs0', /nommer la base/],
  ])('refuse IDENTITY_DB_URL = %s', (value, message) => {
    expect(() => loadConfig({ IDENTITY_DB_URL: value })).toThrow(message);
    expect(() => loadConfig({ IDENTITY_DB_URL: value })).toThrow(ConfigError);
  });

  it.each(['50051', 'grpc://127.0.0.1:50051', '127.0.0.1:0', '127.0.0.1:65536', '127.0.0.1:port'])(
    'refuse IDENTITY_GRPC_URL = %s',
    (value) => {
      expect(() => loadConfig({ IDENTITY_DB_URL: DB, IDENTITY_GRPC_URL: value })).toThrow(
        /hôte:port/,
      );
    },
  );
});
