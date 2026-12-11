import 'reflect-metadata';

import type { INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';

import { status as Status } from '@grpc/grpc-js';
import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CV_MAX_BYTES, CvParsingStatus } from '@posteit/contracts/profile';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/config.js';
import { CV_UPLOADS_IN_FLIGHT, CV_UPLOADS_PER_HOUR } from '../src/profile/cv-upload.interceptor.js';
import { attachmentHeader } from '../src/profile/cv.dto.js';
import { setupApp } from '../src/setup.js';
import { grpcError } from './fake-identity.js';
import { FakeProfile } from './fake-profile.js';
import { createTestKeys, signAccessToken, type TestKeys } from './tokens.js';

/** Le sujet des jetons de test (tokens.ts). */
const USER_ID = '6b17d8f55a4f89216edec419';
const PDF = Buffer.from('%PDF-1.7\n%âãÏÓ\n');
const CV = {
  fileName: 'Mon CV é.pdf',
  parsingStatus: CvParsingStatus.CV_PARSING_STATUS_PENDING,
  size: PDF.length,
  uploadedAt: { nanos: 0, seconds: 1_796_980_000 },
};
const CV_DTO = {
  fileName: 'Mon CV é.pdf',
  parsingStatus: 'pending',
  size: PDF.length,
  uploadedAt: new Date(1_796_980_000_000).toISOString(),
};

/** Le statut HTTP d'un dépôt de CV par le compte du jeton. */
function statusOfUpload(server: Server, token: string): Promise<number> {
  return request(server)
    .put('/profiles/me/cv')
    .set('Authorization', `Bearer ${token}`)
    .attach('cv', PDF, 'cv.pdf')
    .then((response) => response.status);
}

describe('/profiles/me/cv (faux profile en gRPC)', () => {
  const profile = new FakeProfile();
  let app: INestApplication;
  let keys: TestKeys;
  let server: Server;
  let candidate: string;

  beforeAll(async () => {
    keys = await createTestKeys();
    const profileGrpcUrl = await profile.start();
    const moduleReference = await Test.createTestingModule({
      imports: [
        AppModule.register(
          { identityGrpcUrl: '127.0.0.1:1', profileGrpcUrl },
          keys.verificationKey,
        ),
      ],
    }).compile();

    Logger.overrideLogger(false);
    app = moduleReference.createNestApplication();
    setupApp(app, loadConfig({ JWT_PUBLIC_KEY_FILE: 'inutilisé' }));
    await app.init();
    server = app.getHttpServer() as Server;
    candidate = await signAccessToken(keys);
  });

  afterEach(() => {
    profile.calls.length = 0;
    profile.handlers = {};
  });

  afterAll(async () => {
    await app.close();
    await profile.stop();
  });

  const upload = (content: Buffer, fileName = 'Mon CV é.pdf', field = 'cv') =>
    request(server)
      .put('/profiles/me/cv')
      .set('Authorization', `Bearer ${candidate}`)
      .attach(field, content, fileName);

  it('envoie le fichier à profile pour le candidat du jeton, nom UTF-8 compris', async () => {
    profile.handlers['UploadCv'] = () => ({ cv: CV });

    const response = await upload(PDF).expect(200);

    expect(response.body).toEqual(CV_DTO);
    expect(profile.calls).toHaveLength(1);
    const sent: Record<string, unknown> = profile.calls[0]?.request ?? {};

    expect(sent['userId']).toBe(USER_ID);
    expect(sent['fileName']).toBe('Mon CV é.pdf');
    expect(Buffer.from(sent['content'] as Uint8Array).equals(PDF)).toBe(true);
  });

  it('transmet un CV de 5 Mo pile', async () => {
    profile.handlers['UploadCv'] = (sent) => ({
      cv: { ...CV, size: (sent['content'] as Uint8Array).length },
    });

    const response = await upload(Buffer.alloc(CV_MAX_BYTES)).expect(200);

    expect(response.body).toMatchObject({ size: CV_MAX_BYTES });
  });

  it('refuse 413 un fichier de plus de 5 Mo, sans appeler profile', async () => {
    const response = await upload(Buffer.alloc(CV_MAX_BYTES + 1)).expect(413);

    expect(response.body).toMatchObject({ message: 'Le CV dépasse 5 Mo.' });
    expect(profile.calls).toEqual([]);
  });

  it('refuse 400 une requête sans fichier, ou avec un autre champ', async () => {
    const empty = await request(server)
      .put('/profiles/me/cv')
      .set('Authorization', `Bearer ${candidate}`)
      .field('autre', 'x')
      .expect(400);
    const wrongField = await upload(PDF, 'cv.pdf', 'fichier').expect(400);
    const none = await request(server)
      .put('/profiles/me/cv')
      .set('Authorization', `Bearer ${candidate}`)
      .expect(400);

    for (const response of [empty, wrongField, none]) {
      expect((response.body as { message: string }).message).toMatch(/champ « cv »/);
    }
    expect(profile.calls).toEqual([]);
  });

  it('rend 400 avec la raison de profile pour un fichier qui n’est pas un PDF', async () => {
    const reason = "Le CV doit être un PDF : le contenu de ce fichier n'en est pas un.";

    profile.handlers['UploadCv'] = () => {
      throw grpcError(Status.INVALID_ARGUMENT, reason);
    };

    const response = await upload(Buffer.from('MZ'), 'cv.pdf').expect(400);

    expect(response.body).toMatchObject({ message: reason });
  });

  it('décrit le CV, et rend 404 tant qu’il n’y en a pas', async () => {
    profile.handlers['GetCv'] = () => ({ cv: CV });

    const described = await request(server)
      .get('/profiles/me/cv')
      .set('Authorization', `Bearer ${candidate}`)
      .expect(200);

    expect(described.body).toEqual(CV_DTO);
    expect(profile.calls).toEqual([{ method: 'GetCv', request: { userId: USER_ID } }]);

    profile.handlers['GetCv'] = () => {
      throw grpcError(Status.NOT_FOUND, "Ce candidat n'a pas encore déposé de CV.");
    };
    await request(server)
      .get('/profiles/me/cv')
      .set('Authorization', `Bearer ${candidate}`)
      .expect(404);
  });

  it('sert le PDF en pièce jointe seulement, sans cache ni rendu dans la page', async () => {
    profile.handlers['DownloadCv'] = () => ({ content: PDF, cv: CV });

    const response = await request(server)
      .get('/profiles/me/cv/file')
      .set('Authorization', `Bearer ${candidate}`)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];

        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          // eslint-disable-next-line unicorn/no-null -- superagent attend null pour « pas d'erreur »
          done(null, Buffer.concat(chunks));
        });
      })
      .expect(200);

    expect(Buffer.from(response.body as Buffer).equals(PDF)).toBe(true);
    expect(response.headers).toMatchObject({
      'cache-control': 'private, no-store',
      'content-disposition': `attachment; filename="Mon CV e.pdf"; filename*=UTF-8''Mon%20CV%20%C3%A9.pdf`,
      'content-length': String(PDF.length),
      'content-security-policy': "default-src 'none'; sandbox",
      'content-type': 'application/pdf',
      'x-content-type-options': 'nosniff',
    });
  });

  it.each([
    ['GET', '/profiles/me/cv'],
    ['GET', '/profiles/me/cv/file'],
    ['PUT', '/profiles/me/cv'],
  ])('refuse un recruteur sur %s %s : 403, sans appeler profile', async (method, path) => {
    const recruiter = await signAccessToken(keys, {
      claims: {
        company_admin: false,
        company_id: '6b17d8f55a4f89216edec420',
        role: 'ROLE_RECRUITER',
      },
    });

    await request(server)
      [method === 'GET' ? 'get' : 'put'](path)
      .set('Authorization', `Bearer ${recruiter}`)
      .expect(403);
    expect(profile.calls).toEqual([]);
  });

  it('limite les dépôts d’un compte à 10 par heure : 429 avec Retry-After', async () => {
    const token = await signAccessToken(keys, { subject: '6b17d8f55a4f89216edec431' });
    const put = () =>
      request(server)
        .put('/profiles/me/cv')
        .set('Authorization', `Bearer ${token}`)
        .attach('cv', PDF, 'cv.pdf');

    profile.handlers['UploadCv'] = () => ({ cv: CV });
    for (let index = 0; index < CV_UPLOADS_PER_HOUR; index += 1) await put().expect(200);

    const refused = await put().expect(429);

    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(3000);
    expect(profile.calls).toHaveLength(CV_UPLOADS_PER_HOUR);
    // Un autre compte n'est pas touché.
    await upload(PDF).expect(200);
  });

  it('lit au plus 4 dépôts à la fois : 503 au-delà, puis de nouveau accepté', async () => {
    const tokens = await Promise.all(
      Array.from({ length: CV_UPLOADS_IN_FLIGHT + 1 }, (_, index) =>
        signAccessToken(keys, { subject: `6b17d8f55a4f89216edec44${String(index)}` }),
      ),
    );
    const { promise: blocked, resolve: release } = Promise.withResolvers<boolean>();

    profile.handlers['UploadCv'] = async () => {
      await blocked;

      return { cv: CV };
    };
    const pending = tokens
      .slice(0, CV_UPLOADS_IN_FLIGHT)
      .map((token) => statusOfUpload(server, token));

    await expect.poll(() => profile.calls.length).toBe(CV_UPLOADS_IN_FLIGHT);
    expect(await statusOfUpload(server, tokens.at(-1) ?? '')).toBe(503);
    release(true);
    expect(await Promise.all(pending)).toStrictEqual(
      Array.from({ length: CV_UPLOADS_IN_FLIGHT }, () => 200),
    );
    expect(await statusOfUpload(server, tokens.at(-1) ?? '')).toBe(200);
  });

  it('rend 500 si profile répond avec un CV incomplet', async () => {
    profile.handlers['GetCv'] = () => ({ cv: { ...CV, uploadedAt: undefined } });

    await request(server)
      .get('/profiles/me/cv')
      .set('Authorization', `Bearer ${candidate}`)
      .expect(500);
  });

  it('refuse sans jeton : 401', async () => {
    await request(server).get('/profiles/me/cv/file').expect(401);
  });
});

describe('attachmentHeader', () => {
  it('retire les accents du nom de secours, garde le nom exact en UTF-8', () => {
    expect(attachmentHeader('Hélène Côté.pdf')).toBe(
      `attachment; filename="Helene Cote.pdf"; filename*=UTF-8''H%C3%A9l%C3%A8ne%20C%C3%B4t%C3%A9.pdf`,
    );
  });

  it('neutralise guillemets, barres obliques inverses et retours à la ligne', () => {
    expect(attachmentHeader('a"b\\c\r\nd.pdf')).toBe(
      `attachment; filename="a_b_c__d.pdf"; filename*=UTF-8''a%22b%5Cc%0D%0Ad.pdf`,
    );
  });
});
