import {
  CV_MAX_BYTES,
  type DownloadCvRequest,
  type GetCvRequest,
  type UploadCvRequest,
} from '@posteit/contracts/profile';
import { GrpcStatus, rpcError } from '@posteit/utils';

import { parseUserId } from '../profiles/profile-input.js';

/** CV validé, prêt à être enregistré. */
export interface CvInput {
  content: Uint8Array;
  fileName: string;
  userId: string;
}

const FILE_NAME_MAX = 255;
const DEFAULT_FILE_NAME = 'cv.pdf';
/** Signature d'un PDF, au tout début du fichier : %PDF- */
const PDF_SIGNATURE = Buffer.from('%PDF-', 'latin1');

export function parseCvRequest(request: DownloadCvRequest | GetCvRequest): string {
  return parseUserId(request.userId);
}

/**
 * Limites de UploadCvRequest. Le type se lit sur les octets, jamais sur le
 * nom : un exécutable renommé en .pdf est refusé, un PDF sans extension passe.
 */
export function parseUploadCvRequest(request: UploadCvRequest): CvInput {
  const userId = parseUserId(request.userId);
  const { content } = request;

  if (content.length === 0) invalid('Le CV est vide.');
  if (content.length > CV_MAX_BYTES) invalid('Le CV dépasse 5 Mo.');
  if (!PDF_SIGNATURE.equals(content.subarray(0, PDF_SIGNATURE.length))) {
    invalid("Le CV doit être un PDF : le contenu de ce fichier n'en est pas un.");
  }

  return { content, fileName: parseFileName(request.fileName), userId };
}

function invalid(message: string): never {
  throw rpcError(GrpcStatus.INVALID_ARGUMENT, message);
}

/**
 * Nom de téléchargement : sans chemin ni caractère de contrôle ou guillemet,
 * qui casseraient l'en-tête Content-Disposition, et toujours en .pdf.
 */
function parseFileName(raw: string): string {
  // eslint-disable-next-line @typescript-eslint/no-misused-spread -- on compte des points de code
  if ([...raw].length > FILE_NAME_MAX) {
    invalid(`Le nom du fichier dépasse ${FILE_NAME_MAX} caractères.`);
  }
  const name = (raw.split(/[/\\]/).pop() ?? '').replaceAll(/[\p{Cc}\p{Cf}"]/gu, '').trim();

  if (name === '' || name === '.pdf') return DEFAULT_FILE_NAME;

  return /\.pdf$/i.test(name) ? name : `${name}.pdf`;
}
