import { ApiProperty } from '@nestjs/swagger';
import { toDate } from '@posteit/contracts';
import { type Profile } from '@posteit/contracts/profile';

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

function nameOf<Name extends string>(
  values: Readonly<Record<Name, number>>,
  value: number,
): Name | undefined {
  return (Object.keys(values) as Name[]).find((name) => values[name] === value);
}
