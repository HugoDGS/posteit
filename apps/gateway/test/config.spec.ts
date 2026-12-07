import { describe, expect, it } from 'vitest';

import { ConfigError, loadConfig } from '../src/config.js';

describe('loadConfig', () => {
  it('écoute sur 127.0.0.1:3000 et autorise le front Vite par défaut', () => {
    expect(loadConfig({})).toEqual({
      frontOrigin: 'http://127.0.0.1:5173',
      host: '127.0.0.1',
      port: 3000,
    });
  });

  it('lit les variables fournies', () => {
    expect(
      loadConfig({
        FRONT_ORIGIN: 'https://posteit.example',
        GATEWAY_HOST: '0.0.0.0',
        GATEWAY_PORT: '8080',
      }),
    ).toEqual({ frontOrigin: 'https://posteit.example', host: '0.0.0.0', port: 8080 });
  });

  it.each(['0', '70000', 'abc', '3000.5'])('refuse le port %j', (port) => {
    expect(() => loadConfig({ GATEWAY_PORT: port })).toThrow(ConfigError);
  });

  it.each(['pas une url', 'https://posteit.example/', 'https://posteit.example/app'])(
    'refuse FRONT_ORIGIN %j',
    (origin) => {
      expect(() => loadConfig({ FRONT_ORIGIN: origin })).toThrow(ConfigError);
    },
  );
});
