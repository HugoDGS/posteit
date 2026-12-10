import { type DynamicModule, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import type { OfferConfig } from './config.js';

import { OfferController } from './offer.controller.js';
import { OfferRecord, OfferSchema } from './offers/offer.schema.js';
import { OffersService } from './offers/offers.service.js';

// Mongo injoignable au démarrage : 5 essais de 5 s, puis échec et code 1, au
// lieu des 9 essais de 30 s par défaut, pendant lesquels rien ne s'affiche.
// Une fois connecté, le driver se reconnecte seul après une coupure.
const CONNECTION = { retryAttempts: 5, retryDelay: 1000, serverSelectionTimeoutMS: 5000 };

@Module({})
export class AppModule {
  static register(config: Pick<OfferConfig, 'databaseUrl'>): DynamicModule {
    return {
      controllers: [OfferController],
      imports: [
        MongooseModule.forRoot(config.databaseUrl, CONNECTION),
        MongooseModule.forFeature([{ name: OfferRecord.name, schema: OfferSchema }]),
      ],
      module: AppModule,
      providers: [OffersService],
    };
  }
}
