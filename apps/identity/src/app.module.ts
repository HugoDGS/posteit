import { type DynamicModule, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import type { IdentityConfig } from './config.js';

// Mongo injoignable au démarrage : 5 essais de 5 s, puis échec et code 1, au
// lieu des 9 essais de 30 s par défaut, pendant lesquels rien ne s'affiche.
// Une fois connecté, le driver se reconnecte seul après une coupure.
const CONNECTION = { retryAttempts: 5, retryDelay: 1000, serverSelectionTimeoutMS: 5000 };

@Module({})
export class AppModule {
  static register(config: Pick<IdentityConfig, 'databaseUrl'>): DynamicModule {
    return {
      imports: [MongooseModule.forRoot(config.databaseUrl, CONNECTION)],
      module: AppModule,
    };
  }
}
