import { Body, Controller, Inject, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiGatewayTimeoutResponse,
  ApiTags,
} from '@nestjs/swagger';
import { type IdentityServiceClient } from '@posteit/contracts/identity';

import { call, IDENTITY } from '../identity/identity.client.js';
import { RegisterDto, toRole, toUserDto, UserDto } from './auth.dto.js';

@ApiGatewayTimeoutResponse({ description: 'identity ne répond pas à temps.' })
@ApiTags('authentification')
@Controller('auth')
export class AuthController {
  constructor(@Inject(IDENTITY) private readonly identity: IdentityServiceClient) {}

  @ApiBadRequestResponse({ description: 'Champ invalide, inconnu, ou rôle admin demandé.' })
  @ApiConflictResponse({ description: 'Email déjà utilisé.' })
  @ApiCreatedResponse({ type: UserDto })
  @Post('register')
  async register(@Body() body: RegisterDto): Promise<UserDto> {
    const { email, name, password, role } = body;
    const { user } = await call(
      this.identity.register({ email, name, password, role: toRole(role) }),
    );

    return toUserDto(user);
  }
}
