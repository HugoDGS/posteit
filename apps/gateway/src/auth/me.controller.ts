import { Controller, Get, Inject } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { type IdentityServiceClient } from '@posteit/contracts/identity';

import { call } from '../grpc/call.js';
import { IDENTITY } from '../identity/identity.client.js';
import { toUserDto, UserDto } from './auth.dto.js';
import { type AuthUser, CurrentUser } from './jwt-auth.guard.js';

@ApiBearerAuth()
@ApiTags('authentification')
@ApiUnauthorizedResponse({ description: 'Jeton d’accès manquant, invalide ou expiré.' })
@Controller('me')
export class MeController {
  constructor(@Inject(IDENTITY) private readonly identity: IdentityServiceClient) {}

  /** Le compte du jeton, relu dans identity : un compte supprimé donne 404. */
  @ApiNotFoundResponse({ description: 'Le compte du jeton n’existe plus.' })
  @ApiOkResponse({ type: UserDto })
  @Get()
  async me(@CurrentUser() user: AuthUser): Promise<UserDto> {
    const response = await call(this.identity.getUser({ id: user.id }));

    return toUserDto(response.user);
  }
}
