import { Body, Controller, ForbiddenException, Inject, Param, Patch, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiGatewayTimeoutResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { type OfferServiceClient } from '@posteit/contracts/offer';

import { type AuthUser, CurrentUser, Roles } from '../auth/jwt-auth.guard.js';
import { call } from '../grpc/call.js';
import { OFFER } from './offer.client.js';
import {
  ChangeOfferStatusDto,
  CreateOfferDto,
  OfferDto,
  toChangeOfferStatusRequest,
  toCreateOfferRequest,
  toOfferDto,
} from './offer.dto.js';

/** Message d'un recruteur sans entreprise : compte créé avant que l'inscription en crée une. */
export const NO_COMPANY_MESSAGE = 'Votre compte recruteur n’est rattaché à aucune entreprise.';

/**
 * Les 403 propres aux routes des offres, dans Swagger. @Roles() documente déjà
 * celui du rôle : Swagger met les deux descriptions bout à bout.
 */
export const FORBIDDEN_CREATE = 'Aussi pour un recruteur rattaché à aucune entreprise.';
export const FORBIDDEN_CHANGE_STATUS =
  'Aussi pour un recruteur rattaché à aucune entreprise, ou pour l’offre publiée d’une autre entreprise.';

@ApiGatewayTimeoutResponse({ description: 'offer ne répond pas à temps.' })
@ApiTags('offres')
@Controller('offers')
export class OffersController {
  constructor(@Inject(OFFER) private readonly offers: OfferServiceClient) {}

  /**
   * Publie un brouillon, ou marque pourvue une offre publiée de l'entreprise
   * du recruteur. offer refuse les autres transitions, et une offre échue.
   */
  @ApiBadRequestResponse({
    description: 'Statut inconnu, identifiant invalide, ou transition interdite (avec sa raison).',
  })
  @ApiForbiddenResponse({ description: FORBIDDEN_CHANGE_STATUS })
  @ApiNotFoundResponse({ description: 'Offre inconnue, ou invisible pour cette entreprise.' })
  @ApiOkResponse({ type: OfferDto })
  @Patch(':id/status')
  @Roles('recruiter')
  async changeStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') offerId: string,
    @Body() body: ChangeOfferStatusDto,
  ): Promise<OfferDto> {
    if (user.companyId === undefined) throw new ForbiddenException(NO_COMPANY_MESSAGE);

    const { offer } = await call(
      this.offers.changeOfferStatus(
        toChangeOfferStatusRequest(offerId, body, { companyId: user.companyId, userId: user.id }),
      ),
    );

    return toOfferDto(offer);
  }

  /**
   * Crée une offre en brouillon pour l'entreprise du recruteur. L'entreprise et
   * l'auteur viennent du jeton : le corps ne peut pas les choisir.
   */
  @ApiBadRequestResponse({ description: 'Champ manquant, invalide, trop long ou inconnu.' })
  @ApiCreatedResponse({ type: OfferDto })
  @ApiForbiddenResponse({ description: FORBIDDEN_CREATE })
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
