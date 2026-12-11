import 'reflect-metadata';

import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';

import { status as Status } from '@grpc/grpc-js';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ContractType, WorkMode } from '@posteit/contracts/common';
import { OfferStatus } from '@posteit/contracts/offer';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/config.js';
import { NO_COMPANY_MESSAGE } from '../src/offer/offers.controller.js';
import { setupApp } from '../src/setup.js';
import { grpcError } from './fake-identity.js';
import { FakeOffer } from './fake-offer.js';
import { createTestKeys, signAccessToken, type TestKeys } from './tokens.js';

const COMPANY_ID = '6b17d8f55a4f89216edec420';
const USER_ID = '6b17d8f55a4f89216edec419';

/** Le corps qu'envoie le front (apps/front/src/api/offers.ts). */
const NEW_OFFER = {
  contractType: 'cdi',
  description: '## Missions\n\n- Concevoir les API',
  location: { city: 'Lyon', coordinates: { latitude: 45.764, longitude: 4.836 } },
  minExperienceYears: 2,
  skills: [
    { id: 'typescript', label: 'TypeScript', mandatory: true },
    { id: 'nestjs', label: 'NestJS', mandatory: false },
  ],
  title: 'Développeur·se back-end',
  workMode: 'hybrid',
};

const CREATED_AT = { nanos: 0, seconds: 1_796_900_000 };
const CREATED_AT_ISO = new Date(CREATED_AT.seconds * 1000).toISOString();

/** L'offre que rend offer pour NEW_OFFER, en brouillon. */
function createdOffer(request: Record<string, unknown>): object {
  return {
    offer: {
      authorId: request['userId'],
      companyId: request['companyId'],
      contractType: request['contractType'],
      createdAt: CREATED_AT,
      description: request['description'],
      id: '6b17d8f55a4f89216edec421',
      location: request['location'],
      minExperienceYears: request['minExperienceYears'],
      skills: request['skills'],
      status: OfferStatus.OFFER_STATUS_DRAFT,
      title: request['title'],
      updatedAt: CREATED_AT,
      workMode: request['workMode'],
    },
  };
}

describe('POST /offers (faux offer en gRPC)', () => {
  const offer = new FakeOffer();
  let app: INestApplication;
  let keys: TestKeys;
  let server: Server;
  let recruiter: string;

  beforeAll(async () => {
    keys = await createTestKeys();
    const offerGrpcUrl = await offer.start();
    const moduleReference = await Test.createTestingModule({
      imports: [
        AppModule.register({ identityGrpcUrl: '127.0.0.1:1', offerGrpcUrl }, keys.verificationKey),
      ],
    }).compile();

    Logger.overrideLogger(false);
    app = moduleReference.createNestApplication();
    setupApp(app, loadConfig({ JWT_PUBLIC_KEY_FILE: 'inutilisé' }));
    await app.init();
    server = app.getHttpServer() as Server;
    recruiter = await signAccessToken(keys, {
      claims: { company_admin: true, company_id: COMPANY_ID, role: 'ROLE_RECRUITER' },
    });
  });

  afterEach(() => {
    offer.calls.length = 0;
    offer.handlers = {};
  });

  afterAll(async () => {
    await app.close();
    await offer.stop();
  });

  const post = (token: string, body: object = NEW_OFFER) =>
    request(server).post('/offers').set('Authorization', `Bearer ${token}`).send(body);

  it('crée le brouillon pour l’entreprise du jeton : 201, au format du front', async () => {
    offer.handlers['CreateOffer'] = createdOffer;

    const response = await post(recruiter).expect(201);

    expect(response.body).toEqual({
      authorId: USER_ID,
      companyId: COMPANY_ID,
      contractType: 'cdi',
      createdAt: CREATED_AT_ISO,
      description: NEW_OFFER.description,
      id: '6b17d8f55a4f89216edec421',
      location: NEW_OFFER.location,
      minExperienceYears: 2,
      skills: NEW_OFFER.skills,
      status: 'draft',
      title: NEW_OFFER.title,
      updatedAt: CREATED_AT_ISO,
      workMode: 'hybrid',
    });
  });

  it('envoie à offer l’entreprise et l’auteur du jeton, et les valeurs du contrat', async () => {
    offer.handlers['CreateOffer'] = createdOffer;

    await post(recruiter).expect(201);

    expect(offer.calls).toEqual([
      {
        method: 'CreateOffer',
        request: {
          companyId: COMPANY_ID,
          contractType: ContractType.CONTRACT_TYPE_CDI,
          description: NEW_OFFER.description,
          location: {
            city: 'Lyon',
            coordinates: { latitude: 45.764, longitude: 4.836 },
            inseeCode: '',
          },
          minExperienceYears: 2,
          skills: [
            { mandatory: true, skill: { id: 'typescript', label: 'TypeScript' } },
            { mandatory: false, skill: { id: 'nestjs', label: 'NestJS' } },
          ],
          title: NEW_OFFER.title,
          userId: USER_ID,
          workMode: WorkMode.WORK_MODE_HYBRID,
        },
      },
    ]);
  });

  it('accepte une ville sans coordonnées', async () => {
    offer.handlers['CreateOffer'] = createdOffer;

    const response = await post(recruiter, { ...NEW_OFFER, location: { city: 'Lyon' } }).expect(
      201,
    );

    expect(response.body).toMatchObject({ location: { city: 'Lyon' } });
    const location = offer.calls[0]?.request['location'] as { city: string; coordinates?: unknown };

    expect(location.city).toBe('Lyon');
    // grpc-js rend null pour un message absent : aucune coordonnée n'est envoyée.
    expect(location.coordinates ?? undefined).toBeUndefined();
  });

  it('refuse sans jeton : 401', async () => {
    await request(server).post('/offers').send(NEW_OFFER).expect(401);
    expect(offer.calls).toEqual([]);
  });

  it('refuse un candidat : 403', async () => {
    const candidate = await signAccessToken(keys);

    await post(candidate).expect(403);
    expect(offer.calls).toEqual([]);
  });

  it('refuse un recruteur sans entreprise : 403, sans appeler offer', async () => {
    const withoutCompany = await signAccessToken(keys, { claims: { role: 'ROLE_RECRUITER' } });

    const response = await post(withoutCompany).expect(403);

    expect(response.body).toMatchObject({ message: NO_COMPANY_MESSAGE });
    expect(offer.calls).toEqual([]);
  });

  it.each([
    ['titre manquant', { title: undefined }, /titre/],
    ['titre de 121 caractères', { title: 'a'.repeat(121) }, /titre/],
    ['description de 10 001 caractères', { description: 'a'.repeat(10_001) }, /description/],
    ['ville manquante', { location: {} }, /ville/],
    [
      'latitude hors bornes',
      { location: { city: 'Lyon', coordinates: { latitude: 91, longitude: 0 } } },
      /latitude/,
    ],
    ['contrat inconnu', { contractType: 'freelance' }, /contrat/],
    ['mode de travail inconnu', { workMode: 'partout' }, /travail/],
    ['expérience de 51 ans', { minExperienceYears: 51 }, /expérience/],
    ['expérience non entière', { minExperienceYears: 1.5 }, /expérience/],
    ['aucune compétence', { skills: [] }, /compétences/],
    [
      'compétence sans libellé',
      { skills: [{ id: 'typescript', label: '', mandatory: true }] },
      /libellé/,
    ],
    [
      'compétence sans obligatoire ou souhaitée',
      { skills: [{ id: 'typescript', label: 'TypeScript' }] },
      /obligatoire ou souhaitée/,
    ],
    ['entreprise dans le corps', { companyId: COMPANY_ID }, /companyId/],
    [
      'champ inconnu dans une compétence',
      { skills: [{ id: 'x', label: 'X', mandatory: true, weight: 3 }] },
      /weight/,
    ],
  ])('refuse le corps : %s, 400 sans appeler offer', async (_, change, message) => {
    const response = await post(recruiter, { ...NEW_OFFER, ...change }).expect(400);

    expect((response.body as { message: string[] }).message.join(' ')).toMatch(message);
    expect(offer.calls).toEqual([]);
  });

  it('rend le message d’une compétence tel quel, sans le chemin du champ', async () => {
    const skills = [
      { id: 'typescript', label: 'TypeScript', mandatory: true },
      { id: 'nestjs', label: '', mandatory: false },
    ];

    const response = await post(recruiter, { ...NEW_OFFER, skills }).expect(400);

    expect(response.body).toMatchObject({
      message: ['Le libellé d’une compétence doit faire de 1 à 100 caractères.'],
    });
  });

  it.each([
    ['localisation absente', { location: undefined }, 'La localisation est obligatoire.'],
    // eslint-disable-next-line unicorn/no-null -- le cas testé : null envoyé en JSON
    ['localisation nulle', { location: null }, 'La localisation est obligatoire.'],
    ['localisation en texte', { location: 'Lyon' }, 'La localisation est obligatoire.'],
    [
      'coordonnées en texte',
      { location: { city: 'Lyon', coordinates: 'x' } },
      'Les coordonnées doivent donner une latitude et une longitude.',
    ],
    [
      'compétence nulle',
      // eslint-disable-next-line unicorn/no-null -- le cas testé : null envoyé en JSON
      { skills: [null] },
      'Chaque compétence a un identifiant, un libellé et une mention obligatoire ou souhaitée.',
    ],
  ])('refuse un corps mal formé : %s, 400 et non 500', async (_, change, message) => {
    const response = await post(recruiter, { ...NEW_OFFER, ...change }).expect(400);

    expect(response.body).toMatchObject({ message: [message] });
    expect(offer.calls).toEqual([]);
  });

  it('traite des coordonnées nulles comme absentes', async () => {
    offer.handlers['CreateOffer'] = createdOffer;

    // eslint-disable-next-line unicorn/no-null -- le cas testé : null envoyé en JSON
    await post(recruiter, { ...NEW_OFFER, location: { city: 'Lyon', coordinates: null } }).expect(
      201,
    );

    const location = offer.calls[0]?.request['location'] as { coordinates?: unknown };

    expect(location.coordinates ?? undefined).toBeUndefined();
  });

  it('ne répète pas un même message', async () => {
    const skills = [
      { id: 'typescript', label: '', mandatory: true },
      { id: 'nestjs', label: '', mandatory: false },
    ];

    const response = await post(recruiter, { ...NEW_OFFER, skills }).expect(400);

    expect(response.body).toMatchObject({
      message: ['Le libellé d’une compétence doit faire de 1 à 100 caractères.'],
    });
  });

  it('rend la raison d’un refus d’offer : 400', async () => {
    offer.handlers['CreateOffer'] = () => {
      throw grpcError(
        Status.INVALID_ARGUMENT,
        'La description est trop imbriquée pour être nettoyée.',
      );
    };

    const response = await post(recruiter).expect(400);

    expect(response.body).toMatchObject({
      message: 'La description est trop imbriquée pour être nettoyée.',
    });
  });

  it('rend 503 si offer est indisponible', async () => {
    offer.handlers['CreateOffer'] = () => {
      throw grpcError(Status.UNAVAILABLE, 'connexion refusée');
    };

    await post(recruiter).expect(503);
  });
});
