import 'reflect-metadata';
import { type INestApplicationContext, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import { toDate } from '@posteit/contracts';
import { ContractType, WorkMode } from '@posteit/contracts/common';
import { OfferStatus } from '@posteit/contracts/offer';
import { type Connection, Types } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { type CreateOfferInput } from '../src/offers/offer-input.js';
import { OffersService } from '../src/offers/offers.service.js';

// Ces tests ont besoin d'un vrai Mongo : `pnpm infra`, puis OFFER_DB_URL.
// Ils ne sont sautés qu'en local : en CI, une variable absente les fait échouer.
const baseUrl = process.env['OFFER_DB_URL'];
const skipWithoutMongo = baseUrl === undefined && process.env['CI'] === undefined;

const input: CreateOfferInput = {
  authorId: '6751f0c2a1b2c3d4e5f60720',
  companyId: '6751f0c2a1b2c3d4e5f60721',
  contractType: ContractType.CONTRACT_TYPE_INTERNSHIP,
  description: '## Missions\n\n- Développer les écrans de recherche',
  location: { city: 'Lyon', coordinates: { latitude: 45.76763, longitude: 4.83503 } },
  minExperienceYears: 1,
  skills: [
    { id: 'typescript', label: 'TypeScript', mandatory: true },
    { id: 'react', label: 'React', mandatory: false },
  ],
  title: 'Stage développeur front',
  workMode: WorkMode.WORK_MODE_HYBRID,
};

describe.skipIf(skipWithoutMongo)('OffersService.create, sur un vrai Mongo', () => {
  const databaseUrl = new URL(baseUrl ?? 'mongodb://127.0.0.1:27019/offer');
  let app: INestApplicationContext;
  let offers: OffersService;
  let connection: Connection;

  databaseUrl.pathname = `/offer-test-${randomBytes(4).toString('hex')}`;

  beforeAll(async () => {
    Logger.overrideLogger(false);
    app = await NestFactory.createApplicationContext(
      AppModule.register({ databaseUrl: databaseUrl.href }),
    );
    offers = app.get(OffersService);
    connection = app.get<Connection>(getConnectionToken());
  });

  afterAll(async () => {
    // Si beforeAll a échoué, ne pas masquer sa vraie erreur par une TypeError.
    if ((app as INestApplicationContext | undefined) === undefined) return;
    await connection.dropDatabase();
    await app.close();
  });

  it('rend l’offre créée, en brouillon, avec son id et ses dates', async () => {
    const before = Date.now();
    const offer = await offers.create(input);

    expect(offer).toMatchObject({
      authorId: input.authorId,
      companyId: input.companyId,
      contractType: ContractType.CONTRACT_TYPE_INTERNSHIP,
      description: input.description,
      location: {
        city: 'Lyon',
        coordinates: { latitude: 45.76763, longitude: 4.83503 },
        inseeCode: '',
      },
      minExperienceYears: 1,
      skills: [
        { mandatory: true, skill: { id: 'typescript', label: 'TypeScript' } },
        { mandatory: false, skill: { id: 'react', label: 'React' } },
      ],
      status: OfferStatus.OFFER_STATUS_DRAFT,
      title: 'Stage développeur front',
      workMode: WorkMode.WORK_MODE_HYBRID,
    });
    expect(offer.id).toMatch(/^[\da-f]{24}$/);
    expect(toDate(offer.createdAt)?.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(offer.updatedAt).toStrictEqual(offer.createdAt);
  });

  it('ne fixe ni date de publication ni date d’expiration à un brouillon', async () => {
    const offer = await offers.create(input);

    expect(offer.publishedAt).toBeUndefined();
    expect(offer.expiresAt).toBeUndefined();
  });

  it('rend une localisation sans coordonnées quand il n’y en a pas', async () => {
    const offer = await offers.create({ ...input, location: { city: 'Brest' } });

    expect(offer.location).toStrictEqual({ city: 'Brest', coordinates: undefined, inseeCode: '' });
  });

  it('stocke l’entreprise et l’auteur en ObjectId, et le statut brouillon', async () => {
    const { id } = await offers.create(input);
    const stored = await connection.collection('offers').findOne({ _id: new Types.ObjectId(id) });

    expect(stored?.['companyId']).toBeInstanceOf(Types.ObjectId);
    expect(stored?.['authorId']).toBeInstanceOf(Types.ObjectId);
    expect(stored?.['status']).toBe(OfferStatus.OFFER_STATUS_DRAFT);
    expect(stored?.['skills']).toStrictEqual([
      { id: 'typescript', label: 'TypeScript', mandatory: true },
      { id: 'react', label: 'React', mandatory: false },
    ]);
  });
});
