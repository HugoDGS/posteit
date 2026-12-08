import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { toTimestamp } from '@posteit/contracts';
import { type User } from '@posteit/contracts/identity';
import { GrpcStatus, rpcError } from '@posteit/utils';
import { type HydratedDocument, Model, mongo } from 'mongoose';
import { randomUUID } from 'node:crypto';

import { hashPassword, verifyPassword } from './password.js';
import { normalizeEmail, type RegisterInput } from './register-input.js';
import { UserRecord } from './user.schema.js';

const DUPLICATE_KEY = 11_000;

/** Même message pour un email inconnu et un mauvais mot de passe. */
export const INVALID_CREDENTIALS = 'Email ou mot de passe incorrect.';

@Injectable()
export class UsersService implements OnModuleInit {
  /** Hash d'un mot de passe aléatoire, vérifié quand l'email est inconnu. */
  private decoyHash = '';

  constructor(@InjectModel(UserRecord.name) private readonly users: Model<UserRecord>) {}

  /**
   * Email inconnu : on vérifie quand même un hash, avec les mêmes paramètres
   * scrypt. Sans ça, la réponse arriverait 100 fois plus vite, et le temps de
   * réponse dirait quels emails ont un compte.
   */
  async authenticate(email: string, password: string): Promise<User> {
    const record = await this.users.findOne({ email: normalizeEmail(email) });
    const valid = await verifyPassword(password, record?.passwordHash ?? this.decoyHash);

    if (record === null || !valid) throw rpcError(GrpcStatus.UNAUTHENTICATED, INVALID_CREDENTIALS);

    return toUser(record);
  }

  /**
   * Mongoose crée les index en tâche de fond et n'attend pas la fin pour écrire.
   * Le démarrage, lui, l'attend : sans l'index unique, un doublon passerait.
   */
  async onModuleInit(): Promise<void> {
    await this.users.init();
    this.decoyHash = await hashPassword(randomUUID());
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
