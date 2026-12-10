import { Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { Role } from '@posteit/contracts/identity';
import { GrpcStatus } from '@posteit/utils';
import { type Model, mongo, Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';

import { type CompanyRecord } from '../src/companies/company.schema.js';
import { type RegisterInput } from '../src/users/register-input.js';
import { type UserRecord } from '../src/users/user.schema.js';
import { UsersService } from '../src/users/users.service.js';

const input = {
  email: 'ada@example.org',
  name: 'Ada Lovelace',
  password: 'correct horse battery',
  role: Role.ROLE_CANDIDATE,
} as const;

/** Un modèle dont create() échoue toujours avec l'erreur donnée. */
function serviceFailingWith(error: Error): UsersService {
  const model = { create: () => Promise.reject(error) } as unknown as Model<UserRecord>;

  return new UsersService(model, {} as Model<CompanyRecord>);
}

describe('UsersService.register, erreurs de Mongo', () => {
  it('traduit la clé dupliquée (11000) en ALREADY_EXISTS', async () => {
    const duplicate = new mongo.MongoServerError({ code: 11_000, message: 'E11000 duplicate key' });
    const error: unknown = await serviceFailingWith(duplicate)
      .register(input)
      .catch((error_: unknown) => error_);

    expect(error).toBeInstanceOf(RpcException);
    expect((error as RpcException).getError()).toMatchObject({ code: GrpcStatus.ALREADY_EXISTS });
  });

  const failures: [string, Error][] = [
    [
      'une autre erreur du serveur Mongo',
      new mongo.MongoServerError({ code: 91, message: 'shutdown' }),
    ],
    ['une erreur réseau', new mongo.MongoNetworkError('connexion perdue')],
  ];

  it.each(failures)(
    'relance %s telle quelle, sans la faire passer pour un doublon',
    async (_, failure) => {
      await expect(serviceFailingWith(failure).register(input)).rejects.toBe(failure);
    },
  );
});

/** Le compte est créé ; l'écriture de l'entreprise fait ce que dit `company`. */
function service(company: () => Promise<unknown>) {
  const userId = new Types.ObjectId();
  const users = {
    create: vi.fn((document: Record<string, unknown>) =>
      Promise.resolve({ ...document, _id: userId, createdAt: new Date(), emailVerified: false }),
    ),
    deleteOne: vi.fn(() => Promise.resolve({ deletedCount: 1 })),
  };
  const companies = { create: vi.fn((_document: Record<string, unknown>) => company()) };

  return {
    companies,
    service: new UsersService(
      users as unknown as Model<UserRecord>,
      companies as unknown as Model<CompanyRecord>,
    ),
    userId,
    users,
  };
}

describe('UsersService.register, entreprise du recruteur', () => {
  const recruiter: RegisterInput = {
    ...input,
    companyName: 'Analytical Engines',
    role: Role.ROLE_RECRUITER,
  };

  it('crée l’entreprise avec l’id déjà écrit dans le compte, et rend le recruteur admin', async () => {
    const { companies, service: users, users: model } = service(() => Promise.resolve({}));
    const user = await users.register(recruiter);
    const [account] = model.create.mock.calls[0] ?? [];
    const [company] = companies.create.mock.calls[0] ?? [];

    expect(account).toMatchObject({ companyAdmin: true, role: Role.ROLE_RECRUITER });
    expect(company).toEqual({ _id: account?.['companyId'], name: 'Analytical Engines' });
    expect(user).toMatchObject({
      companyAdmin: true,
      companyId: (account?.['companyId'] as Types.ObjectId).toHexString(),
    });
  });

  it('retire le compte si l’entreprise ne peut pas être écrite, et relance l’erreur', async () => {
    const failure = new mongo.MongoNetworkError('connexion perdue');
    const { service: users, userId, users: model } = service(() => Promise.reject(failure));

    await expect(users.register(recruiter)).rejects.toBe(failure);
    expect(model.deleteOne).toHaveBeenCalledWith({ _id: userId });
  });

  it('garde l’erreur d’origine et journalise le compte si sa suppression échoue aussi', async () => {
    const failure = new mongo.MongoNetworkError('connexion perdue');
    const { service: users, userId, users: model } = service(() => Promise.reject(failure));
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {
      // silencieux : le test lit l'appel, pas la sortie
    });

    model.deleteOne.mockRejectedValueOnce(new Error('Mongo injoignable'));

    await expect(users.register(recruiter)).rejects.toBe(failure);
    expect(log).toHaveBeenCalledWith(expect.stringContaining(userId.toHexString()));
    log.mockRestore();
  });

  it('ne crée pas d’entreprise pour un candidat', async () => {
    const { companies, service: users, users: model } = service(() => Promise.resolve({}));
    const user = await users.register(input);

    expect(companies.create).not.toHaveBeenCalled();
    expect(model.create.mock.calls[0]?.[0]).toMatchObject({ companyAdmin: false });
    expect(user).toMatchObject({ companyAdmin: false, companyId: '' });
  });
});
