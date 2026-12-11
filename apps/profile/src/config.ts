export interface ProfileConfig {
  /** URL MongoDB de la base profile, à laquelle aucun autre service n'accède. */
  databaseUrl: string;
  /** Adresse d'écoute gRPC : 127.0.0.1:50054 en local, 0.0.0.0:50054 en conteneur. */
  grpcUrl: string;
  /** URL Redis des queues BullMQ : profile y met l'analyse de chaque CV déposé (cv-parsing). */
  redisUrl: string;
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

export function loadConfig(env: NodeJS.ProcessEnv): ProfileConfig {
  return {
    databaseUrl: parseDatabaseUrl(env['PROFILE_DB_URL']),
    grpcUrl: parseGrpcUrl(env['PROFILE_GRPC_URL']),
    redisUrl: parseRedisUrl(env['REDIS_URL']),
  };
}

function parseDatabaseUrl(raw: string | undefined): string {
  if (raw === undefined || raw === '') {
    throw new ConfigError(
      'PROFILE_DB_URL est manquante, par exemple mongodb://127.0.0.1:27021/profile.',
    );
  }

  // Pas de new URL() : il refuse les replica sets (mongodb://h1:27017,h2:27017/base).
  if (!/^mongodb(?:\+srv)?:\/\/[^\s/]+/.test(raw)) {
    throw new ConfigError(
      'PROFILE_DB_URL doit commencer par mongodb:// ou mongodb+srv://, suivi des hôtes.',
    );
  }
  // Sans nom de base, Mongo écrirait dans « test » sans rien dire.
  if (!/^mongodb(?:\+srv)?:\/\/[^\s/]+\/[^\s/?]+/.test(raw)) {
    throw new ConfigError('PROFILE_DB_URL doit nommer la base, par exemple …:27021/profile.');
  }

  return raw;
}

/** Format host:port de @grpc/grpc-js, sans schéma. */
function parseGrpcUrl(raw: string | undefined): string {
  if (raw === undefined || raw === '') return '127.0.0.1:50054';
  const match = /^[^:\s/]+:(\d+)$/.exec(raw);
  const port = Number(match?.[1]);

  if (match === null || port < 1 || port > 65_535) {
    throw new ConfigError(
      `PROFILE_GRPC_URL doit être de la forme hôte:port, par exemple 127.0.0.1:50054, reçu « ${raw} ».`,
    );
  }

  return raw;
}

/** redis:// ou rediss://, avec utilisateur, mot de passe et numéro de base au besoin. */
function parseRedisUrl(raw: string | undefined): string {
  if (raw === undefined || raw === '') {
    throw new ConfigError('REDIS_URL est manquante, par exemple redis://127.0.0.1:6379.');
  }
  if (!/^rediss?:\/\/[^\s/]+(?:\/\d+)?$/.test(raw)) {
    throw new ConfigError('REDIS_URL doit être de la forme redis://hôte:port[/base].');
  }

  return raw;
}
