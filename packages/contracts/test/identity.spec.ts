import { loadSync } from '@grpc/proto-loader';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { PROTO_ROOT } from '../src/grpc.js';
import {
  type CreateInvitationResponse,
  type GetUsersResponse,
  IDENTITY_SERVICE_NAME,
  identityGrpcOptions,
  type ListRecruitersResponse,
  type LoginResponse,
  POSTEIT_IDENTITY_V1_PACKAGE_NAME,
  protobufFileName,
  Role,
} from '../src/identity.js';
import { toDate, toTimestamp } from '../src/timestamp.js';

/**
 * Sérialise puis désérialise la réponse d'une RPC comme le font un serveur et
 * un client NestJS : proto-loader avec les options du package.
 */
function roundTrip<T extends object>(
  rpc: 'CreateInvitation' | 'GetUsers' | 'ListRecruiters' | 'Login' | 'RemoveRecruiter',
  response: T,
): T {
  const { loader, protoPath } = identityGrpcOptions();
  const definition = loadSync(protoPath, loader);
  const service = definition['posteit.identity.v1.IdentityService'];

  // Les messages et les enums ont un champ format, les services non.
  if (service === undefined || 'format' in service) {
    throw new Error('IdentityService introuvable');
  }

  const method = service[rpc];

  if (method === undefined) {
    throw new Error(`IdentityService.${rpc} introuvable`);
  }

  // proto-loader rend un simple `object` : le test vérifie justement que
  // l'objet reçu a la forme du type généré.
  return method.responseDeserialize(method.responseSerialize(response)) as T;
}

const createdAt = new Date('2026-12-07T09:00:00.123Z');

describe('contrat identity', () => {
  it('livre le .proto au chemin que les services passent à grpcServiceOptions', () => {
    expect(existsSync(path.join(PROTO_ROOT, protobufFileName))).toBe(true);
  });

  it('expose le package et le service attendus par NestJS', () => {
    expect(POSTEIT_IDENTITY_V1_PACKAGE_NAME).toBe('posteit.identity.v1');
    expect(IDENTITY_SERVICE_NAME).toBe('IdentityService');
  });

  it('donne les options gRPC du service', () => {
    expect(identityGrpcOptions()).toMatchObject({
      package: 'posteit.identity.v1',
      protoPath: 'posteit/identity/v1/identity.proto',
    });
  });
});

describe('aller-retour avec les options du loader', () => {
  it('CreateInvitation : rend le jeton et la date d’expiration', () => {
    const expiresAt = new Date('2026-12-17T09:00:00.000Z');
    const received = roundTrip<CreateInvitationResponse>('CreateInvitation', {
      expiresAt: toTimestamp(expiresAt),
      token: 'a'.repeat(43),
    });

    expect(received.token).toBe('a'.repeat(43));
    expect(toDate(received.expiresAt)).toStrictEqual(expiresAt);
  });

  it('ListRecruiters : rend les recruteurs avec leur email', () => {
    const recruiter = {
      companyAdmin: false,
      companyId: '6751f0c2a1b2c3d4e5f60721',
      createdAt: toTimestamp(createdAt),
      email: 'recruiter@example.test',
      emailVerified: false,
      id: '6751f0c2a1b2c3d4e5f60722',
      name: 'Recruiter',
      role: Role.ROLE_RECRUITER,
    };

    expect(
      roundTrip<ListRecruitersResponse>('ListRecruiters', { recruiters: [recruiter] }),
    ).toStrictEqual({ recruiters: [recruiter] });
  });

  it('RemoveRecruiter : rend une réponse vide', () => {
    expect(roundTrip('RemoveRecruiter', {})).toStrictEqual({});
  });

  it('Login : rend la réponse complète à l’identique, date comprise', () => {
    const response: LoginResponse = {
      accessToken: 'eyJ.jeton.signé',
      expiresIn: 900,
      user: {
        companyAdmin: false,
        companyId: '',
        createdAt: toTimestamp(createdAt),
        email: 'candidate@example.test',
        emailVerified: true,
        id: '6751f0c2a1b2c3d4e5f60718',
        name: 'Candidate',
        role: Role.ROLE_CANDIDATE,
      },
    };

    const received = roundTrip('Login', response);

    expect(received).toStrictEqual(response);
    expect(toDate(received.user?.createdAt)).toStrictEqual(createdAt);
  });

  it('Login : rend l’entreprise d’un recruteur admin', () => {
    const received = roundTrip<LoginResponse>('Login', {
      accessToken: 't',
      expiresIn: 900,
      user: {
        companyAdmin: true,
        companyId: '6751f0c2a1b2c3d4e5f60721',
        createdAt: toTimestamp(createdAt),
        email: 'recruiter@example.test',
        emailVerified: false,
        id: '6751f0c2a1b2c3d4e5f60720',
        name: 'Recruiter',
        role: Role.ROLE_RECRUITER,
      },
    });

    expect(received.user).toMatchObject({
      companyAdmin: true,
      companyId: '6751f0c2a1b2c3d4e5f60721',
    });
  });

  it('Login : rend emailVerified et companyAdmin à false, companyId vide, createdAt absent en null', () => {
    const received = roundTrip('Login', {
      accessToken: 't',
      expiresIn: 900,
      user: { email: 'a@example.test', id: 'i', name: 'n', role: Role.ROLE_RECRUITER },
    } as LoginResponse);

    expect(received.user?.emailVerified).toBe(false);
    expect(received.user?.companyAdmin).toBe(false);
    expect(received.user?.companyId).toBe('');
    expect(received.user?.createdAt).toBeNull();
    expect(toDate(received.user?.createdAt)).toBeUndefined();
  });

  it('GetUsers : rend les résumés sans email, et une liste vide en []', () => {
    const users = [
      { id: '6751f0c2a1b2c3d4e5f60719', name: 'Recruiter', role: Role.ROLE_RECRUITER },
    ];

    expect(roundTrip<GetUsersResponse>('GetUsers', { users })).toStrictEqual({ users });
    expect(roundTrip<GetUsersResponse>('GetUsers', { users: [] })).toStrictEqual({ users: [] });
  });
});
