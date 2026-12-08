import 'reflect-metadata';
import {
  credentials,
  status as grpcStatus,
  loadPackageDefinition,
  type ServiceError,
} from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import { Controller, type INestMicroservice, Logger, Module } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { createServer } from 'node:net';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createGrpcApp, GrpcStatus, rpcError } from '../src/index.js';

const PROTO_PATH = path.resolve(import.meta.dirname, 'fixtures/ping.proto');
const OPTIONS = { package: 'posteit.test.v1', protoPath: PROTO_PATH };

interface PingClient {
  close(): void;
  Ping(
    request: PingRequest,
    callback: (error: null | ServiceError, response?: { message: string }) => void,
  ): void;
}

interface PingRequest {
  name: string;
}

// Décorateurs appliqués à la main : Vitest compile ce package avec esbuild,
// qui ne connaît que les décorateurs standard, et non ceux de NestJS.
class PingController {
  ping({ name }: PingRequest): { message: string } {
    if (name === '') throw rpcError(GrpcStatus.INVALID_ARGUMENT, 'Le nom est obligatoire.');

    return { message: `pong ${name}` };
  }
}

Controller()(PingController);
const pingMethod = Object.getOwnPropertyDescriptor(PingController.prototype, 'ping');

if (pingMethod === undefined) throw new Error('PingController.ping introuvable');
GrpcMethod('PingService', 'Ping')(PingController.prototype, 'ping', pingMethod);

// Un module NestJS est une classe vide : son décorateur, appliqué ci-dessous, porte tout.
// eslint-disable-next-line @typescript-eslint/no-extraneous-class -- voir ci-dessus
class PingModule {}

Module({ controllers: [PingController] })(PingModule);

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

function ping(client: PingClient, name: string): Promise<string> {
  return new Promise((resolve, reject) => {
    client.Ping({ name }, (error, response) => {
      if (error === null) resolve(response?.message ?? '');
      else reject(error);
    });
  });
}

function pingClient(url: string): PingClient {
  const proto = loadPackageDefinition(loadSync(PROTO_PATH)) as unknown as {
    posteit: { test: { v1: { PingService: new (url: string, creds: unknown) => PingClient } } };
  };

  return new proto.posteit.test.v1.PingService(url, credentials.createInsecure());
}

describe('createGrpcApp', () => {
  let app: INestMicroservice;
  let client: PingClient;

  beforeAll(async () => {
    const url = `127.0.0.1:${await freePort()}`;

    Logger.overrideLogger(false);
    app = await createGrpcApp(PingModule, OPTIONS, url);
    await app.listen();
    client = pingClient(url);
  });

  afterAll(async () => {
    // Si beforeAll a échoué, ne pas masquer sa vraie erreur par une TypeError.
    if ((app as INestMicroservice | undefined) === undefined) return;
    // listen() a pu échouer avant la création du client.
    (client as PingClient | undefined)?.close();
    await app.close();
  });

  it('sert le service du .proto donné, sur l’adresse donnée', async () => {
    await expect(ping(client, 'Ada')).resolves.toBe('pong Ada');
  });

  it('renvoie au client le code et le message d’un rpcError', async () => {
    await expect(ping(client, '')).rejects.toMatchObject({
      code: grpcStatus.INVALID_ARGUMENT,
      details: 'Le nom est obligatoire.',
    });
  });
});
