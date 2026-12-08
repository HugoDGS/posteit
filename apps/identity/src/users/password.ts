import { randomBytes, scrypt, type ScryptOptions, timingSafeEqual } from 'node:crypto';

/**
 * Hachage des mots de passe avec scrypt de node:crypto : aucune dépendance, et
 * pas la limite de 72 octets de bcrypt, qui ignore la suite sans erreur.
 *
 * Paramètres minimaux recommandés par l'OWASP : N = 2^17, r = 8, p = 1, soit
 * 128 Mio de mémoire par calcul. Ils sont écrits dans chaque hash : on pourra
 * les relever sans invalider les mots de passe existants.
 *
 * Le mot de passe est normalisé en NFKC, comme le recommande le NIST
 * (SP 800-63B) : un mot de passe tapé en caractères pleine largeur reste le
 * même. Ce choix ne figure pas dans le hash : il ne peut plus changer une fois
 * des comptes créés.
 */
export interface ScryptParameters {
  blockSize: number;
  cost: number;
  parallelization: number;
}

export const DEFAULT_PARAMETERS: ScryptParameters = {
  blockSize: 8,
  cost: 2 ** 17,
  parallelization: 1,
};

const KEY_LENGTH = 32;
const SALT_LENGTH = 16;
const PREFIX = 'scrypt';

/** Rend `scrypt$N$r$p$sel$clé`, sel et clé en base64url. */
export async function hashPassword(
  password: string,
  parameters: ScryptParameters = DEFAULT_PARAMETERS,
): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const key = await derive(password, salt, parameters);
  const { blockSize, cost, parallelization } = parameters;

  return [
    PREFIX,
    cost,
    blockSize,
    parallelization,
    salt.toString('base64url'),
    key.toString('base64url'),
  ].join('$');
}

/**
 * Compare en temps constant. Un hash mal formé rend false plutôt qu'une
 * erreur : la connexion répondra « identifiants invalides », comme pour un
 * mauvais mot de passe.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');

  if (parts.length !== 6 || parts[0] !== PREFIX) return false;
  // Un paramètre illisible donne NaN : scrypt lève une erreur, rattrapée plus bas.
  const [cost = Number.NaN, blockSize = Number.NaN, parallelization = Number.NaN] = parts
    .slice(1, 4)
    .map(Number);
  const salt = Buffer.from(parts[4] ?? '', 'base64url');
  const expected = Buffer.from(parts[5] ?? '', 'base64url');

  if (salt.length !== SALT_LENGTH || expected.length !== KEY_LENGTH) return false;
  // Plafond : un document corrompu avec N = 2^20 ferait allouer 1 Gio.
  if (
    cost > DEFAULT_PARAMETERS.cost ||
    blockSize > DEFAULT_PARAMETERS.blockSize ||
    parallelization > DEFAULT_PARAMETERS.parallelization
  ) {
    return false;
  }

  try {
    const key = await derive(password, salt, { blockSize, cost, parallelization });

    return timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

function derive(password: string, salt: Buffer, parameters: ScryptParameters): Promise<Buffer> {
  const options: ScryptOptions = {
    blockSize: parameters.blockSize,
    cost: parameters.cost,
    // Mémoire utilisée : 128 × N × r octets. La limite par défaut (32 Mio) est trop basse.
    maxmem: 256 * parameters.cost * parameters.blockSize,
    parallelization: parameters.parallelization,
  };

  return new Promise((resolve, reject) => {
    scrypt(password.normalize('NFKC'), salt, KEY_LENGTH, options, (error, key) => {
      if (error === null) resolve(key);
      else reject(error);
    });
  });
}
