import { RpcException } from '@nestjs/microservices';
import { Role } from '@posteit/contracts/identity';
import { GrpcStatus } from '@posteit/utils';
import { type Model, mongo } from 'mongoose';
import { describe, expect, it } from 'vitest';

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

  return new UsersService(model);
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
