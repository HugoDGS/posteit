import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import {
  type CreateOfferRequest,
  type CreateOfferResponse,
  OFFER_SERVICE_NAME,
} from '@posteit/contracts/offer';

import { parseCreateOfferRequest } from './offers/offer-input.js';
import { OffersService } from './offers/offers.service.js';

// Une RPC à la fois, avec @GrpcMethod : le décorateur généré par ts-proto
// (OfferServiceControllerMethods) exige les cinq méthodes du contrat. Il
// remplacera ces décorateurs quand toutes seront écrites. D'ici là, une RPC
// absente répond UNIMPLEMENTED.
@Controller()
export class OfferController {
  constructor(private readonly offers: OffersService) {}

  @GrpcMethod(OFFER_SERVICE_NAME, 'CreateOffer')
  async createOffer(request: CreateOfferRequest): Promise<CreateOfferResponse> {
    return { offer: await this.offers.create(parseCreateOfferRequest(request)) };
  }
}
