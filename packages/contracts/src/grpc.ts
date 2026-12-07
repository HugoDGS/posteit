import type { GrpcOptions } from '@nestjs/microservices';

import path from 'node:path';

/** Options de @grpc/proto-loader, telles que NestJS les attend. */
export type GrpcLoaderOptions = NonNullable<GrpcOptions['options']['loader']>;

/** Ce que NestJS attend dans `options`, pour un serveur comme pour un client. */
export type GrpcServiceOptions = Required<
  Pick<GrpcOptions['options'], 'loader' | 'package' | 'protoPath'>
>;

/** Dossier des .proto, livré avec le package : à côté de src/ et de dist/. */
export const PROTO_ROOT = path.resolve(import.meta.dirname, '../proto');

/**
 * Options de @grpc/proto-loader, à passer telles quelles à NestJS. Sans elles,
 * les objets reçus ne correspondent pas aux types générés :
 * - longs : les int64 arrivent en objets Long, au lieu de nombres ;
 * - defaults : les champs à leur valeur par défaut (0, '', false) et les
 *   listes vides manquent, au lieu de valoir leur défaut et []. L'option
 *   arrays n'est donc pas utile en plus.
 *
 * Une fonction et non une constante : chaque appelant reçoit son propre
 * objet, qu'il ne peut pas modifier pour les autres.
 */
export function grpcLoaderOptions(): GrpcLoaderOptions {
  return {
    defaults: true,
    enums: Number,
    includeDirs: [PROTO_ROOT],
    longs: Number,
  };
}

/**
 * Options gRPC d'un service, à compléter par `url` : l'adresse d'écoute côté
 * serveur (0.0.0.0:<port> dans un conteneur), <SERVICE>_GRPC_URL côté client.
 * protoPath est relatif à PROTO_ROOT, que le loader reçoit dans includeDirs.
 */
export function grpcServiceOptions(packageName: string, protoFile: string): GrpcServiceOptions {
  return { loader: grpcLoaderOptions(), package: packageName, protoPath: protoFile };
}
