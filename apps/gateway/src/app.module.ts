import { type DynamicModule, Module } from '@nestjs/common';

import type { GatewayConfig } from './config.js';

import { HealthController } from './health/health.controller.js';
import { IdentityClientModule } from './identity/identity.client.js';

@Module({})
export class AppModule {
  static register(config: Pick<GatewayConfig, 'identityGrpcUrl'>): DynamicModule {
    return {
      controllers: [HealthController],
      imports: [IdentityClientModule.register(config.identityGrpcUrl)],
      module: AppModule,
    };
  }
}
