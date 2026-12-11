import { RpcException } from '@nestjs/microservices';
import { CV_MAX_BYTES, type UploadCvRequest } from '@posteit/contracts/profile';
import { GrpcStatus } from '@posteit/utils';
import { describe, expect, it } from 'vitest';

import { parseUploadCvRequest } from '../src/cvs/cv-input.js';

const USER_ID = '6751F0C2A1B2C3D4E5F60740';
const PDF = Buffer.from('%PDF-1.7\n%âãÏÓ\n1 0 obj\n');

/** Le message d'un refus INVALID_ARGUMENT. */
function rejection(request: UploadCvRequest): string {
  try {
    parseUploadCvRequest(request);
  } catch (error: unknown) {
    expect(error).toBeInstanceOf(RpcException);
    const { code, message } = (error as RpcException).getError() as {
      code: number;
      message: string;
    };

    expect(code).toBe(GrpcStatus.INVALID_ARGUMENT);

    return message;
  }
  throw new Error('la requête a été acceptée');
}

function upload(fields: Partial<UploadCvRequest>): UploadCvRequest {
  return { content: PDF, fileName: 'cv.pdf', userId: USER_ID, ...fields };
}

describe('parseUploadCvRequest', () => {
  it('accepte un PDF et met l’identifiant en minuscules', () => {
    expect(parseUploadCvRequest(upload({}))).toStrictEqual({
      content: PDF,
      fileName: 'cv.pdf',
      userId: USER_ID.toLowerCase(),
    });
  });

  // 5 Mo pile passe : vérifié de bout en bout dans cvs.integration.spec.ts.
  it('refuse un CV de 5 Mo et un octet', () => {
    const content = Buffer.alloc(CV_MAX_BYTES + 1);

    PDF.copy(content);
    expect(rejection(upload({ content }))).toBe('Le CV dépasse 5 Mo.');
  });

  it.each([
    ['un exécutable nommé .pdf', Buffer.from('MZ\u0090\u0000%PDF-')],
    ['une image PNG', Buffer.from('\u0089PNG\r\n\u001A\n')],
    ['une signature incomplète', Buffer.from('%PDF')],
    ['une signature après une espace', Buffer.from(' %PDF-1.7')],
  ])('refuse %s : le type se lit sur les octets', (_, content) => {
    expect(rejection(upload({ content, fileName: 'cv.pdf' }))).toBe(
      "Le CV doit être un PDF : le contenu de ce fichier n'en est pas un.",
    );
  });

  it('refuse un CV vide et un identifiant invalide', () => {
    expect(rejection(upload({ content: Buffer.alloc(0) }))).toBe('Le CV est vide.');
    expect(rejection(upload({ userId: 'abc' }))).toBe(
      "L'identifiant de l'utilisateur est invalide.",
    );
  });

  it.each([
    ['cv.pdf', 'cv.pdf'],
    ['cv', 'cv.pdf'],
    ['  .pdf ', 'cv.pdf'],
    [String.raw`C:\Users\moi\cv.pdf`, 'cv.pdf'],
    ['../../etc/passwd', 'passwd.pdf'],
    ['cv"; filename=x.html.pdf', 'cv; filename=x.html.pdf'],
    ['cv\r\nSet-Cookie: a=b.pdf', 'cvSet-Cookie: a=b.pdf'],
    ['cv\u202Efdp.exe', 'cvfdp.exe.pdf'],
  ])('nettoie le nom « %s » en « %s »', (fileName, expected) => {
    expect(parseUploadCvRequest(upload({ fileName })).fileName).toBe(expected);
  });

  it('refuse un nom de plus de 255 caractères, en points de code', () => {
    expect(parseUploadCvRequest(upload({ fileName: 'é'.repeat(255) })).fileName).toBe(
      `${'é'.repeat(255)}.pdf`,
    );
    expect(rejection(upload({ fileName: 'a'.repeat(256) }))).toBe(
      'Le nom du fichier dépasse 255 caractères.',
    );
  });
});
