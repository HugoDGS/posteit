import { protobufFileName, protobufPackage } from './generated/posteit/offer/v1/offer.js';
import { grpcServiceOptions, type GrpcServiceOptions } from './grpc.js';

/** Contrat du service offer : posteit.offer.v1. */
export * from './generated/posteit/offer/v1/offer.js';

/** Options gRPC de OfferService pour NestJS, à compléter par `url`. */
export function offerGrpcOptions(): GrpcServiceOptions {
  return grpcServiceOptions(protobufPackage, protobufFileName);
}
