import { type DynamicModule, Module } from '@nestjs/common';
import { type ClientGrpc, ClientsModule, Transport } from '@nestjs/microservices';
import {
  OFFER_SERVICE_NAME,
  offerGrpcOptions,
  type OfferServiceClient,
} from '@posteit/contracts/offer';

/** Jeton d'injection du client gRPC d'offer, typé par le contrat. */
export const OFFER = Symbol('OfferServiceClient');

const CHANNEL = 'OFFER_CHANNEL';

/** Client gRPC d'offer, à l'adresse OFFER_GRPC_URL. */
@Module({})
export class OfferClientModule {
  static register(url: string): DynamicModule {
    return {
      exports: [OFFER],
      imports: [
        ClientsModule.register([
          { name: CHANNEL, options: { ...offerGrpcOptions(), url }, transport: Transport.GRPC },
        ]),
      ],
      module: OfferClientModule,
      providers: [
        {
          inject: [CHANNEL],
          provide: OFFER,
          useFactory: (channel: ClientGrpc) =>
            channel.getService<OfferServiceClient>(OFFER_SERVICE_NAME),
        },
      ],
    };
  }
}
