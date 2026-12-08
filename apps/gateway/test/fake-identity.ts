import {
  loadPackageDefinition,
  Metadata,
  type sendUnaryData,
  Server,
  ServerCredentials,
  type ServerUnaryCall,
  type ServiceError,
  status as Status,
} from '@grpc/grpc-js';
import { loadSync } from '@grpc/proto-loader';
import { identityGrpcOptions } from '@posteit/contracts/identity';

type Handler = (request: Record<string, unknown>) => object | Promise<object>;

/**
 * Faux service identity, sur le vrai .proto : la gateway est testée seule,
 * sans Mongo. Chaque test choisit la réponse de chaque RPC ; `calls` garde ce
 * que la gateway a envoyé.
 */
export class FakeIdentity {
  readonly calls: { method: string; request: Record<string, unknown> }[] = [];
  handlers: Record<string, Handler> = {};
  private readonly server = new Server();

  async start(): Promise<string> {
    const { loader, protoPath } = identityGrpcOptions();
    const proto = loadPackageDefinition(loadSync(protoPath, loader)) as unknown as {
      posteit: { identity: { v1: { IdentityService: { service: never } } } };
    };
    const implementation = Object.fromEntries(
      ['Register', 'Login', 'GetUser', 'GetUsers'].map((method) => [
        method,
        (call: ServerUnaryCall<Record<string, unknown>, object>, done: sendUnaryData<object>) => {
          this.calls.push({ method, request: call.request });
          const handler = this.handlers[method];

          if (handler === undefined) {
            done(grpcError(Status.UNIMPLEMENTED, `${method} non simulée`));

            return;
          }
          // then() rattrape aussi une erreur levée tout de suite par le handler.
          Promise.resolve(call.request)
            .then(handler)
            .then(
              (response) => {
                // grpc-js attend null, et non undefined, pour « pas d'erreur ».
                // eslint-disable-next-line unicorn/no-null -- voir ci-dessus
                done(null, response);
              },
              (error: unknown) => {
                done(error as ServiceError);
              },
            );
        },
      ]),
    );

    this.server.addService(proto.posteit.identity.v1.IdentityService.service, implementation);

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

/** Une erreur comme celle que lève identity avec rpcError(). */
export function grpcError(code: Status, details: string): ServiceError {
  return Object.assign(new Error(details), { code, details, metadata: new Metadata() });
}
