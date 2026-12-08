import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import {
  IDENTITY_SERVICE_NAME,
  type RegisterRequest,
  type RegisterResponse,
} from '@posteit/contracts/identity';

import { parseRegisterRequest } from './users/register-input.js';
import { UsersService } from './users/users.service.js';

// @GrpcMethod un par un tant que les quatre RPC ne sont pas écrites :
// @IdentityServiceControllerMethods() les exige toutes. Login, GetUser et
// GetUsers répondent UNIMPLEMENTED en attendant.
@Controller()
export class IdentityController {
  constructor(private readonly users: UsersService) {}

  @GrpcMethod(IDENTITY_SERVICE_NAME, 'Register')
  async register(request: RegisterRequest): Promise<RegisterResponse> {
    return { user: await this.users.register(parseRegisterRequest(request)) };
  }
}
