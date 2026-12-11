import type { ServerResponse } from 'node:http';

import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CV_MAX_BYTES } from '@posteit/contracts/profile';
import { finalize, type Observable } from 'rxjs';

import type { AuthUser } from '../auth/jwt-auth.guard.js';

/** Le fichier reçu, tel que multer le garde en mémoire. */
export interface UploadedCv {
  buffer: Buffer;
  originalname: string;
}

/** Nom du champ multipart qui porte le CV. */
export const CV_FIELD = 'cv';

/** Dépôts par compte et par heure, refusés ou non. */
export const CV_UPLOADS_PER_HOUR = 10;
/** Dépôts lus en même temps par cette gateway : au plus 4 × 5 Mo en mémoire. */
export const CV_UPLOADS_IN_FLIGHT = 4;

const HOUR_MS = 3_600_000;

/**
 * Lit le CV d'un PUT multipart, en mémoire : multer arrête la lecture dès
 * 5 Mo dépassés, sans tout recevoir. Un seul fichier, aucun autre champ.
 * Les messages anglais de multer sont remplacés par des messages pour le
 * candidat. Le type n'est pas vérifié ici : profile le lit sur les octets.
 *
 * Chaque CV occupe jusqu'à 5 Mo dans la gateway puis dans profile, d'où deux
 * bornes : 10 dépôts par compte et par heure (429), et 4 dépôts lus à la fois
 * (503 au-delà, le temps qu'un envoi se termine). Comme pour /auth, les
 * compteurs sont en mémoire : ils valent pour une instance de la gateway.
 */
@Injectable()
export class CvUploadInterceptor extends FileInterceptor(CV_FIELD, {
  // Les navigateurs envoient le nom du fichier en UTF-8 ; multer le lirait en latin1.
  defParamCharset: 'utf8',
  limits: { fields: 0, files: 1, fileSize: CV_MAX_BYTES, parts: 1 },
}) {
  private inFlight = 0;
  /** Par compte : nombre de dépôts et fin de la fenêtre d'une heure. */
  private readonly windows = new Map<string, { count: number; endsAt: number }>();

  override async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const http = context.switchToHttp();
    const response = http.getResponse<ServerResponse>();

    this.countUpload(http.getRequest<{ user?: AuthUser }>().user?.id ?? '', response);
    if (this.inFlight >= CV_UPLOADS_IN_FLIGHT) {
      response.setHeader('Retry-After', '5');
      throw new ServiceUnavailableException(
        "Trop de CV en cours d'envoi : réessayez dans un instant.",
      );
    }
    this.inFlight += 1;
    try {
      const handled = await super.intercept(context, next);

      return handled.pipe(
        finalize(() => {
          this.inFlight -= 1;
        }),
      );
    } catch (error) {
      this.inFlight -= 1;
      throw translate(error);
    }
  }

  private countUpload(userId: string, response: ServerResponse): void {
    const now = Date.now();

    // Les fenêtres finies ne servent plus : la table ne grossit pas sans fin.
    if (this.windows.size > 1000) {
      for (const [id, window] of this.windows) if (window.endsAt <= now) this.windows.delete(id);
    }
    const window = this.windows.get(userId);

    if (window === undefined || window.endsAt <= now) {
      this.windows.set(userId, { count: 1, endsAt: now + HOUR_MS });

      return;
    }
    if (window.count >= CV_UPLOADS_PER_HOUR) {
      response.setHeader('Retry-After', String(Math.ceil((window.endsAt - now) / 1000)));
      throw new HttpException(
        `Trop de dépôts de CV : ${String(CV_UPLOADS_PER_HOUR)} par heure au plus, réessayez plus tard.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    window.count += 1;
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
