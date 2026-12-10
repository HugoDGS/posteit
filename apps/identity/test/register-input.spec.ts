import { RpcException } from '@nestjs/microservices';
import { type RegisterRequest, Role } from '@posteit/contracts/identity';
import { GrpcStatus } from '@posteit/utils';
import { describe, expect, it } from 'vitest';

import { normalizeEmail, parseRegisterRequest } from '../src/users/register-input.js';

const valid: RegisterRequest = {
  companyName: '',
  email: '  Ada.Lovelace@Example.ORG ',
  invitationToken: '',
  name: '  Ada Lovelace ',
  password: 'correct horse battery',
  role: Role.ROLE_CANDIDATE,
};

function errorOf(request: RegisterRequest): unknown {
  try {
    parseRegisterRequest(request);
  } catch (error: unknown) {
    return error;
  }

  throw new Error('aucune erreur levée');
}

function expectInvalid(request: RegisterRequest, message: RegExp): void {
  const error = errorOf(request);

  expect(error).toBeInstanceOf(RpcException);
  const { code, message: text } = (error as RpcException).getError() as {
    code: number;
    message: string;
  };

  expect(code).toBe(GrpcStatus.INVALID_ARGUMENT);
  expect(text).toMatch(message);
}

describe('parseRegisterRequest', () => {
  it('normalise l’email et le nom, garde le mot de passe tel quel', () => {
    expect(parseRegisterRequest({ ...valid, password: ' espaces gardés ' })).toEqual({
      email: 'ada.lovelace@example.org',
      name: 'Ada Lovelace',
      password: ' espaces gardés ',
      role: Role.ROLE_CANDIDATE,
    });
  });

  it('accepte un recruteur avec le nom de son entreprise, sans espaces autour', () => {
    expect(
      parseRegisterRequest({
        ...valid,
        companyName: '  Analytical Engines ',
        role: Role.ROLE_RECRUITER,
      }),
    ).toMatchObject({ companyName: 'Analytical Engines', role: Role.ROLE_RECRUITER });
  });

  it.each(['', ' '.repeat(3), 'é'.repeat(101)])(
    'refuse un recruteur sans nom d’entreprise valide : %j',
    (companyName) => {
      expectInvalid({ ...valid, companyName, role: Role.ROLE_RECRUITER }, /entreprise/);
    },
  );

  it('accepte un nom d’entreprise de 100 caractères', () => {
    const companyName = 'é'.repeat(100);

    expect(
      parseRegisterRequest({ ...valid, companyName, role: Role.ROLE_RECRUITER }).companyName,
    ).toBe(companyName);
  });

  it('refuse un nom d’entreprise avec un caractère de contrôle', () => {
    expectInvalid(
      { ...valid, companyName: 'Analytical\nEngines', role: Role.ROLE_RECRUITER },
      /caractère interdit/,
    );
  });

  it('refuse un candidat qui donne une entreprise', () => {
    expectInvalid({ ...valid, companyName: 'Analytical Engines' }, /candidat/);
  });

  it('ignore une entreprise faite d’espaces pour un candidat', () => {
    expect(parseRegisterRequest({ ...valid, companyName: '  ' })).not.toHaveProperty('companyName');
  });

  it.each([Role.ROLE_ADMIN, Role.ROLE_UNSPECIFIED])('refuse le rôle %s', (role) => {
    expectInvalid({ ...valid, role }, /Rôle interdit/);
  });

  it.each([
    '',
    'ada',
    'ada@',
    '@example.org',
    'ada@example',
    'ada lovelace@example.org',
    'ada@@example.org',
  ])('refuse l’email « %s »', (email) => {
    expectInvalid({ ...valid, email }, /Email invalide/);
  });

  it('accepte un email de 254 caractères et refuse 255', () => {
    const domain = '@example.org';

    expect(
      parseRegisterRequest({ ...valid, email: `${'a'.repeat(254 - domain.length)}${domain}` })
        .email,
    ).toHaveLength(254);
    expectInvalid(
      { ...valid, email: `${'a'.repeat(255 - domain.length)}${domain}` },
      /Email invalide/,
    );
  });

  it('compte le nom après trim, de 1 à 100 caractères', () => {
    expectInvalid({ ...valid, name: ' '.repeat(3) }, /nom/);
    expect(parseRegisterRequest({ ...valid, name: 'é'.repeat(100) }).name).toHaveLength(100);
    expectInvalid({ ...valid, name: 'é'.repeat(101) }, /nom/);
  });

  it.each(['Ada\nLovelace', 'Ada\tLovelace', 'Ada\u0000Lovelace', 'Ada\u0085Lovelace'])(
    'refuse un nom avec un caractère de contrôle : %j',
    (name) => {
      expectInvalid({ ...valid, name }, /caractère interdit/);
    },
  );

  it('accepte un mot de passe de 12 à 128 caractères, comptés en points de code', () => {
    expectInvalid({ ...valid, password: 'a'.repeat(11) }, /mot de passe/);
    expect(parseRegisterRequest({ ...valid, password: 'a'.repeat(12) }).password).toHaveLength(12);
    // 128 emojis : 256 unités UTF-16, mais 128 caractères.
    expect(() => parseRegisterRequest({ ...valid, password: '🔑'.repeat(128) })).not.toThrow();
    expectInvalid({ ...valid, password: 'a'.repeat(129) }, /mot de passe/);
  });

  it('ne recopie jamais le mot de passe dans un message d’erreur', () => {
    const error = errorOf({ ...valid, password: 'secret-court' + 'x'.repeat(200) });

    expect(JSON.stringify((error as RpcException).getError())).not.toContain('secret-court');
  });
});

describe('normalizeEmail', () => {
  it('retire les espaces et passe en minuscules', () => {
    expect(normalizeEmail(' ADA@Example.org\n')).toBe('ada@example.org');
  });
});
