import { status } from '@grpc/grpc-js';
import { toDate } from '@posteit/contracts';
import { type RegisterRequest, type RegisterResponse, Role } from '@posteit/contracts/identity';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { type Identity, skipWithoutMongo, startIdentity } from './harness.js';

const ada: RegisterRequest = {
  companyName: '',
  email: ' Ada@Example.org ',
  invitationToken: '',
  name: 'Ada Lovelace',
  password: 'correct horse battery',
  role: Role.ROLE_CANDIDATE,
};

describe.skipIf(skipWithoutMongo)('Register, de bout en bout (gRPC + Mongo)', () => {
  let identity: Identity;
  const register = (request: RegisterRequest): Promise<RegisterResponse> =>
    identity.call('Register', request);

  beforeAll(async () => {
    identity = await startIdentity();
  });

  afterAll(async () => {
    // Si beforeAll a échoué, ne pas masquer sa vraie erreur par une TypeError.
    if ((identity as Identity | undefined) === undefined) return;
    await identity.close();
  });

  it('crée l’index unique de l’email au démarrage', async () => {
    const connection = await identity.database();
    const indexes = await connection.collection('users').indexes();

    expect(indexes).toContainEqual(expect.objectContaining({ key: { email: 1 }, unique: true }));
  });

  it('crée le compte avec l’email normalisé et le rôle choisi', async () => {
    const before = Date.now();
    const { user } = await register(ada);

    expect(user).toMatchObject({
      email: 'ada@example.org',
      emailVerified: false,
      name: 'Ada Lovelace',
      role: Role.ROLE_CANDIDATE,
    });
    expect(user?.id).toMatch(/^[\da-f]{24}$/);
    expect(toDate(user?.createdAt)?.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });

  it('stocke un hash scrypt, jamais le mot de passe', async () => {
    const connection = await identity.database();
    const stored = await connection.collection('users').findOne({ email: 'ada@example.org' });

    expect(stored?.['passwordHash']).toMatch(/^scrypt\$/);
    expect(JSON.stringify(stored)).not.toContain(ada.password);
  });

  it('refuse un email déjà pris, même écrit autrement : ALREADY_EXISTS', async () => {
    await expect(register({ ...ada, email: 'ADA@example.ORG' })).rejects.toMatchObject({
      code: status.ALREADY_EXISTS,
      details: 'Cet email est déjà utilisé.',
    });
  });

  it('ne crée qu’un compte quand deux inscriptions arrivent en même temps', async () => {
    const results = await Promise.allSettled([
      register({ ...ada, email: 'grace@example.org' }),
      register({ ...ada, email: 'grace@example.org' }),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((result) => result.status === 'rejected')).toMatchObject({
      reason: { code: status.ALREADY_EXISTS },
    });
  });

  it('refuse le rôle admin : INVALID_ARGUMENT', async () => {
    await expect(
      register({ ...ada, email: 'admin@example.org', role: Role.ROLE_ADMIN }),
    ).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });

  it('refuse un mot de passe trop court : INVALID_ARGUMENT', async () => {
    await expect(
      register({ ...ada, email: 'bob@example.org', password: 'court' }),
    ).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });

  it('crée l’entreprise d’un recruteur et l’en rend admin', async () => {
    const { user } = await register({
      ...ada,
      companyName: 'Analytical Engines',
      email: 'charles@example.org',
      role: Role.ROLE_RECRUITER,
    });
    const connection = await identity.database();
    const company = await connection
      .collection('companies')
      .findOne({ _id: new Types.ObjectId(user?.companyId) });

    expect(user).toMatchObject({ companyAdmin: true, role: Role.ROLE_RECRUITER });
    expect(user?.companyId).toMatch(/^[\da-f]{24}$/);
    expect(company).toMatchObject({ name: 'Analytical Engines' });
  });

  it('ne donne pas d’entreprise à un candidat', async () => {
    const { user } = await register({ ...ada, email: 'mary@example.org' });

    expect(user).toMatchObject({ companyAdmin: false, companyId: '' });
  });

  it('ne laisse pas d’entreprise orpheline quand l’email est déjà pris', async () => {
    const connection = await identity.database();
    const before = await connection.collection('companies').countDocuments();

    await expect(
      register({ ...ada, companyName: 'Doublon', role: Role.ROLE_RECRUITER }),
    ).rejects.toMatchObject({ code: status.ALREADY_EXISTS });
    expect(await connection.collection('companies').countDocuments()).toBe(before);
  });

  it('refuse un recruteur sans entreprise : INVALID_ARGUMENT', async () => {
    await expect(
      register({ ...ada, email: 'sans-entreprise@example.org', role: Role.ROLE_RECRUITER }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });
});
