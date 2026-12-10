import { status } from '@grpc/grpc-js';
import {
  type GetUserResponse,
  type GetUsersResponse,
  type RegisterResponse,
  Role,
} from '@posteit/contracts/identity';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { type Identity, skipWithoutMongo, startIdentity } from './harness.js';

const UNKNOWN = '000000000000000000000000';

describe.skipIf(skipWithoutMongo)('GetUser et GetUsers, de bout en bout (gRPC + Mongo)', () => {
  let identity: Identity;
  let ada: string;
  let grace: string;

  const register = async (email: string, name: string, role: Role): Promise<string> => {
    const { user } = await identity.call<RegisterResponse>('Register', {
      companyName: role === Role.ROLE_RECRUITER ? 'Compilers Inc.' : '',
      email,
      name,
      password: 'correct horse battery',
      role,
    });

    return user?.id ?? '';
  };

  beforeAll(async () => {
    identity = await startIdentity();
    ada = await register('ada@example.org', 'Ada Lovelace', Role.ROLE_CANDIDATE);
    grace = await register('grace@example.org', 'Grace Hopper', Role.ROLE_RECRUITER);
  });

  afterAll(async () => {
    // Si beforeAll a échoué, ne pas masquer sa vraie erreur par une TypeError.
    if ((identity as Identity | undefined) === undefined) return;
    await identity.close();
  });

  it('GetUser rend le profil complet, sans le hash', async () => {
    const response = await identity.call<GetUserResponse>('GetUser', { id: ada });

    expect(response.user).toMatchObject({
      email: 'ada@example.org',
      emailVerified: false,
      id: ada,
      name: 'Ada Lovelace',
      role: Role.ROLE_CANDIDATE,
    });
    expect(JSON.stringify(response)).not.toContain('scrypt');
  });

  it.each([
    ['un id inconnu', UNKNOWN, status.NOT_FOUND],
    ['un id mal formé', 'ada', status.INVALID_ARGUMENT],
  ])('GetUser refuse %s', async (_, id, code) => {
    await expect(identity.call('GetUser', { id })).rejects.toMatchObject({ code });
  });

  it('GetUsers rend des résumés sans email, et ignore inconnus et doublons', async () => {
    const { users } = await identity.call<GetUsersResponse>('GetUsers', {
      ids: [ada, grace, ada, UNKNOWN],
    });

    expect(users).toHaveLength(2);
    expect(users).toEqual(
      expect.arrayContaining([
        { id: ada, name: 'Ada Lovelace', role: Role.ROLE_CANDIDATE },
        { id: grace, name: 'Grace Hopper', role: Role.ROLE_RECRUITER },
      ]),
    );
    expect(JSON.stringify(users)).not.toMatch(/@|scrypt/);
  });

  it('GetUsers rend une liste vide pour une liste vide', async () => {
    await expect(identity.call('GetUsers', { ids: [] })).resolves.toMatchObject({ users: [] });
  });

  it.each([
    ['plus de 100 ids', Array.from({ length: 101 }, () => UNKNOWN)],
    ['un id mal formé', [UNKNOWN, 'grace']],
  ])('GetUsers refuse %s : INVALID_ARGUMENT', async (_, ids) => {
    await expect(identity.call('GetUsers', { ids })).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });
});
