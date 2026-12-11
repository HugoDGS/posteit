import { type DynamicModule, Module } from '@nestjs/common';
import { type ClientGrpc, ClientsModule, Transport } from '@nestjs/microservices';
import {
  IDENTITY_SERVICE_NAME,
  identityGrpcOptions,
  type IdentityServiceClient,
} from '@posteit/contracts/identity';

/** Jeton d'injection du client gRPC d'identity, typé par le contrat. */
export const IDENTITY = Symbol('IdentityServiceClient');

const CHANNEL = 'IDENTITY_CHANNEL';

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
