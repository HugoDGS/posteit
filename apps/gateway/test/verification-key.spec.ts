import { createPublicKey, generateKeyPairSync } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { loadVerificationKey, verificationKeyFromPem } from '../src/auth/verification-key.js';
import { ConfigError } from '../src/config.js';

// Clé publique Ed25519 de la RFC 8037 (annexe A.2) et son empreinte RFC 7638 (A.3).
const RFC_8037_PEM = createPublicKey({
  format: 'jwk',
  key: { crv: 'Ed25519', kty: 'OKP', x: '11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo' },
}).export({ format: 'pem', type: 'spki' });
const RFC_8037_KID = 'kPrK_qmxVWaYVA9wwBF6Iuo3vVzz7TxHCTwXBygrS4k';

describe('clé de vérification des jetons', () => {
  let directory: string;

  beforeAll(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'gateway-key-'));
  });

  afterAll(async () => {
    await rm(directory, { force: true, recursive: true });
  });

  it('calcule le kid de la RFC 8037, comme identity', async () => {
    const file = path.join(directory, 'jwt-public.pem');

    await writeFile(file, RFC_8037_PEM);
    await expect(loadVerificationKey(file)).resolves.toMatchObject({ kid: RFC_8037_KID });
  });

  it('refuse un fichier absent, en citant la commande qui le crée', async () => {
    await expect(loadVerificationKey(path.join(directory, 'absent.pem'))).rejects.toThrow(
      /pnpm keys:jwt/,
    );
  });

  it('refuse un fichier qui n’est pas une clé PEM', async () => {
    await expect(verificationKeyFromPem('pas une clé')).rejects.toBeInstanceOf(ConfigError);
  });

  it('refuse la clé privée, que Node accepterait en dérivant la publique', async () => {
    const { privateKey } = generateKeyPairSync('ed25519');
    const pem = privateKey.export({ format: 'pem', type: 'pkcs8' });

    await expect(verificationKeyFromPem(pem)).rejects.toThrow(/contient une clé privée/);
  });

  it('refuse une autre clé qu’Ed25519', async () => {
    const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pem = publicKey.export({ format: 'pem', type: 'spki' });

    await expect(verificationKeyFromPem(pem)).rejects.toThrow(/Ed25519 attendue, reçu rsa/);
  });
});
