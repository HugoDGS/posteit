import { createServer, type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { isHealthy } from '../src/health/probe.js';

describe('isHealthy', () => {
  let base: string;
  let server: Server;

  beforeAll(async () => {
    server = createServer((request, response) => {
      if (request.url === '/slow') return; // ne répond jamais
      response.statusCode = request.url === '/health' ? 200 : 503;
      response.end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });

  it('vrai pour un 200', async () => {
    await expect(isHealthy(`${base}/health`, 1000)).resolves.toBe(true);
  });

  it('faux pour un autre statut', async () => {
    await expect(isHealthy(`${base}/down`, 1000)).resolves.toBe(false);
  });

  it('faux sans réponse à temps', async () => {
    await expect(isHealthy(`${base}/slow`, 100)).resolves.toBe(false);
  });

  it('faux si personne n’écoute', async () => {
    await expect(isHealthy('http://127.0.0.1:1/health', 1000)).resolves.toBe(false);
  });
});
