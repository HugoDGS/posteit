import { type DynamicModule, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { SIGNING_KEY, type SigningKey } from './auth/signing-key.js';
import { TokenService } from './auth/token.service.js';
import { CompanyRecord, CompanySchema } from './companies/company.schema.js';
import { IdentityController } from './identity.controller.js';
import { UserRecord, UserSchema } from './users/user.schema.js';
import { UsersService } from './users/users.service.js';

// Mongo injoignable au démarrage : 5 essais de 5 s, puis échec et code 1, au
// lieu des 9 essais de 30 s par défaut, pendant lesquels rien ne s'affiche.
// Une fois connecté, le driver se reconnecte seul après une coupure.
const CONNECTION = { retryAttempts: 5, retryDelay: 1000, serverSelectionTimeoutMS: 5000 };

@Module({})
export class AppModule {
  static register(config: { databaseUrl: string; signingKey: SigningKey }): DynamicModule {
    return {
      controllers: [IdentityController],
      imports: [
        MongooseModule.forRoot(config.databaseUrl, CONNECTION),
        MongooseModule.forFeature([
          { name: CompanyRecord.name, schema: CompanySchema },
          { name: UserRecord.name, schema: UserSchema },
        ]),
      ],
      module: AppModule,
      providers: [
        UsersService,
        TokenService,
        { provide: SIGNING_KEY, useValue: config.signingKey },
      ],
    };
  }
}
