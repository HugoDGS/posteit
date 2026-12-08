import { ConsoleLogger, type ConsoleLoggerOptions, type LogLevel } from '@nestjs/common';

export const REDACTED = '[REDACTED]';

/**
 * Propriétés masquées à toute profondeur dans les objets journalisés. NestJS
 * compare les noms sans tenir compte de la casse, mais en entier : chaque
 * variante doit être listée.
 */
export const SENSITIVE_KEYS: readonly string[] = [
  'access_token',
  'accessToken',
  'apiKey',
  'authorization',
  'cookie',
  'currentPassword',
  'jwt',
  'newPassword',
  'password',
  'passwordHash',
  'refresh_token',
  'refreshToken',
  'resetToken',
  'secret',
  'set-cookie',
  'token',
];

/** `Bearer <jeton>`, dans un en-tête recopié dans un message. */
const BEARER = /\bBearer\s+[\w.~+/-]+=*/gi;
/** Un JWT : trois parties base64url, la première étant un en-tête JSON (`{"` → `eyJ`). */
const JWT = /\beyJ[\w-]*\.[\w-]+\.[\w-]*/g;
/** `user:motdepasse@` dans une URL de connexion (Mongo, Redis). */
const URL_CREDENTIALS = /(\b[a-z][\d+.a-z-]*:\/\/[^\s/:@]+:)[^\s/@]+@/gi;
/**
 * `password=…` dans une URL, `"token": "…"` dans du JSON, `MONGO_PASSWORD=…`
 * dans une variable d'environnement : pas de \b au début, pour garder le
 * préfixe.
 */
const KEY_VALUE =
  /(password|passwd|pwd|secret|token|access_token|refresh_token|api_?key)("?\s*[:=]\s*"?)[^\s"&,;}]+/gi;

/**
 * Logger de toutes les apps : celui de NestJS, qui masque déjà les propriétés
 * de SENSITIVE_KEYS dans les objets, complété pour les textes (messages, pile
 * d'une erreur), que NestJS écrit tels quels.
 *
 * ```ts
 * const app = await NestFactory.create(AppModule, { bufferLogs: true });
 * app.useLogger(new SafeLogger());
 * ```
 */
export class SafeLogger extends ConsoleLogger {
  constructor(context?: string, options: ConsoleLoggerOptions = {}) {
    const withRedaction: ConsoleLoggerOptions = {
      ...options,
      redact: { censor: REDACTED, paths: [...SENSITIVE_KEYS] },
    };

    if (context === undefined) super(withRedaction);
    else super(context, withRedaction);
  }

  protected override printMessages(
    messages: unknown[],
    context?: string,
    logLevel?: LogLevel,
    writeStreamType?: 'stderr' | 'stdout',
    errorStack?: unknown,
    params?: Record<string, unknown>,
  ): void {
    // La pile passée à logger.error(message, stack) n'est pas un message :
    // NestJS ne la fait pas passer par redact(). Elle est écrite ici en JSON,
    // par printStackTrace() en texte.
    const stack = typeof errorStack === 'string' ? maskSecrets(errorStack) : errorStack;

    super.printMessages(messages, context, logLevel, writeStreamType, stack, params);
  }

  // Typée string par NestJS, mais appelée avec undefined quand l'erreur n'a
  // pas de pile, ce que NestJS ignore : un logger ne doit jamais lever.
  protected override printStackTrace(stack: string | undefined): void {
    if (stack !== undefined) super.printStackTrace(maskSecrets(stack));
  }

  protected override redact(value: unknown): unknown {
    const redacted = super.redact(value);

    if (typeof redacted === 'string') return maskSecrets(redacted);
    if (redacted instanceof Error) return maskError(redacted);

    return redacted;
  }
}

/**
 * Masque les secrets reconnaissables dans un texte : jetons Bearer, JWT, mot
 * de passe d'une URL et valeurs nommées comme un mot de passe ou un jeton.
 */
export function maskSecrets(text: string): string {
  return text
    .replaceAll(BEARER, `Bearer ${REDACTED}`)
    .replaceAll(JWT, REDACTED)
    .replaceAll(URL_CREDENTIALS, `$1${REDACTED}@`)
    .replaceAll(KEY_VALUE, `$1$2${REDACTED}`);
}

/**
 * Copie d'une erreur dont le message et la pile sont masqués. L'original n'est
 * pas modifié : il peut encore servir à l'appelant.
 */
function maskError(error: Error): Error {
  const copy = Object.create(
    Object.getPrototypeOf(error) as object,
    Object.getOwnPropertyDescriptors(error),
  ) as Error;

  copy.message = maskSecrets(error.message);
  if (error.stack !== undefined) copy.stack = maskSecrets(error.stack);

  return copy;
}
