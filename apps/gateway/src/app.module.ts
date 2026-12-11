import { type DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';

import { authThrottlerOptions } from './auth/auth-throttle.js';
import { AuthController } from './auth/auth.controller.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { MeController } from './auth/me.controller.js';
import { VERIFICATION_KEY, type VerificationKey } from './auth/verification-key.js';
import {
  DEFAULT_AUTH_LIMITS,
  DEFAULT_OFFER_GRPC_URL,
  DEFAULT_PROFILE_GRPC_URL,
  type GatewayConfig,
} from './config.js';
import { HealthController } from './health/health.controller.js';
import { IdentityClientModule } from './identity/identity.client.js';
import { OfferClientModule } from './offer/offer.client.js';
import { OffersController } from './offer/offers.controller.js';
import { CommunesController } from './profile/communes.controller.js';
import { CvController } from './profile/cv.controller.js';
import { ProfileClientModule } from './profile/profile.client.js';
import { ProfilesController } from './profile/profiles.controller.js';

@Module({})
export class AppModule {
  static register(
    config: Partial<Pick<GatewayConfig, 'authLimits' | 'offerGrpcUrl' | 'profileGrpcUrl'>> &
      Pick<GatewayConfig, 'identityGrpcUrl'>,
    verificationKey: VerificationKey,
  ): DynamicModule {
    return {
      controllers: [
        AuthController,
        CommunesController,
        CvController,
        HealthController,
        MeController,
        OffersController,
        ProfilesController,
      ],
      imports: [
        IdentityClientModule.register(config.identityGrpcUrl),
        OfferClientModule.register(config.offerGrpcUrl ?? DEFAULT_OFFER_GRPC_URL),
        ProfileClientModule.register(config.profileGrpcUrl ?? DEFAULT_PROFILE_GRPC_URL),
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
