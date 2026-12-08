import { Role } from '@posteit/contracts/identity';
import { decodeProtectedHeader, jwtVerify } from 'jose';
import { describe, expect, it } from 'vitest';

import {
  ACCESS_TOKEN_TTL_SECONDS,
  TOKEN_AUDIENCE,
  TOKEN_ISSUER,
  TokenService,
} from '../src/auth/token.service.js';
import { testKeys } from './keys.js';

const user = { id: '6b17c03737b37677c98a8425', role: Role.ROLE_RECRUITER };

describe('TokenService', () => {
  it('signe en EdDSA avec le kid de la clé', async () => {
    const { signingKey } = await testKeys();
    const token = await new TokenService(signingKey).issueAccessToken(user);

    expect(decodeProtectedHeader(token)).toEqual({ alg: 'EdDSA', kid: signingKey.kid, typ: 'JWT' });
  });

  it('se vérifie avec la clé publique, et porte sub, role, iss, aud et 15 min de validité', async () => {
    const { publicKey, signingKey } = await testKeys();
    const token = await new TokenService(signingKey).issueAccessToken(user);
    const { payload } = await jwtVerify(token, publicKey, {
      algorithms: ['EdDSA'],
      audience: TOKEN_AUDIENCE,
      issuer: TOKEN_ISSUER,
    });

    expect(payload).toMatchObject({ role: 'ROLE_RECRUITER', sub: user.id });
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(ACCESS_TOKEN_TTL_SECONDS);
    expect(ACCESS_TOKEN_TTL_SECONDS).toBe(900);
  });

  it('ne se vérifie pas avec une autre clé', async () => {
    const { signingKey } = await testKeys();
    const other = await testKeys();
    const token = await new TokenService(signingKey).issueAccessToken(user);

    await expect(jwtVerify(token, other.publicKey)).rejects.toThrow(
      /signature verification failed/,
    );
  });

  it.each([Role.ROLE_UNSPECIFIED, Role.UNRECOGNIZED])(
    'refuse d’émettre un jeton pour le rôle %s',
    async (role) => {
      const { signingKey } = await testKeys();

      await expect(
        new TokenService(signingKey).issueAccessToken({ ...user, role }),
      ).rejects.toThrow(/Rôle invalide/);
    },
  );

  it.each([Role.ROLE_ADMIN, Role.ROLE_CANDIDATE, Role.ROLE_RECRUITER])(
    'émet un jeton pour le rôle %s',
    async (role) => {
      const { signingKey } = await testKeys();

      await expect(
        new TokenService(signingKey).issueAccessToken({ ...user, role }),
      ).resolves.toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
    },
  );
});
