import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

/**
 * Une entreprise, dans la collection companies de la base identity. Créée par
 * le recruteur qui s'inscrit sans invitation, qui en devient l'admin.
 */
@Schema({
  collection: 'companies',
  timestamps: { createdAt: true, updatedAt: false },
  versionKey: false,
})
export class CompanyRecord {
  createdAt!: Date;

  /** Pas unique : deux entreprises peuvent porter le même nom (identity.proto). */
  @Prop({ required: true, type: String })
  name!: string;
}

export const CompanySchema = SchemaFactory.createForClass(CompanyRecord);
