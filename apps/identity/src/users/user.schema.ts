import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Role } from '@posteit/contracts/identity';

/** Un compte, dans la collection users de la base identity. */
@Schema({
  collection: 'users',
  timestamps: { createdAt: true, updatedAt: false },
  versionKey: false,
})
export class UserRecord {
  createdAt!: Date;

  // Index unique : sert la recherche par email de Login, et garantit qu'un
  // email n'a qu'un compte même si deux inscriptions arrivent en même temps.
  @Prop({ required: true, type: String, unique: true })
  email!: string;

  @Prop({ default: false, type: Boolean })
  emailVerified!: boolean;

  @Prop({ required: true, type: String })
  name!: string;

  /** scrypt$N$r$p$sel$clé : jamais renvoyé par l'API. */
  @Prop({ required: true, type: String })
  passwordHash!: string;

  @Prop({
    enum: [Role.ROLE_CANDIDATE, Role.ROLE_RECRUITER, Role.ROLE_ADMIN],
    required: true,
    type: Number,
  })
  role!: Role;
}

export const UserSchema = SchemaFactory.createForClass(UserRecord);
