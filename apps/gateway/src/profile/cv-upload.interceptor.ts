import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  HttpException,
  Injectable,
  PayloadTooLargeException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CV_MAX_BYTES } from '@posteit/contracts/profile';
import { type Observable } from 'rxjs';

/** Le fichier reçu, tel que multer le garde en mémoire. */
export interface UploadedCv {
  buffer: Buffer;
  originalname: string;
}

/** Nom du champ multipart qui porte le CV. */
export const CV_FIELD = 'cv';

/**
 * Lit le CV d'un PUT multipart, en mémoire : multer arrête la lecture dès
 * 5 Mo dépassés, sans tout recevoir. Un seul fichier, aucun autre champ.
 * Les messages anglais de multer sont remplacés par des messages pour le
 * candidat. Le type n'est pas vérifié ici : profile le lit sur les octets.
 */
@Injectable()
export class CvUploadInterceptor extends FileInterceptor(CV_FIELD, {
  // Les navigateurs envoient le nom du fichier en UTF-8 ; multer le lirait en latin1.
  defParamCharset: 'utf8',
  limits: { fields: 0, files: 1, fileSize: CV_MAX_BYTES, parts: 1 },
}) {
  override async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    try {
      return await super.intercept(context, next);
    } catch (error) {
      throw translate(error);
    }
  }
}

function translate(error: unknown): unknown {
  if (error instanceof PayloadTooLargeException) {
    return new PayloadTooLargeException('Le CV dépasse 5 Mo.');
  }
  if (error instanceof HttpException && error.getStatus() === 400) {
    return new BadRequestException(
      `Envoyez un seul fichier, le CV en PDF, dans le champ « ${CV_FIELD} ».`,
    );
  }

  return error;
}
