import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ContractType, WorkMode } from '@posteit/contracts/common';
import { OfferStatus } from '@posteit/contracts/offer';
import { Types } from 'mongoose';

// Les valeurs permises en base, écrites en clair : les enums générés
// contiennent aussi UNSPECIFIED (0) et UNRECOGNIZED (-1), jamais stockés.
const CONTRACT_TYPES = [
  ContractType.CONTRACT_TYPE_CDI,
  ContractType.CONTRACT_TYPE_CDD,
  ContractType.CONTRACT_TYPE_INTERNSHIP,
  ContractType.CONTRACT_TYPE_APPRENTICESHIP,
];
const WORK_MODES = [
  WorkMode.WORK_MODE_ON_SITE,
  WorkMode.WORK_MODE_HYBRID,
  WorkMode.WORK_MODE_REMOTE,
];
const STATUSES = [
  OfferStatus.OFFER_STATUS_DRAFT,
  OfferStatus.OFFER_STATUS_PUBLISHED,
  OfferStatus.OFFER_STATUS_FILLED,
  OfferStatus.OFFER_STATUS_EXPIRED,
  OfferStatus.OFFER_STATUS_SUSPENDED,
];

@Schema({ _id: false, versionKey: false })
export class CoordinatesRecord {
  @Prop({ required: true, type: Number })
  latitude!: number;

  @Prop({ required: true, type: Number })
  longitude!: number;
}

@Schema({ _id: false, versionKey: false })
export class LocationRecord {
  @Prop({ required: true, type: String })
  city!: string;

  @Prop({ type: SchemaFactory.createForClass(CoordinatesRecord) })
  coordinates?: CoordinatesRecord;
}

@Schema({ _id: false, versionKey: false })
export class OfferSkillRecord {
  @Prop({ required: true, type: String })
  id!: string;

  @Prop({ required: true, type: String })
  label!: string;

  @Prop({ required: true, type: Boolean })
  mandatory!: boolean;
}

/**
 * Une offre, dans la collection offers de la base offer. Aucun index
 * secondaire pour l'instant : CreateOffer n'en lit aucun. Ceux des listes
 * arrivent avec les RPC qui s'en servent (#62, #65).
 */
@Schema({ collection: 'offers', timestamps: true, versionKey: false })
export class OfferRecord {
  /** Recruteur qui a créé l'offre (ObjectId de identity). */
  @Prop({ required: true, type: Types.ObjectId })
  authorId!: Types.ObjectId;

  /** Entreprise propriétaire (ObjectId de identity). */
  @Prop({ required: true, type: Types.ObjectId })
  companyId!: Types.ObjectId;

  @Prop({ enum: CONTRACT_TYPES, required: true, type: Number })
  contractType!: ContractType;

  createdAt!: Date;

  /** Markdown déjà nettoyé : aucun HTML. */
  @Prop({ required: true, type: String })
  description!: string;

  @Prop({ type: Date })
  expiresAt?: Date;

  @Prop({ required: true, type: SchemaFactory.createForClass(LocationRecord) })
  location!: LocationRecord;

  @Prop({ required: true, type: Number })
  minExperienceYears!: number;

  @Prop({ type: Date })
  publishedAt?: Date;

  @Prop({ required: true, type: [SchemaFactory.createForClass(OfferSkillRecord)] })
  skills!: OfferSkillRecord[];

  @Prop({ enum: STATUSES, required: true, type: Number })
  status!: OfferStatus;

  @Prop({ required: true, type: String })
  title!: string;

  updatedAt!: Date;

  @Prop({ enum: WORK_MODES, required: true, type: Number })
  workMode!: WorkMode;
}

export const OfferSchema = SchemaFactory.createForClass(OfferRecord);
