export interface IdentityConfig {
  /** URL MongoDB de la base identity, à laquelle aucun autre service n'accède. */
  databaseUrl: string;
  /** Adresse d'écoute gRPC : 127.0.0.1:50051 en local, 0.0.0.0:50051 en conteneur. */
  grpcUrl: string;
  /** Clé privée Ed25519 (PEM) qui signe les jetons d'accès : `pnpm keys:jwt`. */
  jwtPrivateKeyFile: string;
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

export function loadConfig(env: NodeJS.ProcessEnv): IdentityConfig {
  return {
    databaseUrl: parseDatabaseUrl(env['IDENTITY_DB_URL']),
    grpcUrl: parseGrpcUrl(env['IDENTITY_GRPC_URL']),
    jwtPrivateKeyFile: parseKeyFile(env['JWT_PRIVATE_KEY_FILE']),
  };
}

function parseDatabaseUrl(raw: string | undefined): string {
  if (raw === undefined || raw === '') {
    throw new ConfigError(
      'IDENTITY_DB_URL est manquante, par exemple mongodb://127.0.0.1:27018/identity.',
    );
  }

  // Pas de new URL() : il refuse les replica sets (mongodb://h1:27017,h2:27017/base).
  if (!/^mongodb(?:\+srv)?:\/\/[^\s/]+/.test(raw)) {
    throw new ConfigError(
      'IDENTITY_DB_URL doit commencer par mongodb:// ou mongodb+srv://, suivi des hôtes.',
    );
  }
  // Sans nom de base, Mongo écrirait dans « test » sans rien dire.
  if (!/^mongodb(?:\+srv)?:\/\/[^\s/]+\/[^\s/?]+/.test(raw)) {
    throw new ConfigError('IDENTITY_DB_URL doit nommer la base, par exemple …:27018/identity.');
  }

  return raw;
}

/** Format host:port de @grpc/grpc-js, sans schéma. */
function parseGrpcUrl(raw: string | undefined): string {
  if (raw === undefined || raw === '') return '127.0.0.1:50051';
  const match = /^[^:\s/]+:(\d+)$/.exec(raw);
  const port = Number(match?.[1]);

  if (match === null || port < 1 || port > 65_535) {
    throw new ConfigError(
      `IDENTITY_GRPC_URL doit être de la forme hôte:port, par exemple 127.0.0.1:50051, reçu « ${raw} ».`,
    );
  }

  return raw;
}

/** Chemin seul : le fichier est lu et vérifié au démarrage, par loadSigningKey. */
function parseKeyFile(raw: string | undefined): string {
  if (raw === undefined || raw === '') {
    throw new ConfigError(
      'JWT_PRIVATE_KEY_FILE est manquante : créer la paire avec `pnpm keys:jwt`, voir .env.example.',
    );
  }

  return raw;
}
