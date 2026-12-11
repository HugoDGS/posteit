import { loadSync } from '@grpc/proto-loader';
import { describe, expect, it } from 'vitest';

import { ContractType, WorkMode } from '../src/common.js';
import {
  CV_MAX_BYTES,
  CvParsingStatus,
  type DownloadCvResponse,
  type ListProfilesResponse,
  PROFILE_MAX_MESSAGE_BYTES,
  profileGrpcOptions,
} from '../src/profile.js';
import { toDate, toTimestamp } from '../src/timestamp.js';

/**
 * Sérialise puis désérialise une réponse comme le font un serveur et un
 * client NestJS : proto-loader avec les options du package.
 */
function roundTrip(response: ListProfilesResponse): ListProfilesResponse;
function roundTrip(response: DownloadCvResponse, rpc: 'DownloadCv'): DownloadCvResponse;
function roundTrip(response: object, rpc = 'ListProfiles'): object {
  const { loader, protoPath } = profileGrpcOptions();
  const definition = loadSync(protoPath, loader);
  const service = definition['posteit.profile.v1.ProfileService'];

  // Les messages et les enums ont un champ format, les services non.
  if (service === undefined || 'format' in service) {
    throw new Error('ProfileService introuvable');
  }

  const method = service[rpc];

  if (method === undefined) {
    throw new Error(`ProfileService.${rpc} introuvable`);
  }

  // proto-loader rend un simple `object` : le test vérifie justement que
  // l'objet reçu a la forme du type généré.
  return method.responseDeserialize(method.responseSerialize(response));
}

const updatedAt = new Date('2026-12-07T09:00:00.123Z');

const complete = {
  contractTypes: [ContractType.CONTRACT_TYPE_CDI, ContractType.CONTRACT_TYPE_APPRENTICESHIP],
  experienceYears: 3,
  location: {
    city: 'Lyon',
    coordinates: { latitude: 45.764, longitude: 4.8357 },
    inseeCode: '69123',
  },
  skills: [{ id: 'typescript', label: 'TypeScript' }],
  updatedAt: toTimestamp(updatedAt),
  userId: '6751f0c2a1b2c3d4e5f60718',
  workModes: [WorkMode.WORK_MODE_HYBRID, WorkMode.WORK_MODE_REMOTE],
};

describe('ListProfiles, aller-retour avec les options du loader', () => {
  it('rend un profil complet à l’identique, date comprise', () => {
    const [profile] = roundTrip({ nextPageToken: 'curseur', profiles: [complete] }).profiles;

    expect(profile).toStrictEqual(complete);
    expect(toDate(profile?.updatedAt)).toStrictEqual(updatedAt);
  });

  it('rend les listes vides en [] et les valeurs par défaut', () => {
    const [profile] = roundTrip({
      nextPageToken: '',
      profiles: [{ location: { city: 'Brest' }, userId: '6751f0c2a1b2c3d4e5f60719' }],
    } as ListProfilesResponse).profiles;

    expect(profile).toMatchObject({
      contractTypes: [],
      experienceYears: 0,
      // Code INSEE absent (profils d'avant #92) : chaîne vide, pas undefined.
      location: { city: 'Brest', inseeCode: '' },
      skills: [],
      workModes: [],
    });
  });

  it('rend un message absent en null, que toDate convertit en undefined', () => {
    const [profile] = roundTrip({
      nextPageToken: '',
      profiles: [
        {
          ...complete,
          location: { city: 'Brest', coordinates: undefined, inseeCode: '29019' },
          updatedAt: undefined,
        },
      ],
    }).profiles;

    expect(profile?.location?.coordinates).toBeNull();
    expect(profile?.updatedAt).toBeNull();
    expect(toDate(profile?.updatedAt)).toBeUndefined();
  });

  it('rend une page vide avec profiles: []', () => {
    expect(roundTrip({ nextPageToken: '', profiles: [] })).toStrictEqual({
      nextPageToken: '',
      profiles: [],
    });
  });
});

describe('DownloadCv, aller-retour avec les options du loader', () => {
  it('rend un CV de 5 Mo octet pour octet, avec sa description', () => {
    const content = new Uint8Array(CV_MAX_BYTES).fill(0x25);
    const cv = {
      fileName: 'cv.pdf',
      parsingStatus: CvParsingStatus.CV_PARSING_STATUS_PENDING,
      size: CV_MAX_BYTES,
      uploadedAt: toTimestamp(updatedAt),
    };
    const received = roundTrip({ content, cv }, 'DownloadCv');

    expect(received.cv).toStrictEqual(cv);
    expect(Buffer.from(received.content).equals(content)).toBe(true);
  });

  it('relève la limite gRPC des messages au-delà d’un CV de 5 Mo, dans les deux sens', () => {
    expect(PROFILE_MAX_MESSAGE_BYTES).toBeGreaterThan(CV_MAX_BYTES);
    expect(profileGrpcOptions()).toMatchObject({
      maxReceiveMessageLength: PROFILE_MAX_MESSAGE_BYTES,
      maxSendMessageLength: PROFILE_MAX_MESSAGE_BYTES,
    });
  });
});
