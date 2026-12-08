import { calculateJwkThumbprint, exportJWK } from 'jose';
import { createPublicKey, type KeyObject } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { ConfigError } from '../config.js';

/** Clé de vérification des jetons d'accès, injectée sous ce jeton. */
export const VERIFICATION_KEY = Symbol('VERIFICATION_KEY');

export interface VerificationKey {
  /** Empreinte RFC 7638 : identity met la même dans l'en-tête de chaque jeton. */
  kid: string;
  publicKey: KeyObject;
}

export async function loadVerificationKey(file: string): Promise<VerificationKey> {
  let pem: string;

  try {
    pem = await readFile(file, 'utf8');
  } catch {
    throw new ConfigError(
      `JWT_PUBLIC_KEY_FILE : fichier illisible « ${file} ». Créer la paire avec \`pnpm keys:jwt\`.`,
    );
  }

  return verificationKeyFromPem(pem);
}

/** Même calcul du kid que signingKeyFromPem dans identity. */
export async function verificationKeyFromPem(pem: string): Promise<VerificationKey> {
  // createPublicKey accepterait aussi la clé privée, dont il dérive la publique :
  // la gateway tournerait alors avec la clé qui signe les jetons.
  if (pem.includes('PRIVATE KEY')) {
    throw new ConfigError(
      'JWT_PUBLIC_KEY_FILE contient une clé privée : la gateway n’a besoin que de la publique.',
    );
  }

  let publicKey: KeyObject;

  try {
    publicKey = createPublicKey(pem);
  } catch {
    throw new ConfigError('JWT_PUBLIC_KEY_FILE ne contient pas de clé publique PEM lisible.');
  }
  if (publicKey.asymmetricKeyType !== 'ed25519') {
    throw new ConfigError(
      `JWT_PUBLIC_KEY_FILE : clé Ed25519 attendue, reçu ${publicKey.asymmetricKeyType ?? 'inconnue'}.`,
    );
  }

  return { kid: await calculateJwkThumbprint(await exportJWK(publicKey)), publicKey };
}
