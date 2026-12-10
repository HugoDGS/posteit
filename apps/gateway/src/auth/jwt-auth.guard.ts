import {
  applyDecorators,
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiBearerAuth, ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { TOKEN_AUDIENCE, TOKEN_CLAIMS, TOKEN_ISSUER } from '@posteit/contracts/identity';
import { jwtVerify } from 'jose';

import type { RoleName } from './auth.dto.js';

import { VERIFICATION_KEY, type VerificationKey } from './verification-key.js';

/** Utilisateur authentifié, tiré du jeton : posé sur la requête par le guard. */
export interface AuthUser {
  /** Admin de son entreprise ; toujours false sans entreprise. */
  companyAdmin: boolean;
  /** Entreprise d'un recruteur, à passer aux services ; absente sinon. */
  companyId?: string;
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
const ROLES = Symbol('roles');

/**
 * Route ouverte sans jeton. Toutes les autres l'exigent.
 * Sans effet si la route a aussi @Roles(), sur elle ou sur sa classe : les rôles
 * l'emportent, pour qu'un mélange des deux ferme la route au lieu de l'ouvrir.
 */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * Route réservée à ces rôles : un jeton valide d'un autre rôle donne 403.
 * Admin n'a aucun droit implicite : il doit être listé. Swagger affiche les
 * rôles admis dans la réponse 403.
 */
export const Roles = (...roles: [RoleName, ...RoleName[]]) =>
  applyDecorators(
    SetMetadata(ROLES, roles),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: 'Jeton d’accès manquant, invalide ou expiré.' }),
    ApiForbiddenResponse({ description: `Réservée aux rôles : ${roles.join(', ')}.` }),
  );

/** L'utilisateur du jeton, dans un contrôleur. */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<AuthRequest>().user,
);

/**
 * Guard global : toute route exige un jeton d'accès valide, sauf @Public(),
 * et un des rôles de @Roles() s'il y en a.
 * Toutes les erreurs donnent le même 401, sans dire ce qui cloche.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(VERIFICATION_KEY) private readonly key: VerificationKey,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, targets);
    const roles = this.reflector.getAllAndOverride<RoleName[] | undefined>(ROLES, targets);

    // Échec fermé : @Public() combiné à @Roles() exige quand même le jeton et le rôle.
    if (isPublic === true && roles === undefined) return true;

    const request = context.switchToHttp().getRequest<AuthRequest>();

    // 401 avant 403 : on ne dit rien des rôles à qui n'a pas de jeton valide.
    request.user = await this.verify(request.headers.authorization);

    if (roles !== undefined && !roles.includes(request.user.role)) {
      throw new ForbiddenException('Votre rôle ne donne pas accès à cette ressource.');
    }

    return true;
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
      const role = TOKEN_ROLES.get(payload[TOKEN_CLAIMS.role]);

      if (protectedHeader.kid !== this.key.kid || role === undefined || payload.sub === undefined) {
        throw new Error('jeton incomplet');
      }

      return { id: payload.sub, role, ...companyOf(payload, role) };
    } catch {
      throw new UnauthorizedException('Jeton d’accès manquant, invalide ou expiré.');
    }
  }
}

const OBJECT_ID = /^[\da-f]{24}$/;

/**
 * Entreprise du jeton. Une entreprise mal formée, ou portée par un autre rôle
 * qu'un recruteur, rend tout le jeton invalide : il ne vient pas d'identity.
 */
function companyOf(
  payload: Record<string, unknown>,
  role: RoleName,
): Pick<AuthUser, 'companyAdmin' | 'companyId'> {
  const companyId = payload[TOKEN_CLAIMS.companyId];
  const companyAdmin = payload[TOKEN_CLAIMS.companyAdmin];

  if (companyId === undefined && companyAdmin === undefined) return { companyAdmin: false };
  if (
    role !== 'recruiter' ||
    typeof companyId !== 'string' ||
    !OBJECT_ID.test(companyId) ||
    typeof companyAdmin !== 'boolean'
  ) {
    throw new Error('entreprise invalide');
  }

  return { companyAdmin, companyId };
}
