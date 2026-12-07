import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { PROTO_ROOT } from '../src/grpc.js';
import {
  IDENTITY_SERVICE_NAME,
  identityGrpcOptions,
  POSTEIT_IDENTITY_V1_PACKAGE_NAME,
  protobufFileName,
} from '../src/identity.js';

describe('contrat identity', () => {
  it('livre le .proto au chemin que les services passent à grpcServiceOptions', () => {
    expect(existsSync(path.join(PROTO_ROOT, protobufFileName))).toBe(true);
  });

  it('expose le package et le service attendus par NestJS', () => {
    expect(POSTEIT_IDENTITY_V1_PACKAGE_NAME).toBe('posteit.identity.v1');
    expect(IDENTITY_SERVICE_NAME).toBe('IdentityService');
  });

  it('donne les options gRPC du service', () => {
    expect(identityGrpcOptions()).toMatchObject({
      package: 'posteit.identity.v1',
      protoPath: 'posteit/identity/v1/identity.proto',
    });
  });
});
