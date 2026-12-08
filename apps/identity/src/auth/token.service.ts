import { Inject, Injectable } from '@nestjs/common';
import { Role } from '@posteit/contracts/identity';
import { SignJWT } from 'jose';

import { SIGNING_KEY, type SigningKey } from './signing-key.js';

/** Durée de vie d'un jeton d'accès : courte, le refresh token arrive en séance 4. */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const TOKEN_ISSUER = 'posteit-identity';
export const TOKEN_AUDIENCE = 'posteit-gateway';

/** Rôles qu'un jeton peut porter : jamais UNSPECIFIED ni une valeur hors de l'enum. */
const TOKEN_ROLES = new Set([Role.ROLE_ADMIN, Role.ROLE_CANDIDATE, Role.ROLE_RECRUITER]);

@Injectable()
export class TokenService {
  constructor(@Inject(SIGNING_KEY) private readonly key: SigningKey) {}

  /** JWT EdDSA : sub = id de l'utilisateur, role = nom du rôle (ROLE_CANDIDATE…). */
  async issueAccessToken(user: { id: string; role: Role }): Promise<string> {
    // Seconde barrière, avant le guard de rôles de la gateway : un compte au rôle
    // invalide est une donnée corrompue, pas un utilisateur à laisser entrer.
    if (!TOKEN_ROLES.has(user.role)) throw new Error(`Rôle invalide pour un jeton : ${user.role}`);

    return new SignJWT({ role: Role[user.role] })
      .setProtectedHeader({ alg: 'EdDSA', kid: this.key.kid, typ: 'JWT' })
      .setSubject(user.id)
      .setIssuer(TOKEN_ISSUER)
      .setAudience(TOKEN_AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
      .sign(this.key.privateKey);
  }
}
