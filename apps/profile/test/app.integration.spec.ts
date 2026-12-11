import 'reflect-metadata';
import { type INestMicroservice, Logger } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { profileGrpcOptions } from '@posteit/contracts/profile';
import { createGrpcApp } from '@posteit/utils';
import { type Connection, ConnectionStates } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';

// Ces tests ont besoin d'un vrai Mongo : `pnpm infra`, puis PROFILE_DB_URL.
// Chaque fichier écrit dans une base jetable, supprimée à la fin.
// Ils ne sont sautés qu'en local : en CI, une variable absente les fait échouer.
const baseUrl = process.env['PROFILE_DB_URL'];
const skipWithoutMongo = baseUrl === undefined && process.env['CI'] === undefined;

describe.skipIf(skipWithoutMongo)('démarrage du service (gRPC + Mongo)', () => {
  const databaseUrl = new URL(baseUrl ?? 'mongodb://127.0.0.1:27021/profile');
  let app: INestMicroservice;

  databaseUrl.pathname = `/profile-test-${randomBytes(4).toString('hex')}`;

  beforeAll(async () => {
    Logger.overrideLogger(false);
    // Port 0 : le système en choisit un libre.
    app = await createGrpcApp(
      AppModule.register({
        databaseUrl: databaseUrl.href,
        redisUrl: process.env['REDIS_URL'] ?? 'redis://127.0.0.1:6379',
      }),
      profileGrpcOptions(),
      '127.0.0.1:0',
    );
    await app.listen();
  });

  afterAll(async () => {
    // Si beforeAll a échoué, ne pas masquer sa vraie erreur par une TypeError.
    if ((app as INestMicroservice | undefined) === undefined) return;
    await app.get<Connection>(getConnectionToken()).dropDatabase();
    await app.close();
  });

  it('se connecte à la base nommée dans PROFILE_DB_URL', () => {
    const connection = app.get<Connection>(getConnectionToken());

    expect(connection.readyState).toBe(ConnectionStates.connected);
    expect(connection.name).toBe(databaseUrl.pathname.slice(1));
  });
});
