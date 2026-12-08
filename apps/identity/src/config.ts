export interface IdentityConfig {
  /** URL MongoDB de la base identity, à laquelle aucun autre service n'accède. */
  databaseUrl: string;
  /** Adresse d'écoute gRPC : 127.0.0.1:50051 en local, 0.0.0.0:50051 en conteneur. */
  grpcUrl: string;
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

export function loadConfig(env: NodeJS.ProcessEnv): IdentityConfig {
  return {
    databaseUrl: parseDatabaseUrl(env['IDENTITY_DB_URL']),
    grpcUrl: parseGrpcUrl(env['IDENTITY_GRPC_URL']),
  };
}

function parseDatabaseUrl(raw: string | undefined): string {
  if (raw === undefined || raw === '') {
    throw new ConfigError(
      'IDENTITY_DB_URL est manquante, par exemple mongodb://127.0.0.1:27018/identity.',
    );
  }

  let url: URL;

  try {
    url = new URL(raw);
  } catch {
    throw new ConfigError('IDENTITY_DB_URL n’est pas une URL valide.');
  }
  if (url.protocol !== 'mongodb:' && url.protocol !== 'mongodb+srv:') {
    throw new ConfigError('IDENTITY_DB_URL doit commencer par mongodb:// ou mongodb+srv://.');
  }
  // Sans nom de base, Mongo écrirait dans « test » sans rien dire.
  if (url.pathname.length <= 1) {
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
