import 'reflect-metadata';

import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';

import { status } from '@grpc/grpc-js';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Role } from '@posteit/contracts/identity';
import { TOKEN_AUDIENCE, TOKEN_ISSUER } from '@posteit/contracts/identity';
import { SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/config.js';
import { setupApp } from '../src/setup.js';
import { FakeIdentity, grpcError } from './fake-identity.js';
import { createTestKeys, signAccessToken, type TestKeys } from './tokens.js';

const ada = {
  createdAt: { nanos: 0, seconds: 1_796_725_200 },
  email: 'ada@example.org',
  emailVerified: false,
  id: '6b17d8f55a4f89216edec419',
  name: 'Ada Lovelace',
  role: Role.ROLE_CANDIDATE,
};

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

describe('guard JWT et GET /me (faux identity en gRPC)', () => {
  const identity = new FakeIdentity();
  let app: INestApplication;
  let keys: TestKeys;
  let otherKeys: TestKeys;
  let server: Server;

  beforeAll(async () => {
    [keys, otherKeys] = await Promise.all([createTestKeys(), createTestKeys()]);
    const identityGrpcUrl = await identity.start();
    const moduleReference = await Test.createTestingModule({
      imports: [AppModule.register({ identityGrpcUrl }, keys.verificationKey)],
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

  it('rend le compte du jeton : 200, relu dans identity', async () => {
    identity.handlers['GetUser'] = () => ({ user: ada });
    const response = await request(server)
      .get('/me')
      .auth(await signAccessToken(keys), { type: 'bearer' })
      .expect(200);

    expect(response.body).toMatchObject({
      companyAdmin: false,
      // eslint-disable-next-line unicorn/no-null -- le JSON rend null, pas undefined
      companyId: null,
      email: 'ada@example.org',
      id: ada.id,
      role: 'candidate',
    });
    expect(identity.calls).toEqual([{ method: 'GetUser', request: { id: ada.id } }]);
  });

  it('rend l’entreprise d’un recruteur admin', async () => {
    identity.handlers['GetUser'] = () => ({
      user: {
        ...ada,
        companyAdmin: true,
        companyId: '6b17d8f55a4f89216edec420',
        role: Role.ROLE_RECRUITER,
      },
    });
    const response = await request(server)
      .get('/me')
      .auth(await signAccessToken(keys), { type: 'bearer' })
      .expect(200);

    expect(response.body).toMatchObject({
      companyAdmin: true,
      companyId: '6b17d8f55a4f89216edec420',
      role: 'recruiter',
    });
  });

  it('accepte le schéma « bearer » en minuscules (RFC 7235, § 2.1)', async () => {
    identity.handlers['GetUser'] = () => ({ user: ada });
    await request(server)
      .get('/me')
      .set('Authorization', `bearer ${await signAccessToken(keys)}`)
      .expect(200);
  });

  it('traduit NOT_FOUND en 404 : le compte a été supprimé', async () => {
    identity.handlers['GetUser'] = () => {
      throw grpcError(status.NOT_FOUND, 'Utilisateur introuvable.');
    };
    await request(server)
      .get('/me')
      .auth(await signAccessToken(keys), { type: 'bearer' })
      .expect(404);
  });

  it.each<[string, () => Promise<string | undefined>]>([
    ['sans en-tête Authorization', () => Promise.resolve(undefined)],
    ['un en-tête Basic', () => Promise.resolve('Basic YWRhOnNlY3JldA==')],
    ['un jeton mal formé', () => Promise.resolve('Bearer pas.un-jeton')],
    ['un jeton expiré', async () => `Bearer ${await signAccessToken(keys, { expiresIn: '-1s' })}`],
    [
      'un jeton signé par une autre clé, avec le bon kid',
      async () => `Bearer ${await signAccessToken(otherKeys, { kid: keys.verificationKey.kid })}`,
    ],
    ['un kid inconnu', async () => `Bearer ${await signAccessToken(keys, { kid: 'autre' })}`],
    [
      'un rôle inconnu',
      async () => `Bearer ${await signAccessToken(keys, { claims: { role: 'ROLE_ROOT' } })}`,
    ],
    [
      'une entreprise dans le jeton d’un candidat',
      async () =>
        `Bearer ${await signAccessToken(keys, {
          claims: { company_admin: false, company_id: '6b17d8f55a4f89216edec420' },
        })}`,
    ],
    [
      'une entreprise qui n’est pas un ObjectId',
      async () =>
        `Bearer ${await signAccessToken(keys, {
          claims: { company_admin: false, company_id: 'autre', role: 'ROLE_RECRUITER' },
        })}`,
    ],
    [
      'une entreprise sans company_admin',
      async () =>
        `Bearer ${await signAccessToken(keys, {
          claims: { company_id: '6b17d8f55a4f89216edec420', role: 'ROLE_RECRUITER' },
        })}`,
    ],
    [
      'company_admin sans entreprise',
      async () =>
        `Bearer ${await signAccessToken(keys, {
          claims: { company_admin: true, role: 'ROLE_RECRUITER' },
        })}`,
    ],
    [
      'un autre émetteur',
      async () => `Bearer ${await signAccessToken(keys, { issuer: 'pirate' })}`,
    ],
    [
      'une autre audience',
      async () => `Bearer ${await signAccessToken(keys, { audience: 'autre-service' })}`,
    ],
    [
      'l’algorithme « none »',
      () => {
        const claims = { aud: TOKEN_AUDIENCE, exp: 4e9, iat: 1, iss: TOKEN_ISSUER, sub: ada.id };

        return Promise.resolve(`Bearer ${encode({ alg: 'none' })}.${encode(claims)}.x`);
      },
    ],
    [
      'HS256 signé avec la clé publique (confusion d’algorithme)',
      async () => {
        const secret = keys.verificationKey.publicKey.export({ format: 'der', type: 'spki' });
        const token = await new SignJWT({ role: 'ROLE_ADMIN' })
          .setProtectedHeader({ alg: 'HS256', kid: keys.verificationKey.kid })
          .setSubject(ada.id)
          .setIssuer(TOKEN_ISSUER)
          .setAudience(TOKEN_AUDIENCE)
          .setIssuedAt()
          .setExpirationTime('15m')
          .sign(secret);

        return `Bearer ${token}`;
      },
    ],
  ])('refuse %s : 401, sans appeler identity', async (_, authorization) => {
    const header = await authorization();
    const call = request(server).get('/me');
    const response = await (header === undefined ? call : call.set('Authorization', header));

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ message: 'Jeton d’accès manquant, invalide ou expiré.' });
    expect(identity.calls).toEqual([]);
  });

  it('laisse les routes @Public() sans jeton', async () => {
    await request(server).get('/health').expect(200);
    // Refusée par la validation (400), et non par le guard (401).
    await request(server).post('/auth/register').send({}).expect(400);
  });
});
