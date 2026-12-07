import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { grpcLoaderOptions, grpcServiceOptions, PROTO_ROOT } from '../src/grpc.js';

describe('options gRPC', () => {
  it('fixent les options du loader qui alignent les objets reçus sur les types générés', () => {
    expect(grpcLoaderOptions()).toStrictEqual({
      arrays: true,
      defaults: true,
      enums: Number,
      includeDirs: [PROTO_ROOT],
      longs: Number,
    });
  });

  it('donnent un nouvel objet à chaque appel', () => {
    const first = grpcLoaderOptions();

    first.includeDirs?.push('/ailleurs');

    expect(grpcLoaderOptions().includeDirs).toStrictEqual([PROTO_ROOT]);
  });

  it('trouvent les .proto livrés avec le package', () => {
    expect(existsSync(path.join(PROTO_ROOT, 'posteit/common/v1/common.proto'))).toBe(true);
  });

  it('assemblent package, protoPath et loader', () => {
    expect(grpcServiceOptions('posteit.common.v1', 'posteit/common/v1/common.proto')).toStrictEqual(
      {
        loader: grpcLoaderOptions(),
        package: 'posteit.common.v1',
        protoPath: 'posteit/common/v1/common.proto',
      },
    );
  });
});
