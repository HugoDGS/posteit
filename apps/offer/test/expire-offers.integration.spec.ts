import { ContractType, WorkMode } from '@posteit/contracts/common';
import {
  type CreateOfferRequest,
  type CreateOfferResponse,
  type ExpireOffersResponse,
  OfferStatus,
} from '@posteit/contracts/offer';
import { type Connection, Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { type OfferHarness, skipWithoutMongo, startOffer } from './harness.js';

const COMPANY = '6751f0c2a1b2c3d4e5f60721';
const RECRUITER = '6751f0c2a1b2c3d4e5f60720';
const HOUR_MS = 60 * 60 * 1000;

const draft: CreateOfferRequest = {
  companyId: COMPANY,
  contractType: ContractType.CONTRACT_TYPE_CDI,
  description: '## Missions\n\nConcevoir les API.',
  location: { city: 'Lyon', coordinates: undefined, inseeCode: '' },
  minExperienceYears: 2,
  skills: [{ mandatory: true, skill: { id: 'typescript', label: 'TypeScript' } }],
  title: 'Développeur·se back-end',
  userId: RECRUITER,
  workMode: WorkMode.WORK_MODE_HYBRID,
};

describe.skipIf(skipWithoutMongo)('ExpireOffers, de bout en bout (gRPC + Mongo)', () => {
  let offer: OfferHarness;
  let database: Connection;

  const expire = () => offer.call<ExpireOffersResponse>('ExpireOffers', {});
  /** Un champ de l'offre telle qu'elle est en base. */
  const storedField = async (id: string, field: string): Promise<unknown> => {
    const document = await database.collection('offers').findOne({ _id: new Types.ObjectId(id) });

    return document?.[field];
  };
  /** Une offre dans l'état voulu, dates posées directement en base. */
  const offerWith = async (fields: Record<string, unknown>): Promise<string> => {
    const { offer: created } = await offer.call<CreateOfferResponse>('CreateOffer', draft);
    const id = created?.id ?? '';

    await database
      .collection('offers')
      .updateOne({ _id: new Types.ObjectId(id) }, { $set: fields });

    return id;
  };
  const publishedUntil = (expiresAt: Date) =>
    offerWith({
      expiresAt,
      publishedAt: new Date(expiresAt.getTime() - 60 * 24 * HOUR_MS),
      status: OfferStatus.OFFER_STATUS_PUBLISHED,
      updatedAt: new Date(Date.now() - 24 * HOUR_MS),
    });

  beforeAll(async () => {
    offer = await startOffer();
    database = await offer.database();
  });

  beforeEach(async () => {
    await database.collection('offers').deleteMany({});
  });

  afterAll(async () => {
    // Si beforeAll a échoué, ne pas masquer sa vraie erreur par une TypeError.
    if ((offer as OfferHarness | undefined) === undefined) return;
    await offer.close();
  });

  it('passe en EXPIRED les seules offres publiées échues, et les compte', async () => {
    const lapsed = await publishedUntil(new Date(Date.now() - 1000));
    const online = await publishedUntil(new Date(Date.now() + HOUR_MS));
    const draftId = await offerWith({ expiresAt: new Date(Date.now() - 1000) });
    const filled = await offerWith({
      expiresAt: new Date(Date.now() - 1000),
      status: OfferStatus.OFFER_STATUS_FILLED,
    });

    expect(await expire()).toEqual({ expiredCount: 1 });
    expect(await storedField(lapsed, 'status')).toBe(OfferStatus.OFFER_STATUS_EXPIRED);
    expect(await storedField(online, 'status')).toBe(OfferStatus.OFFER_STATUS_PUBLISHED);
    expect(await storedField(draftId, 'status')).toBe(OfferStatus.OFFER_STATUS_DRAFT);
    expect(await storedField(filled, 'status')).toBe(OfferStatus.OFFER_STATUS_FILLED);
  });

  it('fait bouger updated_at, dont le matching se sert', async () => {
    const before = Date.now();
    const lapsed = await publishedUntil(new Date(before - 1000));

    await expire();

    const updatedAt = (await storedField(lapsed, 'updatedAt')) as Date;

    expect(updatedAt.getTime()).toBeGreaterThanOrEqual(before);
  });

  it('ne change rien de plus quand on la rejoue', async () => {
    await publishedUntil(new Date(Date.now() - 1000));

    expect(await expire()).toEqual({ expiredCount: 1 });
    expect(await expire()).toEqual({ expiredCount: 0 });
  });

  it('n’expire chaque offre qu’une fois, même appelée par plusieurs instances à la fois', async () => {
    await Promise.all(Array.from({ length: 5 }, () => publishedUntil(new Date(Date.now() - 1000))));

    const counts = await Promise.all(Array.from({ length: 4 }, () => expire()));

    expect(counts.reduce((total, { expiredCount }) => total + expiredCount, 0)).toBe(5);
  });

  it('crée l’index { status, expiresAt } dont elle se sert', async () => {
    const indexes = await database.collection('offers').indexes();

    // L'ordre des clés compte : l'égalité (status) avant l'intervalle (expiresAt).
    expect(indexes.map(({ key }) => Object.keys(key))).toContainEqual(['status', 'expiresAt']);
  });
});
