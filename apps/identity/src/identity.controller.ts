import { Controller } from '@nestjs/common';
import {
  type CreateInvitationRequest,
  type CreateInvitationResponse,
  type GetUserRequest,
  type GetUserResponse,
  type GetUsersRequest,
  type GetUsersResponse,
  type IdentityServiceController,
  IdentityServiceControllerMethods,
  type ListRecruitersRequest,
  type ListRecruitersResponse,
  type LoginRequest,
  type LoginResponse,
  type RegisterRequest,
  type RegisterResponse,
  type RemoveRecruiterRequest,
  type RemoveRecruiterResponse,
} from '@posteit/contracts/identity';
import { GrpcStatus, rpcError } from '@posteit/utils';

import { ACCESS_TOKEN_TTL_SECONDS, TokenService } from './auth/token.service.js';
import { parseRegisterRequest } from './users/register-input.js';
import { UsersService } from './users/users.service.js';

// Décorateur généré par ts-proto : branche les RPC du contrat, et
// l'interface fait échouer la compilation s'il en manque une.
@Controller()
@IdentityServiceControllerMethods()
export class IdentityController implements IdentityServiceController {
  constructor(
    private readonly users: UsersService,
    private readonly tokens: TokenService,
  ) {}

  // Invitations des recruteurs (#74) : contrat d'abord, code dans les PR suivantes.
  createInvitation(_request: CreateInvitationRequest): Promise<CreateInvitationResponse> {
    return notYet();
  }

  async getUser(request: GetUserRequest): Promise<GetUserResponse> {
    return { user: await this.users.findById(request.id) };
  }

  async getUsers(request: GetUsersRequest): Promise<GetUsersResponse> {
    return { users: await this.users.findSummaries(request.ids) };
  }

  listRecruiters(_request: ListRecruitersRequest): Promise<ListRecruitersResponse> {
    return notYet();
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

  removeRecruiter(_request: RemoveRecruiterRequest): Promise<RemoveRecruiterResponse> {
    return notYet();
  }
}

function notYet(): Promise<never> {
  return Promise.reject(rpcError(GrpcStatus.UNIMPLEMENTED, 'Pas encore disponible.'));
}
