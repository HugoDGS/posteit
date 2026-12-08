import { type DynamicModule, Module } from '@nestjs/common';

import type { GatewayConfig } from './config.js';

import { AuthController } from './auth/auth.controller.js';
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
      controllers: [AuthController, HealthController],
      imports: [IdentityClientModule.register(config.identityGrpcUrl)],
      module: AppModule,
      // Clé publique des jetons d'accès, lue au démarrage : le guard JWT la prendra.
      providers: [{ provide: VERIFICATION_KEY, useValue: verificationKey }],
    };
  }
}
