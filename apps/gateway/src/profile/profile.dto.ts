import { ApiProperty } from '@nestjs/swagger';
import { toDate } from '@posteit/contracts';
import { type Profile, type UpsertProfileRequest } from '@posteit/contracts/profile';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsObject,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

import {
  CONTRACT_TYPE_NAMES,
  CONTRACT_TYPES,
  type ContractTypeName,
  CoordinatesDto,
  WORK_MODE_NAMES,
  WORK_MODES,
  type WorkModeName,
} from '../offer/offer.dto.js';

export class ProfileLocationDto {
  @ApiProperty({ description: 'Nom officiel, repris de la table des communes.', example: 'Lyon' })
  city!: string;

  @ApiProperty({ description: 'Chef-lieu de la commune.', type: CoordinatesDto })
  coordinates!: CoordinatesDto;

  @ApiProperty({ description: 'Code officiel géographique (INSEE).', example: '69123' })
  inseeCode!: string;
}

export class ProfileSkillDto {
  @ApiProperty({ example: 'typescript' })
  id!: string;

  @ApiProperty({ example: 'TypeScript' })
  label!: string;
}

export class ProfileDto {
  @ApiProperty({
    description: 'Vide : aucune préférence.',
    enum: CONTRACT_TYPE_NAMES,
    isArray: true,
  })
  contractTypes!: ContractTypeName[];

  @ApiProperty({ maximum: 50, minimum: 0 })
  experienceYears!: number;

  @ApiProperty({ type: ProfileLocationDto })
  location!: ProfileLocationDto;

  @ApiProperty({ type: [ProfileSkillDto] })
  skills!: ProfileSkillDto[];

  @ApiProperty({ example: '2026-12-11T10:00:00.000Z', format: 'date-time' })
  updatedAt!: string;

  @ApiProperty({ description: 'Vide : aucune préférence.', enum: WORK_MODE_NAMES, isArray: true })
  workModes!: WorkModeName[];
}

// Mêmes limites que profile.proto : la gateway refuse tôt, profile revérifie
// (la commune surtout, dans sa table).

export class ProfileSkillInputDto {
  @ApiProperty({ example: 'typescript', maxLength: 100, minLength: 1 })
  @IsString({ message: 'Chaque compétence doit avoir un identifiant.' })
  @Length(1, 100, { message: 'L’identifiant d’une compétence doit faire de 1 à 100 caractères.' })
  id!: string;

  @ApiProperty({ example: 'TypeScript', maxLength: 100, minLength: 1 })
  @IsString({ message: 'Chaque compétence doit avoir un libellé.' })
  @Length(1, 100, { message: 'Le libellé d’une compétence doit faire de 1 à 100 caractères.' })
  label!: string;
}

export class UpsertProfileDto {
  @ApiProperty({ enum: CONTRACT_TYPE_NAMES, isArray: true })
  @IsArray({ message: 'Les types de contrat forment une liste, vide pour aucune préférence.' })
  @IsIn(CONTRACT_TYPE_NAMES, {
    each: true,
    message: `Type de contrat inconnu : ${CONTRACT_TYPE_NAMES.join(', ')}.`,
  })
  contractTypes!: ContractTypeName[];

  @ApiProperty({ maximum: 50, minimum: 0 })
  @IsInt({ message: 'L’expérience doit être un nombre d’années de 0 à 50.' })
  @Max(50, { message: 'L’expérience doit être un nombre d’années de 0 à 50.' })
  @Min(0, { message: 'L’expérience doit être un nombre d’années de 0 à 50.' })
  experienceYears!: number;

  @ApiProperty({ description: 'Code INSEE de la commune choisie dans la liste.', example: '69123' })
  @IsString({ message: 'Choisissez la commune dans la liste des communes.' })
  @Length(5, 5, { message: 'Choisissez la commune dans la liste des communes.' })
  inseeCode!: string;

  @ApiProperty({ type: [ProfileSkillInputDto] })
  @ArrayMaxSize(50, { message: 'Un profil compte au plus 50 compétences.' })
  @IsArray({ message: 'Les compétences forment une liste.' })
  @IsObject({ each: true, message: 'Chaque compétence a un identifiant et un libellé.' })
  @Type(() => ProfileSkillInputDto)
  @ValidateNested({ each: true })
  skills!: ProfileSkillInputDto[];

  @ApiProperty({ enum: WORK_MODE_NAMES, isArray: true })
  @IsArray({ message: 'Les modes de travail forment une liste, vide pour aucune préférence.' })
  @IsIn(WORK_MODE_NAMES, {
    each: true,
    message: `Mode de travail inconnu : ${WORK_MODE_NAMES.join(', ')}.`,
  })
  workModes!: WorkModeName[];
}

/** Réponse publique : énumérations en minuscules, dates ISO, sans l'identifiant (c'est « moi »). */
export function toProfileDto(profile: null | Profile | undefined): ProfileDto {
  // grpc-js rend null, et non undefined, pour un message absent.
  const updatedAt = toDate(profile?.updatedAt);
  const coordinates = profile?.location?.coordinates;
  const contractTypes = (profile?.contractTypes ?? []).map((type) => nameOf(CONTRACT_TYPES, type));
  const workModes = (profile?.workModes ?? []).map((mode) => nameOf(WORK_MODES, mode));

  // profile rend toujours un profil complet : sinon, c'est un bug à remonter en 500.
  if (
    !profile?.location ||
    !coordinates ||
    !updatedAt ||
    contractTypes.includes(undefined) ||
    workModes.includes(undefined)
  ) {
    throw new Error('Réponse de profile incomplète');
  }

  return Object.assign(new ProfileDto(), {
    contractTypes: contractTypes as ContractTypeName[],
    experienceYears: profile.experienceYears,
    location: {
      city: profile.location.city,
      coordinates: { latitude: coordinates.latitude, longitude: coordinates.longitude },
      inseeCode: profile.location.inseeCode,
    },
    skills: profile.skills.map(({ id, label }) => ({ id, label })),
    updatedAt: updatedAt.toISOString(),
    workModes: workModes as WorkModeName[],
  });
}

/** La requête gRPC : l'utilisateur vient du jeton ; le nom de la commune, de la table de profile. */
export function toUpsertProfileRequest(
  body: UpsertProfileDto,
  userId: string,
): UpsertProfileRequest {
  return {
    contractTypes: body.contractTypes.map((name) => CONTRACT_TYPES[name]),
    experienceYears: body.experienceYears,
    location: { city: '', coordinates: undefined, inseeCode: body.inseeCode },
    skills: body.skills.map(({ id, label }) => ({ id, label })),
    userId,
    workModes: body.workModes.map((name) => WORK_MODES[name]),
  };
}

function nameOf<Name extends string>(
  values: Readonly<Record<Name, number>>,
  value: number,
): Name | undefined {
  return (Object.keys(values) as Name[]).find((name) => values[name] === value);
}
