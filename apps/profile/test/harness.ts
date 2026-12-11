import 'reflect-metadata';
import { credentials, loadPackageDefinition, type ServiceError } from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import { Logger } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { profileGrpcOptions } from '@posteit/contracts/profile';
import { createGrpcApp } from '@posteit/utils';
import { type Connection } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';

import { AppModule } from '../src/app.module.js';

// Les tests de bout en bout ont besoin d'un vrai Mongo : `pnpm infra`, puis
// PROFILE_DB_URL. Ils ne sont sautés qu'en local : en CI, une variable absente
// les fait échouer, au lieu de laisser passer une CI verte sans eux.
export const skipWithoutMongo =
  process.env['PROFILE_DB_URL'] === undefined && process.env['CI'] === undefined;

export interface ProfileHarness {
  /** Appelle une RPC comme la gateway : client grpc-js et options du package. */
  call<Response>(method: ProfileRpc, request: object): Promise<Response>;
  close(): Promise<void>;
  /** La connexion de profile à sa base jetable, pour regarder ce qui est stocké. */
  database: Connection;
}

export type ProfileRpc =
  'DownloadCv' | 'GetCv' | 'GetProfile' | 'SearchCommunes' | 'UploadCv' | 'UpsertProfile';

type Callback = (error: null | ServiceError, response?: unknown) => void;
type RawClient = Partial<Record<string, (request: unknown, callback: Callback) => void>> & {
  close(): void;
};

/** Démarre profile sur une base `profile-test-<aléa>`, supprimée par close(). */
export async function startProfile(): Promise<ProfileHarness> {
  const databaseUrl = new URL(process.env['PROFILE_DB_URL'] ?? 'mongodb://127.0.0.1:27021/profile');

  databaseUrl.pathname = `/profile-test-${randomBytes(4).toString('hex')}`;

  const grpcUrl = `127.0.0.1:${await freePort()}`;
  const options = profileGrpcOptions();

  Logger.overrideLogger(false);
  const app = await createGrpcApp(
    AppModule.register({ databaseUrl: databaseUrl.href }),
    options,
    grpcUrl,
  );

  await app.listen();

  const proto = loadPackageDefinition(loadSync(options.protoPath, options.loader)) as unknown as {
    posteit: {
      profile: {
        v1: { ProfileService: new (url: string, creds: unknown, options: object) => RawClient };
      };
    };
  };
  // Les mêmes limites de taille que le client NestJS de la gateway : un CV de 5 Mo passe.
  const client = new proto.posteit.profile.v1.ProfileService(
    grpcUrl,
    credentials.createInsecure(),
    {
      'grpc.max_receive_message_length': options.maxReceiveMessageLength,
      'grpc.max_send_message_length': options.maxSendMessageLength,
    },
  );
  const database = app.get<Connection>(getConnectionToken());

  return {
    call: (method, request) =>
      new Promise((resolve, reject) => {
        client[method]?.call(client, request, (error, response) => {
          if (error === null) resolve(response as never);
          else reject(error);
        });
      }),
    close: async () => {
      client.close();
      await database.dropDatabase();
      await app.close();
    },
    database,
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
