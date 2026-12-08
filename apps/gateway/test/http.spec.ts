import 'reflect-metadata';

import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';

import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/config.js';
import { setupApp } from '../src/setup.js';
import { createTestKeys } from './tokens.js';

describe('gateway', () => {
  let app: INestApplication;
  let server: Server;

  beforeAll(async () => {
    const keys = await createTestKeys();
    const moduleReference = await Test.createTestingModule({
      imports: [AppModule.register({ identityGrpcUrl: '127.0.0.1:50051' }, keys.verificationKey)],
    }).compile();

    app = moduleReference.createNestApplication();
    setupApp(app, loadConfig({ JWT_PUBLIC_KEY_FILE: 'inutilisé' }));
    await app.init();
    server = app.getHttpServer() as Server;
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health répond 200', async () => {
    const response = await request(server).get('/health').expect(200);

    expect(response.body).toEqual({ status: 'ok' });
  });

  it('pose les en-têtes de sécurité de helmet', async () => {
    const response = await request(server).get('/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it("garde la CSP sans forcer le HTTPS, qu'on n'a pas encore", async () => {
    const response = await request(server).get('/health');
    const csp = String(response.headers['content-security-policy']);

    expect(csp).toContain("default-src 'self'");
    expect(csp).not.toContain('upgrade-insecure-requests');
  });

  it('autorise le front par CORS, et lui seul', async () => {
    const allowed = await request(server).get('/health').set('Origin', 'http://127.0.0.1:5173');
    const other = await request(server).get('/health').set('Origin', 'https://malveillant.example');

    expect(allowed.headers['access-control-allow-origin']).toBe('http://127.0.0.1:5173');
    expect(other.headers['access-control-allow-origin']).not.toBe('https://malveillant.example');
  });

  it('répond 404 en JSON sur une route inconnue', async () => {
    const response = await request(server).get('/inconnue').expect(404);

    expect(response.body).toMatchObject({ statusCode: 404 });
  });

  it('documente /health dans Swagger', async () => {
    const response = await request(server).get('/docs-json').expect(200);

    expect((response.body as { paths: object }).paths).toHaveProperty('/health');
  });
});
