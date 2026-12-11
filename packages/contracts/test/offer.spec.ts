import { loadSync } from '@grpc/proto-loader';
import { describe, expect, it } from 'vitest';

import { ContractType, WorkMode } from '../src/common.js';
import {
  type ExpireOffersResponse,
  type ListCompanyOffersResponse,
  offerGrpcOptions,
  OfferStatus,
} from '../src/offer.js';
import { toDate, toTimestamp } from '../src/timestamp.js';

/**
 * Sérialise puis désérialise une réponse ListCompanyOffers comme le font un
 * serveur et un client NestJS : proto-loader avec les options du package.
 * ListCompanyOffers rend les offres dans tous les statuts, brouillons compris.
 */
function roundTrip(response: ListCompanyOffersResponse): ListCompanyOffersResponse {
  const { loader, protoPath } = offerGrpcOptions();
  const definition = loadSync(protoPath, loader);
  const service = definition['posteit.offer.v1.OfferService'];

  // Les messages et les enums ont un champ format, les services non.
  if (service === undefined || 'format' in service) {
    throw new Error('OfferService introuvable');
  }

  const method = service['ListCompanyOffers'];

  if (method === undefined) {
    throw new Error('OfferService.ListCompanyOffers introuvable');
  }

  // proto-loader rend un simple `object` : le test vérifie justement que
  // l'objet reçu a la forme du type généré.
  return method.responseDeserialize(
    method.responseSerialize(response),
  ) as ListCompanyOffersResponse;
}

const createdAt = new Date('2026-12-08T09:00:00.123Z');
const publishedAt = new Date('2026-12-09T10:30:00.000Z');
const expiresAt = new Date('2027-02-07T10:30:00.000Z');

const published = {
  authorId: '6751f0c2a1b2c3d4e5f60720',
  companyId: '6751f0c2a1b2c3d4e5f60721',
  contractType: ContractType.CONTRACT_TYPE_INTERNSHIP,
  createdAt: toTimestamp(createdAt),
  description: '## Missions\n\n- Développer les écrans de recherche',
  expiresAt: toTimestamp(expiresAt),
  id: '6751f0c2a1b2c3d4e5f60722',
  location: {
    city: 'Lyon',
    coordinates: { latitude: 45.76763, longitude: 4.83503 },
    inseeCode: '69123',
  },
  minExperienceYears: 1,
  publishedAt: toTimestamp(publishedAt),
  skills: [
    { mandatory: true, skill: { id: 'typescript', label: 'TypeScript' } },
    { mandatory: false, skill: { id: 'react', label: 'React' } },
  ],
  status: OfferStatus.OFFER_STATUS_PUBLISHED,
  title: 'Stage développeur front',
  updatedAt: toTimestamp(publishedAt),
  workMode: WorkMode.WORK_MODE_HYBRID,
};

describe('ListCompanyOffers, aller-retour avec les options du loader', () => {
  it('rend une offre publiée complète à l’identique, dates comprises', () => {
    const [offer] = roundTrip({ nextPageToken: 'curseur', offers: [published] }).offers;

    expect(offer).toStrictEqual(published);
    expect(toDate(offer?.publishedAt)).toStrictEqual(publishedAt);
    expect(toDate(offer?.expiresAt)).toStrictEqual(expiresAt);
  });

  it('garde une compétence souhaitée, mandatory à false', () => {
    const [offer] = roundTrip({ nextPageToken: '', offers: [published] }).offers;

    expect(offer?.skills[1]).toStrictEqual({
      mandatory: false,
      skill: { id: 'react', label: 'React' },
    });
  });

  it('rend un brouillon sans date de publication ni d’expiration', () => {
    const [draft] = roundTrip({
      nextPageToken: '',
      offers: [
        {
          ...published,
          expiresAt: undefined,
          publishedAt: undefined,
          status: OfferStatus.OFFER_STATUS_DRAFT,
        },
      ],
    }).offers;

    expect(draft?.status).toBe(OfferStatus.OFFER_STATUS_DRAFT);
    expect(draft?.publishedAt).toBeNull();
    expect(draft?.expiresAt).toBeNull();
    expect(toDate(draft?.publishedAt)).toBeUndefined();
  });

  it('rend les listes vides en [] et les valeurs par défaut', () => {
    const [offer] = roundTrip({
      nextPageToken: '',
      offers: [{ id: '6751f0c2a1b2c3d4e5f60723', title: 'Offre minimale' }],
    } as ListCompanyOffersResponse).offers;

    expect(offer).toMatchObject({
      contractType: ContractType.CONTRACT_TYPE_UNSPECIFIED,
      minExperienceYears: 0,
      skills: [],
      status: OfferStatus.OFFER_STATUS_UNSPECIFIED,
      workMode: WorkMode.WORK_MODE_UNSPECIFIED,
    });
  });

  it('rend une page vide avec offers: []', () => {
    expect(roundTrip({ nextPageToken: '', offers: [] })).toStrictEqual({
      nextPageToken: '',
      offers: [],
    });
  });
});

/** La méthode ExpireOffers telle que le loader la décrit, pour ses allers-retours. */
function expireOffers() {
  const { loader, protoPath } = offerGrpcOptions();
  const service = loadSync(protoPath, loader)['posteit.offer.v1.OfferService'];

  if (service === undefined || 'format' in service || service['ExpireOffers'] === undefined) {
    throw new Error('OfferService.ExpireOffers introuvable');
  }

  return service['ExpireOffers'];
}

describe('ExpireOffers, aller-retour avec les options du loader', () => {
  it('accepte une requête vide', () => {
    const method = expireOffers();

    expect(method.requestDeserialize(method.requestSerialize({}))).toStrictEqual({});
  });

  it('rend le nombre d’offres expirées, 0 par défaut', () => {
    const method = expireOffers();
    const roundTripped = (response: Partial<ExpireOffersResponse>) =>
      method.responseDeserialize(method.responseSerialize(response)) as ExpireOffersResponse;

    expect(roundTripped({ expiredCount: 3 })).toStrictEqual({ expiredCount: 3 });
    expect(roundTripped({})).toStrictEqual({ expiredCount: 0 });
  });
});
