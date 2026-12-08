import { type ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { RpcException } from '@nestjs/microservices';
import { STATUS_CODES } from 'node:http';

/**
 * Codes de statut gRPC. Les valeurs sont fixées par la spécification et ne
 * changent pas : les recopier évite d'imposer @grpc/grpc-js à chaque app. Un
 * test vérifie qu'elles restent égales à celles de @grpc/grpc-js.
 */
export const GrpcStatus = {
  ABORTED: 10,
  ALREADY_EXISTS: 6,
  CANCELLED: 1,
  DATA_LOSS: 15,
  DEADLINE_EXCEEDED: 4,
  FAILED_PRECONDITION: 9,
  INTERNAL: 13,
  INVALID_ARGUMENT: 3,
  NOT_FOUND: 5,
  OK: 0,
  OUT_OF_RANGE: 11,
  PERMISSION_DENIED: 7,
  RESOURCE_EXHAUSTED: 8,
  UNAUTHENTICATED: 16,
  UNAVAILABLE: 14,
  UNIMPLEMENTED: 12,
  UNKNOWN: 2,
} as const;

export type GrpcStatus = (typeof GrpcStatus)[keyof typeof GrpcStatus];

/** Le client a fermé la connexion avant la réponse (code non standard, repris de nginx). */
const CLIENT_CLOSED_REQUEST = 499;

/**
 * Correspondance gRPC → HTTP, celle de Google (google.rpc.Code). OK n'y est
 * pas : une erreur qui porte ce code est un bug du service, et donne 500
 * comme un code inconnu.
 */
const HTTP_STATUS_BY_GRPC_STATUS: ReadonlyMap<number, number> = new Map([
  [GrpcStatus.ABORTED, HttpStatus.CONFLICT],
  [GrpcStatus.ALREADY_EXISTS, HttpStatus.CONFLICT],
  [GrpcStatus.CANCELLED, CLIENT_CLOSED_REQUEST],
  [GrpcStatus.DATA_LOSS, HttpStatus.INTERNAL_SERVER_ERROR],
  [GrpcStatus.DEADLINE_EXCEEDED, HttpStatus.GATEWAY_TIMEOUT],
  [GrpcStatus.FAILED_PRECONDITION, HttpStatus.BAD_REQUEST],
  [GrpcStatus.INTERNAL, HttpStatus.INTERNAL_SERVER_ERROR],
  [GrpcStatus.INVALID_ARGUMENT, HttpStatus.BAD_REQUEST],
  [GrpcStatus.NOT_FOUND, HttpStatus.NOT_FOUND],
  [GrpcStatus.OUT_OF_RANGE, HttpStatus.BAD_REQUEST],
  [GrpcStatus.PERMISSION_DENIED, HttpStatus.FORBIDDEN],
  [GrpcStatus.RESOURCE_EXHAUSTED, HttpStatus.TOO_MANY_REQUESTS],
  [GrpcStatus.UNAUTHENTICATED, HttpStatus.UNAUTHORIZED],
  [GrpcStatus.UNAVAILABLE, HttpStatus.SERVICE_UNAVAILABLE],
  [GrpcStatus.UNIMPLEMENTED, HttpStatus.NOT_IMPLEMENTED],
  [GrpcStatus.UNKNOWN, HttpStatus.INTERNAL_SERVER_ERROR],
]);

/** À partir de ce statut, l'erreur vient du serveur et non de la requête. */
const FIRST_SERVER_ERROR: number = HttpStatus.INTERNAL_SERVER_ERROR;

/** Message renvoyé à la place des détails d'une erreur serveur. */
export const INTERNAL_ERROR_MESSAGE = 'Erreur interne, réessayez plus tard.';

/**
 * Erreur reçue d'un appel gRPC : celle de @grpc/grpc-js (ServiceError), que
 * le client gRPC de NestJS transmet telle quelle.
 */
export interface GrpcError extends Error {
  code: number;
  details: string;
}

/**
 * Filtre global de la gateway : une erreur gRPC devient la réponse HTTP qui
 * lui correspond, les autres exceptions suivent le traitement par défaut de
 * NestJS. Sans @Catch(), un filtre reçoit toutes les exceptions.
 *
 * ```ts
 * const { httpAdapter } = app.get(HttpAdapterHost);
 * app.useGlobalFilters(new GrpcExceptionFilter(httpAdapter));
 * ```
 */
export class GrpcExceptionFilter extends BaseExceptionFilter {
  private readonly logger = new Logger('GrpcExceptionFilter');

  override catch(exception: unknown, host: ArgumentsHost): void {
    if (!isGrpcError(exception)) {
      super.catch(exception, host);

      return;
    }

    const httpException = toHttpException(exception);

    // Les détails cachés au client restent lisibles dans les journaux.
    if (httpException.getStatus() >= FIRST_SERVER_ERROR) {
      this.logger.error(exception);
    }
    super.catch(httpException, host);
  }
}

export function httpStatusFromGrpc(code: number): number {
  return HTTP_STATUS_BY_GRPC_STATUS.get(code) ?? HttpStatus.INTERNAL_SERVER_ERROR;
}

/** Une erreur système de Node a un `code` texte : elle n'est pas prise pour une erreur gRPC. */
export function isGrpcError(error: unknown): error is GrpcError {
  return (
    error instanceof Error &&
    typeof (error as Partial<GrpcError>).code === 'number' &&
    typeof (error as Partial<GrpcError>).details === 'string'
  );
}

/**
 * Erreur à lever dans un service gRPC : NestJS la renvoie au client avec ce
 * code et ce message en `details`. Le message des erreurs 4xx est montré à
 * l'utilisateur final par la gateway : il doit donc être écrit pour lui.
 *
 * ```ts
 * throw rpcError(GrpcStatus.NOT_FOUND, 'Profil introuvable.');
 * ```
 */
export function rpcError(code: GrpcStatus, message: string): RpcException {
  return new RpcException({ code, message });
}

/**
 * Traduit une erreur gRPC en exception HTTP. Les détails d'une erreur 4xx sont
 * écrits par le service pour le client (« offre introuvable ») et lui sont
 * renvoyés, ou son libellé HTTP s'ils sont vides ; ceux d'une erreur 5xx
 * peuvent révéler l'intérieur du service (requête Mongo, pile) et sont
 * remplacés par un message générique.
 */
export function toHttpException(error: GrpcError): HttpException {
  const status = httpStatusFromGrpc(error.code);
  const reason = STATUS_CODES[status] ?? 'Error';
  let message = error.details;

  if (status >= FIRST_SERVER_ERROR) message = INTERNAL_ERROR_MESSAGE;
  // Sans détails, une erreur 4xx reste une erreur du client : son libellé,
  // comme NestJS le fait pour new NotFoundException().
  else if (message === '') message = reason;

  return new HttpException({ error: reason, message, statusCode: status }, status);
}
