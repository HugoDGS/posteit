import { generateKeyPairSync, type KeyObject } from 'node:crypto';

import { type VerificationKey, verificationKeyFromPem } from '../src/auth/verification-key.js';

export interface TestKeys {
  privateKey: KeyObject;
  verificationKey: VerificationKey;
}

/** Une paire Ed25519 neuve, comme celle de `pnpm keys:jwt`. */
export async function createTestKeys(): Promise<TestKeys> {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const pem = publicKey.export({ format: 'pem', type: 'spki' });

  return { privateKey, verificationKey: await verificationKeyFromPem(pem) };
}
