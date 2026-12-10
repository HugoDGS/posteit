import 'reflect-metadata';

import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';

import { status } from '@grpc/grpc-js';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Role } from '@posteit/contracts/identity';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/config.js';
import { IDENTITY_TIMEOUT_MS } from '../src/identity/identity.client.js';
import { setupApp } from '../src/setup.js';
import { FakeIdentity, grpcError } from './fake-identity.js';
import { createTestKeys } from './tokens.js';

const ada = {
  createdAt: { nanos: 0, seconds: 1_796_725_200 },
  email: 'ada@example.org',
  emailVerified: false,
  id: '6b17d8f55a4f89216edec419',
  name: 'Ada Lovelace',
  role: Role.ROLE_CANDIDATE,
};
const registration = {
  email: 'ada@example.org',
  name: 'Ada Lovelace',
  password: 'correct horse battery',
  role: 'candidate',
};

describe('routes d’authentification (faux identity en gRPC)', () => {
  const identity = new FakeIdentity();
  let app: INestApplication;
  let server: Server;

  beforeAll(async () => {
    const keys = await createTestKeys();
    const identityGrpcUrl = await identity.start();
    const moduleReference = await Test.createTestingModule({
      // Seuils larges : la limitation du débit a ses propres tests (throttle.spec.ts).
      imports: [
        AppModule.register(
          {
            authLimits: { loginPerAccount: 1000, loginPerIp: 1000, registerPerIp: 1000 },
            identityGrpcUrl,
          },
          keys.verificationKey,
        ),
      ],
    }).compile();

    Logger.overrideLogger(false);
    app = moduleReference.createNestApplication();
    setupApp(app, loadConfig({ JWT_PUBLIC_KEY_FILE: 'inutilisé' }));
    await app.init();
    server = app.getHttpServer() as Server;
  });

  afterEach(() => {
    identity.calls.length = 0;
    identity.handlers = {};
  });

  afterAll(async () => {
    await app.close();
    await identity.stop();
  });

  describe('POST /auth/register', () => {
    it('crée le compte : 201, rôle lisible, date ISO, jamais de hash', async () => {
      identity.handlers['Register'] = () => ({ user: ada });
      const response = await request(server).post('/auth/register').send(registration).expect(201);

      expect(response.body).toEqual({
        companyAdmin: false,
        // eslint-disable-next-line unicorn/no-null -- le JSON rend null, pas undefined
        companyId: null,
        createdAt: '2026-12-08T10:20:00.000Z',
        email: 'ada@example.org',
        emailVerified: false,
        id: ada.id,
        name: 'Ada Lovelace',
        role: 'candidate',
      });
      expect(identity.calls).toEqual([
        {
          method: 'Register',
          request: {
            ...registration,
            companyName: '',
            invitationToken: '',
            role: Role.ROLE_CANDIDATE,
          },
        },
      ]);
    });

    it('transmet l’entreprise d’un recruteur à identity', async () => {
      identity.handlers['Register'] = () => ({ user: { ...ada, role: Role.ROLE_RECRUITER } });
      await request(server)
        .post('/auth/register')
        .send({ ...registration, companyName: 'Analytical Engines', role: 'recruiter' })
        .expect(201);

      expect(identity.calls).toEqual([
        {
          method: 'Register',
          request: {
            ...registration,
            companyName: 'Analytical Engines',
            invitationToken: '',
            role: Role.ROLE_RECRUITER,
          },
        },
      ]);
    });

    it.each([
      ['un email invalide', { email: 'ada' }],
      [
        'un email de plus de 254 caractères',
        { email: `${'a'.repeat(64)}@${['b', 'c', 'd'].map((l) => l.repeat(63)).join('.')}.org` },
      ],
      ['un mot de passe trop court', { password: 'court' }],
      ['un recruteur sans entreprise', { role: 'recruiter' }],
      ['un recruteur avec une entreprise vide', { companyName: '', role: 'recruiter' }],
      [
        'une entreprise de plus de 100 caractères',
        { companyName: 'a'.repeat(101), role: 'recruiter' },
      ],
      ['une entreprise qui n’est pas une chaîne', { companyName: 42, role: 'recruiter' }],
      ['le rôle admin', { role: 'admin' }],
      ['un champ inconnu', { isAdmin: true }],
      ['un opérateur Mongo à la place de l’email', { email: { $ne: '' } }],
    ])('refuse %s : 400, sans appeler identity', async (_, change) => {
      await request(server)
        .post('/auth/register')
        .send({ ...registration, ...change })
        .expect(400);
      expect(identity.calls).toEqual([]);
    });

    it('traduit ALREADY_EXISTS en 409, avec le message d’identity', async () => {
      identity.handlers['Register'] = () => {
        throw grpcError(status.ALREADY_EXISTS, 'Cet email est déjà utilisé.');
      };
      const response = await request(server).post('/auth/register').send(registration).expect(409);

      expect(response.body).toMatchObject({
        message: 'Cet email est déjà utilisé.',
        statusCode: 409,
      });
    });

    it('cache le détail d’une erreur interne d’identity : 500 générique', async () => {
      identity.handlers['Register'] = () => {
        throw grpcError(status.INTERNAL, 'MongoServerError: connexion perdue à identity-db:27017');
      };
      const response = await request(server).post('/auth/register').send(registration).expect(500);

      expect(JSON.stringify(response.body)).not.toContain('Mongo');
    });

    it('refuse une réponse d’identity sans utilisateur : 500', async () => {
      identity.handlers['Register'] = () => ({});
      await request(server).post('/auth/register').send(registration).expect(500);
    });

    it(
      'répond 504 si identity ne répond pas à temps',
      async () => {
        identity.handlers['Register'] = () =>
          new Promise((resolve) =>
            setTimeout(() => {
              resolve({});
            }, IDENTITY_TIMEOUT_MS + 1000),
          );
        await request(server).post('/auth/register').send(registration).expect(504);
      },
      IDENTITY_TIMEOUT_MS + 3000,
    );
  });

  describe('POST /auth/login', () => {
    it('rend le jeton, son type, sa durée et l’utilisateur : 200', async () => {
      identity.handlers['Login'] = () => ({ accessToken: 'a.b.c', expiresIn: 900, user: ada });
      const response = await request(server)
        .post('/auth/login')
        .send({ email: 'ada@example.org', password: 'correct horse battery' })
        .expect(200);

      expect(response.body).toMatchObject({
        accessToken: 'a.b.c',
        expiresIn: 900,
        tokenType: 'Bearer',
        user: { id: ada.id, role: 'candidate' },
      });
      expect(response.headers['cache-control']).toBe('no-store');
    });

    it.each([
      ['un email de plus de 254 caractères', { email: 'a'.repeat(255) }],
      ['un mot de passe de plus de 128 caractères', { password: 'a'.repeat(129) }],
      ['un opérateur Mongo à la place du mot de passe', { password: { $ne: '' } }],
    ])('refuse %s : 400, sans appeler identity', async (_, change) => {
      await request(server)
        .post('/auth/login')
        .send({ email: 'ada@example.org', password: 'correct horse battery', ...change })
        .expect(400);
      expect(identity.calls).toEqual([]);
    });

    it('traduit UNAUTHENTICATED en 401, avec le message unique d’identity', async () => {
      identity.handlers['Login'] = () => {
        throw grpcError(status.UNAUTHENTICATED, 'Email ou mot de passe incorrect.');
      };
      const response = await request(server)
        .post('/auth/login')
        .send({ email: 'ada@example.org', password: 'mauvais' })
        .expect(401);

      expect(response.body).toMatchObject({ message: 'Email ou mot de passe incorrect.' });
    });
  });
});
