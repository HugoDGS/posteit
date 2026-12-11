import { protobufFileName, protobufPackage } from './generated/posteit/profile/v1/profile.js';
import { grpcServiceOptions, type GrpcServiceOptions } from './grpc.js';

/** Contrat du service profile : posteit.profile.v1. */
export * from './generated/posteit/profile/v1/profile.js';

/** Taille maximale d'un CV, en octets : 5 Mo. */
export const CV_MAX_BYTES = 5 * 1024 * 1024;

/**
 * Taille maximale d'un message gRPC de profile : un CV de 5 Mo et son
 * enveloppe. La limite par défaut de gRPC, 4 Mo, refuserait les plus gros CV.
 */
export const PROFILE_MAX_MESSAGE_BYTES = CV_MAX_BYTES + 64 * 1024;

/** Options gRPC de ProfileService pour NestJS, à compléter par `url`. */
export function profileGrpcOptions(): GrpcServiceOptions & {
  maxReceiveMessageLength: number;
  maxSendMessageLength: number;
} {
  return {
    ...grpcServiceOptions(protobufPackage, protobufFileName),
    maxReceiveMessageLength: PROFILE_MAX_MESSAGE_BYTES,
    maxSendMessageLength: PROFILE_MAX_MESSAGE_BYTES,
  };
}
