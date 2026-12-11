import { RpcException } from '@nestjs/microservices';
import { type ChangeOfferStatusRequest, OfferStatus } from '@posteit/contracts/offer';
import { GrpcStatus } from '@posteit/utils';
import { describe, expect, it } from 'vitest';

import { parseChangeOfferStatusRequest } from '../src/offers/offer-input.js';

const valid: ChangeOfferStatusRequest = {
  companyId: '6751F0C2A1B2C3D4E5F60721',
  offerId: '6751f0c2a1b2c3d4e5f60722',
  status: OfferStatus.OFFER_STATUS_PUBLISHED,
  userId: '6751f0c2a1b2c3d4e5f60720',
};

// Valeur hors de l'enum, comme le réseau peut en envoyer.
const UNKNOWN_STATUS = 42 as never;

function rejection(request: ChangeOfferStatusRequest): { code: number; message: string } {
  try {
    parseChangeOfferStatusRequest(request);
  } catch (error: unknown) {
    expect(error).toBeInstanceOf(RpcException);

    return (error as RpcException).getError() as { code: number; message: string };
  }
  throw new Error('aucune erreur levée');
}

describe('parseChangeOfferStatusRequest', () => {
  it.each([OfferStatus.OFFER_STATUS_PUBLISHED, OfferStatus.OFFER_STATUS_FILLED])(
    'accepte le statut %s, ids en minuscules',
    (status) => {
      expect(parseChangeOfferStatusRequest({ ...valid, status })).toEqual({
        companyId: '6751f0c2a1b2c3d4e5f60721',
        offerId: '6751f0c2a1b2c3d4e5f60722',
        status,
        userId: '6751f0c2a1b2c3d4e5f60720',
      });
    },
  );

  it.each([
    ['offre', { offerId: 'pas-un-id' }, /offre/],
    ['entreprise', { companyId: '' }, /entreprise/],
    ['utilisateur', { userId: '123' }, /utilisateur/],
  ])('refuse un identifiant d’%s mal formé : INVALID_ARGUMENT', (_, change, message) => {
    expect(rejection({ ...valid, ...change })).toMatchObject({
      code: GrpcStatus.INVALID_ARGUMENT,
      message: expect.stringMatching(message) as unknown,
    });
  });

  it.each([OfferStatus.OFFER_STATUS_UNSPECIFIED, UNKNOWN_STATUS])(
    'refuse le statut %s : INVALID_ARGUMENT',
    (status) => {
      expect(rejection({ ...valid, status })).toMatchObject({ code: GrpcStatus.INVALID_ARGUMENT });
    },
  );

  it.each([
    OfferStatus.OFFER_STATUS_DRAFT,
    OfferStatus.OFFER_STATUS_EXPIRED,
    OfferStatus.OFFER_STATUS_SUSPENDED,
  ])('refuse au recruteur de poser le statut %s : FAILED_PRECONDITION', (status) => {
    expect(rejection({ ...valid, status })).toMatchObject({
      code: GrpcStatus.FAILED_PRECONDITION,
      message: 'Un recruteur peut seulement publier une offre, puis la marquer pourvue.',
    });
  });
});
