import 'reflect-metadata';

import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';

import { Controller, Get, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { type AuthUser, CurrentUser, Roles } from '../src/auth/jwt-auth.guard.js';
import { loadConfig } from '../src/config.js';
import { setupApp } from '../src/setup.js';
import { createTestKeys, signAccessToken, type TestKeys } from './tokens.js';

// Routes de test, montées à côté des vraies : le guard global s'y applique.
@Controller('test-roles')
class RolesTestController {
  @Get('recruiter')
  @Roles('recruiter')
  recruiter(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }

  @Get('staff')
  @Roles('admin', 'recruiter')
  staff(): string {
    return 'ok';
  }
}

describe('guard de rôles', () => {
  let app: INestApplication;
  let keys: TestKeys;
  let server: Server;

  const as = async (role: string) => {
    const token = await signAccessToken(keys, { claims: { role: `ROLE_${role.toUpperCase()}` } });

    return `Bearer ${token}`;
  };

  beforeAll(async () => {
    keys = await createTestKeys();
    const moduleReference = await Test.createTestingModule({
      controllers: [RolesTestController],
      imports: [AppModule.register({ identityGrpcUrl: '127.0.0.1:1' }, keys.verificationKey)],
    }).compile();

    Logger.overrideLogger(false);
    app = moduleReference.createNestApplication();
    setupApp(app, loadConfig({ JWT_PUBLIC_KEY_FILE: 'inutilisé' }));
    await app.init();
    server = app.getHttpServer() as Server;
  });

  afterAll(async () => {
    await app.close();
  });

  it('laisse passer le rôle admis, avec l’utilisateur du jeton', async () => {
    const response = await request(server)
      .get('/test-roles/recruiter')
      .set('Authorization', await as('recruiter'))
      .expect(200);

    expect(response.body).toEqual({ id: '6b17d8f55a4f89216edec419', role: 'recruiter' });
  });

  it.each(['candidate', 'admin'])(
    'refuse le rôle %s : 403, admin n’a aucun droit implicite',
    async (role) => {
      const response = await request(server)
        .get('/test-roles/recruiter')
        .set('Authorization', await as(role))
        .expect(403);

      expect(response.body).toMatchObject({
        message: 'Votre rôle ne donne pas accès à cette ressource.',
      });
    },
  );

  it('admet chacun des rôles listés', async () => {
    for (const role of ['admin', 'recruiter']) {
      await request(server)
        .get('/test-roles/staff')
        .set('Authorization', await as(role))
        .expect(200);
    }
    await request(server)
      .get('/test-roles/staff')
      .set('Authorization', await as('candidate'))
      .expect(403);
  });

  it('répond 401, et non 403, sans jeton valide', async () => {
    await request(server).get('/test-roles/recruiter').expect(401);
  });

  it('décrit dans Swagger les rôles admis et les erreurs', async () => {
    const response = await request(server).get('/docs-json').expect(200);
    const route = (
      response.body as {
        paths: Record<
          string,
          { get: { responses: Record<string, { description: string }>; security?: unknown[] } }
        >;
      }
    ).paths['/test-roles/staff']?.get;

    expect(route?.responses['403']?.description).toBe('Réservée aux rôles : admin, recruiter.');
    expect(route?.responses['401']).toBeDefined();
    expect(route?.security).toEqual([{ bearer: [] }]);
  });
});
