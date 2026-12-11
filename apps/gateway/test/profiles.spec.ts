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

/** Le corps qu'envoie le front. */
const NEW_PROFILE = {
  contractTypes: ['cdi', 'internship'],
  experienceYears: 2,
  inseeCode: '69123',
  skills: [{ id: 'typescript', label: 'TypeScript' }],
  workModes: ['remote'],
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
  const put = (token: string, body: object = NEW_PROFILE) =>
    request(server).put('/profiles/me').set('Authorization', `Bearer ${token}`).send(body);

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

  it('enregistre le profil du candidat du jeton, avec les valeurs du contrat', async () => {
    profile.handlers['UpsertProfile'] = () => ({ profile: STORED });

    const response = await put(candidate).expect(200);

    expect(response.body).toMatchObject({
      contractTypes: ['cdi', 'internship'],
      workModes: ['remote'],
    });
    expect(profile.calls).toEqual([
      {
        method: 'UpsertProfile',
        request: {
          contractTypes: [ContractType.CONTRACT_TYPE_CDI, ContractType.CONTRACT_TYPE_INTERNSHIP],
          experienceYears: 2,
          // eslint-disable-next-line unicorn/no-null -- grpc-js rend null pour un message absent
          location: { city: '', coordinates: null, inseeCode: '69123' },
          skills: NEW_PROFILE.skills,
          userId: USER_ID,
          workModes: [WorkMode.WORK_MODE_REMOTE],
        },
      },
    ]);
  });

  it.each([
    ['un autre utilisateur', { userId: '6b17d8f55a4f89216edec499' }],
    ['une expérience de 51 ans', { experienceYears: 51 }],
    ['une expérience décimale', { experienceYears: 2.5 }],
    ['sans commune', { inseeCode: undefined }],
    ['une commune de 4 caractères', { inseeCode: '6912' }],
    // eslint-disable-next-line unicorn/no-null -- le cas testé : null envoyé en JSON
    ['une compétence nulle', { skills: [null] }],
    ['une compétence sans libellé', { skills: [{ id: 'ts', label: '' }] }],
    [
      '51 compétences',
      { skills: Array.from({ length: 51 }, (_, index) => ({ id: `s${index}`, label: 'S' })) },
    ],
    ['un mode de travail inconnu', { workModes: ['partout'] }],
    ['un contrat hors liste', { contractTypes: 'cdi' }],
  ])('refuse %s : 400, sans appeler profile', async (_, change) => {
    await put(candidate, { ...NEW_PROFILE, ...change }).expect(400);
    expect(profile.calls).toEqual([]);
  });

  it('explique en français une compétence qui n’est pas un objet', async () => {
    const response = await put(candidate, { ...NEW_PROFILE, skills: ['typescript'] }).expect(400);

    expect(response.body).toMatchObject({
      message: ['Chaque compétence a un identifiant et un libellé.'],
    });
  });

  it('rend le refus de profile pour une commune inconnue : 400', async () => {
    profile.handlers['UpsertProfile'] = () => {
      throw grpcError(
        Status.INVALID_ARGUMENT,
        'Commune inconnue : choisissez-la dans la liste des communes.',
      );
    };

    const response = await put(candidate, { ...NEW_PROFILE, inseeCode: '75108' }).expect(400);

    expect(response.body).toMatchObject({
      message: expect.stringContaining('Commune inconnue') as unknown,
    });
  });

  it('refuse à un recruteur de modifier un profil : 403', async () => {
    const claims = {
      company_admin: false,
      company_id: '6b17d8f55a4f89216edec420',
      role: 'ROLE_RECRUITER',
    };

    await put(await signAccessToken(keys, { claims })).expect(403);
    expect(profile.calls).toEqual([]);
  });
});
