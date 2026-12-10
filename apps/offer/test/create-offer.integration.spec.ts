import { status } from '@grpc/grpc-js';
import { toDate } from '@posteit/contracts';
import { ContractType, WorkMode } from '@posteit/contracts/common';
import {
  type CreateOfferRequest,
  type CreateOfferResponse,
  OfferStatus,
} from '@posteit/contracts/offer';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { type OfferHarness, skipWithoutMongo, startOffer } from './harness.js';

const request: CreateOfferRequest = {
  companyId: '6751f0c2a1b2c3d4e5f60721',
  contractType: ContractType.CONTRACT_TYPE_INTERNSHIP,
  description: '## Missions\n\nDévelopper les écrans <script>alert(1)</script>de recherche.',
  location: { city: 'Lyon', coordinates: undefined, inseeCode: '' },
  minExperienceYears: 1,
  skills: [
    { mandatory: true, skill: { id: 'typescript', label: 'TypeScript' } },
    { mandatory: false, skill: { id: 'react', label: 'React' } },
  ],
  title: 'Stage développeur front',
  userId: '6751f0c2a1b2c3d4e5f60720',
  workMode: WorkMode.WORK_MODE_HYBRID,
};

describe.skipIf(skipWithoutMongo)('CreateOffer, de bout en bout (gRPC + Mongo)', () => {
  let offer: OfferHarness;
  const createOffer = (body: CreateOfferRequest): Promise<CreateOfferResponse> =>
    offer.call('CreateOffer', body);

  beforeAll(async () => {
    offer = await startOffer();
  });

  afterAll(async () => {
    // Si beforeAll a échoué, ne pas masquer sa vraie erreur par une TypeError.
    if ((offer as OfferHarness | undefined) === undefined) return;
    await offer.close();
  });

  it('crée un brouillon pour l’entreprise de l’appelant', async () => {
    const before = Date.now();
    const { offer: created } = await createOffer(request);

    expect(created).toMatchObject({
      authorId: request.userId,
      companyId: request.companyId,
      contractType: ContractType.CONTRACT_TYPE_INTERNSHIP,
      minExperienceYears: 1,
      skills: request.skills,
      status: OfferStatus.OFFER_STATUS_DRAFT,
      title: 'Stage développeur front',
      workMode: WorkMode.WORK_MODE_HYBRID,
    });
    expect(created?.id).toMatch(/^[\da-f]{24}$/);
    expect(toDate(created?.createdAt)?.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });

  it('rend un brouillon sans date de publication ni d’expiration (null sur le fil)', async () => {
    const { offer: created } = await createOffer(request);

    expect(created?.publishedAt).toBeNull();
    expect(created?.expiresAt).toBeNull();
  });

  it('enregistre la description nettoyée de son HTML', async () => {
    const { offer: created } = await createOffer(request);
    const connection = await offer.database();
    const stored = await connection
      .collection('offers')
      .findOne({ _id: new Types.ObjectId(created?.id) });

    expect(created?.description).toBe('## Missions\n\nDévelopper les écrans de recherche.');
    expect(stored?.['description']).toBe(created?.description);
  });

  it('refuse une requête invalide avec INVALID_ARGUMENT et un message lisible', async () => {
    await expect(createOffer({ ...request, title: '' })).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
      details: expect.stringMatching(/titre/) as unknown,
    });
  });

  it('refuse une compétence au libellé vide avec INVALID_ARGUMENT, et non une erreur interne', async () => {
    const skills = [{ mandatory: true, skill: { id: 'typescript', label: '' } }];

    await expect(createOffer({ ...request, skills })).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
      details: expect.stringMatching(/libellé/) as unknown,
    });
  });

  it('n’enregistre rien quand la requête est refusée', async () => {
    const connection = await offer.database();
    const before = await connection.collection('offers').countDocuments();

    await expect(createOffer({ ...request, skills: [] })).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
    expect(await connection.collection('offers').countDocuments()).toBe(before);
  });

  it('répond UNIMPLEMENTED aux RPC pas encore écrites', async () => {
    await expect(
      offer.call('GetOffer', { companyId: '', offerId: '6751f0c2a1b2c3d4e5f60722' }),
    ).rejects.toMatchObject({ code: status.UNIMPLEMENTED });
  });
});
