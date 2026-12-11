import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { CvParsingStatus } from '@posteit/contracts/profile';
import { Types } from 'mongoose';

const PARSING_STATUSES = [
  CvParsingStatus.CV_PARSING_STATUS_PENDING,
  CvParsingStatus.CV_PARSING_STATUS_DONE,
  CvParsingStatus.CV_PARSING_STATUS_FAILED,
];

/**
 * Le CV en cours d'un candidat. Le contenu est dans GridFS (bucket cvs),
 * sous fileId ; ce document dit lequel est le bon. _id est l'ObjectId de
 * l'utilisateur : un seul CV par candidat.
 */
@Schema({ collection: 'cvs', versionKey: false })
export class CvRecord {
  @Prop({ required: true, type: Types.ObjectId })
  _id!: Types.ObjectId;

  @Prop({ required: true, type: Types.ObjectId })
  fileId!: Types.ObjectId;

  @Prop({ required: true, type: String })
  fileName!: string;

  @Prop({ enum: PARSING_STATUSES, required: true, type: Number })
  parsingStatus!: CvParsingStatus;

  @Prop({ required: true, type: Number })
  size!: number;

  @Prop({ required: true, type: Date })
  uploadedAt!: Date;
}

export const CvSchema = SchemaFactory.createForClass(CvRecord);
