import { ContractType, type Coordinates, WorkMode } from '@posteit/contracts/common';
import {
  type ChangeOfferStatusRequest,
  type CreateOfferRequest,
  type OfferSkill,
  OfferStatus,
} from '@posteit/contracts/offer';
import { GrpcStatus, rpcError } from '@posteit/utils';

import { cleanMarkdown, MarkdownCleaningError } from './markdown.js';

/** Demande de changement de statut validée : le statut voulu est un de ceux permis au recruteur. */
export interface ChangeOfferStatusInput {
  companyId: string;
  offerId: string;
  status: RecruiterStatus;
  userId: string;
}

/** Offre validée, prête à être enregistrée en brouillon : textes normalisés, description nettoyée. */
export interface CreateOfferInput {
  authorId: string;
  companyId: string;
  contractType: ContractType;
  description: string;
  location: { city: string; coordinates?: Coordinates };
  minExperienceYears: number;
  skills: { id: string; label: string; mandatory: boolean }[];
  title: string;
  workMode: WorkMode;
}

/** Les seuls statuts qu'un recruteur peut poser : publier, puis marquer pourvue. */
export type RecruiterStatus = OfferStatus.OFFER_STATUS_FILLED | OfferStatus.OFFER_STATUS_PUBLISHED;

const TITLE_MAX = 120;
const DESCRIPTION_MAX = 10_000;
const CITY_MAX = 100;
const SKILLS_MAX = 30;
const SKILL_ID_MAX = 100;
const SKILL_LABEL_MAX = 100;
const EXPERIENCE_MAX = 50;
const OBJECT_ID = /^[\da-f]{24}$/i;
// Retours à la ligne, tabulations… : un titre, une ville ou une compétence n'en contient pas.
const CONTROL_CHARACTER = /\p{Cc}/u;

const CONTRACT_TYPES: ReadonlySet<number> = new Set([
  ContractType.CONTRACT_TYPE_APPRENTICESHIP,
  ContractType.CONTRACT_TYPE_CDD,
  ContractType.CONTRACT_TYPE_CDI,
  ContractType.CONTRACT_TYPE_INTERNSHIP,
]);
// Statuts réels que seuls le job d'expiration et l'admin plateforme posent.
const OTHER_STATUSES: ReadonlySet<number> = new Set([
  OfferStatus.OFFER_STATUS_DRAFT,
  OfferStatus.OFFER_STATUS_EXPIRED,
  OfferStatus.OFFER_STATUS_SUSPENDED,
]);
const WORK_MODES: ReadonlySet<number> = new Set([
  WorkMode.WORK_MODE_HYBRID,
  WorkMode.WORK_MODE_ON_SITE,
  WorkMode.WORK_MODE_REMOTE,
]);

/**
 * Applique les limites de ChangeOfferStatusRequest. Un statut UNSPECIFIED ou
 * inconnu est invalide ; brouillon, expirée ou suspendue sont des statuts
 * réels, mais le recruteur ne peut pas les poser : la transition est refusée,
 * sans regarder l'offre, donc sans rien en dire.
 */
export function parseChangeOfferStatusRequest(
  request: ChangeOfferStatusRequest,
): ChangeOfferStatusInput {
  const offerId = parseObjectId(request.offerId, "L'identifiant de l'offre est invalide.");
  const companyId = parseObjectId(request.companyId, "L'identifiant de l'entreprise est invalide.");
  const userId = parseObjectId(request.userId, "L'identifiant de l'utilisateur est invalide.");
  const { status } = request;

  if (status === OfferStatus.OFFER_STATUS_PUBLISHED || status === OfferStatus.OFFER_STATUS_FILLED) {
    return { companyId, offerId, status, userId };
  }
  if (OTHER_STATUSES.has(status)) {
    throw rpcError(
      GrpcStatus.FAILED_PRECONDITION,
      'Un recruteur peut seulement publier une offre, puis la marquer pourvue.',
    );
  }

  return invalid('Statut demandé invalide.');
}

/**
 * Applique les limites de CreateOfferRequest (offer.proto). La ville n'est
 * vérifiée qu'en longueur, et insee_code est ignoré : la vérification dans
 * la table des communes arrive avec #92, comme pour profile.
 */
export function parseCreateOfferRequest(request: CreateOfferRequest): CreateOfferInput {
  const companyId = parseObjectId(request.companyId, "L'identifiant de l'entreprise est invalide.");
  const authorId = parseObjectId(request.userId, "L'identifiant de l'utilisateur est invalide.");
  const title = request.title.trim();
  const { minExperienceYears } = request;

  if (length(title) < 1 || length(title) > TITLE_MAX || CONTROL_CHARACTER.test(title)) {
    invalid(`Le titre doit faire de 1 à ${TITLE_MAX} caractères, sur une seule ligne.`);
  }
  if (!CONTRACT_TYPES.has(request.contractType)) invalid('Type de contrat invalide.');
  if (!WORK_MODES.has(request.workMode)) invalid('Mode de travail invalide.');
  if (
    !Number.isInteger(minExperienceYears) ||
    minExperienceYears < 0 ||
    minExperienceYears > EXPERIENCE_MAX
  ) {
    invalid(`L'expérience minimale doit être un nombre d'années de 0 à ${EXPERIENCE_MAX}.`);
  }

  return {
    authorId,
    companyId,
    contractType: request.contractType,
    description: parseDescription(request.description),
    location: parseLocation(request.location),
    minExperienceYears,
    skills: parseSkills(request.skills),
    title,
    workMode: request.workMode,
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

/**
 * La limite s'applique au texte reçu, avant le nettoyage : le travail du
 * nettoyage reste borné. Une description vide une fois nettoyée (que du
 * HTML, par exemple) est refusée.
 */
function parseDescription(raw: string): string {
  const message = `La description doit faire de 1 à ${DESCRIPTION_MAX.toLocaleString('fr-FR')} caractères.`;

  if (length(raw) > DESCRIPTION_MAX) invalid(message);

  let description: string;

  try {
    description = cleanMarkdown(raw).trim();
  } catch (error: unknown) {
    if (error instanceof MarkdownCleaningError) {
      invalid('La description est trop imbriquée pour être nettoyée.');
    }
    throw error;
  }
  if (description === '') invalid(message);

  return description;
}

function parseLocation(
  location: CreateOfferRequest['location'] | null,
): CreateOfferInput['location'] {
  if (location === undefined || location === null) invalid('La localisation est obligatoire.');
  const city = location.city.trim();

  if (length(city) < 1 || length(city) > CITY_MAX || CONTROL_CHARACTER.test(city)) {
    invalid(`La ville doit faire de 1 à ${CITY_MAX} caractères.`);
  }

  const coordinates = parseCoordinates(location.coordinates);

  return coordinates === undefined ? { city } : { city, coordinates };
}

/** ObjectId d'identity, en minuscules : la même entreprise quelle que soit la casse reçue. */
function parseObjectId(id: string, message: string): string {
  if (!OBJECT_ID.test(id)) invalid(message);

  return id.toLowerCase();
}

/**
 * De 1 à 30 compétences, chacune avec un id et un libellé de 1 à 100
 * caractères, sans caractère de contrôle, sans id en double. Le libellé est
 * copié du référentiel : il n'est jamais vide, et le schéma l'exige.
 */
function parseSkills(skills: readonly OfferSkill[]): CreateOfferInput['skills'] {
  if (skills.length === 0 || skills.length > SKILLS_MAX) {
    invalid(`Une offre demande de 1 à ${SKILLS_MAX} compétences.`);
  }

  const ids = new Set<string>();

  return skills.map(({ mandatory, skill }) => {
    // proto-loader rend null pour un message absent.
    const id = (skill ?? undefined)?.id.trim() ?? '';
    const label = (skill ?? undefined)?.label.trim() ?? '';

    if (length(id) < 1 || length(id) > SKILL_ID_MAX) {
      invalid(`L'identifiant d'une compétence doit faire de 1 à ${SKILL_ID_MAX} caractères.`);
    }
    if (length(label) < 1 || length(label) > SKILL_LABEL_MAX) {
      invalid(`Le libellé d'une compétence doit faire de 1 à ${SKILL_LABEL_MAX} caractères.`);
    }
    if (CONTROL_CHARACTER.test(id) || CONTROL_CHARACTER.test(label)) {
      invalid('Une compétence contient un caractère interdit.');
    }
    if (ids.has(id)) invalid(`La compétence « ${id} » est demandée deux fois.`);
    ids.add(id);

    return { id, label, mandatory };
  });
}
