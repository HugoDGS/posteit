/* v8 ignore file -- point d'entrée : il démarre la vraie application et lit process.env.
   Sa logique est dans config.ts et app.module.ts, testés ; lui est vérifié au démarrage réel. */
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { offerGrpcOptions } from '@posteit/contracts/offer';
import { createGrpcApp } from '@posteit/utils';

import { AppModule } from './app.module.js';
import { ConfigError, loadConfig } from './config.js';

async function bootstrap(): Promise<void> {
  const config = loadConfig(process.env);
  const app = await createGrpcApp(AppModule.register(config), offerGrpcOptions(), config.grpcUrl);

  app.enableShutdownHooks();
  await app.listen();
  new Logger('Offer').log(`gRPC à l'écoute sur ${config.grpcUrl}`);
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
  new Logger('Offer').error(describe(error));
  process.exitCode = 1;
}
