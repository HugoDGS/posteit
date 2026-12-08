import { calculateJwkThumbprint, exportJWK } from 'jose';
import { createPrivateKey, createPublicKey, type KeyObject } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { ConfigError } from '../config.js';

/** Clé de signature des jetons d'accès, injectée sous ce jeton. */
export const SIGNING_KEY = Symbol('SIGNING_KEY');

export interface SigningKey {
  /** Empreinte RFC 7638 de la clé publique, mise dans l'en-tête de chaque jeton. */
  kid: string;
  privateKey: KeyObject;
}

export async function loadSigningKey(file: string): Promise<SigningKey> {
  let pem: string;

  try {
    pem = await readFile(file, 'utf8');
  } catch {
    throw new ConfigError(
      `JWT_PRIVATE_KEY_FILE : fichier illisible « ${file} ». Créer la paire avec \`pnpm keys:jwt\`.`,
    );
  }

  return signingKeyFromPem(pem);
}

/**
 * Crée la clé à partir d'un PEM Ed25519 (PKCS #8). Le kid est calculé, pas
 * configuré : la gateway le recalcule depuis la clé publique, et une nouvelle
 * paire de clés a forcément un nouveau kid. Les messages ne citent jamais la clé.
 */
export async function signingKeyFromPem(pem: string): Promise<SigningKey> {
  let privateKey: KeyObject;

  try {
    privateKey = createPrivateKey(pem);
  } catch {
    throw new ConfigError('JWT_PRIVATE_KEY_FILE ne contient pas de clé privée PEM lisible.');
  }
  if (privateKey.asymmetricKeyType !== 'ed25519') {
    throw new ConfigError(
      `JWT_PRIVATE_KEY_FILE : clé Ed25519 attendue, reçu ${privateKey.asymmetricKeyType ?? 'inconnue'}.`,
    );
  }

  const kid = await calculateJwkThumbprint(await exportJWK(createPublicKey(privateKey)));

  return { kid, privateKey };
}
