import { type DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';

import { authThrottlerOptions } from './auth/auth-throttle.js';
import { AuthController } from './auth/auth.controller.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { MeController } from './auth/me.controller.js';
import { VERIFICATION_KEY, type VerificationKey } from './auth/verification-key.js';
import { DEFAULT_AUTH_LIMITS, DEFAULT_OFFER_GRPC_URL, type GatewayConfig } from './config.js';
import { HealthController } from './health/health.controller.js';
import { IdentityClientModule } from './identity/identity.client.js';
import { OfferClientModule } from './offer/offer.client.js';
import { OffersController } from './offer/offers.controller.js';

@Module({})
export class AppModule {
  static register(
    config: Partial<Pick<GatewayConfig, 'authLimits' | 'offerGrpcUrl'>> &
      Pick<GatewayConfig, 'identityGrpcUrl'>,
    verificationKey: VerificationKey,
  ): DynamicModule {
    return {
      controllers: [AuthController, HealthController, MeController, OffersController],
      imports: [
        IdentityClientModule.register(config.identityGrpcUrl),
        OfferClientModule.register(config.offerGrpcUrl ?? DEFAULT_OFFER_GRPC_URL),
        ThrottlerModule.forRoot(authThrottlerOptions(config.authLimits ?? DEFAULT_AUTH_LIMITS)),
      ],
      module: AppModule,
      // Toute route exige un jeton, sauf celles marquées @Public().
      providers: [
        { provide: VERIFICATION_KEY, useValue: verificationKey },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
      ],
    };
  }
}
