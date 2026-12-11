import {
  loadPackageDefinition,
  type sendUnaryData,
  Server,
  ServerCredentials,
  type ServerUnaryCall,
  type ServiceError,
  status as Status,
} from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import { PROFILE_MAX_MESSAGE_BYTES, profileGrpcOptions } from '@posteit/contracts/profile';

import { grpcError } from './fake-identity.js';

type Handler = (request: Record<string, unknown>) => object | Promise<object>;

const METHODS = [
  'DownloadCv',
  'GetCv',
  'GetProfile',
  'ListProfiles',
  'SearchCommunes',
  'UploadCv',
  'UpsertProfile',
];

/**
 * Faux service profile, sur le vrai .proto, comme FakeIdentity : chaque test
 * choisit la réponse de chaque RPC ; `calls` garde ce que la gateway a envoyé.
 */
export class FakeProfile {
  readonly calls: { method: string; request: Record<string, unknown> }[] = [];
  handlers: Record<string, Handler> = {};
  // Les limites de taille du vrai profile : un CV de 5 Mo passe dans les deux sens.
  private readonly server = new Server({
    'grpc.max_receive_message_length': PROFILE_MAX_MESSAGE_BYTES,
    'grpc.max_send_message_length': PROFILE_MAX_MESSAGE_BYTES,
  });

  async start(): Promise<string> {
    const { loader, protoPath } = profileGrpcOptions();
    const proto = loadPackageDefinition(loadSync(protoPath, loader)) as unknown as {
      posteit: { profile: { v1: { ProfileService: { service: never } } } };
    };
    const implementation = Object.fromEntries(
      METHODS.map((method) => [
        method,
        (call: ServerUnaryCall<Record<string, unknown>, object>, done: sendUnaryData<object>) => {
          this.calls.push({ method, request: call.request });
          const handler = this.handlers[method];

          if (handler === undefined) {
            done(grpcError(Status.UNIMPLEMENTED, `${method} non simulée`));

            return;
          }
          Promise.resolve(call.request)
            .then(handler)
            .then(
              (response) => {
                // eslint-disable-next-line unicorn/no-null -- grpc-js attend null pour « pas d'erreur »
                done(null, response);
              },
              (error: unknown) => {
                done(error as ServiceError);
              },
            );
        },
      ]),
    );

    this.server.addService(proto.posteit.profile.v1.ProfileService.service, implementation);

    return new Promise((resolve, reject) => {
      this.server.bindAsync('127.0.0.1:0', ServerCredentials.createInsecure(), (error, port) => {
        if (error === null) resolve(`127.0.0.1:${port}`);
        else reject(error);
      });
    });
  }

  stop(): Promise<void> {
    return new Promise((resolve) => {
      this.server.tryShutdown(() => {
        resolve();
      });
    });
  }
}
