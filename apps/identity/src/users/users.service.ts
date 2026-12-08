import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { toTimestamp } from '@posteit/contracts';
import { type User } from '@posteit/contracts/identity';
import { GrpcStatus, rpcError } from '@posteit/utils';
import { type HydratedDocument, Model, mongo } from 'mongoose';

import { hashPassword } from './password.js';
import { type RegisterInput } from './register-input.js';
import { UserRecord } from './user.schema.js';

const DUPLICATE_KEY = 11_000;

@Injectable()
export class UsersService implements OnModuleInit {
  constructor(@InjectModel(UserRecord.name) private readonly users: Model<UserRecord>) {}

  /**
   * Mongoose crée les index en tâche de fond et n'attend pas la fin pour écrire.
   * Le démarrage, lui, l'attend : sans l'index unique, un doublon passerait.
   */
  async onModuleInit(): Promise<void> {
    await this.users.init();
  }

  async register(input: RegisterInput): Promise<User> {
    const passwordHash = await hashPassword(input.password);

    try {
      const created = await this.users.create({
        email: input.email,
        name: input.name,
        passwordHash,
        role: input.role,
      });

      return toUser(created);
    } catch (error: unknown) {
      if (error instanceof mongo.MongoServerError && error.code === DUPLICATE_KEY) {
        throw rpcError(GrpcStatus.ALREADY_EXISTS, 'Cet email est déjà utilisé.');
      }
      throw error;
    }
  }
}

export function toUser(record: HydratedDocument<UserRecord>): User {
  return {
    createdAt: toTimestamp(record.createdAt),
    email: record.email,
    emailVerified: record.emailVerified,
    id: record._id.toHexString(),
    name: record.name,
    role: record.role,
  };
}
