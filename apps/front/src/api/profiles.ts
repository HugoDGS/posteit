import type { ApiClient, ApiResult } from './client';
import type { ContractType, WorkMode } from './offers';

/**
 * Profil du candidat connecté et communes, côté gateway (`/profiles/me`,
 * `/communes`). Le candidat vient du jeton, jamais de l'URL.
 */

/** Une commune de la table de profile. */
export interface Commune {
  /** Département, qui distingue les homonymes (69, 2A, 974…). */
  readonly department: string;
  readonly inseeCode: string;
  readonly name: string;
}

export interface Profile {
  /** Vide : aucune préférence. */
  readonly contractTypes: readonly ContractType[];
  readonly experienceYears: number;
  readonly location: {
    readonly city: string;
    readonly coordinates: { readonly latitude: number; readonly longitude: number };
    readonly inseeCode: string;
  };
  readonly skills: readonly ProfileSkill[];
  readonly updatedAt: string;
  /** Vide : aucune préférence. */
  readonly workModes: readonly WorkMode[];
}

/** Ce que le candidat enregistre : le profil entier, qui remplace le précédent. */
export interface ProfileInput {
  readonly contractTypes: readonly ContractType[];
  readonly experienceYears: number;
  readonly inseeCode: string;
  readonly skills: readonly ProfileSkill[];
  readonly workModes: readonly WorkMode[];
}

export interface ProfileSkill {
  readonly id: string;
  readonly label: string;
}

export interface RequestContext {
  readonly signal?: AbortSignal;
  readonly token: string;
}

/** Le profil du candidat connecté ; une erreur 404 s'il n'en a pas encore. */
export function getMyProfile(
  client: ApiClient,
  context: RequestContext,
): Promise<ApiResult<Profile>> {
  return client.request<Profile>('/profiles/me', context);
}

/** Crée ou remplace le profil du candidat connecté. */
export function saveMyProfile(
  client: ApiClient,
  profile: ProfileInput,
  context: RequestContext,
): Promise<ApiResult<Profile>> {
  return client.request<Profile>('/profiles/me', { ...context, body: profile, method: 'PUT' });
}

/** Les communes dont le nom commence par `query` (2 caractères au moins). */
export function searchCommunes(
  client: ApiClient,
  query: string,
  context: RequestContext,
): Promise<ApiResult<readonly Commune[]>> {
  const parameters = new URLSearchParams({ q: query });

  return client.request<readonly Commune[]>(`/communes?${parameters.toString()}`, context);
}

/** Taille maximale d'un CV : 5 Mo, comme la gateway. */
export const CV_MAX_BYTES = 5 * 1024 * 1024;

/** Le CV déposé, sans son contenu. */
export interface Cv {
  readonly fileName: string;
  /** Extraction des compétences : en attente, faite ou échouée. */
  readonly parsingStatus: 'done' | 'failed' | 'pending';
  /** En octets. */
  readonly size: number;
  readonly uploadedAt: string;
}

/** Le PDF du CV, à enregistrer sur le poste du candidat. */
export function downloadMyCv(client: ApiClient, context: RequestContext): Promise<ApiResult<Blob>> {
  return client.request<Blob>('/profiles/me/cv/file', { ...context, responseType: 'blob' });
}

/** Le CV du candidat connecté ; une erreur 404 s'il n'en a pas déposé. */
export function getMyCv(client: ApiClient, context: RequestContext): Promise<ApiResult<Cv>> {
  return client.request<Cv>('/profiles/me/cv', context);
}

/** Dépose le CV, qui remplace le précédent ; la gateway vérifie le PDF et sa taille. */
export function uploadMyCv(
  client: ApiClient,
  file: File,
  context: RequestContext,
): Promise<ApiResult<Cv>> {
  const body = new FormData();

  body.append('cv', file, file.name);

  return client.request<Cv>('/profiles/me/cv', { ...context, body, method: 'PUT' });
}
