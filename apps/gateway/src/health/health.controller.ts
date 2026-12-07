import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';

export class HealthResponse {
  @ApiProperty({ example: 'ok' })
  status!: 'ok';
}

@ApiTags('supervision')
@Controller('health')
export class HealthController {
  /** Répond tant que le processus tourne. Les dépendances seront vérifiées en S6. */
  @ApiOkResponse({ description: 'La gateway répond.', type: HealthResponse })
  @Get()
  check(): HealthResponse {
    const response = new HealthResponse();

    response.status = 'ok';

    return response;
  }
}
