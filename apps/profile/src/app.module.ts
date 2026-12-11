import { BullModule } from '@nestjs/bullmq';
import { type DynamicModule, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import type { ProfileConfig } from './config.js';

import { CommuneSearch } from './communes/commune-search.js';
import { COMMUNES, type Communes, loadCommunes } from './communes/communes.js';
import { CV_PARSING_QUEUE } from './cvs/cv-parsing.js';
import { CvRecord, CvSchema } from './cvs/cv.schema.js';
import { CvsService } from './cvs/cvs.service.js';
import { ProfileController } from './profile.controller.js';
import { ProfileRecord, ProfileSchema } from './profiles/profile.schema.js';
import { ProfilesService } from './profiles/profiles.service.js';

// Mongo injoignable au démarrage : 5 essais de 5 s, puis échec et code 1, au
// lieu des 9 essais de 30 s par défaut, pendant lesquels rien ne s'affiche.
// Une fois connecté, le driver se reconnecte seul après une coupure.
const CONNECTION = { retryAttempts: 5, retryDelay: 1000, serverSelectionTimeoutMS: 5000 };

@Module({})
export class AppModule {
  /** queuePrefix : préfixe des clés BullMQ dans Redis, pour isoler les tests. */
  static register(
    config: Pick<ProfileConfig, 'databaseUrl' | 'redisUrl'>,
    queuePrefix = 'bull',
  ): DynamicModule {
    return {
      controllers: [ProfileController],
      imports: [
        // Sans file d'attente hors ligne : Redis coupé, l'ajout d'un job
        // échoue tout de suite au lieu de bloquer la requête du candidat.
        BullModule.forRoot({
          connection: { enableOfflineQueue: false, url: config.redisUrl },
          prefix: queuePrefix,
        }),
        BullModule.registerQueue({ name: CV_PARSING_QUEUE }),
        MongooseModule.forRoot(config.databaseUrl, CONNECTION),
        MongooseModule.forFeature([
          { name: ProfileRecord.name, schema: ProfileSchema },
          { name: CvRecord.name, schema: CvSchema },
        ]),
      ],
      module: AppModule,
      // Lue une fois au démarrage : une table abîmée arrête profile tout de suite.
      providers: [
        ProfilesService,
        CvsService,
        { provide: COMMUNES, useFactory: () => loadCommunes() },
        {
          inject: [COMMUNES],
          provide: CommuneSearch,
          useFactory: (communes: Communes) => new CommuneSearch(communes),
        },
      ],
    };
  }
}
