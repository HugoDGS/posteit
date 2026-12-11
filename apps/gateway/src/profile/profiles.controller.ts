import { Controller, Get, Inject } from '@nestjs/common';
import {
  ApiGatewayTimeoutResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { type ProfileServiceClient } from '@posteit/contracts/profile';

import { type AuthUser, CurrentUser, Roles } from '../auth/jwt-auth.guard.js';
import { call } from '../grpc/call.js';
import { PROFILE } from './profile.client.js';
import { ProfileDto, toProfileDto } from './profile.dto.js';

/**
 * Le profil du candidat connecté. L'identifiant vient du jeton, jamais de
 * l'URL : un candidat ne peut lire ni modifier que le sien, et un recruteur
 * aucun (403, critère de #77).
 */
@ApiGatewayTimeoutResponse({ description: 'profile ne répond pas à temps.' })
@ApiTags('profil')
@Controller('profiles')
@Roles('candidate')
export class ProfilesController {
  constructor(@Inject(PROFILE) private readonly profiles: ProfileServiceClient) {}

  @ApiNotFoundResponse({ description: 'Le candidat n’a pas encore enregistré de profil.' })
  @ApiOkResponse({ type: ProfileDto })
  @Get('me')
  async getMine(@CurrentUser() user: AuthUser): Promise<ProfileDto> {
    const { profile } = await call(this.profiles.getProfile({ userId: user.id }));

    return toProfileDto(profile);
  }
}
