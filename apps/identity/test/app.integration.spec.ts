import 'reflect-metadata';
import { type INestMicroservice, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { type MicroserviceOptions, Transport } from '@nestjs/microservices';
import { getConnectionToken } from '@nestjs/mongoose';
import { identityGrpcOptions } from '@posteit/contracts/identity';
import { type Connection, ConnectionStates } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';

// Ces tests ont besoin d'un vrai Mongo : `pnpm infra`, puis IDENTITY_DB_URL.
// Chaque fichier écrit dans une base jetable, supprimée à la fin.
// Ils ne sont sautés qu'en local : en CI, une variable absente les fait échouer.
const baseUrl = process.env['IDENTITY_DB_URL'];
const skipWithoutMongo = baseUrl === undefined && process.env['CI'] === undefined;

describe.skipIf(skipWithoutMongo)('démarrage du service (gRPC + Mongo)', () => {
  const databaseUrl = new URL(baseUrl ?? 'mongodb://127.0.0.1:27018/identity');
  let app: INestMicroservice;

  databaseUrl.pathname = `/identity-test-${randomBytes(4).toString('hex')}`;

  beforeAll(async () => {
    const root = AppModule.register({ databaseUrl: databaseUrl.href });
    const transport: MicroserviceOptions = {
      // Port 0 : le système en choisit un libre.
      options: { ...identityGrpcOptions(), url: '127.0.0.1:0' },
      transport: Transport.GRPC,
    };

    Logger.overrideLogger(false);
    // Nest type ses options comme une classe, mais attend un objet simple (usage de sa documentation).
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- voir ci-dessus
    app = await NestFactory.createMicroservice(root, transport);
    await app.listen();
  });

  afterAll(async () => {
    await app.get<Connection>(getConnectionToken()).dropDatabase();
    await app.close();
  });

  it('se connecte à la base nommée dans IDENTITY_DB_URL', () => {
    const connection = app.get<Connection>(getConnectionToken());

    expect(connection.readyState).toBe(ConnectionStates.connected);
    expect(connection.name).toBe(databaseUrl.pathname.slice(1));
  });
});
