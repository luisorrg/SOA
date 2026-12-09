import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import type { Pool } from 'mysql2/promise';
import { MYSQL_POOL } from '../database/mysql.provider.js';

// GET /api/health: permite a QA y a los demás servicios comprobar que PM-01
// está encendido y que llega a MySQL antes de lanzar pruebas.
@Controller('api/health')
export class SaludController {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  @Get()
  async revisar() {
    try {
      await this.db.query('SELECT 1');
    } catch {
      throw new ServiceUnavailableException({
        servicio: 'PM-01 catálogo de platillos',
        estado: 'sin_base_de_datos',
        mensaje: 'PM-01 está encendido pero no pudo conectarse a MySQL. Revisa DB_* en .env.',
      });
    }
    return { servicio: 'PM-01 catálogo de platillos', estado: 'ok', baseDeDatos: 'ok' };
  }
}
