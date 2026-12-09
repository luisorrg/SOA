import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Logger,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { AuthGuard, type RequestConUsuario } from '../auth/auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { MYSQL_POOL } from '../database/mysql.provider.js';

/**
 * PM-07 · Perfiles (tabla `roles`, migración 010). Alimenta la pantalla
 * FE-01 → Perfiles y permisos con datos reales: roles, descripción, estado
 * y cuántas cuentas tiene cada uno.
 */
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('api/roles')
export class RolesRouter {
  private readonly logger = new Logger(RolesRouter.name);

  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  // GET /api/roles
  @Get()
  async listar() {
    const [rows] = await this.db.query<RowDataPacket[]>(
      `SELECT r.id, r.nombre, r.descripcion, r.activo, r.creado_en,
              COUNT(u.id) AS usuarios,
              COALESCE(SUM(u.activo = 1), 0) AS usuariosActivos
         FROM roles r
         LEFT JOIN usuarios u ON u.rol_id = r.id
        GROUP BY r.id, r.nombre, r.descripcion, r.activo, r.creado_en
        ORDER BY r.id`,
    );
    return rows.map((r) => ({
      id: Number(r.id),
      nombre: String(r.nombre),
      descripcion: r.descripcion ?? null,
      activo: Boolean(Number(r.activo)),
      usuarios: Number(r.usuarios),
      usuariosActivos: Number(r.usuariosActivos),
      creadoEn: r.creado_en,
    }));
  }

  // PATCH /api/roles/:id/estado   body: { estado: 'activo' | 'inactivo' }
  @Patch(':id/estado')
  async cambiarEstado(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { estado?: string },
    @Req() req: RequestConUsuario,
  ) {
    if (body?.estado !== 'activo' && body?.estado !== 'inactivo') {
      throw new BadRequestException('El estado debe ser activo o inactivo');
    }
    const [roles] = await this.db.execute<RowDataPacket[]>('SELECT id, nombre FROM roles WHERE id = ?', [id]);
    if (!roles.length) throw new NotFoundException('Perfil no encontrado');
    if (roles[0].nombre === 'ADMIN' && body.estado === 'inactivo') {
      throw new BadRequestException('El perfil ADMIN no se puede desactivar');
    }
    if (roles[0].nombre === 'ALMACEN' && body.estado === 'activo' && process.env.HABILITAR_ALMACEN !== 'true') {
      throw new BadRequestException('El perfil Almacén no está habilitado en esta versión (DP-08)');
    }

    await this.db.execute<ResultSetHeader>('UPDATE roles SET activo = ? WHERE id = ?', [
      body.estado === 'activo' ? 1 : 0,
      id,
    ]);
    this.logger.log(`Usuario #${req.usuario!.id} cambió el perfil #${id} a ${body.estado}`);
    return { id, estado: body.estado, mensaje: 'Estado del perfil actualizado' };
  }
}
