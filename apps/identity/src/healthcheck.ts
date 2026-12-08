/* v8 ignore file -- sonde du HEALTHCHECK Docker : sa logique est dans health.ts, testée. */
import { isGrpcServing, probeAddress } from './health.js';

const address = probeAddress(process.env['IDENTITY_GRPC_URL'] ?? '127.0.0.1:50051');

process.exitCode = (await isGrpcServing(address, 3000)) ? 0 : 1;
