import { RpcException } from '@nestjs/microservices';
import { ContractType, WorkMode } from '@posteit/contracts/common';
import { type UpsertProfileRequest } from '@posteit/contracts/profile';
import { GrpcStatus } from '@posteit/utils';
import { describe, expect, it } from 'vitest';

import {
  parseGetProfileRequest,
  parseUpsertProfileRequest,
} from '../src/profiles/profile-input.js';

// Valeur hors de l'enum, comme le réseau peut en envoyer : `never` passe dans les deux enums.
const UNKNOWN_ENUM_VALUE = 42 as never;
const USER_ID = '6b17c03737b37677c98a8425';

const valid: UpsertProfileRequest = {
  contractTypes: [ContractType.CONTRACT_TYPE_CDI],
  experienceYears: 3,
  location: { city: ' Lyon ', coordinates: { latitude: 45.76, longitude: 4.84 }, inseeCode: '' },
  skills: [{ id: 'typescript', label: 'TypeScript' }],
  userId: USER_ID,
  workModes: [WorkMode.WORK_MODE_HYBRID],
};

function expectInvalid(
  request: Partial<UpsertProfileRequest> | Record<string, unknown>,
  message: RegExp,
): void {
  expect(messageOf(() => parseUpsertProfileRequest({ ...valid, ...request }))).toMatch(message);
}

function messageOf(action: () => unknown): string {
  try {
    action();
  } catch (error: unknown) {
    expect(error).toBeInstanceOf(RpcException);
    const { code, message } = (error as RpcException).getError() as {
      code: number;
      message: string;
    };

    expect(code).toBe(GrpcStatus.INVALID_ARGUMENT);

    return message;
  }

  throw new Error('aucune erreur levée');
}

/** `count` compétences distinctes. */
function skills(count: number): UpsertProfileRequest['skills'] {
  return Array.from({ length: count }, (_, index) => ({ id: `s${index}`, label: `S${index}` }));
}

describe('parseGetProfileRequest', () => {
  it('rend l’ObjectId en minuscules', () => {
    expect(parseGetProfileRequest({ userId: USER_ID.toUpperCase() })).toBe(USER_ID);
  });

  it.each(['', 'ada', `${USER_ID}0`, 'z'.repeat(24)])('refuse l’identifiant « %s »', (userId) => {
    expect(messageOf(() => parseGetProfileRequest({ userId }))).toMatch(/identifiant/);
  });
});

describe('parseUpsertProfileRequest', () => {
  it('normalise la ville et garde le reste', () => {
    expect(parseUpsertProfileRequest(valid)).toEqual({
      contractTypes: [ContractType.CONTRACT_TYPE_CDI],
      experienceYears: 3,
      location: { city: 'Lyon', coordinates: { latitude: 45.76, longitude: 4.84 } },
      skills: [{ id: 'typescript', label: 'TypeScript' }],
      userId: USER_ID,
      workModes: [WorkMode.WORK_MODE_HYBRID],
    });
  });

  it('accepte des listes vides, sans préférence ni compétence', () => {
    expect(
      parseUpsertProfileRequest({ ...valid, contractTypes: [], skills: [], workModes: [] }),
    ).toMatchObject({ contractTypes: [], skills: [], workModes: [] });
  });

  it('accepte une localisation sans coordonnées, qu’elles soient absentes ou nulles', () => {
    // proto-loader rend null pour un message absent : c'est ce cas qu'on teste.
    // eslint-disable-next-line unicorn/no-null -- voir ci-dessus
    for (const coordinates of [undefined, null]) {
      const location = { city: 'Lyon', coordinates } as UpsertProfileRequest['location'];

      expect(parseUpsertProfileRequest({ ...valid, location }).location).toEqual({ city: 'Lyon' });
    }
  });

  it('ignore les doublons, en gardant le premier', () => {
    const result = parseUpsertProfileRequest({
      ...valid,
      contractTypes: [ContractType.CONTRACT_TYPE_CDI, ContractType.CONTRACT_TYPE_CDI],
      skills: [
        { id: 'ts', label: 'TypeScript' },
        { id: ' ts ', label: 'TS' },
      ],
      workModes: [WorkMode.WORK_MODE_REMOTE, WorkMode.WORK_MODE_REMOTE],
    });

    expect(result).toMatchObject({
      contractTypes: [ContractType.CONTRACT_TYPE_CDI],
      skills: [{ id: 'ts', label: 'TypeScript' }],
      workModes: [WorkMode.WORK_MODE_REMOTE],
    });
  });

  it('accepte 50 compétences et en refuse 51, doublons comptés une fois', () => {
    expect(parseUpsertProfileRequest({ ...valid, skills: skills(50) }).skills).toHaveLength(50);
    expect(
      parseUpsertProfileRequest({ ...valid, skills: [...skills(50), ...skills(50)] }).skills,
    ).toHaveLength(50);
    expectInvalid({ skills: skills(51) }, /au plus 50 compétences/);
  });

  it('refuse une compétence sans identifiant', () => {
    expectInvalid({ skills: [{ id: '  ', label: 'Vide' }] }, /identifiant/);
  });

  it('accepte une expérience de 0 à 50 ans', () => {
    expect(parseUpsertProfileRequest({ ...valid, experienceYears: 0 }).experienceYears).toBe(0);
    expect(parseUpsertProfileRequest({ ...valid, experienceYears: 50 }).experienceYears).toBe(50);
  });

  it.each([-1, 51, 2.5, Number.NaN])('refuse une expérience de %s ans', (experienceYears) => {
    expectInvalid({ experienceYears }, /expérience/);
  });

  // proto-loader rend null pour un message absent : c'est ce cas qu'on teste.
  // eslint-disable-next-line unicorn/no-null -- voir ci-dessus
  it.each([undefined, null])('refuse une localisation absente (%s)', (location) => {
    expectInvalid({ location }, /localisation est obligatoire/);
  });

  it.each(['', ' '.repeat(3), 'é'.repeat(101), 'Lyon\nParis', 'Ly\u0000on'])(
    'refuse la ville %j',
    (city) => {
      expectInvalid({ location: { city, coordinates: undefined } }, /ville/);
    },
  );

  it('accepte une ville de 100 caractères', () => {
    const city = 'é'.repeat(100);

    expect(
      parseUpsertProfileRequest({
        ...valid,
        location: { city, coordinates: undefined, inseeCode: '' },
      }).location,
    ).toEqual({ city });
  });

  it.each([
    [{ latitude: 90.1, longitude: 0 }, /latitude/],
    [{ latitude: -90.1, longitude: 0 }, /latitude/],
    [{ latitude: Number.NaN, longitude: 0 }, /latitude/],
    [{ latitude: 0, longitude: 180.1 }, /longitude/],
    [{ latitude: 0, longitude: -180.1 }, /longitude/],
    [{ latitude: 0, longitude: Number.POSITIVE_INFINITY }, /longitude/],
  ])('refuse les coordonnées %j', (coordinates, message) => {
    expectInvalid({ location: { city: 'Lyon', coordinates } }, message);
  });

  it('accepte les coordonnées aux bornes', () => {
    const coordinates = { latitude: -90, longitude: 180 };

    expect(
      parseUpsertProfileRequest({
        ...valid,
        location: { city: 'Lyon', coordinates, inseeCode: '' },
      }).location,
    ).toEqual({ city: 'Lyon', coordinates });
  });

  it.each([WorkMode.WORK_MODE_UNSPECIFIED, WorkMode.UNRECOGNIZED, UNKNOWN_ENUM_VALUE])(
    'refuse le mode de travail %s',
    (mode) => {
      expectInvalid({ workModes: [WorkMode.WORK_MODE_REMOTE, mode] }, /Mode de travail/);
    },
  );

  it.each([ContractType.CONTRACT_TYPE_UNSPECIFIED, ContractType.UNRECOGNIZED, UNKNOWN_ENUM_VALUE])(
    'refuse le type de contrat %s',
    (type) => {
      expectInvalid({ contractTypes: [type] }, /Type de contrat/);
    },
  );

  it('refuse un identifiant d’utilisateur invalide', () => {
    expectInvalid({ userId: 'ada' }, /identifiant/);
  });
});
