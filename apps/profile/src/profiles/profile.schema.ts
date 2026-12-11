import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { ContractType, WorkMode } from '@posteit/contracts/common';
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

@Schema({ _id: false, versionKey: false })
export class CoordinatesRecord {
  @Prop({ required: true, type: Number })
  latitude!: number;

  @Prop({ required: true, type: Number })
  longitude!: number;
}

/** La commune, recopiée de la table au moment de l'enregistrement. */
@Schema({ _id: false, versionKey: false })
export class LocationRecord {
  @Prop({ required: true, type: String })
  city!: string;

  @Prop({ required: true, type: SchemaFactory.createForClass(CoordinatesRecord) })
  coordinates!: CoordinatesRecord;

  @Prop({ required: true, type: String })
  inseeCode!: string;
}

@Schema({ _id: false, versionKey: false })
export class SkillRecord {
  @Prop({ required: true, type: String })
  id!: string;

  @Prop({ required: true, type: String })
  label!: string;
}

/**
 * Le profil d'un candidat, dans la collection profiles de la base profile.
 * Son _id est l'ObjectId de l'utilisateur dans identity : un profil par
 * utilisateur, garanti par l'index de _id, sans index de plus.
 */
@Schema({ collection: 'profiles', timestamps: true, versionKey: false })
export class ProfileRecord {
  @Prop({ required: true, type: Types.ObjectId })
  _id!: Types.ObjectId;

  @Prop({ enum: CONTRACT_TYPES, required: true, type: [Number] })
  contractTypes!: ContractType[];

  createdAt!: Date;

  @Prop({ required: true, type: Number })
  experienceYears!: number;

  @Prop({ required: true, type: SchemaFactory.createForClass(LocationRecord) })
  location!: LocationRecord;

  @Prop({ required: true, type: [SchemaFactory.createForClass(SkillRecord)] })
  skills!: SkillRecord[];

  updatedAt!: Date;

  @Prop({ enum: WORK_MODES, required: true, type: [Number] })
  workModes!: WorkMode[];
}

export const ProfileSchema = SchemaFactory.createForClass(ProfileRecord);
