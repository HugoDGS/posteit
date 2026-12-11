import { RpcException } from '@nestjs/microservices';
import { ContractType, WorkMode } from '@posteit/contracts/common';
import { type UpsertProfileRequest } from '@posteit/contracts/profile';
import { GrpcStatus } from '@posteit/utils';
import { describe, expect, it } from 'vitest';

import { type Communes } from '../src/communes/communes.js';
import {
  parseGetProfileRequest,
  parseSearchCommunesRequest,
  parseUpsertProfileRequest,
} from '../src/profiles/profile-input.js';

// Valeur hors de l'enum, comme le réseau peut en envoyer : `never` passe dans les deux enums.
const UNKNOWN_ENUM_VALUE = 42 as never;
const USER_ID = '6b17c03737b37677c98a8425';

const LYON = { coordinates: { latitude: 45.758, longitude: 4.8351 }, name: 'Lyon' };
// Deux homonymes de départements différents, et une commune corse.
const communes: Communes = new Map([
  ['2A004', { coordinates: { latitude: 41.91935, longitude: 8.73912 }, name: 'Ajaccio' }],
  ['69123', LYON],
  ['93066', { coordinates: { latitude: 48.93616, longitude: 2.3584 }, name: 'Saint-Denis' }],
  ['97411', { coordinates: { latitude: -20.87941, longitude: 55.44784 }, name: 'Saint-Denis' }],
]);

const valid: UpsertProfileRequest = {
  contractTypes: [ContractType.CONTRACT_TYPE_CDI],
  experienceYears: 3,
  location: { city: 'Lyon', coordinates: undefined, inseeCode: '69123' },
  skills: [{ id: 'typescript', label: 'TypeScript' }],
  userId: USER_ID,
  workModes: [WorkMode.WORK_MODE_HYBRID],
};

function expectInvalid(
  request: Partial<UpsertProfileRequest> | Record<string, unknown>,
  message: RegExp,
): void {
  expect(messageOf(() => parse({ ...valid, ...request }))).toMatch(message);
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

/** Valide avec la table de test ; la localisation reçue n'a pas besoin de coordonnées. */
function parse(
  request: Partial<UpsertProfileRequest>,
): ReturnType<typeof parseUpsertProfileRequest> {
  return parseUpsertProfileRequest(request as UpsertProfileRequest, communes);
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
  it('prend la commune dans la table et garde le reste', () => {
    expect(parse(valid)).toEqual({
      contractTypes: [ContractType.CONTRACT_TYPE_CDI],
      experienceYears: 3,
      location: { city: 'Lyon', coordinates: LYON.coordinates, inseeCode: '69123' },
      skills: [{ id: 'typescript', label: 'TypeScript' }],
      userId: USER_ID,
      workModes: [WorkMode.WORK_MODE_HYBRID],
    });
  });

  it('accepte des listes vides, sans préférence ni compétence', () => {
    expect(parse({ ...valid, contractTypes: [], skills: [], workModes: [] })).toMatchObject({
      contractTypes: [],
      skills: [],
      workModes: [],
    });
  });

  it('ignore les doublons, en gardant le premier', () => {
    const result = parse({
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
    expect(parse({ ...valid, skills: skills(50) }).skills).toHaveLength(50);
    expect(parse({ ...valid, skills: [...skills(50), ...skills(50)] }).skills).toHaveLength(50);
    expectInvalid({ skills: skills(51) }, /au plus 50 compétences/);
  });

  it('refuse une compétence sans identifiant', () => {
    expectInvalid({ skills: [{ id: '  ', label: 'Vide' }] }, /identifiant/);
  });

  it('accepte une expérience de 0 à 50 ans', () => {
    expect(parse({ ...valid, experienceYears: 0 }).experienceYears).toBe(0);
    expect(parse({ ...valid, experienceYears: 50 }).experienceYears).toBe(50);
  });

  it.each([-1, 51, 2.5, Number.NaN])('refuse une expérience de %s ans', (experienceYears) => {
    expectInvalid({ experienceYears }, /expérience/);
  });

  // proto-loader rend null pour un message absent : c'est ce cas qu'on teste.
  // eslint-disable-next-line unicorn/no-null -- voir ci-dessus
  it.each([undefined, null])('refuse une localisation absente (%s)', (location) => {
    expectInvalid({ location }, /localisation est obligatoire/);
  });

  it('écrit le nom et les coordonnées de la table, pas ceux reçus', () => {
    const location = {
      city: 'Paris',
      coordinates: { latitude: 0, longitude: 0 },
      inseeCode: ' 69123 ',
    };

    expect(parse({ ...valid, location }).location).toEqual({
      city: 'Lyon',
      coordinates: LYON.coordinates,
      inseeCode: '69123',
    });
  });

  it('accepte un code corse en minuscules', () => {
    expect(
      parse({ ...valid, location: { city: '', coordinates: undefined, inseeCode: '2a004' } })
        .location,
    ).toMatchObject({
      city: 'Ajaccio',
      inseeCode: '2A004',
    });
  });

  it('garde distinctes deux communes homonymes', () => {
    const [north, reunion] = ['93066', '97411'].map(
      (inseeCode) =>
        parse({ ...valid, location: { city: 'Saint-Denis', coordinates: undefined, inseeCode } })
          .location,
    );

    expect(north).toMatchObject({ city: 'Saint-Denis', inseeCode: '93066' });
    expect(reunion).toMatchObject({ city: 'Saint-Denis', inseeCode: '97411' });
    expect(north?.coordinates).not.toEqual(reunion?.coordinates);
  });

  // 75108 : un arrondissement de Paris, hors de la table (décision de #92).
  it.each(['', ' '.repeat(3), '00000', '75108', 'Lyon', '69123x'])(
    'refuse le code INSEE %j',
    (inseeCode) => {
      expectInvalid(
        { location: { city: 'Lyon', coordinates: undefined, inseeCode } },
        /Commune inconnue/,
      );
    },
  );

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

describe('parseSearchCommunesRequest', () => {
  it('garde la recherche sans espaces autour, et la limite', () => {
    expect(parseSearchCommunesRequest({ limit: 5, query: ' ly ' })).toEqual({
      limit: 5,
      query: 'ly',
    });
  });

  it.each(['', ' l ', 'é'.repeat(101)])('refuse la recherche %j', (query) => {
    expect(messageOf(() => parseSearchCommunesRequest({ limit: 0, query }))).toMatch(/de 2 à 100/);
  });

  it.each([-1, 1.5, Number.NaN])('refuse la limite %s', (limit) => {
    expect(messageOf(() => parseSearchCommunesRequest({ limit, query: 'lyon' }))).toMatch(
      /positif/,
    );
  });
});
