import { protobufFileName, protobufPackage } from './generated/posteit/profile/v1/profile.js';
import { grpcServiceOptions, type GrpcServiceOptions } from './grpc.js';

/** Contrat du service profile : posteit.profile.v1. */
export * from './generated/posteit/profile/v1/profile.js';

/** Options gRPC de ProfileService pour NestJS, à compléter par `url`. */
export function profileGrpcOptions(): GrpcServiceOptions {
  return grpcServiceOptions(protobufPackage, protobufFileName);
}
