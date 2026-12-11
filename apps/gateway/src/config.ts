/** Seuils de la limitation du débit sur /auth, voir auth-throttle.ts. */
export interface AuthLimits {
  /** Connexions par minute pour un même couple adresse IP et email. */
  loginPerAccount: number;
  /** Connexions par minute pour une même adresse IP, tous emails confondus. */
  loginPerIp: number;
  /** Inscriptions par heure pour une même adresse IP. */
  registerPerIp: number;
}

/** Adresse d'offer en local, comme OFFER_GRPC_URL dans .env.example. */
export const DEFAULT_OFFER_GRPC_URL = '127.0.0.1:50052';

/** Adresse de profile en local, comme PROFILE_GRPC_URL dans .env.example. */
export const DEFAULT_PROFILE_GRPC_URL = '127.0.0.1:50054';

export const DEFAULT_AUTH_LIMITS: AuthLimits = {
  loginPerAccount: 5,
  loginPerIp: 20,
  registerPerIp: 10,
};

export interface GatewayConfig {
  authLimits: AuthLimits;
  /** Origine du front autorisée par CORS, par exemple http://127.0.0.1:5173. */
  frontOrigin: string;
  /** Adresse d'écoute : 127.0.0.1 en local, 0.0.0.0 dans un conteneur. */
  host: string;
  /** Adresse gRPC d'identity, au format hôte:port de @grpc/grpc-js. */
  identityGrpcUrl: string;
  /** Clé publique Ed25519 des jetons d'accès, créée par `pnpm keys:jwt`. */
  jwtPublicKeyFile: string;
  /** Adresse gRPC d'offer, au format hôte:port de @grpc/grpc-js. */
  offerGrpcUrl: string;
  port: number;
  /** Adresse gRPC de profile, au format hôte:port de @grpc/grpc-js. */
  profileGrpcUrl: string;
  /**
   * Nombre de proxys de confiance devant la gateway (réglage « trust proxy »
   * d'Express). 0 : l'adresse du client est celle de la connexion TCP, et
   * X-Forwarded-For est ignoré, car n'importe quel client peut l'écrire.
   * Derrière des proxys, la valeur doit être leur nombre exact : trop basse,
   * c'est l'IP du proxy qui est comptée (un compteur global) ; trop haute, le
   * client choisit l'IP sous laquelle il est compté. Jamais `true`, qui
   * accepterait n'importe quel X-Forwarded-For.
   */
  trustProxy: number;
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

/** Ligne écrite au démarrage : on voit tout de suite les seuils qui tournent. */
export function describeThrottling(
  config: Pick<GatewayConfig, 'authLimits' | 'trustProxy'>,
): string {
  const { loginPerAccount, loginPerIp, registerPerIp } = config.authLimits;

  return (
    `Limitation du débit sur /auth : connexion ${loginPerAccount}/min par IP et email, ` +
    `${loginPerIp}/min par IP ; inscription ${registerPerIp}/h par IP ; TRUST_PROXY=${config.trustProxy}.`
  );
}

export function loadConfig(env: NodeJS.ProcessEnv): GatewayConfig {
  return {
    authLimits: {
      loginPerAccount: parseCount(
        'AUTH_LOGIN_LIMIT_PER_ACCOUNT',
        env['AUTH_LOGIN_LIMIT_PER_ACCOUNT'],
        DEFAULT_AUTH_LIMITS.loginPerAccount,
      ),
      loginPerIp: parseCount(
        'AUTH_LOGIN_LIMIT_PER_IP',
        env['AUTH_LOGIN_LIMIT_PER_IP'],
        DEFAULT_AUTH_LIMITS.loginPerIp,
      ),
      registerPerIp: parseCount(
        'AUTH_REGISTER_LIMIT_PER_IP',
        env['AUTH_REGISTER_LIMIT_PER_IP'],
        DEFAULT_AUTH_LIMITS.registerPerIp,
      ),
    },
    frontOrigin: parseOrigin(env['FRONT_ORIGIN']),
    host: env['GATEWAY_HOST'] ?? '127.0.0.1',
    identityGrpcUrl: parseGrpcUrl('IDENTITY_GRPC_URL', env['IDENTITY_GRPC_URL'], '127.0.0.1:50051'),
    jwtPublicKeyFile: parseKeyFile(env['JWT_PUBLIC_KEY_FILE']),
    offerGrpcUrl: parseGrpcUrl('OFFER_GRPC_URL', env['OFFER_GRPC_URL'], DEFAULT_OFFER_GRPC_URL),
    port: parsePort(env['GATEWAY_PORT']),
    profileGrpcUrl: parseGrpcUrl(
      'PROFILE_GRPC_URL',
      env['PROFILE_GRPC_URL'],
      DEFAULT_PROFILE_GRPC_URL,
    ),
    trustProxy: parseTrustProxy(env['TRUST_PROXY']),
  };
}

/** Entier strictement positif : un seuil à 0 bloquerait toute la route. */
function parseCount(name: string, raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw === '') return fallback;
  const count = Number(raw);

  if (!Number.isSafeInteger(count) || count < 1) {
    throw new ConfigError(`${name} doit être un entier supérieur ou égal à 1, reçu « ${raw} ».`);
  }

  return count;
}

/** Format hôte:port de @grpc/grpc-js, sans schéma. */
function parseGrpcUrl(name: string, raw: string | undefined, fallback: string): string {
  if (raw === undefined || raw === '') return fallback;
  const match = /^[^:\s/]+:(\d+)$/.exec(raw);
  const port = Number(match?.[1]);

  if (match === null || port < 1 || port > 65_535) {
    throw new ConfigError(
      `${name} doit être de la forme hôte:port, par exemple ${fallback}, reçu « ${raw} ».`,
    );
  }

  return raw;
}

function parseKeyFile(raw: string | undefined): string {
  if (raw === undefined || raw === '') {
    throw new ConfigError(
      'JWT_PUBLIC_KEY_FILE est manquante : créer la paire avec `pnpm keys:jwt`, voir .env.example.',
    );
  }

  return raw;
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

function parseTrustProxy(raw: string | undefined): number {
  if (raw === undefined || raw === '') return 0;
  const hops = Number(raw);

  if (!Number.isSafeInteger(hops) || hops < 0) {
    throw new ConfigError(
      `TRUST_PROXY doit être un nombre de proxys (0 ou plus), reçu « ${raw} ».`,
    );
  }

  return hops;
}
