import { generateKeyPairSync, type KeyObject } from 'node:crypto';

import { type SigningKey, signingKeyFromPem } from '../src/auth/signing-key.js';

/** Paire de clés Ed25519 jetable, comme celle de `pnpm keys:jwt`. */
export async function testKeys(): Promise<{ publicKey: KeyObject; signingKey: SigningKey }> {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const pem = privateKey.export({ format: 'pem', type: 'pkcs8' });

  return { publicKey, signingKey: await signingKeyFromPem(pem) };
}
