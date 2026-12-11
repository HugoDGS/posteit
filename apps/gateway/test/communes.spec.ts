import 'reflect-metadata';

import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';

import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/config.js';
import { setupApp } from '../src/setup.js';
import { FakeProfile } from './fake-profile.js';
import { createTestKeys, signAccessToken, type TestKeys } from './tokens.js';

const SAINT_ETIENNE = { department: '42', inseeCode: '42218', name: 'Saint-Étienne' };

describe('GET /communes (faux profile en gRPC)', () => {
  const profile = new FakeProfile();
  let app: INestApplication;
  let keys: TestKeys;
  let server: Server;
  let candidate: string;

  beforeAll(async () => {
    keys = await createTestKeys();
    const profileGrpcUrl = await profile.start();
    const moduleReference = await Test.createTestingModule({
      imports: [
        AppModule.register(
          { identityGrpcUrl: '127.0.0.1:1', profileGrpcUrl },
          keys.verificationKey,
        ),
      ],
    }).compile();

    Logger.overrideLogger(false);
    app = moduleReference.createNestApplication();
    setupApp(app, loadConfig({ JWT_PUBLIC_KEY_FILE: 'inutilisé' }));
    await app.init();
    server = app.getHttpServer() as Server;
    candidate = await signAccessToken(keys);
  });

  afterEach(() => {
    profile.calls.length = 0;
    profile.handlers = {};
  });

  afterAll(async () => {
    await app.close();
    await profile.stop();
  });

  const search = (query: Record<string, string>, token = candidate) =>
    request(server).get('/communes').query(query).set('Authorization', `Bearer ${token}`);

  it('rend les communes de profile, gardées une heure par le navigateur', async () => {
    profile.handlers['SearchCommunes'] = () => ({ communes: [SAINT_ETIENNE] });

    const response = await search({ limit: '5', q: 'saint-é' }).expect(200);

    expect(response.body).toEqual([SAINT_ETIENNE]);
    expect(response.headers['cache-control']).toBe('private, max-age=3600');
    expect(profile.calls).toEqual([
      { method: 'SearchCommunes', request: { limit: 5, query: 'saint-é' } },
    ]);
  });

  it('laisse profile choisir la limite par défaut', async () => {
    profile.handlers['SearchCommunes'] = () => ({ communes: [] });

    await search({ q: 'ly' }).expect(200);
    expect(profile.calls[0]?.request).toEqual({ limit: 0, query: 'ly' });
  });

  it('est ouverte à un recruteur, qui situe ses offres', async () => {
    profile.handlers['SearchCommunes'] = () => ({ communes: [] });
    const claims = {
      company_admin: false,
      company_id: '6b17d8f55a4f89216edec420',
      role: 'ROLE_RECRUITER',
    };

    await search({ q: 'ly' }, await signAccessToken(keys, { claims })).expect(200);
  });

  it.each([
    ['sans recherche', {}],
    ['une recherche d’un caractère', { q: 'l' }],
    ['une limite de 21', { limit: '21', q: 'ly' }],
    ['une limite nulle', { limit: '0', q: 'ly' }],
    ['une limite illisible', { limit: 'dix', q: 'ly' }],
    ['un paramètre inconnu', { q: 'ly', tri: 'nom' }],
  ])('refuse %s : 400, sans appeler profile', async (_, query) => {
    await search(query).expect(400);
    expect(profile.calls).toEqual([]);
  });
});
