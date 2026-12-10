import { GatewayTimeoutException } from '@nestjs/common';
import { lastValueFrom, type Observable, throwError, timeout } from 'rxjs';

/** Délai d'un appel à un service : au-delà, 504 plutôt qu'une requête pendue. */
export const GRPC_TIMEOUT_MS = 5000;

/**
 * Attend la réponse d'un appel gRPC, bornée à GRPC_TIMEOUT_MS. En se
 * désabonnant, rxjs annule aussi l'appel côté gRPC. Les erreurs gRPC passent
 * telles quelles : GrpcExceptionFilter les traduit en HTTP.
 */
export function call<T>(response: Observable<T>): Promise<T> {
  return lastValueFrom(
    response.pipe(
      timeout({
        each: GRPC_TIMEOUT_MS,
        with: () => throwError(() => new GatewayTimeoutException('Le service ne répond pas.')),
      }),
    ),
  );
}
