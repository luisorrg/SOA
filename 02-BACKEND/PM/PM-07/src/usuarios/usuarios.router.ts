import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req, // PM-07
  UseGuards, // PM-07
  BadRequestException,
  ConflictException,
  Inject,
  Logger, // PM-07
  NotFoundException,
} from '@nestjs/common';

import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

import * as bcrypt from 'bcrypt';
import { AuthGuard, type RequestConUsuario } from '../auth/auth.guard.js'; // PM-07
import { Roles } from '../auth/roles.decorator.js'; // PM-07
import { RolesGuard } from '../auth/roles.guard.js'; // PM-07
import { MYSQL_POOL } from '../database/mysql.provider.js';

// Columnas según migraciones/010_bd03_roles_usuarios_clientes.sql
const SELECT_USUARIO = `
  SELECT
      u.id,
      u.nombre,
      u.usuario,
      u.correo,
      u.telefono,
      u.activo,
      u.ultimo_acceso,
      u.creado_en,
      u.actualizado_en,
      r.id     AS rolId,
      r.nombre AS rol
   FROM usuarios u
   INNER JOIN roles r ON r.id = u.rol_id`;

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/; // PM-07

// PM-07 · DP-08: el perfil Almacén solo se habilita con HABILITAR_ALMACEN=true en el .env,
// una vez que la propietaria/PM lo autorice. Por defecto está deshabilitado (DA-02 §2).
function almacenHabilitado(): boolean {
  return process.env.HABILITAR_ALMACEN === 'true';
}

const MSG_ALMACEN = 'El perfil Almacén no está habilitado en esta versión (DP-08)';

@UseGuards(AuthGuard, RolesGuard) // PM-07
@Roles('ADMIN') // PM-07
@Controller('api/usuarios')
export class UsuariosRouter {
  // PM-07 · RN-03: registro en bitácora del servidor de quién hizo cada operación.
  // Una auditoría persistente en base de datos requiere una tabla/columnas de BD-03 (pendiente).
  private readonly logger = new Logger(UsuariosRouter.name);

  constructor(
    @Inject(MYSQL_POOL)
    private readonly db: Pool,
  ) {}

  // PM-07: valida que el rol exista, esté activo y se pueda asignar en esta versión.
  private async obtenerRolAsignable(rolId: number): Promise<RowDataPacket> {
    const [roles] = await this.db.execute<RowDataPacket[]>(
      'SELECT id, nombre, activo FROM roles WHERE id = ? LIMIT 1',
      [rolId],
    );
    if (!roles.length || !roles[0].activo) {
      throw new BadRequestException('El rol especificado no existe o está inactivo');
    }
    if (roles[0].nombre === 'ALMACEN' && !almacenHabilitado()) {
      throw new BadRequestException(MSG_ALMACEN);
    }
    return roles[0];
  }

  // PM-07: evita dejar el sistema sin ninguna administradora activa.
  private async esUnicaAdminActiva(usuarioId: number): Promise<boolean> {
    const [admins] = await this.db.execute<RowDataPacket[]>(
      `SELECT u.id
         FROM usuarios u
         INNER JOIN roles r ON r.id = u.rol_id
        WHERE r.nombre = 'ADMIN' AND r.activo = 1 AND u.activo = 1`,
    );
    return admins.length === 1 && Number(admins[0].id) === usuarioId;
  }

  // POST /api/usuarios
  @Post()
  async crear(
    @Body()
    body: {
      nombre: string;
      usuario?: string;
      correo: string;
      password: string;
      rolId: number;
      telefono?: string;
    },
    @Req() req: RequestConUsuario, // PM-07
  ) {
    if (!body.nombre?.trim() || !body.correo?.trim() || !body.password || !body.rolId) {
      throw new BadRequestException('nombre, correo, password y rolId son obligatorios');
    }

    if (body.password.length < 8) {
      throw new BadRequestException('La contraseña debe tener al menos 8 caracteres');
    }

    const rolId = Number(body.rolId);
    if (!Number.isInteger(rolId) || rolId <= 0) {
      throw new BadRequestException('rolId debe ser un número válido');
    }

    const nombre = body.nombre.trim();
    const correo = body.correo.toLowerCase().trim();
    if (!CORREO_VALIDO.test(correo)) {
      throw new BadRequestException('El correo no tiene un formato válido'); // PM-07
    }

    await this.obtenerRolAsignable(rolId); // PM-07: rol existente, activo y permitido (DP-08)

    // Si no mandan nombre de usuario, se toma la parte local del correo.
    const usuario = (body.usuario?.trim() || correo.split('@')[0]).toLowerCase();

    const hash = await bcrypt.hash(body.password, 12);

    try {
      const [result] = await this.db.execute<ResultSetHeader>(
        `INSERT INTO usuarios
          (rol_id, nombre, usuario, correo, telefono, password_hash, activo)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [rolId, nombre, usuario, correo, body.telefono?.trim() || null, hash],
      );

      this.logger.log(`Usuario #${req.usuario!.id} creó la cuenta #${result.insertId} (${usuario}, rolId ${rolId})`); // PM-07

      return {
        id: result.insertId,
        nombre,
        usuario,
        correo,
        rolId,
        estado: 'activo',
        mensaje: 'Usuario creado correctamente',
      };
    } catch (error: any) {
      if (error?.code === 'ER_DUP_ENTRY') {
        throw new ConflictException('El correo o el nombre de usuario ya está registrado');
      }
      if (error?.code === 'ER_NO_REFERENCED_ROW_2') {
        throw new BadRequestException('El rol especificado no existe');
      }
      throw error;
    }
  }

  // PATCH /api/usuarios/:id - actualiza datos generales de la cuenta.
  // La contraseña se gestiona por separado y nunca se devuelve al frontend.
  @Patch(':id')
  async actualizarDatos(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { nombre?: string; usuario?: string; correo?: string; telefono?: string | null },
    @Req() req: RequestConUsuario,
  ) {
    const [actuales] = await this.db.execute<RowDataPacket[]>(
      'SELECT id, nombre, usuario, correo, telefono FROM usuarios WHERE id = ? LIMIT 1',
      [id],
    );
    if (!actuales.length) throw new NotFoundException('Usuario no encontrado');

    const actual = actuales[0];
    const nombre = body.nombre === undefined ? String(actual.nombre) : body.nombre.trim();
    const usuario = body.usuario === undefined ? String(actual.usuario) : body.usuario.trim().toLowerCase();
    const correo = body.correo === undefined ? String(actual.correo) : body.correo.trim().toLowerCase();
    const telefono = body.telefono === undefined ? actual.telefono : (body.telefono?.trim() || null);

    if (!nombre || !usuario || !correo) {
      throw new BadRequestException('nombre, usuario y correo son obligatorios');
    }
    if (nombre.length > 120 || usuario.length > 60 || correo.length > 160 || (telefono && String(telefono).length > 25)) {
      throw new BadRequestException('Uno o más campos exceden la longitud permitida');
    }
    if (!/^[a-z0-9._-]+$/.test(usuario)) {
      throw new BadRequestException('El usuario solo puede contener letras minúsculas, números, punto, guion y guion bajo');
    }
    if (!CORREO_VALIDO.test(correo)) {
      throw new BadRequestException('El correo no tiene un formato válido');
    }

    try {
      await this.db.execute(
        'UPDATE usuarios SET nombre = ?, usuario = ?, correo = ?, telefono = ? WHERE id = ?',
        [nombre, usuario, correo, telefono, id],
      );
    } catch (error: any) {
      if (error?.code === 'ER_DUP_ENTRY') {
        throw new ConflictException('El correo o el nombre de usuario ya está registrado');
      }
      throw error;
    }

    this.logger.log(`Usuario #${req.usuario!.id} actualizó los datos de la cuenta #${id}`);
    const [actualizados] = await this.db.execute<RowDataPacket[]>(
      `${SELECT_USUARIO} WHERE u.id = ? LIMIT 1`, [id],
    );
    return { ...conEstado(actualizados[0]), mensaje: 'Datos del usuario actualizados correctamente' };
  }

  // GET /api/usuarios
  @Get()
  async listar() {
    const [rows] = await this.db.query<RowDataPacket[]>(`${SELECT_USUARIO} ORDER BY u.id DESC`);
    return rows.map(conEstado);
  }

  // GET /api/usuarios/:id
  @Get(':id')
  async obtener(@Param('id', ParseIntPipe) id: number) {
    const [rows] = await this.db.execute<RowDataPacket[]>(`${SELECT_USUARIO} WHERE u.id = ?`, [id]);

    if (!rows.length) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return conEstado(rows[0]);
  }

  // PATCH /api/usuarios/:id/estado   body: { estado: 'activo' | 'inactivo' }
  @Patch(':id/estado')
  async cambiarEstado(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { estado: string },
    @Req() req: RequestConUsuario, // PM-07
  ) {
    if (!['activo', 'inactivo'].includes(body.estado)) {
      throw new BadRequestException('El estado debe ser activo o inactivo');
    }

    if (body.estado === 'inactivo' && (await this.esUnicaAdminActiva(id))) {
      // PM-07
      throw new BadRequestException('No se puede desactivar a la única administradora activa');
    }

    if (body.estado === 'activo') {
      // PM-07 · DP-08: no reactivar cuentas de Almacén mientras el perfil no esté autorizado.
      const [cuentas] = await this.db.execute<RowDataPacket[]>(
        `SELECT r.nombre AS rol
           FROM usuarios u
           INNER JOIN roles r ON r.id = u.rol_id
          WHERE u.id = ?`,
        [id],
      );
      if (cuentas.length && cuentas[0].rol === 'ALMACEN' && !almacenHabilitado()) {
        throw new BadRequestException(MSG_ALMACEN);
      }
    }

    const [result] = await this.db.execute<ResultSetHeader>(
      'UPDATE usuarios SET activo = ? WHERE id = ?',
      [body.estado === 'activo' ? 1 : 0, id],
    );

    if (!result.affectedRows) {
      throw new NotFoundException('Usuario no encontrado');
    }

    this.logger.log(`Usuario #${req.usuario!.id} cambió el estado de la cuenta #${id} a ${body.estado}`); // PM-07

    return { id, estado: body.estado, mensaje: 'Estado actualizado correctamente' };
  }

  // PATCH /api/usuarios/:id/rol   body: { rolId: number } - PM-07
  @Patch(':id/rol') // PM-07
  async cambiarRol(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { rolId: number },
    @Req() req: RequestConUsuario, // PM-07
  ) {
    const rolId = Number(body.rolId); // PM-07
    if (!Number.isInteger(rolId) || rolId <= 0) {
      throw new BadRequestException('rolId debe ser un número válido');
    }

    const rol = await this.obtenerRolAsignable(rolId); // PM-07: existe, activo y permitido (DP-08)

    if (rol.nombre !== 'ADMIN' && (await this.esUnicaAdminActiva(id))) {
      // PM-07
      throw new BadRequestException('No se puede quitar el rol ADMIN a la única administradora activa');
    }

    const [result] = await this.db.execute<ResultSetHeader>(
      'UPDATE usuarios SET rol_id = ? WHERE id = ?',
      [rolId, id],
    );

    if (!result.affectedRows) {
      throw new NotFoundException('Usuario no encontrado');
    }

    this.logger.log(`Usuario #${req.usuario!.id} cambió el rol de la cuenta #${id} a ${rol.nombre}`); // PM-07

    return {
      id,
      rolId,
      rol: rol.nombre,
      mensaje: 'Rol actualizado correctamente',
    };
  }
}

// La API sigue respondiendo `estado: 'activo' | 'inactivo'` aunque la columna sea `activo`.
function conEstado(row: RowDataPacket) {
  return { ...row, estado: row.activo ? 'activo' : 'inactivo' };
}
