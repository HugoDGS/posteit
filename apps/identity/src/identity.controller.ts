import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import {
  IDENTITY_SERVICE_NAME,
  type LoginRequest,
  type LoginResponse,
  type RegisterRequest,
  type RegisterResponse,
} from '@posteit/contracts/identity';

import { ACCESS_TOKEN_TTL_SECONDS, TokenService } from './auth/token.service.js';
import { parseRegisterRequest } from './users/register-input.js';
import { UsersService } from './users/users.service.js';

// @GrpcMethod un par un tant que les quatre RPC ne sont pas écrites :
// @IdentityServiceControllerMethods() les exige toutes. GetUser et GetUsers
// répondent UNIMPLEMENTED en attendant.
@Controller()
export class IdentityController {
  constructor(
    private readonly users: UsersService,
    private readonly tokens: TokenService,
  ) {}

  @GrpcMethod(IDENTITY_SERVICE_NAME, 'Login')
  async login(request: LoginRequest): Promise<LoginResponse> {
    const user = await this.users.authenticate(request.email, request.password);

    return {
      accessToken: await this.tokens.issueAccessToken(user),
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      user,
    };
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, 'Register')
  async register(request: RegisterRequest): Promise<RegisterResponse> {
    return { user: await this.users.register(parseRegisterRequest(request)) };
  }
}
