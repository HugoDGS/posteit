import 'reflect-metadata';

import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';

import { status } from '@grpc/grpc-js';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Role } from '@posteit/contracts/identity';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { VerificationKey } from '../src/auth/verification-key.js';

import { AppModule } from '../src/app.module.js';
import { TOO_MANY_ATTEMPTS } from '../src/auth/auth-throttle.js';
import { loadConfig } from '../src/config.js';
import { setupApp } from '../src/setup.js';
import { FakeIdentity, grpcError } from './fake-identity.js';
import { createTestKeys } from './tokens.js';

// Petits seuils, pour atteindre chaque compteur en quelques requêtes.
const LIMITS = { loginPerAccount: 2, loginPerIp: 4, registerPerIp: 2 };
const registration = {
  email: 'ada@example.org',
  name: 'Ada Lovelace',
  password: 'correct horse battery',
  role: 'candidate',
};

function login(server: Server, email: unknown, from?: string): request.Test {
  const test = request(server).post('/auth/login').send({ email, password: 'mauvais' });

  return from === undefined ? test : test.set('X-Forwarded-For', from);
}

describe('limitation du débit sur /auth', () => {
  const identity = new FakeIdentity();
  let identityGrpcUrl: string;
  let verificationKey: VerificationKey;
  let app: INestApplication | undefined;

  beforeAll(async () => {
    identityGrpcUrl = await identity.start();
    ({ verificationKey } = await createTestKeys());
    Logger.overrideLogger(false);
  });

  afterEach(async () => {
    await app?.close();
    app = undefined;
    identity.calls.length = 0;
  });

  afterAll(async () => {
    await identity.stop();
  });

  /** Une application neuve par test : chaque test part de compteurs vides. */
  async function start(trustProxy = '0'): Promise<Server> {
    const moduleReference = await Test.createTestingModule({
      imports: [AppModule.register({ authLimits: LIMITS, identityGrpcUrl }, verificationKey)],
    }).compile();

    app = moduleReference.createNestApplication();
    setupApp(app, loadConfig({ JWT_PUBLIC_KEY_FILE: 'inutilisé', TRUST_PROXY: trustProxy }));
    await app.init();
    identity.handlers = {
      Login: () => {
        throw grpcError(status.UNAUTHENTICATED, 'Email ou mot de passe incorrect.');
      },
      Register: () => ({
        user: {
          ...registration,
          createdAt: { nanos: 0, seconds: 1 },
          id: 'u1',
          role: Role.ROLE_CANDIDATE,
        },
      }),
    };

    return app.getHttpServer() as Server;
  }

  it('bloque le couple IP et email après 2 connexions : 429, Retry-After, message neutre', async () => {
    const server = await start();

    await login(server, 'ada@example.org').expect(401);
    await login(server, 'ada@example.org').expect(401);
    const response = await login(server, 'ada@example.org').expect(429);

    expect(response.body).toMatchObject({ message: TOO_MANY_ATTEMPTS, statusCode: 429 });
    const retryAfter = Number(response.headers['retry-after']);

    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60);
    // Aucun en-tête suffixé ni compteur restant : la réponse ne dit pas quel seuil est atteint.
    expect(
      Object.keys(response.headers).filter((name) => /ratelimit|retry-after-/i.test(name)),
    ).toEqual([]);
    // La troisième tentative n'atteint pas identity.
    expect(identity.calls).toHaveLength(2);
  });

  it('compte un email sans tenir compte de la casse ni des espaces', async () => {
    const server = await start();

    await login(server, 'ada@example.org').expect(401);
    await login(server, ' Ada@Example.ORG ').expect(401);
    await login(server, 'ADA@EXAMPLE.ORG').expect(429);
  });

  it('laisse passer un autre email depuis la même IP, jusqu’au plafond de l’IP', async () => {
    const server = await start();

    for (const email of ['a@example.org', 'a@example.org', 'b@example.org', 'b@example.org']) {
      await login(server, email).expect(401);
    }
    await login(server, 'c@example.org').expect(429);
  });

  it('avec TRUST_PROXY=1, compte l’adresse de X-Forwarded-For, jamais l’email seul', async () => {
    const server = await start('1');

    await login(server, 'ada@example.org', '203.0.113.1').expect(401);
    await login(server, 'ada@example.org', '203.0.113.1').expect(401);
    await login(server, 'ada@example.org', '203.0.113.1').expect(429);
    await login(server, 'ada@example.org', '203.0.113.2').expect(401);
  });

  it('avec TRUST_PROXY=0, ignore X-Forwarded-For : un client ne choisit pas son adresse', async () => {
    const server = await start();

    await login(server, 'ada@example.org', '203.0.113.1').expect(401);
    await login(server, 'ada@example.org', '203.0.113.2').expect(401);
    await login(server, 'ada@example.org', '203.0.113.3').expect(429);
  });

  it('compte aussi les corps invalides, sous une clé neutre', async () => {
    const server = await start();

    await request(server).post('/auth/login').send({ password: 'mauvais' }).expect(400);
    await login(server, 42).expect(400);
    await request(server).post('/auth/login').send({ password: 'mauvais' }).expect(429);
    expect(identity.calls).toEqual([]);
  });

  it('limite les inscriptions par IP, sans toucher aux compteurs de connexion', async () => {
    const server = await start();

    await request(server).post('/auth/register').send(registration).expect(201);
    await request(server).post('/auth/register').send(registration).expect(201);
    const response = await request(server).post('/auth/register').send(registration).expect(429);

    expect(Number(response.headers['retry-after'])).toBeGreaterThan(60);
    await login(server, 'ada@example.org').expect(401);
  });

  it('ne compte pas les connexions dans le plafond des inscriptions', async () => {
    const server = await start();

    await login(server, 'a@example.org').expect(401);
    await login(server, 'b@example.org').expect(401);
    await login(server, 'c@example.org').expect(401);
    await request(server).post('/auth/register').send(registration).expect(201);
  });
});
