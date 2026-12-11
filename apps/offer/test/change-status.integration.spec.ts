import { status } from '@grpc/grpc-js';
import { toDate } from '@posteit/contracts';
import { ContractType, WorkMode } from '@posteit/contracts/common';
import {
  type ChangeOfferStatusRequest,
  type ChangeOfferStatusResponse,
  type CreateOfferRequest,
  type CreateOfferResponse,
  OfferStatus,
} from '@posteit/contracts/offer';
import { Types } from 'mongoose';
import { setTimeout } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { PUBLICATION_DAYS } from '../src/offers/offers.service.js';
import { type OfferHarness, skipWithoutMongo, startOffer } from './harness.js';

const COMPANY = '6751f0c2a1b2c3d4e5f60721';
const OTHER_COMPANY = '6751f0c2a1b2c3d4e5f60799';
const RECRUITER = '6751f0c2a1b2c3d4e5f60720';
const DAY_MS = 24 * 60 * 60 * 1000;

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

describe.skipIf(skipWithoutMongo)('ChangeOfferStatus, de bout en bout (gRPC + Mongo)', () => {
  let offer: OfferHarness;

  const create = async (): Promise<string> => {
    const { offer: created } = await offer.call<CreateOfferResponse>('CreateOffer', draft);

    return created?.id ?? '';
  };
  const change = (
    offerId: string,
    wanted: OfferStatus,
    companyId = COMPANY,
  ): Promise<ChangeOfferStatusResponse> =>
    offer.call('ChangeOfferStatus', {
      companyId,
      offerId,
      status: wanted,
      userId: RECRUITER,
    } satisfies ChangeOfferStatusRequest);
  const publish = (offerId: string, companyId?: string) =>
    change(offerId, OfferStatus.OFFER_STATUS_PUBLISHED, companyId);
  const fill = (offerId: string, companyId?: string) =>
    change(offerId, OfferStatus.OFFER_STATUS_FILLED, companyId);
  /** L'offre telle qu'un job en retard la laisse : publiée, mais échue. */
  const expire = async (offerId: string): Promise<void> => {
    const connection = await offer.database();

    await connection
      .collection('offers')
      .updateOne(
        { _id: new Types.ObjectId(offerId) },
        { $set: { expiresAt: new Date(Date.now() - 1000) } },
      );
  };

  beforeAll(async () => {
    offer = await startOffer();
  });

  afterAll(async () => {
    // Si beforeAll a échoué, ne pas masquer sa vraie erreur par une TypeError.
    if ((offer as OfferHarness | undefined) === undefined) return;
    await offer.close();
  });

  it('publie un brouillon, pour 60 jours à partir de maintenant', async () => {
    const id = await create();

    // La création et la publication ne tombent pas dans la même milliseconde.
    await setTimeout(5);
    const before = Date.now();
    const { offer: published } = await publish(id);
    const publishedAt = toDate(published?.publishedAt)?.getTime() ?? 0;

    expect(published?.status).toBe(OfferStatus.OFFER_STATUS_PUBLISHED);
    expect(publishedAt).toBeGreaterThanOrEqual(before - 1000);
    expect(toDate(published?.expiresAt)?.getTime()).toBe(publishedAt + PUBLICATION_DAYS * DAY_MS);
    // Le matching relit les offres changées d'après updated_at : il bouge avec le statut.
    expect(toDate(published?.updatedAt)?.getTime()).toBeGreaterThanOrEqual(publishedAt);
  });

  it('marque pourvue une offre publiée', async () => {
    const id = await create();

    await publish(id);
    const { offer: filled } = await fill(id);

    expect(filled?.status).toBe(OfferStatus.OFFER_STATUS_FILLED);
  });

  it.each([
    ['publier une offre déjà publiée', 'published', 'publish', /déjà publiée/],
    ['marquer pourvue un brouillon', 'draft', 'fill', /brouillon ne peut pas passer à « pourvue »/],
    [
      'republier une offre pourvue',
      'filled',
      'publish',
      /pourvue ne peut pas passer à « publiée »/,
    ],
    ['marquer de nouveau pourvue une offre pourvue', 'filled', 'fill', /déjà pourvue/],
  ] as const)('refuse de %s : FAILED_PRECONDITION', async (_, from, action, message) => {
    const id = await create();

    if (from !== 'draft') await publish(id);
    if (from === 'filled') await fill(id);

    await expect(action === 'publish' ? publish(id) : fill(id)).rejects.toMatchObject({
      code: status.FAILED_PRECONDITION,
      details: expect.stringMatching(message) as unknown,
    });
  });

  it('refuse de marquer pourvue une offre échue, même avant le job d’expiration', async () => {
    const id = await create();

    await publish(id);
    await expire(id);

    await expect(fill(id)).rejects.toMatchObject({
      code: status.FAILED_PRECONDITION,
      details: "L'offre a expiré : elle ne peut plus être marquée pourvue.",
    });
  });

  it('rend NOT_FOUND pour une offre inconnue', async () => {
    await expect(publish(new Types.ObjectId().toHexString())).rejects.toMatchObject({
      code: status.NOT_FOUND,
    });
  });

  it('rend NOT_FOUND pour le brouillon, l’offre pourvue ou échue d’une autre entreprise', async () => {
    const draftId = await create();
    const filledId = await create();
    const expiredId = await create();

    await publish(filledId);
    await fill(filledId);
    await publish(expiredId);
    await expire(expiredId);

    for (const id of [draftId, filledId, expiredId]) {
      await expect(publish(id, OTHER_COMPANY)).rejects.toMatchObject({ code: status.NOT_FOUND });
      await expect(fill(id, OTHER_COMPANY)).rejects.toMatchObject({ code: status.NOT_FOUND });
    }
  });

  it('rend PERMISSION_DENIED pour l’offre publiée d’une autre entreprise, sans la modifier', async () => {
    const id = await create();

    await publish(id);

    await expect(fill(id, OTHER_COMPANY)).rejects.toMatchObject({
      code: status.PERMISSION_DENIED,
    });

    const connection = await offer.database();
    const stored = await connection.collection('offers').findOne({ _id: new Types.ObjectId(id) });

    expect(stored?.['status']).toBe(OfferStatus.OFFER_STATUS_PUBLISHED);
  });

  it('ne publie qu’une fois pour des demandes simultanées, sans décaler les dates', async () => {
    const id = await create();
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => publish(id)));
    const published = results.filter((result) => result.status === 'fulfilled');
    const refused = results.filter((result) => result.status === 'rejected');
    const connection = await offer.database();
    const stored = await connection.collection('offers').findOne({ _id: new Types.ObjectId(id) });

    expect(published).toHaveLength(1);
    expect(refused).toHaveLength(4);
    expect((stored?.['publishedAt'] as Date).getTime()).toBe(
      toDate(published[0]?.value.offer?.publishedAt)?.getTime(),
    );
  });
});
