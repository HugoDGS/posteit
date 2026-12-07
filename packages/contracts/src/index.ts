/**
 * Outils communs à tous les contrats. Les types sont dans des entrées à part
 * (@posteit/contracts/common, puis une par service), car plusieurs contrats
 * génèrent les mêmes noms (protobufPackage, protobufFileName…).
 */
export {
  grpcLoaderOptions,
  type GrpcLoaderOptions,
  grpcServiceOptions,
  type GrpcServiceOptions,
  PROTO_ROOT,
} from './grpc.js';
export { type Timestamp, toDate, toTimestamp } from './timestamp.js';
