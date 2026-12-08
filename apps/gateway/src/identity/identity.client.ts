import { type DynamicModule, GatewayTimeoutException, Module } from '@nestjs/common';
import { type ClientGrpc, ClientsModule, Transport } from '@nestjs/microservices';
import {
  IDENTITY_SERVICE_NAME,
  identityGrpcOptions,
  type IdentityServiceClient,
} from '@posteit/contracts/identity';
import { lastValueFrom, type Observable, throwError, timeout } from 'rxjs';

/** Jeton d'injection du client gRPC d'identity, typé par le contrat. */
export const IDENTITY = Symbol('IdentityServiceClient');

const CHANNEL = 'IDENTITY_CHANNEL';

/** Délai d'un appel à identity : au-delà, 504 plutôt qu'une requête pendue. */
export const IDENTITY_TIMEOUT_MS = 5000;

/** Client gRPC d'identity, à l'adresse IDENTITY_GRPC_URL. */
@Module({})
export class IdentityClientModule {
  static register(url: string): DynamicModule {
    return {
      exports: [IDENTITY],
      imports: [
        ClientsModule.register([
          { name: CHANNEL, options: { ...identityGrpcOptions(), url }, transport: Transport.GRPC },
        ]),
      ],
      module: IdentityClientModule,
      providers: [
        {
          inject: [CHANNEL],
          provide: IDENTITY,
          useFactory: (channel: ClientGrpc) =>
            channel.getService<IdentityServiceClient>(IDENTITY_SERVICE_NAME),
        },
      ],
    };
  }
}

/**
 * Attend la réponse d'un appel gRPC, bornée à IDENTITY_TIMEOUT_MS. En se
 * désabonnant, rxjs annule aussi l'appel côté gRPC. Les erreurs gRPC passent
 * telles quelles : GrpcExceptionFilter les traduit en HTTP.
 */
export function call<T>(response: Observable<T>): Promise<T> {
  return lastValueFrom(
    response.pipe(
      timeout({
        each: IDENTITY_TIMEOUT_MS,
        with: () => throwError(() => new GatewayTimeoutException('Le service ne répond pas.')),
      }),
    ),
  );
}
