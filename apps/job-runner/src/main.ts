/* v8 ignore file -- point d'entrée : il démarre la vraie application et lit process.env.
   Sa logique est dans config.ts et jobs.module.ts, testés ; lui est vérifié au démarrage réel. */
import 'reflect-metadata';
import { Logger, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { ConfigError, loadConfig } from './config.js';
import { JobsModule } from './jobs.module.js';
import { PROCESSORS } from './processors.js';

async function bootstrap(): Promise<void> {
  const config = loadConfig(process.env);

  @Module({ imports: [JobsModule.register(config, PROCESSORS)] })
  class AppModule {}

  // Pas de serveur HTTP : le job-runner ne fait que consommer des queues.
  const app = await NestFactory.createApplicationContext(AppModule);

  // SIGTERM (docker stop) et SIGINT ferment les workers : BullMQ attend la fin
  // des jobs en cours avant de rendre la main.
  app.enableShutdownHooks();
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
  new Logger('JobRunner').error(describe(error));
  process.exitCode = 1;
}
