import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { toTimestamp } from '@posteit/contracts';
import { type Offer, OfferStatus } from '@posteit/contracts/offer';
import { type HydratedDocument, Model, Types } from 'mongoose';

import { type CreateOfferInput } from './offer-input.js';
import { OfferRecord } from './offer.schema.js';

@Injectable()
export class OffersService {
  constructor(@InjectModel(OfferRecord.name) private readonly offers: Model<OfferRecord>) {}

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
