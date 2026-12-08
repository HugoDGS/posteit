import { Controller } from '@nestjs/common';
import {
  type GetUserRequest,
  type GetUserResponse,
  type GetUsersRequest,
  type GetUsersResponse,
  type IdentityServiceController,
  IdentityServiceControllerMethods,
  type LoginRequest,
  type LoginResponse,
  type RegisterRequest,
  type RegisterResponse,
} from '@posteit/contracts/identity';

import { ACCESS_TOKEN_TTL_SECONDS, TokenService } from './auth/token.service.js';
import { parseRegisterRequest } from './users/register-input.js';
import { UsersService } from './users/users.service.js';

// Décorateur généré par ts-proto : branche les quatre RPC du contrat, et
// l'interface fait échouer la compilation s'il en manque une.
@Controller()
@IdentityServiceControllerMethods()
export class IdentityController implements IdentityServiceController {
  constructor(
    private readonly users: UsersService,
    private readonly tokens: TokenService,
  ) {}

  async getUser(request: GetUserRequest): Promise<GetUserResponse> {
    return { user: await this.users.findById(request.id) };
  }

  async getUsers(request: GetUsersRequest): Promise<GetUsersResponse> {
    return { users: await this.users.findSummaries(request.ids) };
  }

  async login(request: LoginRequest): Promise<LoginResponse> {
    const user = await this.users.authenticate(request.email, request.password);

    return {
      accessToken: await this.tokens.issueAccessToken(user),
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      user,
    };
  }

  async register(request: RegisterRequest): Promise<RegisterResponse> {
    return { user: await this.users.register(parseRegisterRequest(request)) };
  }
}
