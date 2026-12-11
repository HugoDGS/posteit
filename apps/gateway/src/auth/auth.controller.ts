import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiGatewayTimeoutResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { type IdentityServiceClient } from '@posteit/contracts/identity';

import { call } from '../grpc/call.js';
import { IDENTITY } from '../identity/identity.client.js';
import { AuthThrottlerGuard, LoginThrottle, RegisterThrottle } from './auth-throttle.js';
import { LoginDto, LoginResponseDto, RegisterDto, toRole, toUserDto, UserDto } from './auth.dto.js';
import { Public } from './jwt-auth.guard.js';

@ApiGatewayTimeoutResponse({ description: 'identity ne répond pas à temps.' })
@ApiTags('authentification')
@ApiTooManyRequestsResponse({
  description: 'Trop de tentatives : réessayer après le délai donné par Retry-After.',
})
@Controller('auth')
@Public()
@UseGuards(AuthThrottlerGuard)
export class AuthController {
  constructor(@Inject(IDENTITY) private readonly identity: IdentityServiceClient) {}

  @ApiOkResponse({ type: LoginResponseDto })
  @ApiUnauthorizedResponse({
    description: 'Email inconnu ou mot de passe faux : même réponse dans les deux cas.',
  })
  // La réponse contient le jeton : aucun cache ne doit la garder (RFC 6749, § 5.1).
  @Header('Cache-Control', 'no-store')
  @HttpCode(HttpStatus.OK)
  @LoginThrottle()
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
  @RegisterThrottle()
  async register(@Body() body: RegisterDto): Promise<UserDto> {
    const { companyName = '', email, name, password, role } = body;
    // Les invitations arrivent dans une PR suivante (#74) : jeton vide pour l'instant.
    const { user } = await call(
      this.identity.register({
        companyName,
        email,
        invitationToken: '',
        name,
        password,
        role: toRole(role),
      }),
    );

    return toUserDto(user);
  }
}
