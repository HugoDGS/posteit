import { inspect } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { maskSecrets, REDACTED, SafeLogger } from '../src/index.js';

const JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2NWYxIiwicm9sZSI6ImNhbmRpZGF0ZSJ9.c2lnbmF0dXJl';

describe('maskSecrets', () => {
  it.each([
    ['Authorization: Bearer abc.def-123', `Authorization: Bearer ${REDACTED}`],
    [`jeton reçu : ${JWT}`, `jeton reçu : ${REDACTED}`],
    ['mongodb://app:hunter2@mongo:27017/profile', `mongodb://app:${REDACTED}@mongo:27017/profile`],
    ['MONGO_PASSWORD=hunter2', `MONGO_PASSWORD=${REDACTED}`],
    ['/reset?token=a1b2c3&lang=fr', `/reset?token=${REDACTED}&lang=fr`],
    [
      '{"password": "hunter2", "email": "a@b.fr"}',
      `{"password": "${REDACTED}", "email": "a@b.fr"}`,
    ],
    ['refresh_token=xyz; Path=/', `refresh_token=${REDACTED}; Path=/`],
  ])('masque %j', (input, expected) => {
    expect(maskSecrets(input)).toBe(expected);
  });

  it('masque en entier une phrase de passe entre guillemets doubles (JSON)', () => {
    expect(
      maskSecrets('login {"email":"a@b.fr","password":"correct horse battery","role":"candidate"}'),
    ).toBe(`login {"email":"a@b.fr","password":"${REDACTED}","role":"candidate"}`);
  });

  it('masque en entier une phrase de passe entre guillemets simples (util.inspect)', () => {
    const logged = inspect({ email: 'a@b.fr', password: 'correct horse battery' });

    expect(maskSecrets(logged)).toBe(`{ email: 'a@b.fr', password: '${REDACTED}' }`);
  });

  it('ne s’arrête pas à un guillemet échappé dans la valeur', () => {
    const logged = JSON.stringify({ password: 'pass "word" secret', role: 'candidate' });

    expect(maskSecrets(logged)).toBe(`{"password":"${REDACTED}","role":"candidate"}`);
  });

  it('masque jusqu’à la fin du texte une valeur dont le guillemet n’est pas fermé', () => {
    expect(maskSecrets('corps tronqué : {"password":"correct horse')).toBe(
      `corps tronqué : {"password":"${REDACTED}"`,
    );
  });

  it('masque une clé privée PEM, même tronquée', () => {
    const key = [
      '-----BEGIN PRIVATE KEY-----',
      'MC4CAQAwBQYDK2VwBCIEIA',
      '-----END PRIVATE KEY-----',
    ];

    expect(maskSecrets(`clé : ${key.join('\n')} chargée`)).toBe(`clé : ${REDACTED} chargée`);
    expect(maskSecrets(`clé : ${key.slice(0, 2).join('\n')}`)).toBe(`clé : ${REDACTED}`);
  });

  it('laisse un texte sans secret intact', () => {
    const text = 'Profil 65f1 mis à jour : 12 compétences, Lyon.';

    expect(maskSecrets(text)).toBe(text);
  });
});

describe('SafeLogger', () => {
  let output: string;

  beforeEach(() => {
    output = '';
    const capture = (chunk: string | Uint8Array): boolean => {
      output += String(chunk);

      return true;
    };

    vi.spyOn(process.stdout, 'write').mockImplementation(capture);
    vi.spyOn(process.stderr, 'write').mockImplementation(capture);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('masque les propriétés sensibles d’un objet, à toute profondeur', () => {
    const body = { email: 'a@b.fr', password: 'hunter2', session: { refreshToken: 'r-123' } };

    new SafeLogger('Test').log(body);

    expect(output).toContain('a@b.fr');
    expect(output).not.toContain('hunter2');
    expect(output).not.toContain('r-123');
    expect(body.password).toBe('hunter2');
  });

  it('masque les jetons dans un message texte', () => {
    new SafeLogger().warn(`Jeton refusé : Bearer ${JWT}`);

    expect(output).toContain(`Bearer ${REDACTED}`);
    expect(output).not.toContain(JWT);
  });

  it('masque le message et la pile d’une erreur, sans modifier l’original', () => {
    const error = new Error(`jeton invalide : ${JWT}`);

    new SafeLogger('Test').error(error);

    expect(output).toContain('jeton invalide');
    expect(output).not.toContain(JWT);
    expect(error.message).toContain(JWT);
  });

  it('masque une erreur sans pile', () => {
    const error = new Error(`token=abc`);

    delete error.stack;
    new SafeLogger('Test').error(error);

    expect(output).toContain(`token=${REDACTED}`);
    expect(output).not.toContain('token=abc');
  });

  it('masque la pile passée à part', () => {
    new SafeLogger().error('Échec', `Error: token=abc\n    at main.js:1`, 'Test');

    expect(output).toContain(`token=${REDACTED}`);
    expect(output).not.toContain('token=abc');
  });

  it('masque la pile passée à part, en JSON', () => {
    new SafeLogger('Test', { json: true }).error(
      'Échec',
      `Error: token=abc\n    at main.js:1`,
      'Test',
    );

    expect(output).toContain(`token=${REDACTED}`);
    expect(output).not.toContain('token=abc');
  });

  it('garde les autres options de NestJS', () => {
    new SafeLogger('Test', { json: true }).log({ password: 'hunter2' });

    expect(JSON.parse(output)).toMatchObject({ context: 'Test', message: { password: REDACTED } });
  });
});
