export interface GatewayConfig {
  /** Origine du front autorisée par CORS, par exemple http://127.0.0.1:5173. */
  frontOrigin: string;
  /** Adresse d'écoute : 127.0.0.1 en local, 0.0.0.0 dans un conteneur. */
  host: string;
  port: number;
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

export function loadConfig(env: NodeJS.ProcessEnv): GatewayConfig {
  return {
    frontOrigin: parseOrigin(env['FRONT_ORIGIN']),
    host: env['GATEWAY_HOST'] ?? '127.0.0.1',
    port: parsePort(env['GATEWAY_PORT']),
  };
}

function parseOrigin(raw: string | undefined): string {
  const value = raw === undefined || raw === '' ? 'http://127.0.0.1:5173' : raw;
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new ConfigError(`FRONT_ORIGIN n’est pas une URL valide : « ${value} ».`);
  }
  if (url.origin !== value) {
    throw new ConfigError(
      `FRONT_ORIGIN doit être une origine seule, sans chemin ni barre finale : « ${url.origin} ».`,
    );
  }

  return url.origin;
}

function parsePort(raw: string | undefined): number {
  if (raw === undefined || raw === '') return 3000;
  const port = Number(raw);

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new ConfigError(`GATEWAY_PORT doit être un port entre 1 et 65535, reçu « ${raw} ».`);
  }

  return port;
}
