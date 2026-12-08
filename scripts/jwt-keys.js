// Crée la paire de clés Ed25519 des jetons d'accès, dans .secrets/ (ignoré par
// Git) : identity signe avec la clé privée, la gateway vérifie avec la publique.
// Ne remplace jamais une clé : pour en changer, supprimer les deux fichiers,
// sinon la clé privée et la clé publique ne formeraient plus une paire.
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import process from 'node:process';

const DIRECTORY = '.secrets';
const PRIVATE_FILE = `${DIRECTORY}/jwt-private.pem`;
const PUBLIC_FILE = `${DIRECTORY}/jwt-public.pem`;

const existing = [PRIVATE_FILE, PUBLIC_FILE].filter((file) => existsSync(file));

if (existing.length > 0) {
  process.stderr.write(
    `${existing.join(' et ')} existe déjà : rien n'est créé. Pour changer de clés, ` +
      `supprimer ${PRIVATE_FILE} et ${PUBLIC_FILE}, puis relancer.\n`,
  );
  process.exitCode = 1;
} else {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519', {
    privateKeyEncoding: { format: 'pem', type: 'pkcs8' },
    publicKeyEncoding: { format: 'pem', type: 'spki' },
  });

  mkdirSync(DIRECTORY, { mode: 0o700, recursive: true });
  // Lisible par son seul propriétaire ; « wx » refuse d'écraser un fichier.
  writeFileSync(PRIVATE_FILE, privateKey, { flag: 'wx', mode: 0o600 });
  writeFileSync(PUBLIC_FILE, publicKey, { flag: 'wx', mode: 0o644 });
  process.stdout.write(`Clés créées : ${PRIVATE_FILE} (identity), ${PUBLIC_FILE} (gateway).\n`);
}
