import { protobufFileName, protobufPackage } from './generated/posteit/identity/v1/identity.js';
import { grpcServiceOptions, type GrpcServiceOptions } from './grpc.js';

/** Contrat du service identity : posteit.identity.v1. */
export * from './generated/posteit/identity/v1/identity.js';

/** Options gRPC d'IdentityService pour NestJS, à compléter par `url`. */
export function identityGrpcOptions(): GrpcServiceOptions {
  return grpcServiceOptions(protobufPackage, protobufFileName);
}
