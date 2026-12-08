/* v8 ignore file -- point d'entrée : il démarre la vraie application et lit process.env.
   Sa logique est dans config.ts et app.module.ts, testés ; lui est vérifié au démarrage réel. */
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { type MicroserviceOptions, Transport } from '@nestjs/microservices';
import { identityGrpcOptions } from '@posteit/contracts/identity';

import { AppModule } from './app.module.js';
import { ConfigError, loadConfig } from './config.js';

async function bootstrap(): Promise<void> {
  const config = loadConfig(process.env);
  const transport: MicroserviceOptions = {
    options: { ...identityGrpcOptions(), url: config.grpcUrl },
    transport: Transport.GRPC,
  };
  // Nest type ses options comme une classe, mais attend un objet simple (usage de sa documentation).
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- voir ci-dessus
  const app = await NestFactory.createMicroservice(AppModule.register(config), transport);

  app.enableShutdownHooks();
  await app.listen();
  new Logger('Identity').log(`gRPC à l'écoute sur ${config.grpcUrl}`);
}

function describe(error: unknown): string | undefined {
  // Une erreur de configuration se lit sans pile ; les autres la gardent.
  if (error instanceof ConfigError) return error.message;
  if (error instanceof Error) return error.stack;

  return String(error);
}

try {
  await bootstrap();
} catch (error: unknown) {
  new Logger('Identity').error(describe(error));
  process.exitCode = 1;
}
