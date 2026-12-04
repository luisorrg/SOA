import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  BadRequestException,
  ConflictException,
  Inject,
  NotFoundException,
} from '@nestjs/common';

import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

import * as bcrypt from 'bcrypt';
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

@Controller('api/usuarios')
export class UsuariosRouter {
  constructor(
    @Inject(MYSQL_POOL)
    private readonly db: Pool,
  ) {}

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
  ) {
    if (!body.nombre?.trim() || !body.correo?.trim() || !body.password || !body.rolId) {
      throw new BadRequestException('nombre, correo, password y rolId son obligatorios');
    }

    if (body.password.length < 8) {
      throw new BadRequestException('La contraseña debe tener al menos 8 caracteres');
    }

    if (!Number.isInteger(Number(body.rolId)) || Number(body.rolId) <= 0) {
      throw new BadRequestException('rolId debe ser un número válido');
    }

    const nombre = body.nombre.trim();
    const correo = body.correo.toLowerCase().trim();
    // Si no mandan nombre de usuario, se toma la parte local del correo.
    const usuario = (body.usuario?.trim() || correo.split('@')[0]).toLowerCase();

    const hash = await bcrypt.hash(body.password, 12);

    try {
      const [result] = await this.db.execute<ResultSetHeader>(
        `INSERT INTO usuarios
          (rol_id, nombre, usuario, correo, telefono, password_hash, activo)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        [body.rolId, nombre, usuario, correo, body.telefono?.trim() || null, hash],
      );

      return {
        id: result.insertId,
        nombre,
        usuario,
        correo,
        rolId: body.rolId,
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
  async cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() body: { estado: string }) {
    if (!['activo', 'inactivo'].includes(body.estado)) {
      throw new BadRequestException('El estado debe ser activo o inactivo');
    }

    const [result] = await this.db.execute<ResultSetHeader>(
      'UPDATE usuarios SET activo = ? WHERE id = ?',
      [body.estado === 'activo' ? 1 : 0, id],
    );

    if (!result.affectedRows) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return { id, estado: body.estado, mensaje: 'Estado actualizado correctamente' };
  }
}

// La API sigue respondiendo `estado: 'activo' | 'inactivo'` aunque la columna sea `activo`.
function conEstado(row: RowDataPacket) {
  return { ...row, estado: row.activo ? 'activo' : 'inactivo' };
}
