import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { toTimestamp } from '@posteit/contracts';
import { type Profile } from '@posteit/contracts/profile';
import { GrpcStatus, rpcError } from '@posteit/utils';
import { type HydratedDocument, Model, Types } from 'mongoose';

import { type ProfileInput } from './profile-input.js';
import { ProfileRecord } from './profile.schema.js';

@Injectable()
export class ProfilesService {
  constructor(@InjectModel(ProfileRecord.name) private readonly profiles: Model<ProfileRecord>) {}

  /** GetProfile : NOT_FOUND tant que le candidat n'a rien enregistré. */
  async get(userId: string): Promise<Profile> {
    const record = await this.profiles.findById(new Types.ObjectId(userId));

    if (record === null) {
      throw rpcError(GrpcStatus.NOT_FOUND, "Ce candidat n'a pas encore de profil.");
    }

    return toProfile(record);
  }

  /** UpsertProfile : crée ou remplace tout le profil en une écriture, champs vides compris. */
  async upsert({ userId, ...fields }: ProfileInput): Promise<Profile> {
    const record = await this.profiles.findOneAndUpdate(
      { _id: new Types.ObjectId(userId) },
      { $set: fields },
      { returnDocument: 'after', runValidators: true, upsert: true },
    );

    return toProfile(record);
  }
}

export function toProfile(record: HydratedDocument<ProfileRecord>): Profile {
  const { city, coordinates, inseeCode } = record.location;

  return {
    contractTypes: [...record.contractTypes],
    experienceYears: record.experienceYears,
    location: {
      city,
      coordinates: { latitude: coordinates.latitude, longitude: coordinates.longitude },
      inseeCode,
    },
    skills: record.skills.map(({ id, label }) => ({ id, label })),
    updatedAt: toTimestamp(record.updatedAt),
    userId: record._id.toHexString(),
    workModes: [...record.workModes],
  };
}
