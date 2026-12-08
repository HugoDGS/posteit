import { type DynamicModule, type INestMicroservice } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { type MicroserviceOptions, Transport } from '@nestjs/microservices';
import { identityGrpcOptions } from '@posteit/contracts/identity';

/** Crée le service gRPC, à l'écoute sur `url` après app.listen() : main.ts et les tests. */
export function createGrpcApp(root: DynamicModule, url: string): Promise<INestMicroservice> {
  const transport: MicroserviceOptions = {
    options: { ...identityGrpcOptions(), url },
    transport: Transport.GRPC,
  };

  // Nest type ses options comme une classe, mais attend un objet simple (usage de sa documentation).
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- voir ci-dessus
  return NestFactory.createMicroservice(root, transport);
}
