import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { toTimestamp } from '@posteit/contracts';
import { type User, type UserSummary } from '@posteit/contracts/identity';
import { GrpcStatus, rpcError } from '@posteit/utils';
import { type HydratedDocument, Model, mongo, Types } from 'mongoose';
import { randomUUID } from 'node:crypto';

import { CompanyRecord } from '../companies/company.schema.js';
import { hashPassword, verifyPassword } from './password.js';
import { normalizeEmail, type RegisterInput } from './register-input.js';
import { parseUserId, parseUserIds } from './user-ids.js';
import { UserRecord } from './user.schema.js';

const DUPLICATE_KEY = 11_000;

/** Même message pour un email inconnu et un mauvais mot de passe. */
export const INVALID_CREDENTIALS = 'Email ou mot de passe incorrect.';

@Injectable()
export class UsersService implements OnModuleInit {
  /** Hash d'un mot de passe aléatoire, vérifié quand l'email est inconnu. */
  private decoyHash = '';
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(UserRecord.name) private readonly users: Model<UserRecord>,
    @InjectModel(CompanyRecord.name) private readonly companies: Model<CompanyRecord>,
  ) {}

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

  /** GetUser : profil complet, pour /me. */
  async findById(id: string): Promise<User> {
    const record = await this.users.findById(parseUserId(id));

    if (record === null) throw rpcError(GrpcStatus.NOT_FOUND, 'Utilisateur introuvable.');

    return toUser(record);
  }

  /**
   * GetUsers : résumés pour les autres services. La projection ne lit que le
   * nom et le rôle : l'email et le hash ne sortent jamais de la base.
   * Ids inconnus ignorés, ordre non garanti (identity.proto).
   */
  async findSummaries(ids: readonly string[]): Promise<UserSummary[]> {
    const objectIds = parseUserIds(ids);

    if (objectIds.length === 0) return [];
    const records = await this.users
      .find({ _id: { $in: objectIds } }, { name: 1, role: 1 })
      .lean<{ _id: Types.ObjectId; name: string; role: UserRecord['role'] }[]>();

    return records.map(({ _id, name, role }) => ({ id: _id.toHexString(), name, role }));
  }

  /**
   * Mongoose crée les index en tâche de fond et n'attend pas la fin pour écrire.
   * Le démarrage, lui, l'attend : sans l'index unique, un doublon passerait.
   */
  async onModuleInit(): Promise<void> {
    await this.users.init();
    await this.companies.init();
    this.decoyHash = await hashPassword(randomUUID());
  }

  /**
   * Un recruteur crée son entreprise et en devient l'admin. Sans transaction
   * (le Mongo du compose n'est pas un replica set), l'ordre compte : le compte
   * d'abord, avec l'id de l'entreprise choisi à l'avance, pour que l'index
   * unique de l'email écarte un doublon avant toute écriture d'entreprise ;
   * puis l'entreprise. Si elle échoue, le compte est retiré : aucun recruteur
   * ne reste sans entreprise.
   */
  async register(input: RegisterInput): Promise<User> {
    const passwordHash = await hashPassword(input.password);
    const companyId = input.companyName === undefined ? undefined : new Types.ObjectId();
    let created: HydratedDocument<UserRecord>;

    try {
      created = await this.users.create({
        companyAdmin: companyId !== undefined,
        companyId,
        email: input.email,
        name: input.name,
        passwordHash,
        role: input.role,
      });
    } catch (error: unknown) {
      if (error instanceof mongo.MongoServerError && error.code === DUPLICATE_KEY) {
        throw rpcError(GrpcStatus.ALREADY_EXISTS, 'Cet email est déjà utilisé.');
      }
      throw error;
    }

    if (companyId !== undefined) {
      try {
        await this.companies.create({ _id: companyId, name: input.companyName });
      } catch (error: unknown) {
        await this.removeAccountWithoutCompany(created._id);
        throw error;
      }
    }

    return toUser(created);
  }

  /**
   * Si la suppression échoue à son tour (Mongo tombé entre les deux écritures),
   * l'erreur d'origine reste celle que voit l'appelant, et le compte resté sans
   * entreprise est journalisé avec son id, pour être retiré à la main.
   */
  private async removeAccountWithoutCompany(id: Types.ObjectId): Promise<void> {
    try {
      await this.users.deleteOne({ _id: id });
    } catch (error: unknown) {
      this.logger.error(
        `Recruteur ${id.toHexString()} resté sans entreprise : suppression impossible (${String(error)}).`,
      );
    }
  }
}

export function toUser(record: HydratedDocument<UserRecord>): User {
  return {
    companyAdmin: record.companyAdmin,
    companyId: record.companyId?.toHexString() ?? '',
    createdAt: toTimestamp(record.createdAt),
    email: record.email,
    emailVerified: record.emailVerified,
    id: record._id.toHexString(),
    name: record.name,
    role: record.role,
  };
}
