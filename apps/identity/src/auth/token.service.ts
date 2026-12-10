import { Inject, Injectable } from '@nestjs/common';
import {
  Role,
  TOKEN_AUDIENCE,
  TOKEN_CLAIMS,
  TOKEN_ISSUER,
  type User,
} from '@posteit/contracts/identity';
import { SignJWT } from 'jose';

import { SIGNING_KEY, type SigningKey } from './signing-key.js';

/** Durée de vie d'un jeton d'accès : courte, le refresh token arrive en séance 4. */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;

/** Rôles qu'un jeton peut porter : jamais UNSPECIFIED ni une valeur hors de l'enum. */
const TOKEN_ROLES = new Set([Role.ROLE_ADMIN, Role.ROLE_CANDIDATE, Role.ROLE_RECRUITER]);

@Injectable()
export class TokenService {
  constructor(@Inject(SIGNING_KEY) private readonly key: SigningKey) {}

  /**
   * JWT EdDSA : sub = id de l'utilisateur, role = nom du rôle (ROLE_CANDIDATE…),
   * et, pour un recruteur, company_id et company_admin : la gateway les passe
   * aux services pour vérifier l'appartenance à l'entreprise.
   */
  async issueAccessToken(
    user: Pick<User, 'companyAdmin' | 'companyId' | 'id' | 'role'>,
  ): Promise<string> {
    // Seconde barrière, avant le guard de rôles de la gateway : un compte au rôle
    // invalide est une donnée corrompue, pas un utilisateur à laisser entrer.
    if (!TOKEN_ROLES.has(user.role)) throw new Error(`Rôle invalide pour un jeton : ${user.role}`);

    // Un recruteur sans entreprise (compte d'avant #128) reçoit un jeton sans
    // entreprise : les routes qui en exigent une le refuseront.
    const company =
      user.role === Role.ROLE_RECRUITER && user.companyId !== ''
        ? {
            [TOKEN_CLAIMS.companyAdmin]: user.companyAdmin,
            [TOKEN_CLAIMS.companyId]: user.companyId,
          }
        : {};

    return new SignJWT({ [TOKEN_CLAIMS.role]: Role[user.role], ...company })
      .setProtectedHeader({ alg: 'EdDSA', kid: this.key.kid, typ: 'JWT' })
      .setSubject(user.id)
      .setIssuer(TOKEN_ISSUER)
      .setAudience(TOKEN_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
      .sign(this.key.privateKey);
  }
}
