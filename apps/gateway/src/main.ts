/* v8 ignore file -- point d'entrée : il démarre le vrai serveur et lit process.env.
   Sa logique est dans config.ts et setup.ts, testés ; lui est vérifié au démarrage réel. */
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module.js';
import { loadVerificationKey } from './auth/verification-key.js';
import { ConfigError, describeThrottling, loadConfig } from './config.js';
import { setupApp } from './setup.js';

async function bootstrap(): Promise<void> {
  const config = loadConfig(process.env);
  const app = await NestFactory.create(
    AppModule.register(config, await loadVerificationKey(config.jwtPublicKeyFile)),
  );

  setupApp(app, config);
  app.enableShutdownHooks();
  await app.listen(config.port, config.host);
  new Logger('Gateway').log(describeThrottling(config));
  new Logger('Gateway').log(`Écoute sur http://${config.host}:${config.port}, Swagger sur /docs.`);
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
  new Logger('Gateway').error(describe(error));
  process.exitCode = 1;
}
