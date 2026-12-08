import { Body, Controller, Header, HttpCode, HttpStatus, Inject, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiGatewayTimeoutResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { type IdentityServiceClient } from '@posteit/contracts/identity';

import { call, IDENTITY } from '../identity/identity.client.js';
import { LoginDto, LoginResponseDto, RegisterDto, toRole, toUserDto, UserDto } from './auth.dto.js';
import { Public } from './jwt-auth.guard.js';

@ApiGatewayTimeoutResponse({ description: 'identity ne répond pas à temps.' })
@ApiTags('authentification')
@Controller('auth')
@Public()
export class AuthController {
  constructor(@Inject(IDENTITY) private readonly identity: IdentityServiceClient) {}

  @ApiOkResponse({ type: LoginResponseDto })
  @ApiUnauthorizedResponse({
    description: 'Email inconnu ou mot de passe faux : même réponse dans les deux cas.',
  })
  // La réponse contient le jeton : aucun cache ne doit la garder (RFC 6749, § 5.1).
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(@Body() body: LoginDto): Promise<LoginResponseDto> {
    const response = await call(this.identity.login(body));

    return Object.assign(new LoginResponseDto(), {
      accessToken: response.accessToken,
      expiresIn: response.expiresIn,
      tokenType: 'Bearer' as const,
      user: toUserDto(response.user),
    });
  }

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
