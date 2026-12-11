import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Inject,
  Put,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiGatewayTimeoutResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { type ProfileServiceClient } from '@posteit/contracts/profile';

import { type AuthUser, CurrentUser, Roles } from '../auth/jwt-auth.guard.js';
import { call } from '../grpc/call.js';
import { CV_FIELD, CvUploadInterceptor, type UploadedCv } from './cv-upload.interceptor.js';
import { attachmentHeader, CvDto, toCvDto } from './cv.dto.js';
import { PROFILE } from './profile.client.js';

/**
 * Le CV du candidat connecté, identifié par le jeton. En v0.1, seul le
 * candidat lit son CV : l'accès des recruteurs des offres où il a postulé
 * arrivera avec les candidatures.
 */
@ApiGatewayTimeoutResponse({ description: 'profile ne répond pas à temps.' })
@ApiTags('profil')
@Controller('profiles/me/cv')
@Roles('candidate')
export class CvController {
  constructor(@Inject(PROFILE) private readonly profiles: ProfileServiceClient) {}

  @ApiNotFoundResponse({ description: 'Aucun CV déposé.' })
  @ApiOkResponse({ type: CvDto })
  @Get()
  async describe(@CurrentUser() user: AuthUser): Promise<CvDto> {
    const { cv } = await call(this.profiles.getCv({ userId: user.id }));

    return toCvDto(cv);
  }

  /**
   * Toujours en pièce jointe, jamais affiché par le navigateur : un PDF piégé
   * ne s'exécute pas dans l'origine de Poste-it. Ni cache partagé ni copie
   * gardée par le navigateur.
   */
  @ApiNotFoundResponse({ description: 'Aucun CV déposé.' })
  @ApiOkResponse({ description: 'Le PDF, en pièce jointe.' })
  @ApiProduces('application/pdf')
  @Get('file')
  @Header('Cache-Control', 'private, no-store')
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  async download(@CurrentUser() user: AuthUser): Promise<StreamableFile> {
    const { content, cv } = await call(this.profiles.downloadCv({ userId: user.id }));

    return new StreamableFile(Buffer.from(content), {
      disposition: attachmentHeader(toCvDto(cv).fileName),
      length: content.length,
      type: 'application/pdf',
    });
  }

  /** Remplace le CV précédent, puis met son analyse en queue. */
  @ApiBadRequestResponse({ description: 'Pas de fichier, ou fichier qui n’est pas un PDF.' })
  @ApiBody({
    schema: {
      properties: { [CV_FIELD]: { format: 'binary', type: 'string' } },
      required: [CV_FIELD],
      type: 'object',
    },
  })
  @ApiConsumes('multipart/form-data')
  @ApiOkResponse({ type: CvDto })
  @ApiPayloadTooLargeResponse({ description: 'Le CV dépasse 5 Mo.' })
  @Put()
  @UseInterceptors(CvUploadInterceptor)
  async upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: undefined | UploadedCv,
  ): Promise<CvDto> {
    if (file === undefined) {
      throw new BadRequestException(`Joignez votre CV en PDF dans le champ « ${CV_FIELD} ».`);
    }
    const { cv } = await call(
      this.profiles.uploadCv({
        content: file.buffer,
        fileName: file.originalname,
        userId: user.id,
      }),
    );

    return toCvDto(cv);
  }
}
