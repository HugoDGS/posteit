import { type DynamicModule, Module } from '@nestjs/common';
import { type ClientGrpc, ClientsModule, Transport } from '@nestjs/microservices';
import {
  PROFILE_SERVICE_NAME,
  profileGrpcOptions,
  type ProfileServiceClient,
} from '@posteit/contracts/profile';

/** Jeton d'injection du client gRPC de profile, typé par le contrat. */
export const PROFILE = Symbol('ProfileServiceClient');

const CHANNEL = 'PROFILE_CHANNEL';

/** Client gRPC de profile, à l'adresse PROFILE_GRPC_URL. */
@Module({})
export class ProfileClientModule {
  static register(url: string): DynamicModule {
    return {
      exports: [PROFILE],
      imports: [
        ClientsModule.register([
          { name: CHANNEL, options: { ...profileGrpcOptions(), url }, transport: Transport.GRPC },
        ]),
      ],
      module: ProfileClientModule,
      providers: [
        {
          inject: [CHANNEL],
          provide: PROFILE,
          useFactory: (channel: ClientGrpc) =>
            channel.getService<ProfileServiceClient>(PROFILE_SERVICE_NAME),
        },
      ],
    };
  }
}
