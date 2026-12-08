import { type DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import type { GatewayConfig } from './config.js';

import { AuthController } from './auth/auth.controller.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { MeController } from './auth/me.controller.js';
import { VERIFICATION_KEY, type VerificationKey } from './auth/verification-key.js';
import { HealthController } from './health/health.controller.js';
import { IdentityClientModule } from './identity/identity.client.js';

@Module({})
export class AppModule {
  static register(
    config: Pick<GatewayConfig, 'identityGrpcUrl'>,
    verificationKey: VerificationKey,
  ): DynamicModule {
    return {
      controllers: [AuthController, HealthController, MeController],
      imports: [IdentityClientModule.register(config.identityGrpcUrl)],
      module: AppModule,
      // Toute route exige un jeton, sauf celles marquées @Public().
      providers: [
        { provide: VERIFICATION_KEY, useValue: verificationKey },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
      ],
    };
  }
}
