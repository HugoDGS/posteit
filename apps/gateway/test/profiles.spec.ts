import 'reflect-metadata';

import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';

import { status as Status } from '@grpc/grpc-js';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ContractType, WorkMode } from '@posteit/contracts/common';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/config.js';
import { setupApp } from '../src/setup.js';
import { grpcError } from './fake-identity.js';
import { FakeProfile } from './fake-profile.js';
import { createTestKeys, signAccessToken, type TestKeys } from './tokens.js';

/** Le sujet des jetons de test (tokens.ts). */
const USER_ID = '6b17d8f55a4f89216edec419';
const UPDATED_AT = { nanos: 0, seconds: 1_796_980_000 };

/** Le profil tel que profile le rend en gRPC. */
const STORED = {
  contractTypes: [ContractType.CONTRACT_TYPE_CDI, ContractType.CONTRACT_TYPE_INTERNSHIP],
  experienceYears: 2,
  location: {
    city: 'Lyon',
    coordinates: { latitude: 45.76763, longitude: 4.83503 },
    inseeCode: '69123',
  },
  skills: [{ id: 'typescript', label: 'TypeScript' }],
  updatedAt: UPDATED_AT,
  userId: USER_ID,
  workModes: [WorkMode.WORK_MODE_REMOTE],
};

describe('/profiles/me (faux profile en gRPC)', () => {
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

  const get = (token: string) =>
    request(server).get('/profiles/me').set('Authorization', `Bearer ${token}`);

  it('rend le profil du candidat du jeton, au format du front', async () => {
    profile.handlers['GetProfile'] = () => ({ profile: STORED });

    const response = await get(candidate).expect(200);

    expect(response.body).toEqual({
      contractTypes: ['cdi', 'internship'],
      experienceYears: 2,
      location: STORED.location,
      skills: STORED.skills,
      updatedAt: new Date(UPDATED_AT.seconds * 1000).toISOString(),
      workModes: ['remote'],
    });
    expect(profile.calls).toEqual([{ method: 'GetProfile', request: { userId: USER_ID } }]);
  });

  it('rend 404 tant que le candidat n’a pas de profil', async () => {
    profile.handlers['GetProfile'] = () => {
      throw grpcError(Status.NOT_FOUND, "Ce candidat n'a pas encore de profil.");
    };

    const response = await get(candidate).expect(404);

    expect(response.body).toMatchObject({ message: "Ce candidat n'a pas encore de profil." });
  });

  it.each([
    [
      'recruteur',
      { company_admin: false, company_id: '6b17d8f55a4f89216edec420', role: 'ROLE_RECRUITER' },
    ],
    ['admin', { role: 'ROLE_ADMIN' }],
  ])('refuse un %s : 403, sans appeler profile', async (_, claims) => {
    await get(await signAccessToken(keys, { claims })).expect(403);
    expect(profile.calls).toEqual([]);
  });
});
