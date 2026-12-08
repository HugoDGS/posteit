import { RpcException } from '@nestjs/microservices';
import { GrpcStatus } from '@posteit/utils';
import { describe, expect, it } from 'vitest';

import { GET_USERS_MAX, parseUserId, parseUserIds } from '../src/users/user-ids.js';

const ID = '64b7f0c2a1b2c3d4e5f60718';

function codeOf(action: () => unknown): number | undefined {
  try {
    action();
  } catch (error: unknown) {
    if (error instanceof RpcException) return (error.getError() as { code: number }).code;
    throw error;
  }

  return undefined;
}

function ids(count: number): string[] {
  return Array.from({ length: count }, (_, index) => index.toString(16).padStart(24, '0'));
}

describe('parseUserId', () => {
  it('accepte 24 caractères hexadécimaux, en minuscules ou majuscules', () => {
    expect(parseUserId(ID).toHexString()).toBe(ID);
    expect(parseUserId(ID.toUpperCase()).toHexString()).toBe(ID);
  });

  it.each(['', 'abc', `${ID}0`, ID.slice(1), 'z'.repeat(24), 'aaaaaaaaaaaa'])(
    'refuse « %s » : INVALID_ARGUMENT',
    (id) => {
      // 'aaaaaaaaaaaa' : 12 caractères, que isValidObjectId de mongoose accepterait.
      expect(codeOf(() => parseUserId(id))).toBe(GrpcStatus.INVALID_ARGUMENT);
    },
  );
});

describe('parseUserIds', () => {
  it(`accepte ${GET_USERS_MAX} ids et refuse ${GET_USERS_MAX + 1}`, () => {
    expect(parseUserIds(ids(GET_USERS_MAX))).toHaveLength(GET_USERS_MAX);
    expect(codeOf(() => parseUserIds(ids(GET_USERS_MAX + 1)))).toBe(GrpcStatus.INVALID_ARGUMENT);
  });

  it('retire les doublons, même écrits en majuscules', () => {
    expect(parseUserIds([ID, ID.toUpperCase(), ID])).toHaveLength(1);
  });

  it('refuse toute la liste si un seul id est invalide', () => {
    expect(codeOf(() => parseUserIds([ID, 'pas-un-id']))).toBe(GrpcStatus.INVALID_ARGUMENT);
  });
});
