import { GrpcStatus, rpcError } from '@posteit/utils';
import { Types } from 'mongoose';

/** Limite de GetUsers (identity.proto). */
export const GET_USERS_MAX = 100;

// 24 caractères hexadécimaux, la forme que rend toHexString(). isValidObjectId
// de mongoose accepterait aussi n'importe quelle chaîne de 12 caractères.
const OBJECT_ID = /^[\da-f]{24}$/i;

/** Un id mal formé est un bug de l'appelant : INVALID_ARGUMENT, pas NOT_FOUND. */
export function parseUserId(id: string): Types.ObjectId {
  if (!OBJECT_ID.test(id)) throw rpcError(GrpcStatus.INVALID_ARGUMENT, 'Identifiant invalide.');

  return new Types.ObjectId(id);
}

/** 100 ids au plus, tous valides ; les doublons sont retirés. */
export function parseUserIds(ids: readonly string[]): Types.ObjectId[] {
  if (ids.length > GET_USERS_MAX) {
    throw rpcError(GrpcStatus.INVALID_ARGUMENT, `${GET_USERS_MAX} identifiants au plus.`);
  }

  return [...new Set(ids.map((id) => id.toLowerCase()))].map((id) => parseUserId(id));
}
