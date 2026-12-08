// Crée la paire de clés Ed25519 des jetons d'accès, dans .secrets/ (ignoré par
// Git) : identity signe avec la clé privée, la gateway vérifie avec la publique.
// Ne remplace jamais une clé existante : la supprimer d'abord pour en changer.
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import process from 'node:process';

const DIRECTORY = '.secrets';
const PRIVATE_FILE = `${DIRECTORY}/jwt-private.pem`;
const PUBLIC_FILE = `${DIRECTORY}/jwt-public.pem`;

if (existsSync(PRIVATE_FILE)) {
  process.stderr.write(`${PRIVATE_FILE} existe déjà : rien n'est remplacé.\n`);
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
