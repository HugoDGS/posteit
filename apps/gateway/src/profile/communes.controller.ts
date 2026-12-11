import { Controller, Get, Header, Inject, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiGatewayTimeoutResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { type ProfileServiceClient } from '@posteit/contracts/profile';

import { call } from '../grpc/call.js';
import { CommuneDto, SearchCommunesQueryDto } from './communes.dto.js';
import { PROFILE } from './profile.client.js';

/**
 * La liste où l'on choisit une commune (profil, puis offres). Tout utilisateur
 * connecté y a accès ; la table vient de profile, aucune API externe.
 */
@ApiGatewayTimeoutResponse({ description: 'profile ne répond pas à temps.' })
@ApiTags('communes')
@Controller('communes')
export class CommunesController {
  constructor(@Inject(PROFILE) private readonly profiles: ProfileServiceClient) {}

  @ApiBadRequestResponse({ description: 'Recherche de moins de 2 ou plus de 100 caractères.' })
  @ApiOkResponse({ type: [CommuneDto] })
  @Get()
  // La table ne change qu'une fois par an : le navigateur garde les réponses une heure.
  @Header('Cache-Control', 'private, max-age=3600')
  async search(@Query() query: SearchCommunesQueryDto): Promise<CommuneDto[]> {
    const { communes } = await call(
      this.profiles.searchCommunes({ limit: query.limit ?? 0, query: query.q }),
    );

    return communes.map(({ department, inseeCode, name }) =>
      Object.assign(new CommuneDto(), { department, inseeCode, name }),
    );
  }
}
