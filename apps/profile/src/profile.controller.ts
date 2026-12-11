import { Controller, Inject } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import {
  type GetProfileRequest,
  type GetProfileResponse,
  PROFILE_SERVICE_NAME,
  type SearchCommunesRequest,
  type SearchCommunesResponse,
  type UpsertProfileRequest,
  type UpsertProfileResponse,
} from '@posteit/contracts/profile';

import { CommuneSearch } from './communes/commune-search.js';
import { COMMUNES, type Communes } from './communes/communes.js';
import {
  parseGetProfileRequest,
  parseSearchCommunesRequest,
  parseUpsertProfileRequest,
} from './profiles/profile-input.js';
import { ProfilesService } from './profiles/profiles.service.js';

// @GrpcMethod par RPC, comme offer : ListProfiles (matching) répond UNIMPLEMENTED pour l'instant.
@Controller()
export class ProfileController {
  constructor(
    private readonly profiles: ProfilesService,
    @Inject(COMMUNES) private readonly communes: Communes,
    private readonly communeSearch: CommuneSearch,
  ) {}

  @GrpcMethod(PROFILE_SERVICE_NAME, 'GetProfile')
  async getProfile(request: GetProfileRequest): Promise<GetProfileResponse> {
    return { profile: await this.profiles.get(parseGetProfileRequest(request)) };
  }

  @GrpcMethod(PROFILE_SERVICE_NAME, 'SearchCommunes')
  searchCommunes(request: SearchCommunesRequest): SearchCommunesResponse {
    const { limit, query } = parseSearchCommunesRequest(request);

    return { communes: this.communeSearch.search(query, limit) };
  }

  @GrpcMethod(PROFILE_SERVICE_NAME, 'UpsertProfile')
  async upsertProfile(request: UpsertProfileRequest): Promise<UpsertProfileResponse> {
    return {
      profile: await this.profiles.upsert(parseUpsertProfileRequest(request, this.communes)),
    };
  }
}
