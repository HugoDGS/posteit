import { type ServiceError, status } from '@grpc/grpc-js';
import { toDate } from '@posteit/contracts';
import {
  CV_MAX_BYTES,
  CvParsingStatus,
  type DownloadCvResponse,
  type GetCvResponse,
  type UploadCvResponse,
} from '@posteit/contracts/profile';
import { Types } from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { type ProfileHarness, skipWithoutMongo, startProfile } from './harness.js';

const USER_ID = '6751f0c2a1b2c3d4e5f60750';

async function codeOf(call: Promise<unknown>): Promise<number> {
  const error = await call.then(
    () => {
      throw new Error('la RPC a réussi');
    },
    (error_: unknown) => error_ as ServiceError,
  );

  return error.code;
}

function pdf(text: string, size = 0): Buffer {
  const content = Buffer.alloc(Math.max(size, 9 + text.length));

  content.write(`%PDF-1.7\n${text}`);

  return content;
}

describe.skipIf(skipWithoutMongo)(
  'UploadCv, GetCv et DownloadCv, de bout en bout (gRPC + GridFS)',
  () => {
    let profile: ProfileHarness;

    const upload = (userId: string, content: Buffer, fileName = 'cv.pdf') =>
      profile.call<UploadCvResponse>('UploadCv', { content, fileName, userId });
    const download = (userId: string) => profile.call<DownloadCvResponse>('DownloadCv', { userId });
    const files = () => profile.database.collection('cvs.files').find().toArray();

    beforeAll(async () => {
      profile = await startProfile();
    });

    afterAll(async () => {
      // Si beforeAll a échoué, ne pas masquer sa vraie erreur par une TypeError.
      if ((profile as ProfileHarness | undefined) === undefined) return;
      await profile.close();
    });

    it('répond NOT_FOUND tant qu’aucun CV n’est déposé', async () => {
      expect(await codeOf(profile.call('GetCv', { userId: USER_ID }))).toBe(status.NOT_FOUND);
      expect(await codeOf(download(USER_ID))).toBe(status.NOT_FOUND);
    });

    it('enregistre un CV de 5 Mo dans GridFS et le rend octet pour octet', async () => {
      const content = pdf('premier', CV_MAX_BYTES);
      const before = Date.now();
      const { cv } = await upload(USER_ID, content, 'Mon CV');

      expect(cv).toMatchObject({
        fileName: 'Mon CV.pdf',
        parsingStatus: CvParsingStatus.CV_PARSING_STATUS_PENDING,
        size: CV_MAX_BYTES,
      });
      expect(toDate(cv?.uploadedAt)?.getTime()).toBeGreaterThanOrEqual(before - 1000);
      expect(await profile.call<GetCvResponse>('GetCv', { userId: USER_ID })).toStrictEqual({ cv });

      const received = await download(USER_ID);

      expect(received.cv).toStrictEqual(cv);
      expect(Buffer.from(received.content).equals(content)).toBe(true);
      expect(await files()).toMatchObject([
        { length: CV_MAX_BYTES, metadata: { userId: USER_ID } },
      ]);
    });

    it('remplace l’ancien CV et supprime son fichier et ses morceaux', async () => {
      const content = pdf('second');

      await upload(USER_ID, content, 'second.pdf');

      const [file, ...others] = await files();

      expect(others).toStrictEqual([]);
      expect(file).toMatchObject({ filename: 'second.pdf', length: content.length });
      expect(await profile.database.collection('cvs.chunks').countDocuments()).toBe(1);
      const received = await download(USER_ID);

      expect(Buffer.from(received.content).equals(content)).toBe(true);
    });

    it('refuse un fichier qui n’est pas un PDF et garde le CV en place', async () => {
      const call = upload(USER_ID, Buffer.from('MZ exécutable'), 'cv.pdf');

      expect(await codeOf(call)).toBe(status.INVALID_ARGUMENT);
      const { cv } = await download(USER_ID);

      expect(cv?.fileName).toBe('second.pdf');
      expect(await files()).toHaveLength(1);
    });

    it('met l’analyse de chaque dépôt en queue cv-parsing, une fois par fichier', async () => {
      const userId = '6751f0c2a1b2c3d4e5f60752';

      await upload(userId, pdf('un'));
      await upload(userId, pdf('deux'));

      const [current] = await profile.database
        .collection('cvs.files')
        .find({ 'metadata.userId': userId })
        .toArray();
      const fileId = current?._id.toHexString() ?? '';
      const jobs = await profile.parsing.getJobs(['waiting']);
      const forUser = jobs.filter((job) => (job.data as { userId: string }).userId === userId);

      expect(forUser).toHaveLength(2);
      expect(await profile.parsing.getJob(fileId)).toMatchObject({
        data: { fileId, userId },
        name: 'parse',
        opts: { attempts: 3 },
      });
    });

    it('garde un seul CV, et un seul fichier, après des dépôts simultanés', async () => {
      const userId = '6751f0c2a1b2c3d4e5f60751';

      await Promise.all(
        ['a', 'b', 'c', 'd', 'e'].map((text) => upload(userId, pdf(text), `${text}.pdf`)),
      );

      const owned = await profile.database
        .collection('cvs.files')
        .find({ 'metadata.userId': userId })
        .toArray();
      const record = await profile.database
        .collection('cvs')
        .findOne({ _id: new Types.ObjectId(userId) });
      const { cv } = await download(userId);

      expect(owned).toHaveLength(1);
      expect(record?.['fileId']).toStrictEqual(owned[0]?._id);
      expect(owned[0]?.['filename']).toBe(cv?.fileName);
    });

    it('répond UNAVAILABLE sans attendre quand Redis est injoignable', async () => {
      const offline = await startProfile('redis://127.0.0.1:1');

      try {
        const started = Date.now();
        const call = offline.call('UploadCv', { content: pdf('x'), userId: USER_ID });

        expect(await codeOf(call)).toBe(status.UNAVAILABLE);
        expect(Date.now() - started).toBeLessThan(4000);
      } finally {
        await offline.close();
      }
    }, 15_000);
  },
);
