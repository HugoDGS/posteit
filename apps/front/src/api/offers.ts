import type { ApiClient, ApiResult } from './client';

/**
 * Offres d'emploi, côté gateway (`/offers`). Les valeurs suivent celles de la
 * gateway : énumérations en minuscules, dates en ISO 8601. L'entreprise et
 * l'auteur d'une offre viennent du jeton, jamais du corps de la requête.
 */

export type ContractType = 'apprenticeship' | 'cdd' | 'cdi' | 'internship';

export interface Coordinates {
  /** De -90 à 90. */
  readonly latitude: number;
  /** De -180 à 180. */
  readonly longitude: number;
}

export interface CreateOfferOptions {
  readonly signal?: AbortSignal;
  readonly token: string;
}

export interface Location {
  readonly city: string;
  /** Facultatives : sans elles, le matching compare les communes seulement. */
  readonly coordinates?: Coordinates;
}

/** Ce que le recruteur saisit pour créer une offre. */
export interface NewOffer {
  readonly contractType: ContractType;
  /** Markdown, nettoyé par le serveur : le HTML y est retiré. */
  readonly description: string;
  readonly location: Location;
  readonly minExperienceYears: number;
  readonly skills: readonly OfferSkill[];
  readonly title: string;
  readonly workMode: WorkMode;
}

/** Une offre telle que la gateway la renvoie. */
export interface Offer extends NewOffer {
  readonly authorId: string;
  readonly companyId: string;
  readonly createdAt: string;
  /** Fin de diffusion, 60 jours après la publication. Absente pour un brouillon. */
  readonly expiresAt?: string;
  readonly id: string;
  /** Absente pour un brouillon. */
  readonly publishedAt?: string;
  readonly status: OfferStatus;
  readonly updatedAt: string;
}

export interface OfferSkill {
  /** Identifiant dans le référentiel des compétences. */
  readonly id: string;
  readonly label: string;
  /** `false` pour une compétence souhaitée, `true` pour une obligatoire. */
  readonly mandatory: boolean;
}

export type OfferStatus = 'draft' | 'expired' | 'filled' | 'published' | 'suspended';

/** Les statuts qu'un recruteur peut poser : publier un brouillon, puis marquer l'offre pourvue. */
export type RecruiterStatus = 'filled' | 'published';

export type WorkMode = 'hybrid' | 'on_site' | 'remote';

/**
 * Publie un brouillon, ou marque pourvue une offre publiée. La gateway refuse
 * une transition interdite ou une offre échue, avec la raison (400).
 */
export function changeOfferStatus(
  client: ApiClient,
  offerId: string,
  status: RecruiterStatus,
  { signal, token }: CreateOfferOptions,
): Promise<ApiResult<Offer>> {
  return client.request<Offer>(`/offers/${encodeURIComponent(offerId)}/status`, {
    body: { status },
    method: 'PATCH',
    signal,
    token,
  });
}

/** Crée l'offre en brouillon pour l'entreprise du recruteur connecté. */
export function createOffer(
  client: ApiClient,
  offer: NewOffer,
  { signal, token }: CreateOfferOptions,
): Promise<ApiResult<Offer>> {
  return client.request<Offer>('/offers', { body: offer, method: 'POST', signal, token });
}
