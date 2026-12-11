import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import {
  type ChangeOfferStatusRequest,
  type ChangeOfferStatusResponse,
  type CreateOfferRequest,
  type CreateOfferResponse,
  type ExpireOffersRequest,
  type ExpireOffersResponse,
  OFFER_SERVICE_NAME,
} from '@posteit/contracts/offer';

import { parseChangeOfferStatusRequest, parseCreateOfferRequest } from './offers/offer-input.js';
import { OffersService } from './offers/offers.service.js';

// Une RPC à la fois, avec @GrpcMethod : le décorateur généré par ts-proto
// (OfferServiceControllerMethods) exige toutes les méthodes du contrat. Il
// remplacera ces décorateurs quand toutes seront écrites. D'ici là, une RPC
// absente répond UNIMPLEMENTED.
@Controller()
export class OfferController {
  constructor(private readonly offers: OffersService) {}

  @GrpcMethod(OFFER_SERVICE_NAME, 'ChangeOfferStatus')
  async changeOfferStatus(request: ChangeOfferStatusRequest): Promise<ChangeOfferStatusResponse> {
    return { offer: await this.offers.changeStatus(parseChangeOfferStatusRequest(request)) };
  }

  @GrpcMethod(OFFER_SERVICE_NAME, 'CreateOffer')
  async createOffer(request: CreateOfferRequest): Promise<CreateOfferResponse> {
    return { offer: await this.offers.create(parseCreateOfferRequest(request)) };
  }

  @GrpcMethod(OFFER_SERVICE_NAME, 'ExpireOffers')
  async expireOffers(_request: ExpireOffersRequest): Promise<ExpireOffersResponse> {
    return { expiredCount: await this.offers.expireLapsed() };
  }
}
