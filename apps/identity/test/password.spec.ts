import { describe, expect, it } from 'vitest';

import { DEFAULT_PARAMETERS, hashPassword, verifyPassword } from '../src/users/password.js';

// Paramètres réduits pour la vitesse, sauf dans le test des paramètres par défaut.
const FAST = { blockSize: 8, cost: 2 ** 10, parallelization: 1 };

describe('hashPassword et verifyPassword', () => {
  it('écrit les paramètres OWASP dans le hash et le vérifie', async () => {
    const stored = await hashPassword('correct horse battery');

    expect(stored).toMatch(/^scrypt\$131072\$8\$1\$[\w-]{22}\$[\w-]{43}$/);
    expect(DEFAULT_PARAMETERS.cost).toBe(2 ** 17);
    await expect(verifyPassword('correct horse battery', stored)).resolves.toBe(true);
  });

  it('ne garde jamais le mot de passe en clair et sale chaque hash', async () => {
    const first = await hashPassword('correct horse battery', FAST);
    const second = await hashPassword('correct horse battery', FAST);

    expect(first).not.toContain('correct');
    expect(first).not.toBe(second);
  });

  it('refuse un mauvais mot de passe', async () => {
    const stored = await hashPassword('correct horse battery', FAST);

    await expect(verifyPassword('correct horse batterz', stored)).resolves.toBe(false);
  });

  it('distingue deux mots de passe identiques sur leurs 72 premiers octets', async () => {
    // bcrypt ignorerait la fin et accepterait le second.
    const prefix = 'a'.repeat(72);
    const stored = await hashPassword(`${prefix}1`, FAST);

    await expect(verifyPassword(`${prefix}2`, stored)).resolves.toBe(false);
  });

  it('compare les formes Unicode équivalentes comme un même mot de passe', async () => {
    const composed = 'mot de passe \u00E9!'; // é en un seul point de code
    const decomposed = 'mot de passe e\u0301!'; // e + accent combinant
    const stored = await hashPassword(composed, FAST);

    await expect(verifyPassword(decomposed, stored)).resolves.toBe(true);
  });

  it('compare les formes de compatibilité comme un même mot de passe (NFKC)', async () => {
    const fullWidth = '\uFF50\uFF41\uFF53\uFF53\uFF57\uFF4F\uFF52\uFF44 2026'; // ｐａｓｓｗｏｒｄ
    const stored = await hashPassword('password 2026', FAST);

    await expect(verifyPassword(fullWidth, stored)).resolves.toBe(true);
  });

  it.each([
    ['N', { blockSize: 2, cost: 2 ** 18, parallelization: 1 }],
    ['r', { ...FAST, blockSize: 16 }],
    ['p', { ...FAST, parallelization: 2 }],
  ])('refuse un hash valide dont %s dépasse les paramètres par défaut', async (_, parameters) => {
    // Hash correct et bon mot de passe : seul le plafond peut faire échouer la vérification.
    const stored = await hashPassword('correct horse battery', parameters);

    await expect(verifyPassword('correct horse battery', stored)).resolves.toBe(false);
  });

  it.each([
    '',
    'bcrypt$10$abc',
    'scrypt$1024$8$1$c2Vs$a2V5',
    'scrypt$abc$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
  ])('rend false pour un hash mal formé : « %s »', async (stored) => {
    await expect(verifyPassword('correct horse battery', stored)).resolves.toBe(false);
  });
});
