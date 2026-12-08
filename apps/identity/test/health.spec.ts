import { Server, ServerCredentials } from '@grpc/grpc-js';
import { createServer, type Server as NetServer, type Socket } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';

import { isGrpcServing, probeAddress } from '../src/health.js';

const closers: (() => Promise<void>)[] = [];

afterEach(async () => {
  await Promise.all(closers.splice(0).map((close) => close()));
});

function grpcServer(): Promise<number> {
  const server = new Server();

  closers.push(
    () =>
      new Promise((resolve) => {
        server.tryShutdown(() => {
          resolve();
        });
      }),
  );

  return new Promise((resolve, reject) => {
    server.bindAsync('127.0.0.1:0', ServerCredentials.createInsecure(), (error, port) => {
      if (error === null) resolve(port);
      else reject(error);
    });
  });
}

/** Un port TCP ouvert qui ne parle pas gRPC : la sonde ne doit pas s'en contenter. */
function tcpServer(): Promise<number> {
  const sockets = new Set<Socket>();
  const server: NetServer = createServer((socket) => {
    sockets.add(socket);
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
  });

  closers.push(
    () =>
      new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
        for (const socket of sockets) socket.destroy();
      }),
  );

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();

      resolve(typeof address === 'object' && address !== null ? address.port : 0);
    });
  });
}

describe('isGrpcServing', () => {
  it('répond vrai quand un serveur gRPC écoute', async () => {
    const port = await grpcServer();

    await expect(isGrpcServing(`127.0.0.1:${port}`, 2000)).resolves.toBe(true);
  });

  it('répond faux quand rien n’écoute', async () => {
    await expect(isGrpcServing('127.0.0.1:1', 500)).resolves.toBe(false);
  });

  it('répond faux pour un port ouvert qui ne parle pas gRPC', async () => {
    const port = await tcpServer();

    await expect(isGrpcServing(`127.0.0.1:${port}`, 500)).resolves.toBe(false);
  });
});

describe('probeAddress', () => {
  it('sonde 127.0.0.1 quand le service écoute sur toutes les interfaces', () => {
    expect(probeAddress('0.0.0.0:50051')).toBe('127.0.0.1:50051');
  });

  it('garde une adresse précise telle quelle', () => {
    expect(probeAddress('127.0.0.1:50051')).toBe('127.0.0.1:50051');
    expect(probeAddress('identity:50051')).toBe('identity:50051');
  });
});
