import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { toTimestamp } from '@posteit/contracts';
import { type Cv, CvParsingStatus } from '@posteit/contracts/profile';
import { GrpcStatus, rpcError } from '@posteit/utils';
import { Queue } from 'bullmq';
import { type Connection, Model, mongo, Types } from 'mongoose';
import { buffer } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import { setTimeout } from 'node:timers/promises';

import { type CvInput } from './cv-input.js';
import { CV_PARSING_JOB_OPTIONS, CV_PARSING_QUEUE, type CvParsingJob } from './cv-parsing.js';
import { CvRecord } from './cv.schema.js';

export const CV_BUCKET = 'cvs';

/** Au-delà, Redis est tenu pour injoignable : BullMQ, lui, attendrait son retour sans fin. */
const ENQUEUE_TIMEOUT_MS = 3000;

@Injectable()
export class CvsService {
  constructor(
    @InjectModel(CvRecord.name) private readonly cvs: Model<CvRecord>,
    @InjectConnection() private readonly connection: Connection,
    @InjectQueue(CV_PARSING_QUEUE) private readonly parsing: Queue<CvParsingJob>,
  ) {}

  /**
   * DownloadCv. Un dépôt peut remplacer le CV entre la lecture du document et
   * celle du fichier, qui vient d'être supprimé (avant ou pendant la lecture) :
   * on relit alors une fois le document, qui désigne le nouveau fichier.
   */
  async download(userId: string): Promise<{ content: Uint8Array; cv: Cv }> {
    for (let attempt = 1; ; attempt += 1) {
      const record = await this.find(userId);

      try {
        const content = await buffer(this.bucket().openDownloadStream(record.fileId));

        return { content, cv: toCv(record) };
      } catch (error) {
        const replaced = isFileNotFound(error) || error instanceof mongo.MongoGridFSChunkError;

        if (attempt === 2 || !replaced) throw error;
      }
    }
  }

  /** GetCv : la description seule. */
  async get(userId: string): Promise<Cv> {
    return toCv(await this.find(userId));
  }

  /**
   * UploadCv : écrit le contenu dans GridFS, désigne ce fichier comme le CV
   * en cours, puis supprime l'ancien. Jusque-là, l'ancien CV reste servi.
   * Enfin, met son analyse en queue cv-parsing.
   */
  async upload({ content, fileName, userId }: CvInput): Promise<Cv> {
    const fileId = new Types.ObjectId();

    await pipeline(
      [content],
      this.bucket().openUploadStreamWithId(fileId, fileName, { metadata: { userId } }),
    );

    const fields = {
      fileId,
      fileName,
      parsingStatus: CvParsingStatus.CV_PARSING_STATUS_PENDING,
      size: content.length,
      uploadedAt: new Date(),
    };
    let previous: CvRecord | null;

    try {
      previous = await this.cvs.findOneAndUpdate(
        { _id: new Types.ObjectId(userId) },
        { $set: fields },
        { returnDocument: 'before', runValidators: true, upsert: true },
      );
    } catch (error) {
      await this.deleteFile(fileId);
      throw error;
    }
    if (previous !== null) await this.deleteFile(previous.fileId);
    await this.enqueueParsing(fileId.toHexString(), userId);

    return toCv(fields);
  }

  private bucket(): mongo.GridFSBucket {
    // db n'existe qu'une fois connecté ; MongooseModule attend la connexion avant d'instancier ce service.
    const { db } = this.connection;

    if (db === undefined) throw new Error("La base profile n'est pas connectée.");

    return new mongo.GridFSBucket(db, { bucketName: CV_BUCKET });
  }

  /** Supprime un fichier de GridFS ; déjà supprimé par un dépôt concurrent, ce n'est pas une erreur. */
  private async deleteFile(fileId: Types.ObjectId): Promise<void> {
    try {
      await this.bucket().delete(fileId);
    } catch (error) {
      if (!isFileNotFound(error)) throw error;
    }
  }

  /**
   * Redis injoignable : le CV est enregistré, mais son analyse ne partirait
   * pas. Le candidat reçoit UNAVAILABLE et redépose, ce qui remplace ce
   * dépôt et remet l'analyse en queue. Un ajout abandonné peut aboutir au retour
   * de Redis : son job analyse ce dépôt, ou est ignoré s'il a été remplacé.
   */
  private async enqueueParsing(fileId: string, userId: string): Promise<void> {
    const timer = new AbortController();
    const added = this.parsing.add(
      'parse',
      { fileId, userId },
      { ...CV_PARSING_JOB_OPTIONS, jobId: fileId },
    );
    const timeout = setTimeout(ENQUEUE_TIMEOUT_MS, undefined, { signal: timer.signal }).then(() => {
      throw new Error('Redis ne répond pas.');
    });

    // L'ajout abandonné, ou le délai annulé, ne doivent pas laisser de rejet non géré.
    void added.catch(() => false);
    void timeout.catch(() => false);
    try {
      await Promise.race([added, timeout]);
    } catch {
      throw rpcError(
        GrpcStatus.UNAVAILABLE,
        "L'analyse du CV n'a pas pu être lancée : déposez-le de nouveau dans un instant.",
      );
    } finally {
      timer.abort();
    }
  }

  private async find(userId: string): Promise<CvRecord> {
    const record = await this.cvs.findById(new Types.ObjectId(userId)).lean();

    if (record === null) {
      throw rpcError(GrpcStatus.NOT_FOUND, "Ce candidat n'a pas encore déposé de CV.");
    }

    return record;
  }
}

function isFileNotFound(error: unknown): boolean {
  return (
    error instanceof mongo.MongoRuntimeError && /FileNotFound|File not found/i.test(error.message)
  );
}

function toCv(record: Omit<CvRecord, '_id' | 'fileId'>): Cv {
  return {
    fileName: record.fileName,
    parsingStatus: record.parsingStatus,
    size: record.size,
    uploadedAt: toTimestamp(record.uploadedAt),
  };
}
