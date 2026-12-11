import { TOKEN_AUDIENCE, TOKEN_ISSUER } from '@posteit/contracts/identity';
import { SignJWT } from 'jose';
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

/** Un jeton comme ceux d'identity ; chaque test en change une partie. */
export function signAccessToken(
  keys: TestKeys,
  changes: {
    audience?: string;
    claims?: Record<string, unknown>;
    expiresIn?: string;
    issuer?: string;
    kid?: string;
    subject?: string;
  } = {},
): Promise<string> {
  return new SignJWT({ role: 'ROLE_CANDIDATE', ...changes.claims })
    .setProtectedHeader({ alg: 'EdDSA', kid: changes.kid ?? keys.verificationKey.kid, typ: 'JWT' })
    .setSubject(changes.subject ?? '6b17d8f55a4f89216edec419')
    .setIssuer(changes.issuer ?? TOKEN_ISSUER)
    .setAudience(changes.audience ?? TOKEN_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(changes.expiresIn ?? '15m')
    .sign(keys.privateKey);
}
