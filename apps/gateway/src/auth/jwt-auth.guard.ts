import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TOKEN_AUDIENCE, TOKEN_ISSUER } from '@posteit/contracts/identity';
import { jwtVerify } from 'jose';

import type { RoleName } from './auth.dto.js';

import { VERIFICATION_KEY, type VerificationKey } from './verification-key.js';

/** Utilisateur authentifié, tiré du jeton : posé sur la requête par le guard. */
export interface AuthUser {
  id: string;
  role: RoleName;
}

interface AuthRequest {
  headers: { authorization?: string };
  user?: AuthUser;
}

const TOKEN_ROLES = new Map<unknown, RoleName>([
  ['ROLE_ADMIN', 'admin'],
  ['ROLE_CANDIDATE', 'candidate'],
  ['ROLE_RECRUITER', 'recruiter'],
]);
const IS_PUBLIC = Symbol('isPublic');

/** Route ouverte sans jeton. Toutes les autres l'exigent. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** L'utilisateur du jeton, dans un contrôleur. */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<AuthRequest>().user,
);

/**
 * Guard global : toute route exige un jeton d'accès valide, sauf @Public().
 * Toutes les erreurs donnent le même 401, sans dire ce qui cloche.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(VERIFICATION_KEY) private readonly key: VerificationKey,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic === true) return true;

    const request = context.switchToHttp().getRequest<AuthRequest>();

    request.user = await this.verify(request.headers.authorization);

    return request.user.id !== '';
  }

  private async verify(header: string | undefined): Promise<AuthUser> {
    // Schéma insensible à la casse (RFC 7235, § 2.1) : « bearer » est accepté.
    const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(header ?? '')?.[1];

    try {
      if (token === undefined) throw new Error('jeton absent');

      // L'algorithme est imposé : un jeton « none » ou HS256 est refusé, quel
      // que soit son en-tête (confusion d'algorithme).
      const { payload, protectedHeader } = await jwtVerify(token, this.key.publicKey, {
        algorithms: ['EdDSA'],
        audience: TOKEN_AUDIENCE,
        issuer: TOKEN_ISSUER,
        requiredClaims: ['exp', 'iat', 'sub'],
      });
      const role = TOKEN_ROLES.get(payload['role']);

      if (protectedHeader.kid !== this.key.kid || role === undefined || payload.sub === undefined) {
        throw new Error('jeton incomplet');
      }

      return { id: payload.sub, role };
    } catch {
      throw new UnauthorizedException('Jeton d’accès manquant, invalide ou expiré.');
    }
  }
}
