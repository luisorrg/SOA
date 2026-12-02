import { Controller, Get, Header, ServiceUnavailableException } from '@nestjs/common';
import { ApiExcludeEndpoint, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from './shared/auth';
import { Database } from './shared/database';
import { comprobarEsquemaOperativo } from './portal/portal.health';
import { portalHtml } from './portal/portal.view';
/**
 * Expone el portal público de integración y el endpoint
 * de disponibilidad de la API.
 */
@Controller()
@Public()
@ApiTags('Servicio')
export class PortalController {
  constructor(private readonly db: Database) {}

  @Get()
  @Header('Content-Type', 'text/html; charset=utf-8')
  @ApiExcludeEndpoint()
  index() {
    return portalHtml;
  }

  @Get('health')
  @ApiOperation({
    summary: 'Comprobar acceso al esquema operativo',
  })
  @ApiOkResponse({
    schema: {
      example: {
        estado: 'disponible',
        baseDatos: 'disponible',
      },
    },
  })
  async health() {
    try {
      await comprobarEsquemaOperativo(this.db);
    } catch {
      // Traduce un fallo de disponibilidad a una respuesta HTTP 503.
      throw new ServiceUnavailableException(
        'Base de datos no disponible',
      );
    }

    return {
      estado: 'disponible',
      baseDatos: 'disponible',
    };
  }
}