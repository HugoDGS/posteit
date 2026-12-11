import { ApiProperty } from '@nestjs/swagger';
import { toDate } from '@posteit/contracts';
import { type Cv, CvParsingStatus } from '@posteit/contracts/profile';

const PARSING_STATUSES = ['pending', 'done', 'failed'] as const;

type ParsingStatus = (typeof PARSING_STATUSES)[number];

const PARSING_STATUS_NAMES = new Map<CvParsingStatus, ParsingStatus>([
  [CvParsingStatus.CV_PARSING_STATUS_DONE, 'done'],
  [CvParsingStatus.CV_PARSING_STATUS_FAILED, 'failed'],
  [CvParsingStatus.CV_PARSING_STATUS_PENDING, 'pending'],
]);

/** Le CV déposé, sans son contenu : GET /profiles/me/cv/file le télécharge. */
export class CvDto {
  @ApiProperty({ example: 'cv-camille.pdf' })
  fileName!: string;

  @ApiProperty({
    description: 'Extraction des compétences : en attente, faite ou échouée.',
    enum: PARSING_STATUSES,
  })
  parsingStatus!: ParsingStatus;

  @ApiProperty({ description: 'En octets, 5 Mo au plus.', example: 182_044 })
  size!: number;

  @ApiProperty({ format: 'date-time' })
  uploadedAt!: string;
}

/**
 * En-tête Content-Disposition d'un téléchargement : toujours attachment, avec
 * un nom ASCII pour les vieux navigateurs et le nom exact en UTF-8 (RFC 6266).
 */
export function attachmentHeader(fileName: string): string {
  // Les accents tombent (Hélène → Helene) ; le reste hors ASCII devient « _ ».
  const ascii = fileName
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .replaceAll(/[^\u0020-\u007E]|["\\%]/gu, '_');

  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeRfc5987(fileName)}`;
}

export function toCvDto(cv: Cv | null | undefined): CvDto {
  // Comme les autres DTO : une réponse incomplète de profile est une erreur (500).
  if (cv === undefined || cv === null) throw new Error('profile a répondu sans CV.');
  const parsingStatus = PARSING_STATUS_NAMES.get(cv.parsingStatus);
  const uploadedAt = toDate(cv.uploadedAt);

  if (parsingStatus === undefined || uploadedAt === undefined) {
    throw new Error('profile a répondu avec un CV incomplet.');
  }

  return Object.assign(new CvDto(), {
    fileName: cv.fileName,
    parsingStatus,
    size: cv.size,
    uploadedAt: uploadedAt.toISOString(),
  });
}

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replaceAll(
    /['()*]/g,
    (character) => `%${character.codePointAt(0)?.toString(16).toUpperCase() ?? ''}`,
  );
}
