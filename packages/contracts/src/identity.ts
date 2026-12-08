import { protobufFileName, protobufPackage } from './generated/posteit/identity/v1/identity.js';
import { grpcServiceOptions, type GrpcServiceOptions } from './grpc.js';

/** Contrat du service identity : posteit.identity.v1. */
export * from './generated/posteit/identity/v1/identity.js';

/** Options gRPC d'IdentityService pour NestJS, à compléter par `url`. */
export function identityGrpcOptions(): GrpcServiceOptions {
  return grpcServiceOptions(protobufPackage, protobufFileName);
}

/**
 * Émetteur et audience des jetons d'accès : identity les écrit, la gateway
 * les exige. Une seule copie : si l'une change sans l'autre, tous les jetons
 * seraient refusés, sans qu'aucun test ne le voie.
 */
export const TOKEN_ISSUER = 'posteit-identity';
export const TOKEN_AUDIENCE = 'posteit-gateway';
