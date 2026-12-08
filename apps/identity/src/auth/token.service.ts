import { Inject, Injectable } from '@nestjs/common';
import { Role } from '@posteit/contracts/identity';
import { SignJWT } from 'jose';

import { SIGNING_KEY, type SigningKey } from './signing-key.js';

/** Durée de vie d'un jeton d'accès : courte, le refresh token arrive en séance 4. */
export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const TOKEN_ISSUER = 'posteit-identity';
export const TOKEN_AUDIENCE = 'posteit-gateway';

@Injectable()
export class TokenService {
  constructor(@Inject(SIGNING_KEY) private readonly key: SigningKey) {}

  /** JWT EdDSA : sub = id de l'utilisateur, role = nom du rôle (ROLE_CANDIDATE…). */
  issueAccessToken(user: { id: string; role: Role }): Promise<string> {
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
