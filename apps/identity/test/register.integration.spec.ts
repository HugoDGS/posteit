import 'reflect-metadata';
import { credentials, loadPackageDefinition, type ServiceError, status } from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import { type INestMicroservice, Logger } from '@nestjs/common';
import { toDate } from '@posteit/contracts';
import {
  identityGrpcOptions,
  type RegisterRequest,
  type RegisterResponse,
  Role,
} from '@posteit/contracts/identity';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { createGrpcApp } from '../src/grpc-app.js';
import { testKeys } from './keys.js';

// Ces tests ont besoin d'un vrai Mongo : `pnpm infra`, puis IDENTITY_DB_URL.
// Chaque exécution écrit dans une base jetable, supprimée à la fin.
// Ils ne sont sautés qu'en local : en CI, une variable absente les fait échouer.
const baseUrl = process.env['IDENTITY_DB_URL'];
const skipWithoutMongo = baseUrl === undefined && process.env['CI'] === undefined;

interface GrpcClient {
  close(): void;
  Register(
    request: RegisterRequest,
    callback: (error: null | ServiceError, response?: unknown) => void,
  ): void;
}

type Register = (request: RegisterRequest) => Promise<RegisterResponse>;

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const address = server.address();

      server.close(() => {
        if (typeof address === 'object' && address !== null) resolve(address.port);
        else reject(new Error('port introuvable'));
      });
    });
  });
}

/** Client gRPC brut, comme celui de la gateway : proto-loader et les options du package. */
function registerClient(url: string): { close: () => void; register: Register } {
  const { loader, protoPath } = identityGrpcOptions();
  const proto = loadPackageDefinition(loadSync(protoPath, loader)) as unknown as {
    posteit: {
      identity: { v1: { IdentityService: new (url: string, creds: unknown) => GrpcClient } };
    };
  };
  const client = new proto.posteit.identity.v1.IdentityService(url, credentials.createInsecure());

  return {
    close: () => {
      client.close();
    },
    register: (request) =>
      new Promise((resolve, reject) => {
        client.Register(request, (error, response) => {
          if (error === null) resolve(response as RegisterResponse);
          else reject(error);
        });
      }),
  };
}

const ada: RegisterRequest = {
  email: ' Ada@Example.org ',
  name: 'Ada Lovelace',
  password: 'correct horse battery',
  role: Role.ROLE_CANDIDATE,
};

describe.skipIf(skipWithoutMongo)('Register, de bout en bout (gRPC + Mongo)', () => {
  const databaseUrl = new URL(baseUrl ?? 'mongodb://127.0.0.1:27018/identity');
  let app: INestMicroservice;
  let client: ReturnType<typeof registerClient>;

  databaseUrl.pathname = `/identity-test-${randomBytes(4).toString('hex')}`;

  beforeAll(async () => {
    const grpcUrl = `127.0.0.1:${await freePort()}`;
    const { signingKey } = await testKeys();
    const root = AppModule.register({ databaseUrl: databaseUrl.href, signingKey });

    Logger.overrideLogger(false);
    app = await createGrpcApp(root, grpcUrl);
    await app.listen();
    client = registerClient(grpcUrl);
  });

  afterAll(async () => {
    // Si beforeAll a échoué, ne pas masquer sa vraie erreur par une TypeError.
    if ((app as INestMicroservice | undefined) === undefined) return;
    client.close();
    const connection = await mongoose.createConnection(databaseUrl.href).asPromise();

    await connection.dropDatabase();
    await connection.close();
    await app.close();
  });

  it('crée l’index unique de l’email au démarrage', async () => {
    const connection = await mongoose.createConnection(databaseUrl.href).asPromise();
    const indexes = await connection.collection('users').indexes();

    await connection.close();
    expect(indexes).toContainEqual(expect.objectContaining({ key: { email: 1 }, unique: true }));
  });

  it('crée le compte avec l’email normalisé et le rôle choisi', async () => {
    const before = Date.now();
    const { user } = await client.register(ada);

    expect(user).toMatchObject({
      email: 'ada@example.org',
      emailVerified: false,
      name: 'Ada Lovelace',
      role: Role.ROLE_CANDIDATE,
    });
    expect(user?.id).toMatch(/^[\da-f]{24}$/);
    expect(toDate(user?.createdAt)?.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });

  it('stocke un hash scrypt, jamais le mot de passe', async () => {
    const connection = await mongoose.createConnection(databaseUrl.href).asPromise();
    const stored = await connection.collection('users').findOne({ email: 'ada@example.org' });

    await connection.close();
    expect(stored?.['passwordHash']).toMatch(/^scrypt\$/);
    expect(JSON.stringify(stored)).not.toContain(ada.password);
  });

  it('refuse un email déjà pris, même écrit autrement : ALREADY_EXISTS', async () => {
    await expect(client.register({ ...ada, email: 'ADA@example.ORG' })).rejects.toMatchObject({
      code: status.ALREADY_EXISTS,
      details: 'Cet email est déjà utilisé.',
    });
  });

  it('ne crée qu’un compte quand deux inscriptions arrivent en même temps', async () => {
    const results = await Promise.allSettled([
      client.register({ ...ada, email: 'grace@example.org' }),
      client.register({ ...ada, email: 'grace@example.org' }),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((result) => result.status === 'rejected')).toMatchObject({
      reason: { code: status.ALREADY_EXISTS },
    });
  });

  it('refuse le rôle admin : INVALID_ARGUMENT', async () => {
    await expect(
      client.register({ ...ada, email: 'admin@example.org', role: Role.ROLE_ADMIN }),
    ).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });

  it('refuse un mot de passe trop court : INVALID_ARGUMENT', async () => {
    await expect(
      client.register({ ...ada, email: 'bob@example.org', password: 'court' }),
    ).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });
});
