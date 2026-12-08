import type { DynamicModule, INestMicroservice, Type } from '@nestjs/common';

import { NestFactory } from '@nestjs/core';
import { type GrpcOptions, type MicroserviceOptions, Transport } from '@nestjs/microservices';

/**
 * Options gRPC d'un service, sans l'adresse d'écoute : celles que rend
 * `<service>GrpcOptions()` de @posteit/contracts.
 */
export type GrpcAppOptions = Omit<GrpcOptions['options'], 'url'>;

/**
 * Crée un service gRPC, à l'écoute sur `url` après `app.listen()`. Commun à
 * main.ts et aux tests de chaque service, qui démarrent ainsi la même
 * application.
 *
 * ```ts
 * const app = await createGrpcApp(AppModule.register(config), profileGrpcOptions(), config.grpcUrl);
 * ```
 */
export function createGrpcApp(
  root: DynamicModule | Type,
  options: GrpcAppOptions,
  url: string,
): Promise<INestMicroservice> {
  const transport: MicroserviceOptions = {
    options: { ...options, url },
    transport: Transport.GRPC,
  };

  // Nest type ses options comme une classe, mais attend un objet simple (usage de sa documentation).
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- voir ci-dessus
  return NestFactory.createMicroservice(root, transport);
}
