import 'reflect-metadata';
import { credentials, loadPackageDefinition, type ServiceError } from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import { Logger } from '@nestjs/common';
import { identityGrpcOptions } from '@posteit/contracts/identity';
import { createGrpcApp } from '@posteit/utils';
import mongoose, { type Connection } from 'mongoose';
import { type KeyObject, randomBytes } from 'node:crypto';
import { createServer } from 'node:net';

import { AppModule } from '../src/app.module.js';
import { type SigningKey } from '../src/auth/signing-key.js';
import { testKeys } from './keys.js';

// Les tests d'intégration ont besoin d'un vrai Mongo : `pnpm infra`, puis
// IDENTITY_DB_URL. Ils ne sont sautés qu'en local : en CI, une variable
// absente les fait échouer, au lieu de laisser passer une CI verte sans eux.
export const skipWithoutMongo =
  process.env['IDENTITY_DB_URL'] === undefined && process.env['CI'] === undefined;

export interface Identity {
  /** Appelle une RPC comme la gateway : client grpc-js et options du package. */
  call<Response>(
    method: 'GetUser' | 'GetUsers' | 'Login' | 'Register',
    request: object,
  ): Promise<Response>;
  close(): Promise<void>;
  /** Connexion directe à la base jetable, pour regarder ce qui est stocké. */
  database(): Promise<Connection>;
  publicKey: KeyObject;
  signingKey: SigningKey;
}

type Callback = (error: null | ServiceError, response?: unknown) => void;
type RawClient = Record<string, (request: unknown, callback: Callback) => void> & {
  close(): void;
};

/** Démarre identity sur une base `identity-test-<aléa>`, supprimée par close(). */
export async function startIdentity(): Promise<Identity> {
  const databaseUrl = new URL(
    process.env['IDENTITY_DB_URL'] ?? 'mongodb://127.0.0.1:27018/identity',
  );

  databaseUrl.pathname = `/identity-test-${randomBytes(4).toString('hex')}`;

  const keys = await testKeys();
  const grpcUrl = `127.0.0.1:${await freePort()}`;
  const root = AppModule.register({ databaseUrl: databaseUrl.href, signingKey: keys.signingKey });

  Logger.overrideLogger(false);
  const app = await createGrpcApp(root, identityGrpcOptions(), grpcUrl);

  await app.listen();

  const { loader, protoPath } = identityGrpcOptions();
  const proto = loadPackageDefinition(loadSync(protoPath, loader)) as unknown as {
    posteit: {
      identity: { v1: { IdentityService: new (url: string, creds: unknown) => RawClient } };
    };
  };
  const client = new proto.posteit.identity.v1.IdentityService(
    grpcUrl,
    credentials.createInsecure(),
  );
  const connections: Connection[] = [];

  return {
    call: (method, request) =>
      new Promise((resolve, reject) => {
        const rpc = client[method];

        // Sans ce rejet, une RPC absente du .proto laisserait le test attendre
        // le délai de Vitest, sans dire pourquoi.
        if (rpc === undefined) {
          reject(new Error(`RPC inconnue : ${method}`));

          return;
        }
        rpc.call(client, request, (error, response) => {
          if (error === null) resolve(response as never);
          else reject(error);
        });
      }),
    close: async () => {
      client.close();
      const connection = await mongoose.createConnection(databaseUrl.href).asPromise();

      await connection.dropDatabase();
      await Promise.all([connection, ...connections].map((c) => c.close()));
      await app.close();
    },
    database: async () => {
      const connection = await mongoose.createConnection(databaseUrl.href).asPromise();

      connections.push(connection);

      return connection;
    },
    ...keys,
  };
}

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
