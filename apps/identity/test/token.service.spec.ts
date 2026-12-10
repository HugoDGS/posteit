import { Role, TOKEN_AUDIENCE, TOKEN_ISSUER } from '@posteit/contracts/identity';
import { decodeProtectedHeader, jwtVerify } from 'jose';
import { describe, expect, it } from 'vitest';

import { ACCESS_TOKEN_TTL_SECONDS, TokenService } from '../src/auth/token.service.js';
import { testKeys } from './keys.js';

const user = {
  companyAdmin: true,
  companyId: '6b17c03737b37677c98a8426',
  id: '6b17c03737b37677c98a8425',
  role: Role.ROLE_RECRUITER,
};

async function payloadOf(account: typeof user): Promise<Record<string, unknown>> {
  const { publicKey, signingKey } = await testKeys();
  const token = await new TokenService(signingKey).issueAccessToken(account);

  const { payload } = await jwtVerify(token, publicKey);

  return payload;
}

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

  it('porte l’entreprise d’un recruteur et son statut d’admin', async () => {
    expect(await payloadOf(user)).toMatchObject({
      company_admin: true,
      company_id: '6b17c03737b37677c98a8426',
    });
    expect(await payloadOf({ ...user, companyAdmin: false })).toMatchObject({
      company_admin: false,
    });
  });

  it('ne porte pas d’entreprise pour un candidat ou un admin', async () => {
    for (const role of [Role.ROLE_CANDIDATE, Role.ROLE_ADMIN]) {
      const payload = await payloadOf({ ...user, role });

      expect(payload).not.toHaveProperty('company_id');
      expect(payload).not.toHaveProperty('company_admin');
    }
  });

  it('ne porte pas d’entreprise pour un recruteur qui n’en a pas (compte d’avant #128)', async () => {
    const payload = await payloadOf({ ...user, companyAdmin: false, companyId: '' });

    expect(payload).not.toHaveProperty('company_id');
    expect(payload).not.toHaveProperty('company_admin');
  });
});
