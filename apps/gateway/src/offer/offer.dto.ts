import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { toDate } from '@posteit/contracts';
import { ContractType, WorkMode } from '@posteit/contracts/common';
import {
  type ChangeOfferStatusRequest,
  type CreateOfferRequest,
  type Offer,
  OfferStatus,
} from '@posteit/contracts/offer';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

// Mêmes limites que offer.proto : la gateway refuse tôt, offer revérifie
// (après trim, et en nettoyant la description).

export const CONTRACT_TYPES = {
  apprenticeship: ContractType.CONTRACT_TYPE_APPRENTICESHIP,
  cdd: ContractType.CONTRACT_TYPE_CDD,
  cdi: ContractType.CONTRACT_TYPE_CDI,
  internship: ContractType.CONTRACT_TYPE_INTERNSHIP,
} as const;

export const WORK_MODES = {
  hybrid: WorkMode.WORK_MODE_HYBRID,
  on_site: WorkMode.WORK_MODE_ON_SITE,
  remote: WorkMode.WORK_MODE_REMOTE,
} as const;

const STATUSES = {
  draft: OfferStatus.OFFER_STATUS_DRAFT,
  expired: OfferStatus.OFFER_STATUS_EXPIRED,
  filled: OfferStatus.OFFER_STATUS_FILLED,
  published: OfferStatus.OFFER_STATUS_PUBLISHED,
  suspended: OfferStatus.OFFER_STATUS_SUSPENDED,
} as const;

export type ContractTypeName = keyof typeof CONTRACT_TYPES;
export type OfferStatusName = keyof typeof STATUSES;
export type WorkModeName = keyof typeof WORK_MODES;

export const CONTRACT_TYPE_NAMES = Object.keys(CONTRACT_TYPES) as ContractTypeName[];
export const WORK_MODE_NAMES = Object.keys(WORK_MODES) as WorkModeName[];

/** Les statuts qu'un recruteur peut demander : publier, puis marquer pourvue. */
const RECRUITER_STATUSES = {
  filled: OfferStatus.OFFER_STATUS_FILLED,
  published: OfferStatus.OFFER_STATUS_PUBLISHED,
} as const;

export type RecruiterStatusName = keyof typeof RECRUITER_STATUSES;

const RECRUITER_STATUS_NAMES = Object.keys(RECRUITER_STATUSES) as RecruiterStatusName[];

export class ChangeOfferStatusDto {
  @ApiProperty({
    description: '`published` publie un brouillon ; `filled` marque pourvue une offre publiée.',
    enum: RECRUITER_STATUS_NAMES,
  })
  @IsIn(RECRUITER_STATUS_NAMES, {
    message: 'Statut demandé : published (publier) ou filled (marquer pourvue).',
  })
  status!: RecruiterStatusName;
}

export class CoordinatesDto {
  @ApiProperty({ example: 45.764, maximum: 90, minimum: -90 })
  @IsNumber({}, { message: 'La latitude doit être un nombre.' })
  @Max(90, { message: 'La latitude doit être comprise entre -90 et 90.' })
  @Min(-90, { message: 'La latitude doit être comprise entre -90 et 90.' })
  latitude!: number;

  @ApiProperty({ example: 4.836, maximum: 180, minimum: -180 })
  @IsNumber({}, { message: 'La longitude doit être un nombre.' })
  @Max(180, { message: 'La longitude doit être comprise entre -180 et 180.' })
  @Min(-180, { message: 'La longitude doit être comprise entre -180 et 180.' })
  longitude!: number;
}

export class LocationDto {
  @ApiProperty({ example: 'Lyon', maxLength: 100, minLength: 1 })
  @IsString({ message: 'La ville est obligatoire.' })
  @Length(1, 100, { message: 'La ville doit faire de 1 à 100 caractères.' })
  city!: string;

  @ApiPropertyOptional({
    description: 'Facultatives : sans elles, le matching compare les communes seulement.',
    type: CoordinatesDto,
  })
  // @IsOptional() laisse aussi passer null : il est traité comme une absence.
  @IsObject({ message: 'Les coordonnées doivent donner une latitude et une longitude.' })
  @IsOptional()
  @Type(() => CoordinatesDto)
  @ValidateNested()
  coordinates?: CoordinatesDto | null;
}

export class OfferSkillDto {
  @ApiProperty({ description: 'Identifiant dans le référentiel.', example: 'typescript' })
  @IsString({ message: 'Chaque compétence doit avoir un identifiant.' })
  @Length(1, 100, {
    message: 'L’identifiant d’une compétence doit faire de 1 à 100 caractères.',
  })
  id!: string;

  @ApiProperty({ example: 'TypeScript', maxLength: 100, minLength: 1 })
  @IsString({ message: 'Chaque compétence doit avoir un libellé.' })
  @Length(1, 100, { message: 'Le libellé d’une compétence doit faire de 1 à 100 caractères.' })
  label!: string;

  @ApiProperty({ description: 'false : souhaitée ; true : obligatoire.' })
  @IsBoolean({ message: 'Une compétence est obligatoire ou souhaitée (mandatory : booléen).' })
  mandatory!: boolean;
}

export class CreateOfferDto {
  @ApiProperty({ enum: CONTRACT_TYPE_NAMES })
  @IsIn(CONTRACT_TYPE_NAMES, {
    message: `Type de contrat inconnu : ${CONTRACT_TYPE_NAMES.join(', ')}.`,
  })
  contractType!: ContractTypeName;

  @ApiProperty({
    description: 'Markdown. Le HTML et les liens dangereux sont retirés par le service offer.',
    maxLength: 10_000,
    minLength: 1,
  })
  @IsString({ message: 'La description est obligatoire.' })
  @Length(1, 10_000, { message: 'La description doit faire de 1 à 10 000 caractères.' })
  description!: string;

  @ApiProperty({ type: LocationDto })
  @IsObject({ message: 'La localisation est obligatoire.' })
  @Type(() => LocationDto)
  @ValidateNested()
  location!: LocationDto;

  @ApiProperty({ example: 2, maximum: 50, minimum: 0 })
  @IsInt({ message: 'L’expérience minimale est un nombre entier d’années.' })
  @Max(50, { message: 'L’expérience minimale va de 0 à 50 ans.' })
  @Min(0, { message: 'L’expérience minimale va de 0 à 50 ans.' })
  minExperienceYears!: number;

  @ApiProperty({ maxItems: 30, minItems: 1, type: [OfferSkillDto] })
  @ArrayMaxSize(30, { message: 'Une offre demande de 1 à 30 compétences.' })
  @ArrayMinSize(1, { message: 'Une offre demande de 1 à 30 compétences.' })
  @IsArray({ message: 'Une offre demande de 1 à 30 compétences.' })
  @IsObject({
    each: true,
    message:
      'Chaque compétence a un identifiant, un libellé et une mention obligatoire ou souhaitée.',
  })
  @Type(() => OfferSkillDto)
  @ValidateNested({ each: true })
  skills!: OfferSkillDto[];

  @ApiProperty({ example: 'Développeur·se back-end', maxLength: 120, minLength: 1 })
  @IsString({ message: 'Le titre est obligatoire.' })
  @Length(1, 120, { message: 'Le titre doit faire de 1 à 120 caractères.' })
  title!: string;

  @ApiProperty({ enum: WORK_MODE_NAMES })
  @IsIn(WORK_MODE_NAMES, { message: `Mode de travail inconnu : ${WORK_MODE_NAMES.join(', ')}.` })
  workMode!: WorkModeName;
}

export class OfferDto {
  @ApiProperty({ example: '6b17d8f55a4f89216edec419' })
  authorId!: string;

  @ApiProperty({ example: '6b17d8f55a4f89216edec420' })
  companyId!: string;

  @ApiProperty({ enum: CONTRACT_TYPE_NAMES })
  contractType!: ContractTypeName;

  @ApiProperty({ example: '2026-12-10T10:00:00.000Z', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ description: 'Markdown nettoyé.' })
  description!: string;

  @ApiPropertyOptional({
    description: 'Fin de diffusion, 60 jours après la publication. Absente pour un brouillon.',
    format: 'date-time',
  })
  expiresAt?: string;

  @ApiProperty({ example: '6b17d8f55a4f89216edec421' })
  id!: string;

  @ApiProperty({ type: LocationDto })
  location!: LocationDto;

  @ApiProperty()
  minExperienceYears!: number;

  @ApiPropertyOptional({ description: 'Absente pour un brouillon.', format: 'date-time' })
  publishedAt?: string;

  @ApiProperty({ type: [OfferSkillDto] })
  skills!: OfferSkillDto[];

  @ApiProperty({ enum: Object.keys(STATUSES) })
  status!: OfferStatusName;

  @ApiProperty()
  title!: string;

  @ApiProperty({ example: '2026-12-10T10:00:00.000Z', format: 'date-time' })
  updatedAt!: string;

  @ApiProperty({ enum: WORK_MODE_NAMES })
  workMode!: WorkModeName;
}

/** La requête gRPC : l'entreprise et l'auteur viennent du jeton. */
export function toChangeOfferStatusRequest(
  offerId: string,
  body: ChangeOfferStatusDto,
  caller: { companyId: string; userId: string },
): ChangeOfferStatusRequest {
  return {
    companyId: caller.companyId,
    offerId,
    status: RECRUITER_STATUSES[body.status],
    userId: caller.userId,
  };
}

/**
 * La requête gRPC : l'entreprise et l'auteur viennent du jeton, jamais du
 * corps. insee_code reste vide tant que la table des communes n'est pas
 * livrée (#92).
 */
export function toCreateOfferRequest(
  body: CreateOfferDto,
  caller: { companyId: string; userId: string },
): CreateOfferRequest {
  const { city, coordinates } = body.location;

  return {
    companyId: caller.companyId,
    contractType: CONTRACT_TYPES[body.contractType],
    description: body.description,
    location: {
      city,
      coordinates: coordinates
        ? { latitude: coordinates.latitude, longitude: coordinates.longitude }
        : undefined,
      inseeCode: '',
    },
    minExperienceYears: body.minExperienceYears,
    skills: body.skills.map(({ id, label, mandatory }) => ({ mandatory, skill: { id, label } })),
    title: body.title,
    userId: caller.userId,
    workMode: WORK_MODES[body.workMode],
  };
}

/** Réponse publique : énumérations en minuscules, compétences à plat, dates ISO. */
export function toOfferDto(offer: null | Offer | undefined): OfferDto {
  // grpc-js rend null, et non undefined, pour un message absent.
  const createdAt = toDate(offer?.createdAt);
  const updatedAt = toDate(offer?.updatedAt);
  const contractType = offer ? nameOf(CONTRACT_TYPES, offer.contractType) : undefined;
  const workMode = offer ? nameOf(WORK_MODES, offer.workMode) : undefined;
  const status = offer ? nameOf(STATUSES, offer.status) : undefined;

  // offer rend toujours une offre complète : sinon, c'est un bug à remonter en 500.
  if (
    !offer?.location ||
    !createdAt ||
    !updatedAt ||
    contractType === undefined ||
    workMode === undefined ||
    status === undefined
  ) {
    throw new Error('Réponse d’offer incomplète');
  }

  const { city, coordinates } = offer.location;
  const publishedAt = toDate(offer.publishedAt);
  const expiresAt = toDate(offer.expiresAt);

  return Object.assign(new OfferDto(), {
    authorId: offer.authorId,
    companyId: offer.companyId,
    contractType,
    createdAt: createdAt.toISOString(),
    description: offer.description,
    ...(expiresAt && { expiresAt: expiresAt.toISOString() }),
    id: offer.id,
    location: coordinates
      ? { city, coordinates: { latitude: coordinates.latitude, longitude: coordinates.longitude } }
      : { city },
    minExperienceYears: offer.minExperienceYears,
    ...(publishedAt && { publishedAt: publishedAt.toISOString() }),
    skills: offer.skills.map(({ mandatory, skill }) => ({
      id: skill?.id ?? '',
      label: skill?.label ?? '',
      mandatory,
    })),
    status,
    title: offer.title,
    updatedAt: updatedAt.toISOString(),
    workMode,
  });
}

function nameOf<Name extends string>(
  values: Readonly<Record<Name, number>>,
  value: number,
): Name | undefined {
  return (Object.keys(values) as Name[]).find((name) => values[name] === value);
}
