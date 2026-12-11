import { ContractType, type Coordinates, type Skill, WorkMode } from '@posteit/contracts/common';
import {
  type GetProfileRequest,
  type SearchCommunesRequest,
  type UpsertProfileRequest,
} from '@posteit/contracts/profile';
import { GrpcStatus, rpcError } from '@posteit/utils';

import { type Communes } from '../communes/communes.js';

/** Profil validé, prêt à être enregistré : doublons retirés, textes normalisés. */
export interface ProfileInput {
  contractTypes: ContractType[];
  experienceYears: number;
  location: { city: string; coordinates: Coordinates; inseeCode: string };
  skills: Skill[];
  userId: string;
  workModes: WorkMode[];
}

const SKILLS_MAX = 50;
const EXPERIENCE_MAX = 50;
const OBJECT_ID = /^[\da-f]{24}$/i;
const QUERY_MIN = 2;
const QUERY_MAX = 100;

const WORK_MODES: ReadonlySet<number> = new Set([
  WorkMode.WORK_MODE_HYBRID,
  WorkMode.WORK_MODE_ON_SITE,
  WorkMode.WORK_MODE_REMOTE,
]);
const CONTRACT_TYPES: ReadonlySet<number> = new Set([
  ContractType.CONTRACT_TYPE_APPRENTICESHIP,
  ContractType.CONTRACT_TYPE_CDD,
  ContractType.CONTRACT_TYPE_CDI,
  ContractType.CONTRACT_TYPE_INTERNSHIP,
]);

export function parseGetProfileRequest(request: GetProfileRequest): string {
  return parseUserId(request.userId);
}

/** Limites de SearchCommunesRequest : query de 2 à 100 caractères, limit positive ou nulle. */
export function parseSearchCommunesRequest(request: SearchCommunesRequest): {
  limit: number;
  query: string;
} {
  const query = request.query.trim();
  // eslint-disable-next-line @typescript-eslint/no-misused-spread -- on compte des points de code
  const length = [...query].length;

  if (length < QUERY_MIN || length > QUERY_MAX) {
    invalid(`La recherche doit faire de ${QUERY_MIN} à ${QUERY_MAX} caractères.`);
  }
  if (!Number.isInteger(request.limit) || request.limit < 0) {
    invalid('Le nombre de communes demandé doit être positif.');
  }

  return { limit: request.limit, query };
}

/**
 * Applique les limites de UpsertProfileRequest (profile.proto). La commune est
 * celle du code INSEE reçu, cherchée dans la table : son nom et ses
 * coordonnées viennent de la table, ceux reçus sont ignorés.
 */
export function parseUpsertProfileRequest(
  request: UpsertProfileRequest,
  communes: Communes,
): ProfileInput {
  const userId = parseUserId(request.userId);
  const skills = parseSkills(request.skills);
  const { experienceYears } = request;

  if (
    !Number.isInteger(experienceYears) ||
    experienceYears < 0 ||
    experienceYears > EXPERIENCE_MAX
  ) {
    invalid(`L'expérience doit être un nombre d'années de 0 à ${EXPERIENCE_MAX}.`);
  }

  return {
    contractTypes: parseEnumList(
      request.contractTypes,
      CONTRACT_TYPES,
      'Type de contrat invalide.',
    ),
    experienceYears,
    location: parseLocation(request.location, communes),
    skills,
    userId,
    workModes: parseEnumList(request.workModes, WORK_MODES, 'Mode de travail invalide.'),
  };
}

/** ObjectId d'identity, en minuscules : un seul profil par utilisateur, quelle que soit la casse reçue. */
export function parseUserId(userId: string): string {
  if (!OBJECT_ID.test(userId)) invalid("L'identifiant de l'utilisateur est invalide.");

  return userId.toLowerCase();
}

function invalid(message: string): never {
  throw rpcError(GrpcStatus.INVALID_ARGUMENT, message);
}

/** Une liste de valeurs d'enum, sans UNSPECIFIED ni valeur inconnue, doublons retirés. */
function parseEnumList<T extends number>(
  values: readonly T[],
  allowed: ReadonlySet<number>,
  message: string,
): T[] {
  if (values.some((value) => !allowed.has(value))) invalid(message);

  return [...new Set(values)];
}

function parseLocation(
  location: null | UpsertProfileRequest['location'],
  communes: Communes,
): ProfileInput['location'] {
  if (location === undefined || location === null) invalid('La localisation est obligatoire.');
  // Les codes corses s'écrivent en majuscules dans la table : 2A004.
  const inseeCode = location.inseeCode.trim().toUpperCase();
  const commune = communes.get(inseeCode);

  if (commune === undefined) {
    invalid('Commune inconnue : choisissez-la dans la liste des communes.');
  }

  return { city: commune.name, coordinates: { ...commune.coordinates }, inseeCode };
}

/** Compétences avec un id non vide ; un doublon d'id est ignoré, le premier est gardé. */
function parseSkills(skills: readonly Skill[]): Skill[] {
  const byId = new Map<string, Skill>();

  for (const skill of skills) {
    const id = skill.id.trim();

    if (id === '') invalid('Chaque compétence doit avoir un identifiant.');
    if (!byId.has(id)) byId.set(id, { id, label: skill.label });
  }
  if (byId.size > SKILLS_MAX) invalid(`Un profil compte au plus ${SKILLS_MAX} compétences.`);

  return [...byId.values()];
}
