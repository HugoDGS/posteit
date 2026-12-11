import { type ServiceError, status } from '@grpc/grpc-js';
import { toDate } from '@posteit/contracts';
import { ContractType, WorkMode } from '@posteit/contracts/common';
import {
  type GetProfileResponse,
  type SearchCommunesResponse,
  type UpsertProfileRequest,
  type UpsertProfileResponse,
} from '@posteit/contracts/profile';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { type ProfileHarness, skipWithoutMongo, startProfile } from './harness.js';

const USER_ID = '6751f0c2a1b2c3d4e5f60730';
const LYON = { latitude: 45.76763, longitude: 4.83503 };

const request: UpsertProfileRequest = {
  contractTypes: [ContractType.CONTRACT_TYPE_CDI, ContractType.CONTRACT_TYPE_INTERNSHIP],
  experienceYears: 2,
  // Nom et coordonnées faux exprès : profile les reprend dans la table.
  location: { city: 'Paris', coordinates: { latitude: 0, longitude: 0 }, inseeCode: '69123' },
  skills: [{ id: 'typescript', label: 'TypeScript' }],
  userId: USER_ID,
  workModes: [WorkMode.WORK_MODE_REMOTE],
};

async function codeOf(call: Promise<unknown>): Promise<number> {
  const error = await call.then(
    () => {
      throw new Error('la RPC a réussi');
    },
    (error_: unknown) => error_ as ServiceError,
  );

  return error.code;
}

describe.skipIf(skipWithoutMongo)(
  'GetProfile et UpsertProfile, de bout en bout (gRPC + Mongo)',
  () => {
    let profile: ProfileHarness;
    const upsert = (body: Partial<UpsertProfileRequest>): Promise<UpsertProfileResponse> =>
      profile.call('UpsertProfile', { ...request, ...body });
    const get = (userId: string): Promise<GetProfileResponse> =>
      profile.call('GetProfile', { userId });

    beforeAll(async () => {
      profile = await startProfile();
    });

    afterAll(async () => {
      // Si beforeAll a échoué, ne pas masquer sa vraie erreur par une TypeError.
      if ((profile as ProfileHarness | undefined) === undefined) return;
      await profile.close();
    });

    it('rend NOT_FOUND avant le premier enregistrement', async () => {
      expect(await codeOf(get('6751f0c2a1b2c3d4e5f60799'))).toBe(status.NOT_FOUND);
    });

    it('crée le profil avec la commune de la table, puis le relit', async () => {
      const before = Date.now();
      const { profile: created } = await upsert({});

      expect(created).toMatchObject({
        contractTypes: request.contractTypes,
        experienceYears: 2,
        location: { city: 'Lyon', coordinates: LYON, inseeCode: '69123' },
        skills: request.skills,
        userId: USER_ID,
        workModes: request.workModes,
      });
      expect(toDate(created?.updatedAt)?.getTime()).toBeGreaterThanOrEqual(before - 1000);
      const { profile: read } = await get(USER_ID);

      expect(read).toEqual(created);
    });

    it('remplace tout le profil : un champ absent est vidé', async () => {
      const { profile: first } = await upsert({});
      const { profile: second } = await upsert({
        contractTypes: [],
        location: { city: '', coordinates: undefined, inseeCode: '2A004' },
        skills: [],
        workModes: [],
      });

      expect(second).toMatchObject({
        contractTypes: [],
        location: { city: 'Ajaccio', inseeCode: '2A004' },
        skills: [],
        workModes: [],
      });
      expect(toDate(second?.updatedAt)?.getTime()).toBeGreaterThanOrEqual(
        toDate(first?.updatedAt)?.getTime() ?? 0,
      );
    });

    it('accepte des enregistrements simultanés d’un nouveau profil sans doublon ni erreur', async () => {
      const userId = '6751f0c2a1b2c3d4e5f607cd';
      const results = await Promise.all(
        Array.from({ length: 8 }, (_, years) => upsert({ experienceYears: years, userId })),
      );

      const count = profile.database
        .collection('profiles')
        .countDocuments({ _id: new Types.ObjectId(userId) });

      expect(results).toHaveLength(8);
      expect(await count).toBe(1);
    });

    it('refuse une commune absente de la table sans rien enregistrer', async () => {
      const userId = '6751f0c2a1b2c3d4e5f607ef';
      const location = { city: 'Paris 8e', coordinates: undefined, inseeCode: '75108' };

      expect(await codeOf(upsert({ location, userId }))).toBe(status.INVALID_ARGUMENT);
      expect(await codeOf(get(userId))).toBe(status.NOT_FOUND);
    });

    it('cherche les communes par début de nom', async () => {
      const response = await profile.call<SearchCommunesResponse>('SearchCommunes', {
        query: 'lyo',
      });

      expect(response.communes[0]).toEqual({ department: '69', inseeCode: '69123', name: 'Lyon' });
    });

    it('refuse un identifiant qui n’est pas un ObjectId', async () => {
      expect(await codeOf(get('ada'))).toBe(status.INVALID_ARGUMENT);
    });
  },
);
