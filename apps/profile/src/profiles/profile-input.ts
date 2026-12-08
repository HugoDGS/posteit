import { ContractType, type Skill, WorkMode } from '@posteit/contracts/common';
import {
  type Coordinates,
  type GetProfileRequest,
  type UpsertProfileRequest,
} from '@posteit/contracts/profile';
import { GrpcStatus, rpcError } from '@posteit/utils';

/** Profil validé, prêt à être enregistré : doublons retirés, textes normalisés. */
export interface ProfileInput {
  contractTypes: ContractType[];
  experienceYears: number;
  location: { city: string; coordinates?: Coordinates };
  skills: Skill[];
  userId: string;
  workModes: WorkMode[];
}

const SKILLS_MAX = 50;
const EXPERIENCE_MAX = 50;
const CITY_MAX = 100;
const OBJECT_ID = /^[\da-f]{24}$/i;
// Retours à la ligne, tabulations… : une ville n'en contient pas.
const CONTROL_CHARACTER = /\p{Cc}/u;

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

/**
 * Applique les limites de UpsertProfileRequest (profile.proto). La ville n'est
 * vérifiée qu'en longueur : sa présence dans la table des communes arrive
 * avec #92.
 */
export function parseUpsertProfileRequest(request: UpsertProfileRequest): ProfileInput {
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
    location: parseLocation(request.location),
    skills,
    userId,
    workModes: parseEnumList(request.workModes, WORK_MODES, 'Mode de travail invalide.'),
  };
}

function invalid(message: string): never {
  throw rpcError(GrpcStatus.INVALID_ARGUMENT, message);
}

/** Longueur en caractères (points de code), pas en unités UTF-16. */
function length(text: string): number {
  // eslint-disable-next-line @typescript-eslint/no-misused-spread -- on compte bien des points de code, comme les limites du contrat
  return [...text].length;
}

function parseCoordinates(coordinates: Coordinates | null | undefined): Coordinates | undefined {
  // proto-loader rend null pour un message absent, ts-proto le type undefined.
  if (coordinates === undefined || coordinates === null) return undefined;
  const { latitude, longitude } = coordinates;

  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90) {
    invalid('La latitude doit être comprise entre -90 et 90.');
  }
  if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    invalid('La longitude doit être comprise entre -180 et 180.');
  }

  return { latitude, longitude };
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
): ProfileInput['location'] {
  if (location === undefined || location === null) invalid('La localisation est obligatoire.');
  const city = location.city.trim();

  if (length(city) < 1 || length(city) > CITY_MAX || CONTROL_CHARACTER.test(city)) {
    invalid(`La ville doit faire de 1 à ${CITY_MAX} caractères.`);
  }

  const coordinates = parseCoordinates(location.coordinates);

  return coordinates === undefined ? { city } : { city, coordinates };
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

/** ObjectId d'identity, en minuscules : un seul profil par utilisateur, quelle que soit la casse reçue. */
function parseUserId(userId: string): string {
  if (!OBJECT_ID.test(userId)) invalid("L'identifiant de l'utilisateur est invalide.");

  return userId.toLowerCase();
}
