import { Body, Controller, ForbiddenException, Inject, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiGatewayTimeoutResponse,
  ApiTags,
} from '@nestjs/swagger';
import { type OfferServiceClient } from '@posteit/contracts/offer';

import { type AuthUser, CurrentUser, Roles } from '../auth/jwt-auth.guard.js';
import { call } from '../grpc/call.js';
import { OFFER } from './offer.client.js';
import { CreateOfferDto, OfferDto, toCreateOfferRequest, toOfferDto } from './offer.dto.js';

/** Message d'un recruteur sans entreprise : compte créé avant que l'inscription en crée une. */
export const NO_COMPANY_MESSAGE = 'Votre compte recruteur n’est rattaché à aucune entreprise.';

@ApiGatewayTimeoutResponse({ description: 'offer ne répond pas à temps.' })
@ApiTags('offres')
@Controller('offers')
export class OffersController {
  constructor(@Inject(OFFER) private readonly offers: OfferServiceClient) {}

  /**
   * Crée une offre en brouillon pour l'entreprise du recruteur. L'entreprise et
   * l'auteur viennent du jeton : le corps ne peut pas les choisir.
   */
  @ApiBadRequestResponse({ description: 'Champ manquant, invalide, trop long ou inconnu.' })
  @ApiCreatedResponse({ type: OfferDto })
  @Post()
  @Roles('recruiter')
  async create(@CurrentUser() user: AuthUser, @Body() body: CreateOfferDto): Promise<OfferDto> {
    if (user.companyId === undefined) throw new ForbiddenException(NO_COMPANY_MESSAGE);

    const { offer } = await call(
      this.offers.createOffer(
        toCreateOfferRequest(body, { companyId: user.companyId, userId: user.id }),
      ),
    );

    return toOfferDto(offer);
  }
}
