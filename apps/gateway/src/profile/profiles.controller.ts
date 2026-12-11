import { Body, Controller, Get, Inject, Put } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiGatewayTimeoutResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { type ProfileServiceClient } from '@posteit/contracts/profile';

import { type AuthUser, CurrentUser, Roles } from '../auth/jwt-auth.guard.js';
import { call } from '../grpc/call.js';
import { PROFILE } from './profile.client.js';
import {
  ProfileDto,
  toProfileDto,
  toUpsertProfileRequest,
  UpsertProfileDto,
} from './profile.dto.js';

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

  /** Crée le profil ou le remplace entièrement : un champ omis est refusé, une liste vide le vide. */
  @ApiBadRequestResponse({
    description: 'Champ manquant, invalide ou inconnu, ou commune inconnue.',
  })
  @ApiOkResponse({ type: ProfileDto })
  @Put('me')
  async saveMine(
    @CurrentUser() user: AuthUser,
    @Body() body: UpsertProfileDto,
  ): Promise<ProfileDto> {
    const { profile } = await call(
      this.profiles.upsertProfile(toUpsertProfileRequest(body, user.id)),
    );

    return toProfileDto(profile);
  }
}
