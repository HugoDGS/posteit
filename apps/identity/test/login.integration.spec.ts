import { status } from '@grpc/grpc-js';
import { type LoginResponse, Role } from '@posteit/contracts/identity';
import { TOKEN_AUDIENCE, TOKEN_ISSUER } from '@posteit/contracts/identity';
import { jwtVerify } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { INVALID_CREDENTIALS } from '../src/users/users.service.js';
import { type Identity, skipWithoutMongo, startIdentity } from './harness.js';

const password = 'correct horse battery';

async function durationOf(action: () => Promise<unknown>): Promise<number> {
  const start = performance.now();

  try {
    await action();
  } catch {
    // Erreur attendue : seule la durée compte.
  }

  return performance.now() - start;
}

describe.skipIf(skipWithoutMongo)('Login, de bout en bout (gRPC + Mongo)', () => {
  let identity: Identity;
  const login = (email: string, secret: string): Promise<LoginResponse> =>
    identity.call('Login', { email, password: secret });

  beforeAll(async () => {
    identity = await startIdentity();
    await identity.call('Register', {
      email: 'ada@example.org',
      name: 'Ada Lovelace',
      password,
      role: Role.ROLE_CANDIDATE,
    });
  });

  afterAll(async () => {
    // Si beforeAll a échoué, ne pas masquer sa vraie erreur par une TypeError.
    if ((identity as Identity | undefined) === undefined) return;
    await identity.close();
  });

  it('rend un jeton vérifiable avec la clé publique, et l’utilisateur', async () => {
    const response = await login(' ADA@example.org ', password);
    const { payload } = await jwtVerify(response.accessToken, identity.publicKey, {
      algorithms: ['EdDSA'],
      audience: TOKEN_AUDIENCE,
      issuer: TOKEN_ISSUER,
    });

    expect(response.expiresIn).toBe(900);
    expect(response.user).toMatchObject({ email: 'ada@example.org', role: Role.ROLE_CANDIDATE });
    expect(payload).toMatchObject({ role: 'ROLE_CANDIDATE', sub: response.user?.id });
    expect(JSON.stringify(response)).not.toContain('scrypt');
  });

  it('porte l’entreprise d’un recruteur dans le jeton et dans la réponse', async () => {
    await identity.call('Register', {
      companyName: 'Analytical Engines',
      email: 'charles@example.org',
      name: 'Charles Babbage',
      password,
      role: Role.ROLE_RECRUITER,
    });
    const response = await login('charles@example.org', password);
    const { payload } = await jwtVerify(response.accessToken, identity.publicKey);

    expect(response.user).toMatchObject({ companyAdmin: true, role: Role.ROLE_RECRUITER });
    expect(response.user?.companyId).toMatch(/^[\da-f]{24}$/);
    expect(payload).toMatchObject({
      company_admin: true,
      company_id: response.user?.companyId,
      role: 'ROLE_RECRUITER',
    });
  });

  it('répond pareil à un mauvais mot de passe et à un email inconnu', async () => {
    const expected = { code: status.UNAUTHENTICATED, details: INVALID_CREDENTIALS };

    await expect(login('ada@example.org', 'mauvais mot de passe')).rejects.toMatchObject(expected);
    await expect(login('inconnu@example.org', password)).rejects.toMatchObject(expected);
  });

  it('met autant de temps pour un email inconnu que pour un mauvais mot de passe', async () => {
    // Sans le hash leurre, l'email inconnu répondrait en quelques ms, contre
    // une centaine pour scrypt : on vérifie seulement le même ordre de grandeur.
    const wrongPassword = await durationOf(() => login('ada@example.org', 'mauvais mot de passe'));
    const unknownEmail = await durationOf(() => login('inconnu@example.org', password));

    expect(unknownEmail).toBeGreaterThan(wrongPassword / 3);
  });
});
