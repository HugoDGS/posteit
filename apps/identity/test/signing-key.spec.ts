import { calculateJwkThumbprint, exportJWK } from 'jose';
import { createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { loadSigningKey, signingKeyFromPem } from '../src/auth/signing-key.js';
import { ConfigError } from '../src/config.js';

function pem(type: 'ed25519' | 'rsa'): { private: string; public: string } {
  const pair =
    type === 'rsa'
      ? generateKeyPairSync('rsa', { modulusLength: 2048 })
      : generateKeyPairSync('ed25519');

  return {
    private: pair.privateKey.export({ format: 'pem', type: 'pkcs8' }),
    public: pair.publicKey.export({ format: 'pem', type: 'spki' }),
  };
}

describe('signingKeyFromPem', () => {
  it('donne pour kid l’empreinte RFC 7638 de la clé publique', async () => {
    const keys = pem('ed25519');
    const { kid, privateKey } = await signingKeyFromPem(keys.private);

    expect(privateKey.asymmetricKeyType).toBe('ed25519');
    expect(kid).toBe(await calculateJwkThumbprint(await exportJWK(createPublicKey(keys.public))));
  });

  // Même vecteur que le test de la clé de vérification de la gateway : si l'un
  // des deux calculs du kid change, l'un des deux tests échoue.
  it('donne le kid de la RFC 8037 pour sa clé privée (annexes A.1 et A.3)', async () => {
    const rfcPem = createPrivateKey({
      format: 'jwk',
      key: {
        crv: 'Ed25519',
        d: 'nWGxne_9WmC6hEr0kuwsxERJxWl7MmkZcDusAxyuf2A',
        kty: 'OKP',
        x: '11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo',
      },
    }).export({ format: 'pem', type: 'pkcs8' });

    await expect(signingKeyFromPem(rfcPem)).resolves.toMatchObject({
      kid: 'kPrK_qmxVWaYVA9wwBF6Iuo3vVzz7TxHCTwXBygrS4k',
    });
  });

  it('donne un kid différent pour une autre paire', async () => {
    const first = await signingKeyFromPem(pem('ed25519').private);
    const second = await signingKeyFromPem(pem('ed25519').private);

    expect(first.kid).not.toBe(second.kid);
  });

  it('refuse une clé RSA', async () => {
    await expect(signingKeyFromPem(pem('rsa').private)).rejects.toThrow(
      /Ed25519 attendue, reçu rsa/,
    );
  });

  it('refuse une clé publique ou un texte quelconque, sans citer le contenu', async () => {
    for (const content of [pem('ed25519').public, 'pas une clé secrète-123']) {
      const error: unknown = await signingKeyFromPem(content).catch((error: unknown) => error);

      expect(error).toBeInstanceOf(ConfigError);
      expect((error as Error).message).not.toContain('secrète-123');
      expect((error as Error).message).not.toContain('BEGIN');
    }
  });
});

describe('loadSigningKey', () => {
  it('lit la clé dans le fichier', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'identity-'));
    const file = path.join(directory, 'jwt-private.pem');

    await writeFile(file, pem('ed25519').private);
    await expect(loadSigningKey(file)).resolves.toMatchObject({
      kid: expect.any(String) as string,
    });
  });

  it('indique comment créer la clé quand le fichier manque', async () => {
    await expect(loadSigningKey('/nulle/part/jwt-private.pem')).rejects.toThrow(/pnpm keys:jwt/);
  });
});
