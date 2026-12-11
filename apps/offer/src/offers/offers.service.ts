import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { toTimestamp } from '@posteit/contracts';
import { type Offer, OfferStatus } from '@posteit/contracts/offer';
import { GrpcStatus, rpcError } from '@posteit/utils';
import { type HydratedDocument, Model, Types } from 'mongoose';

import { type ChangeOfferStatusInput, type CreateOfferInput } from './offer-input.js';
import { OfferRecord } from './offer.schema.js';

/** Durée de diffusion d'une offre publiée : elle est échue 60 jours après. */
export const PUBLICATION_DAYS = 60;

const DAY_MS = 24 * 60 * 60 * 1000;

const STATUS_LABELS: Readonly<Record<OfferStatus, string>> = {
  [OfferStatus.OFFER_STATUS_DRAFT]: 'brouillon',
  [OfferStatus.OFFER_STATUS_EXPIRED]: 'expirée',
  [OfferStatus.OFFER_STATUS_FILLED]: 'pourvue',
  [OfferStatus.OFFER_STATUS_PUBLISHED]: 'publiée',
  [OfferStatus.OFFER_STATUS_SUSPENDED]: 'suspendue',
  [OfferStatus.OFFER_STATUS_UNSPECIFIED]: 'inconnu',
  [OfferStatus.UNRECOGNIZED]: 'inconnu',
};

@Injectable()
export class OffersService {
  constructor(@InjectModel(OfferRecord.name) private readonly offers: Model<OfferRecord>) {}

  /**
   * ChangeOfferStatus : brouillon → publiée, ou publiée et non échue → pourvue.
   * Une seule écriture, à condition que l'offre soit encore dans le statut de
   * départ : deux publications simultanées n'en font qu'une, sans décaler les
   * dates. Si rien n'est écrit, l'offre est relue pour dire pourquoi.
   * user_id est vérifié mais pas encore utilisé : il servira à tracer qui a
   * changé le statut.
   */
  async changeStatus({ companyId, offerId, status }: ChangeOfferStatusInput): Promise<Offer> {
    const now = new Date();
    const filter = { _id: new Types.ObjectId(offerId), companyId: new Types.ObjectId(companyId) };
    const updated =
      status === OfferStatus.OFFER_STATUS_PUBLISHED
        ? await this.offers.findOneAndUpdate(
            { ...filter, status: OfferStatus.OFFER_STATUS_DRAFT },
            {
              $set: {
                expiresAt: new Date(now.getTime() + PUBLICATION_DAYS * DAY_MS),
                publishedAt: now,
                status,
              },
            },
            { returnDocument: 'after' },
          )
        : await this.offers.findOneAndUpdate(
            // Une offre échue l'est déjà pour tous, même avant le job d'expiration.
            { ...filter, expiresAt: { $gt: now }, status: OfferStatus.OFFER_STATUS_PUBLISHED },
            { $set: { status } },
            { returnDocument: 'after' },
          );

    if (updated !== null) return toOffer(updated);

    throw refusal(await this.offers.findById(filter._id), companyId, status, now);
  }

  /** CreateOffer : l'offre validée est enregistrée en brouillon, pour l'entreprise de l'appelant. */
  async create(input: CreateOfferInput): Promise<Offer> {
    const record = await this.offers.create({
      ...input,
      authorId: new Types.ObjectId(input.authorId),
      companyId: new Types.ObjectId(input.companyId),
      status: OfferStatus.OFFER_STATUS_DRAFT,
    });

    return toOffer(record);
  }

  /**
   * ExpireOffers : les offres publiées dont expiresAt est passée (<= maintenant,
   * la frontière de changeStatus) passent en EXPIRED, en une seule écriture.
   * updated_at bouge avec elles. Rejouée, ou appelée par plusieurs instances à
   * la fois, chaque offre n'est expirée qu'une fois : le compte le dit.
   */
  async expireLapsed(): Promise<number> {
    const { modifiedCount } = await this.offers.updateMany(
      { expiresAt: { $lte: new Date() }, status: OfferStatus.OFFER_STATUS_PUBLISHED },
      { $set: { status: OfferStatus.OFFER_STATUS_EXPIRED } },
    );

    return modifiedCount;
  }
}

export function toOffer(record: HydratedDocument<OfferRecord>): Offer {
  const { coordinates } = record.location;

  return {
    authorId: record.authorId.toHexString(),
    companyId: record.companyId.toHexString(),
    contractType: record.contractType,
    createdAt: toTimestamp(record.createdAt),
    description: record.description,
    expiresAt: toTimestamp(record.expiresAt),
    id: record._id.toHexString(),
    location: {
      city: record.location.city,
      coordinates:
        coordinates === undefined
          ? undefined
          : { latitude: coordinates.latitude, longitude: coordinates.longitude },
      // Vide tant que la table des communes n'est pas branchée (#92).
      inseeCode: '',
    },
    minExperienceYears: record.minExperienceYears,
    publishedAt: toTimestamp(record.publishedAt),
    skills: record.skills.map(({ id, label, mandatory }) => ({ mandatory, skill: { id, label } })),
    status: record.status,
    title: record.title,
    updatedAt: toTimestamp(record.updatedAt),
    workMode: record.workMode,
  };
}

/**
 * Pourquoi le changement n'a pas eu lieu. Ce que l'appelant ne voit pas
 * n'existe pas pour lui (NOT_FOUND) ; ce qu'il voit sans pouvoir le modifier
 * lui est refusé (PERMISSION_DENIED) ; le reste est une transition interdite.
 */
function refusal(
  offer: HydratedDocument<OfferRecord> | null,
  companyId: string,
  wanted: OfferStatus,
  now: Date,
): Error {
  if (offer === null) return rpcError(GrpcStatus.NOT_FOUND, 'Offre introuvable.');

  const isOnline =
    offer.status === OfferStatus.OFFER_STATUS_PUBLISHED &&
    offer.expiresAt !== undefined &&
    offer.expiresAt > now;

  if (offer.companyId.toHexString() !== companyId) {
    return isOnline
      ? rpcError(GrpcStatus.PERMISSION_DENIED, 'Cette offre appartient à une autre entreprise.')
      : rpcError(GrpcStatus.NOT_FOUND, 'Offre introuvable.');
  }
  if (offer.status === wanted) {
    return rpcError(GrpcStatus.FAILED_PRECONDITION, `L'offre est déjà ${STATUS_LABELS[wanted]}.`);
  }
  if (offer.status === OfferStatus.OFFER_STATUS_PUBLISHED && !isOnline) {
    return rpcError(
      GrpcStatus.FAILED_PRECONDITION,
      "L'offre a expiré : elle ne peut plus être marquée pourvue.",
    );
  }

  return rpcError(
    GrpcStatus.FAILED_PRECONDITION,
    `Une offre ${STATUS_LABELS[offer.status]} ne peut pas passer à « ${STATUS_LABELS[wanted]} ».`,
  );
}
