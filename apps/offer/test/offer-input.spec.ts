import { RpcException } from '@nestjs/microservices';
import { ContractType, WorkMode } from '@posteit/contracts/common';
import { type CreateOfferRequest } from '@posteit/contracts/offer';
import { GrpcStatus } from '@posteit/utils';
import { describe, expect, it } from 'vitest';

import { parseCreateOfferRequest } from '../src/offers/offer-input.js';

const valid: CreateOfferRequest = {
  companyId: '6751F0C2A1B2C3D4E5F60721',
  contractType: ContractType.CONTRACT_TYPE_INTERNSHIP,
  description: '## Missions\n\n- Développer les écrans de recherche',
  location: { city: ' Lyon ', coordinates: undefined, inseeCode: '69123' },
  minExperienceYears: 1,
  skills: [
    { mandatory: true, skill: { id: ' typescript ', label: ' TypeScript ' } },
    { mandatory: false, skill: { id: 'react', label: 'React' } },
  ],
  title: '  Stage développeur front  ',
  userId: '6751f0c2a1b2c3d4e5f60720',
  workMode: WorkMode.WORK_MODE_HYBRID,
};

// Valeur hors de l'enum, comme le réseau peut en envoyer : `never` passe dans les deux enums.
const UNKNOWN_ENUM_VALUE = 42 as never;

/** L'erreur levée, pour vérifier son code gRPC et son message. */
function rejection(request: CreateOfferRequest): { code: number; message: string } {
  try {
    parseCreateOfferRequest(request);
  } catch (error: unknown) {
    expect(error).toBeInstanceOf(RpcException);

    return (error as RpcException).getError() as { code: number; message: string };
  }
  throw new Error('aucune erreur levée');
}

describe('parseCreateOfferRequest', () => {
  it('rend une offre normalisée : ids en minuscules, textes sans espaces autour', () => {
    expect(parseCreateOfferRequest(valid)).toEqual({
      authorId: '6751f0c2a1b2c3d4e5f60720',
      companyId: '6751f0c2a1b2c3d4e5f60721',
      contractType: ContractType.CONTRACT_TYPE_INTERNSHIP,
      description: '## Missions\n\n- Développer les écrans de recherche',
      location: { city: 'Lyon' },
      minExperienceYears: 1,
      skills: [
        { id: 'typescript', label: 'TypeScript', mandatory: true },
        { id: 'react', label: 'React', mandatory: false },
      ],
      title: 'Stage développeur front',
      workMode: WorkMode.WORK_MODE_HYBRID,
    });
  });

  it('nettoie la description du HTML et des liens dangereux', () => {
    const { description } = parseCreateOfferRequest({
      ...valid,
      description: 'Rejoignez-nous <script>alert(1)</script> [ici](javascript:alert(1))',
    });

    expect(description).toBe('Rejoignez-nous  ici');
  });

  it('ignore insee_code tant que la table des communes n’est pas branchée (#92)', () => {
    expect(parseCreateOfferRequest(valid).location).not.toHaveProperty('inseeCode');
  });

  it('accepte un id et un libellé de compétence de 100 caractères', () => {
    const skill = { id: 'é'.repeat(100), label: 'é'.repeat(100) };

    expect(
      parseCreateOfferRequest({ ...valid, skills: [{ mandatory: true, skill }] }).skills,
    ).toEqual([{ ...skill, mandatory: true }]);
  });

  it('garde des coordonnées valides', () => {
    const location = {
      city: 'Lyon',
      coordinates: { latitude: 45.76, longitude: 4.83 },
      inseeCode: '',
    };

    expect(parseCreateOfferRequest({ ...valid, location }).location).toEqual({
      city: 'Lyon',
      coordinates: { latitude: 45.76, longitude: 4.83 },
    });
  });

  it.each([
    ['companyId mal formé', { companyId: 'acme' }, /entreprise/],
    ['userId mal formé', { userId: '' }, /utilisateur/],
    ['titre vide', { title: ' '.repeat(3) }, /titre/],
    ['titre de 121 caractères', { title: 'a'.repeat(121) }, /titre/],
    ['titre sur deux lignes', { title: 'Stage\nfront' }, /titre/],
    ['description vide', { description: '' }, /description/],
    ['description de 10 001 caractères', { description: 'a'.repeat(10_001) }, /description/],
    ['description vide une fois nettoyée', { description: '<p></p>' }, /description/],
    ['localisation absente', { location: undefined }, /localisation/],
    ['ville vide', { location: { city: ' ', coordinates: undefined, inseeCode: '' } }, /ville/],
    [
      'latitude NaN',
      {
        location: {
          city: 'Lyon',
          coordinates: { latitude: Number.NaN, longitude: 0 },
          inseeCode: '',
        },
      },
      /latitude/,
    ],
    [
      'longitude NaN',
      {
        location: {
          city: 'Lyon',
          coordinates: { latitude: 0, longitude: Number.NaN },
          inseeCode: '',
        },
      },
      /longitude/,
    ],
    [
      'latitude hors bornes',
      { location: { city: 'Lyon', coordinates: { latitude: 91, longitude: 0 }, inseeCode: '' } },
      /latitude/,
    ],
    [
      'type de contrat non précisé',
      { contractType: ContractType.CONTRACT_TYPE_UNSPECIFIED },
      /contrat/,
    ],
    ['type de contrat inconnu', { contractType: UNKNOWN_ENUM_VALUE }, /contrat/],
    ['mode de travail inconnu', { workMode: UNKNOWN_ENUM_VALUE }, /travail/],
    ['mode de travail non précisé', { workMode: WorkMode.WORK_MODE_UNSPECIFIED }, /travail/],
    ['expérience négative', { minExperienceYears: -1 }, /expérience/],
    ['expérience de 51 ans', { minExperienceYears: 51 }, /expérience/],
    ['expérience non entière', { minExperienceYears: 1.5 }, /expérience/],
    ['aucune compétence', { skills: [] }, /compétences/],
    [
      '31 compétences',
      {
        skills: Array.from({ length: 31 }, (_, index) => ({
          mandatory: false,
          skill: { id: `skill-${index}`, label: '' },
        })),
      },
      /compétences/,
    ],
    [
      'compétence sans id',
      { skills: [{ mandatory: true, skill: { id: ' ', label: 'X' } }] },
      /identifiant/,
    ],
    ['compétence absente', { skills: [{ mandatory: true, skill: undefined }] }, /identifiant/],
    [
      'id de compétence de 101 caractères',
      { skills: [{ mandatory: true, skill: { id: 'é'.repeat(101), label: 'X' } }] },
      /identifiant/,
    ],
    [
      'libellé vide',
      { skills: [{ mandatory: true, skill: { id: 'typescript', label: ' ' } }] },
      /libellé/,
    ],
    [
      'libellé de 101 caractères',
      { skills: [{ mandatory: true, skill: { id: 'x', label: 'é'.repeat(101) } }] },
      /libellé/,
    ],
    [
      'id de compétence avec un retour à la ligne',
      { skills: [{ mandatory: true, skill: { id: 'a\nb', label: 'X' } }] },
      /caractère interdit/,
    ],
    [
      'libellé avec un caractère nul',
      { skills: [{ mandatory: true, skill: { id: 'x', label: 'X\u0000' } }] },
      /caractère interdit/,
    ],
    [
      'compétence en double',
      {
        skills: [
          { mandatory: true, skill: { id: 'react', label: 'React' } },
          { mandatory: false, skill: { id: 'react', label: 'React' } },
        ],
      },
      /deux fois/,
    ],
  ])('refuse : %s', (_, change, message) => {
    const error = rejection({ ...valid, ...change });

    expect(error.code).toBe(GrpcStatus.INVALID_ARGUMENT);
    expect(error.message).toMatch(message);
  });

  it('refuse une description piégée qui ne se nettoie pas', () => {
    let description = '<b>';

    for (let depth = 0; depth < 12; depth += 1) description = `<${description}b>`;

    expect(rejection({ ...valid, description })).toMatchObject({
      code: GrpcStatus.INVALID_ARGUMENT,
      message: expect.stringMatching(/trop imbriquée/) as unknown,
    });
  });
});
