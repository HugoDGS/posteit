import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { GrpcExceptionFilter } from '@posteit/utils';
import helmet from 'helmet';

import type { GatewayConfig } from './config.js';

import { validationException } from './validation.js';

/**
 * Réglages communs à main.ts et aux tests e2e : les tests vérifient ainsi la
 * même application que celle qui tourne.
 */
export function setupApp(app: INestApplication, config: GatewayConfig): void {
  // L'adresse du client (req.ip) sert de clé à la limitation du débit : voir
  // trustProxy dans config.ts.
  (app.getHttpAdapter().getInstance() as { set(setting: string, value: unknown): void }).set(
    'trust proxy',
    config.trustProxy,
  );
  // Sans TLS pour l'instant : upgrade-insecure-requests ferait demander les
  // scripts de Swagger en HTTPS dès qu'on passe par une autre adresse que
  // 127.0.0.1 (IP du réseau local, nom d'hôte), et la page resterait vide.
  // À remettre quand la gateway sera servie en HTTPS. helmet n'enlève une
  // directive par défaut qu'avec null.
  // eslint-disable-next-line unicorn/no-null
  app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
  app.enableCors({ credentials: true, origin: config.frontOrigin });
  // Un champ inconnu dans le corps d'une requête est refusé (400), pas ignoré :
  // c'est notre première barrière contre l'injection NoSQL.
  app.useGlobalPipes(
    new ValidationPipe({
      exceptionFactory: validationException,
      forbidNonWhitelisted: true,
      transform: true,
      whitelist: true,
    }),
  );

  // Une erreur gRPC d'un service devient le code HTTP qui lui correspond ; une
  // erreur 5xx est journalisée, et le client ne reçoit qu'un message générique.
  app.useGlobalFilters(new GrpcExceptionFilter(app.get(HttpAdapterHost).httpAdapter));

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Poste-it')
      .setDescription('API REST de Poste-it, servie par la gateway.')
      .setVersion('0.1')
      .addBearerAuth()
      .build(),
  );

  SwaggerModule.setup('docs', app, document);
}
