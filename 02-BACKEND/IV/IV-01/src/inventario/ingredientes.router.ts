import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { MYSQL_POOL } from '../database/mysql.provider.js';

const UNIDADES_BASE = ['kg', 'l', 'pza'] as const;
type UnidadBase = (typeof UNIDADES_BASE)[number];

// Columnas según migraciones/020_bd02_unidades_ingredientes.sql
const SELECT_INGREDIENTE = `
  SELECT id,
         nombre,
         unidad_base        AS unidadBase,
         controla_caducidad AS controlaCaducidad,
         existencia_minima  AS existenciaMinima,
         es_bebida          AS esBebida,
         activo,
         creado_en          AS creadoEn,
         actualizado_en     AS actualizadoEn
    FROM ingredientes`;

interface IngredienteBody {
  nombre?: string;
  unidadBase?: string;
  controlaCaducidad?: boolean;
  existenciaMinima?: number | null;
  esBebida?: boolean;
}

function aIngrediente(row: RowDataPacket) {
  return {
    ...row,
    controlaCaducidad: Boolean(row.controlaCaducidad),
    esBebida: Boolean(row.esBebida),
    activo: Boolean(row.activo),
  };
}

function validarNombre(valor: unknown): string {
  const nombre = typeof valor === 'string' ? valor.trim() : '';
  if (!nombre) throw new BadRequestException('nombre es obligatorio');
  if (nombre.length > 120) throw new BadRequestException('nombre no puede exceder 120 caracteres');
  return nombre;
}

function validarUnidadBase(valor: unknown): UnidadBase {
  if (!UNIDADES_BASE.includes(valor as UnidadBase)) {
    throw new BadRequestException(`unidadBase debe ser una de: ${UNIDADES_BASE.join(', ')}`);
  }
  return valor as UnidadBase;
}

function validarMinimo(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const n = Number(valor);
  if (!Number.isFinite(n) || n < 0) {
    throw new BadRequestException('existenciaMinima debe ser un número mayor o igual a 0');
  }
  return n;
}

function validarBandera(valor: unknown, campo: string): 0 | 1 {
  if (typeof valor !== 'boolean') throw new BadRequestException(`${campo} debe ser true o false`);
  return valor ? 1 : 0;
}

@Controller('api/ingredientes')
export class IngredientesRouter {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  // POST /api/ingredientes
  @Post()
  async crear(@Body() body: IngredienteBody) {
    const nombre = validarNombre(body?.nombre);
    const unidadBase = validarUnidadBase(body?.unidadBase);
    const controla = body?.controlaCaducidad === undefined ? 0 : validarBandera(body.controlaCaducidad, 'controlaCaducidad');
    const bebida = body?.esBebida === undefined ? 0 : validarBandera(body.esBebida, 'esBebida');
    const minimo = validarMinimo(body?.existenciaMinima);

    try {
      const [result] = await this.db.execute<ResultSetHeader>(
        `INSERT INTO ingredientes (nombre, unidad_base, controla_caducidad, existencia_minima, es_bebida, activo)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [nombre, unidadBase, controla, minimo, bebida],
      );
      return this.obtener(result.insertId);
    } catch (error: any) {
      if (error?.code === 'ER_DUP_ENTRY') {
        throw new ConflictException(`Ya existe un ingrediente llamado "${nombre}"`);
      }
      throw error;
    }
  }

  // GET /api/ingredientes?activo=true|false&q=texto&esBebida=true|false
  @Get()
  async listar(
    @Query('activo') activo?: string,
    @Query('q') q?: string,
    @Query('esBebida') esBebida?: string,
  ) {
    const where: string[] = [];
    const params: (string | number)[] = [];

    if (activo !== undefined) {
      if (activo !== 'true' && activo !== 'false') throw new BadRequestException('activo debe ser true o false');
      where.push('activo = ?');
      params.push(activo === 'true' ? 1 : 0);
    }
    if (esBebida !== undefined) {
      if (esBebida !== 'true' && esBebida !== 'false') throw new BadRequestException('esBebida debe ser true o false');
      where.push('es_bebida = ?');
      params.push(esBebida === 'true' ? 1 : 0);
    }
    if (q?.trim()) {
      where.push('nombre LIKE ?');
      params.push(`%${q.trim()}%`);
    }

    const [rows] = await this.db.execute<RowDataPacket[]>(
      `${SELECT_INGREDIENTE}${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY nombre`,
      params,
    );
    return rows.map(aIngrediente);
  }

  // GET /api/ingredientes/:id
  @Get(':id')
  async obtener(@Param('id', ParseIntPipe) id: number) {
    const [rows] = await this.db.execute<RowDataPacket[]>(`${SELECT_INGREDIENTE} WHERE id = ?`, [id]);
    if (!rows.length) throw new NotFoundException('Ingrediente no encontrado');
    return aIngrediente(rows[0]);
  }

  // PATCH /api/ingredientes/:id  (edición parcial)
  @Patch(':id')
  async editar(@Param('id', ParseIntPipe) id: number, @Body() body: IngredienteBody) {
    const sets: string[] = [];
    const params: (string | number | null)[] = [];

    if (body?.nombre !== undefined) {
      sets.push('nombre = ?');
      params.push(validarNombre(body.nombre));
    }
    if (body?.controlaCaducidad !== undefined) {
      sets.push('controla_caducidad = ?');
      params.push(validarBandera(body.controlaCaducidad, 'controlaCaducidad'));
    }
    if (body?.esBebida !== undefined) {
      sets.push('es_bebida = ?');
      params.push(validarBandera(body.esBebida, 'esBebida'));
    }
    if (body?.existenciaMinima !== undefined) {
      sets.push('existencia_minima = ?');
      params.push(validarMinimo(body.existenciaMinima));
    }
    if (body?.unidadBase !== undefined) {
      const unidadBase = validarUnidadBase(body.unidadBase);
      // Los saldos y movimientos ya guardados están en la unidad base anterior:
      // cambiarla con lotes existentes dejaría las cantidades sin sentido.
      const [lotes] = await this.db.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS n FROM lotes WHERE ingrediente_id = ? AND unidad <> ?`,
        [id, unidadBase],
      );
      if (Number(lotes[0]?.n) > 0) {
        throw new ConflictException('No se puede cambiar la unidad base: el ingrediente ya tiene lotes en otra unidad');
      }
      sets.push('unidad_base = ?');
      params.push(unidadBase);
    }

    if (!sets.length) throw new BadRequestException('No se envió ningún campo para editar');

    try {
      const [result] = await this.db.execute<ResultSetHeader>(
        `UPDATE ingredientes SET ${sets.join(', ')} WHERE id = ?`,
        [...params, id],
      );
      if (!result.affectedRows) throw new NotFoundException('Ingrediente no encontrado');
    } catch (error: any) {
      if (error?.code === 'ER_DUP_ENTRY') {
        throw new ConflictException('Ya existe un ingrediente con ese nombre');
      }
      throw error;
    }
    return this.obtener(id);
  }

  // PATCH /api/ingredientes/:id/estado  { "activo": false }
  // Los ingredientes no se borran (recetas y movimientos los referencian): se desactivan.
  @Patch(':id/estado')
  async cambiarEstado(@Param('id', ParseIntPipe) id: number, @Body() body: { activo?: boolean }) {
    const activo = validarBandera(body?.activo, 'activo');
    const [result] = await this.db.execute<ResultSetHeader>(
      `UPDATE ingredientes SET activo = ? WHERE id = ?`,
      [activo, id],
    );
    if (!result.affectedRows) throw new NotFoundException('Ingrediente no encontrado');
    return this.obtener(id);
  }
}
