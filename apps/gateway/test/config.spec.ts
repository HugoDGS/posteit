import { describe, expect, it } from 'vitest';

import { ConfigError, describeThrottling, loadConfig } from '../src/config.js';

// La seule variable sans valeur par défaut.
const KEY = { JWT_PUBLIC_KEY_FILE: '../../.secrets/jwt-public.pem' };

describe('loadConfig', () => {
  it('écoute sur 127.0.0.1:3000 et autorise le front Vite par défaut', () => {
    expect(loadConfig(KEY)).toEqual({
      authLimits: { loginPerAccount: 5, loginPerIp: 20, registerPerIp: 10 },
      frontOrigin: 'http://127.0.0.1:5173',
      host: '127.0.0.1',
      identityGrpcUrl: '127.0.0.1:50051',
      jwtPublicKeyFile: '../../.secrets/jwt-public.pem',
      offerGrpcUrl: '127.0.0.1:50052',
      port: 3000,
      profileGrpcUrl: '127.0.0.1:50054',
      trustProxy: 0,
    });
  });

  it('lit les variables fournies', () => {
    expect(
      loadConfig({
        ...KEY,
        AUTH_LOGIN_LIMIT_PER_ACCOUNT: '3',
        AUTH_LOGIN_LIMIT_PER_IP: '300',
        AUTH_REGISTER_LIMIT_PER_IP: '100',
        FRONT_ORIGIN: 'https://posteit.example',
        GATEWAY_HOST: '0.0.0.0',
        GATEWAY_PORT: '8080',
        IDENTITY_GRPC_URL: 'identity:50051',
        OFFER_GRPC_URL: 'offer:50052',
        PROFILE_GRPC_URL: 'profile:50054',
        TRUST_PROXY: '1',
      }),
    ).toEqual({
      authLimits: { loginPerAccount: 3, loginPerIp: 300, registerPerIp: 100 },
      frontOrigin: 'https://posteit.example',
      host: '0.0.0.0',
      identityGrpcUrl: 'identity:50051',
      jwtPublicKeyFile: '../../.secrets/jwt-public.pem',
      offerGrpcUrl: 'offer:50052',
      port: 8080,
      profileGrpcUrl: 'profile:50054',
      trustProxy: 1,
    });
  });

  it.each(['0', '-1', '2.5', 'abc'])('refuse le seuil %j', (limit) => {
    for (const name of [
      'AUTH_LOGIN_LIMIT_PER_ACCOUNT',
      'AUTH_LOGIN_LIMIT_PER_IP',
      'AUTH_REGISTER_LIMIT_PER_IP',
    ]) {
      expect(() => loadConfig({ ...KEY, [name]: limit })).toThrow(name);
    }
  });

  it.each(['-1', '1.5', 'true'])('refuse TRUST_PROXY %j', (hops) => {
    expect(() => loadConfig({ ...KEY, TRUST_PROXY: hops })).toThrow('TRUST_PROXY');
  });

  it.each(['0', '70000', 'abc', '3000.5'])('refuse le port %j', (port) => {
    expect(() => loadConfig({ ...KEY, GATEWAY_PORT: port })).toThrow(ConfigError);
  });

  it.each(['pas une url', 'https://posteit.example/', 'https://posteit.example/app'])(
    'refuse FRONT_ORIGIN %j',
    (origin) => {
      expect(() => loadConfig({ ...KEY, FRONT_ORIGIN: origin })).toThrow(ConfigError);
    },
  );

  it.each(['50051', 'grpc://identity:50051', 'identity:0', 'identity:65536', 'identity:port'])(
    'refuse IDENTITY_GRPC_URL, OFFER_GRPC_URL et PROFILE_GRPC_URL %j',
    (url) => {
      expect(() => loadConfig({ ...KEY, IDENTITY_GRPC_URL: url })).toThrow(
        /IDENTITY_GRPC_URL.*hôte:port/,
      );
      expect(() => loadConfig({ ...KEY, OFFER_GRPC_URL: url })).toThrow(
        /OFFER_GRPC_URL.*hôte:port/,
      );
      expect(() => loadConfig({ ...KEY, PROFILE_GRPC_URL: url })).toThrow(
        /PROFILE_GRPC_URL.*hôte:port/,
      );
    },
  );

  it('exige JWT_PUBLIC_KEY_FILE', () => {
    expect(() => loadConfig({})).toThrow(/JWT_PUBLIC_KEY_FILE est manquante/);
  });

  it('décrit les seuils appliqués et TRUST_PROXY en une ligne', () => {
    expect(
      describeThrottling(
        loadConfig({ ...KEY, AUTH_REGISTER_LIMIT_PER_IP: '100', TRUST_PROXY: '1' }),
      ),
    ).toBe(
      'Limitation du débit sur /auth : connexion 5/min par IP et email, 20/min par IP ; ' +
        'inscription 100/h par IP ; TRUST_PROXY=1.',
    );
  });
});
