import type { ServerResponse } from 'node:http';

import { type ExecutionContext, Injectable } from '@nestjs/common';
import {
  normalizeIp,
  SkipThrottle,
  ThrottlerGuard,
  type ThrottlerLimitDetail,
  type ThrottlerModuleOptions,
} from '@nestjs/throttler';

import type { AuthLimits } from '../config.js';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

const LOGIN_PER_ACCOUNT = 'login-per-account';
const LOGIN_PER_IP = 'login-per-ip';
const REGISTER_PER_IP = 'register-per-ip';

/** Même message quel que soit le compteur atteint : il ne dit pas si l'email existe. */
export const TOO_MANY_ATTEMPTS = 'Trop de tentatives : réessayer plus tard.';

interface AuthRequest {
  body?: unknown;
  ip?: string;
}

/**
 * Limitation du débit des routes /auth, contre le bourrage d'identifiants et
 * les inscriptions en masse :
 * - connexion : 5 par minute pour un couple IP et email, 20 par minute par IP ;
 * - inscription : 10 par heure par IP.
 *
 * Jamais de compteur par email seul : n'importe qui pourrait bloquer le compte
 * d'un autre. Les compteurs sont en mémoire (ThrottlerStorage par défaut) : ils
 * valent pour une seule instance de la gateway, et repartent de zéro à son
 * redémarrage. Les clés sont hachées : ni l'email ni l'IP n'y sont en clair.
 */
export function authThrottlerOptions(limits: AuthLimits): ThrottlerModuleOptions {
  return {
    errorMessage: TOO_MANY_ATTEMPTS,
    // Les en-têtes de la bibliothèque sont suffixés du nom du compteur
    // (Retry-After-login-per-ip…) : AuthThrottlerGuard pose un Retry-After seul.
    setHeaders: false,
    throttlers: [
      {
        getTracker: (request) => `${ipOf(request)} ${emailOf(request)}`,
        limit: limits.loginPerAccount,
        name: LOGIN_PER_ACCOUNT,
        ttl: MINUTE_MS,
      },
      { getTracker: ipOf, limit: limits.loginPerIp, name: LOGIN_PER_IP, ttl: MINUTE_MS },
      { getTracker: ipOf, limit: limits.registerPerIp, name: REGISTER_PER_IP, ttl: HOUR_MS },
    ],
  };
}

/**
 * Une route de AuthController sans l'un de ces décorateurs passe par les trois
 * compteurs : un oubli limite trop, jamais pas assez.
 */
export const LoginThrottle = (): ClassDecorator & MethodDecorator =>
  SkipThrottle({ [REGISTER_PER_IP]: true });

export const RegisterThrottle = (): ClassDecorator & MethodDecorator =>
  SkipThrottle({ [LOGIN_PER_ACCOUNT]: true, [LOGIN_PER_IP]: true });

@Injectable()
export class AuthThrottlerGuard extends ThrottlerGuard {
  protected override async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    // RFC 9110, § 10.2.3 : délai en secondes avant de réessayer.
    context
      .switchToHttp()
      .getResponse<ServerResponse>()
      .setHeader('Retry-After', String(Math.max(1, detail.timeToBlockExpire)));
    await super.throwThrottlingException(context, detail);
  }
}

/**
 * Le guard passe avant la validation du corps : un email absent ou d'un autre
 * type donne une clé neutre, qui compte quand même. La casse et les espaces ne
 * créent pas de nouveau compteur.
 */
function emailOf(request: AuthRequest): string {
  const email = (request.body as undefined | { email?: unknown })?.email;

  return typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : '';
}

/** Une IPv6 compte pour son préfixe /64, que son titulaire contrôle en entier. */
function ipOf(request: AuthRequest): string {
  return request.ip === undefined ? 'inconnue' : normalizeIp(request.ip);
}
