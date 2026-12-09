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
  Put,
  Query,
} from '@nestjs/common';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { MYSQL_POOL } from '../database/mysql.provider.js';

const TIPOS = ['GUISO', 'INDIVIDUAL', 'BEBIDA', 'COMBO'] as const;
type TipoPlatillo = (typeof TIPOS)[number];

type PlatilloBody = {
  nombre: string;
  tipo: TipoPlatillo;
  precio: number;
  descripcion?: string | null;
  ingrediente_id?: number | null;
  disponible?: boolean;
};

type ComponenteBody = {
  componentes?: unknown;
};

type ComponenteNormalizado = {
  platilloId: number;
  cantidad: number;
};

// DECIMAL(10,2): máximo 99,999,999.99
const MAX_PRECIO_CENTAVOS = 9_999_999_999;

const SELECT_PLATILLO = `
  SELECT id, nombre, tipo, precio, descripcion, ingrediente_id,
         activo, disponible, creado_en, actualizado_en
    FROM platillos`;

@Controller('api/platillos')
export class PlatillosRouter {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  @Post()
  async crear(@Body() body: PlatilloBody) {
    const input = validarPlatillo(body);
    const disponible = validarDisponibleOpcional(body.disponible) ?? true;
    try {
      const [result] = await this.db.execute<ResultSetHeader>(
        `INSERT INTO platillos (nombre, tipo, precio, descripcion, ingrediente_id, activo, disponible)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
        [input.nombre, input.tipo, input.precio, input.descripcion, input.ingrediente_id, disponible ? 1 : 0],
      );
      return this.obtener(result.insertId);
    } catch (error: any) {
      if (error?.code === 'ER_DUP_ENTRY') throw new ConflictException('Ya existe un platillo con ese nombre');
      if (error?.code === 'ER_NO_REFERENCED_ROW_2') throw new BadRequestException('El ingrediente especificado no existe');
      throw error;
    }
  }

  // GET /api/platillos?tipo=GUISO&disponible=true&activo=false&soloVendibles=true
  // Por defecto solo devuelve platillos activos. `soloVendibles=true` exige
  // además disponible = 1: es el contrato que deben usar PM-03 y el frontend
  // para armar pedidos nuevos, de modo que un platillo agotado o desactivado
  // deje de ofrecerse.
  @Get()
  async listar(
    @Query('tipo') tipo?: string,
    @Query('disponible') disponible?: string,
    @Query('activo') activo?: string,
    @Query('soloVendibles') soloVendibles?: string,
  ) {
    const where: string[] = [];
    const params: (string | number)[] = [];

    const disponibleValue = disponible === undefined ? undefined : parseBoolean(disponible, 'disponible');
    const activoValue = activo === undefined ? true : parseBoolean(activo, 'activo');
    const soloVendiblesValue = soloVendibles === undefined ? false : parseBoolean(soloVendibles, 'soloVendibles');

    if (soloVendiblesValue && disponibleValue === false) {
      throw new BadRequestException('soloVendibles=true es incompatible con disponible=false');
    }
    if (soloVendiblesValue && !activoValue) {
      throw new BadRequestException('soloVendibles=true es incompatible con activo=false');
    }

    if (tipo !== undefined) {
      const normalized = tipo.trim().toUpperCase();
      if (!TIPOS.includes(normalized as TipoPlatillo)) throw new BadRequestException(`tipo debe ser uno de: ${TIPOS.join(', ')}`);
      where.push('tipo = ?'); params.push(normalized);
    }
    if (disponibleValue !== undefined) {
      where.push('disponible = ?'); params.push(disponibleValue ? 1 : 0);
    } else if (soloVendiblesValue) {
      where.push('disponible = ?'); params.push(1);
    }
    where.push('activo = ?'); params.push(activoValue ? 1 : 0);

    const [rows] = await this.db.execute<RowDataPacket[]>(
      `${SELECT_PLATILLO} WHERE ${where.join(' AND ')} ORDER BY nombre`, params,
    );
    return rows;
  }

  @Get(':id')
  async obtener(@Param('id', ParseIntPipe) id: number) {
    const [rows] = await this.db.execute<RowDataPacket[]>(`${SELECT_PLATILLO} WHERE id = ?`, [id]);
    if (!rows.length) throw new NotFoundException('Platillo no encontrado');
    return rows[0];
  }

  @Put(':id')
  async editar(@Param('id', ParseIntPipe) id: number, @Body() body: PlatilloBody) {
    const input = validarPlatillo(body);
    const disponible = validarDisponibleOpcional(body.disponible);
    try {
      const [result] = await this.db.execute<ResultSetHeader>(
        `UPDATE platillos SET nombre = ?, tipo = ?, precio = ?, descripcion = ?, ingrediente_id = ?,
                disponible = COALESCE(?, disponible)
          WHERE id = ? AND activo = 1`,
        [
          input.nombre,
          input.tipo,
          input.precio,
          input.descripcion,
          input.ingrediente_id,
          disponible === undefined ? null : disponible ? 1 : 0,
          id,
        ],
      );
      if (!result.affectedRows) {
        const actual = await this.buscarEstado(id);
        if (!actual) throw new NotFoundException('Platillo no encontrado');
        if (!actual.activo) throw new BadRequestException('No se puede editar un platillo desactivado');
      }
      return this.obtener(id);
    } catch (error: any) {
      if (error?.code === 'ER_DUP_ENTRY') throw new ConflictException('Ya existe un platillo con ese nombre');
      if (error?.code === 'ER_NO_REFERENCED_ROW_2') throw new BadRequestException('El ingrediente especificado no existe');
      throw error;
    }
  }

  @Patch(':id/disponibilidad')
  async cambiarDisponibilidad(@Param('id', ParseIntPipe) id: number, @Body() body: { disponible: boolean }) {
    if (typeof body?.disponible !== 'boolean') throw new BadRequestException('disponible debe ser booleano');
    const [result] = await this.db.execute<ResultSetHeader>(
      'UPDATE platillos SET disponible = ? WHERE id = ? AND activo = 1', [body.disponible ? 1 : 0, id],
    );
    if (!result.affectedRows) {
      const actual = await this.buscarEstado(id);
      if (!actual) throw new NotFoundException('Platillo no encontrado');
      if (!actual.activo) throw new BadRequestException('No se puede cambiar disponibilidad de un platillo desactivado');
    }
    return this.obtener(id);
  }

  @Patch(':id/desactivar')
  async desactivar(@Param('id', ParseIntPipe) id: number) {
    const [result] = await this.db.execute<ResultSetHeader>(
      'UPDATE platillos SET activo = 0, disponible = 0 WHERE id = ?', [id],
    );
    if (!result.affectedRows && !(await this.existe(id))) throw new NotFoundException('Platillo no encontrado');
    return this.obtener(id);
  }

  // PATCH /api/platillos/:id/reactivar   body opcional: { disponible?: boolean }
  // Vuelve a poner el platillo en el catálogo. Por defecto queda disponible.
  @Patch(':id/reactivar')
  async reactivar(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { disponible?: boolean },
  ) {
    const disponible = validarDisponibleOpcional(body?.disponible) ?? true;

    const [rows] = await this.db.execute<RowDataPacket[]>(
      'SELECT id, activo FROM platillos WHERE id = ?', [id],
    );
    if (!rows.length) throw new NotFoundException('Platillo no encontrado');

    if (Number(rows[0].activo) === 1) {
      return this.obtener(id);
    }

    await this.db.execute<ResultSetHeader>(
      'UPDATE platillos SET activo = 1, disponible = ? WHERE id = ?',
      [disponible ? 1 : 0, id],
    );
    return this.obtener(id);
  }

  // ==========================================
  // Componentes de un COMBO
  // ==========================================

  // GET /api/platillos/:id/componentes
  @Get(':id/componentes')
  async listarComponentes(@Param('id', ParseIntPipe) id: number) {
    const combo = await this.buscarPlatillo(id);
    if (!combo) throw new NotFoundException('Platillo no encontrado');
    if (combo.tipo !== 'COMBO') throw new BadRequestException('Solo los platillos tipo COMBO tienen componentes');

    const [rows] = await this.db.execute<RowDataPacket[]>(
      `SELECT cc.platillo_id, p.nombre, p.tipo, p.precio, cc.cantidad
         FROM combo_componentes cc
         INNER JOIN platillos p ON p.id = cc.platillo_id
        WHERE cc.combo_id = ?
        ORDER BY p.nombre`,
      [id],
    );
    return rows;
  }

  // PUT /api/platillos/:id/componentes
  // body: { componentes: [{ platilloId, cantidad }] }
  // Reemplaza el conjunto completo de componentes del combo.
  @Put(':id/componentes')
  async reemplazarComponentes(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ComponenteBody,
  ) {
    const combo = await this.buscarPlatillo(id);
    if (!combo) throw new NotFoundException('Platillo no encontrado');
    if (combo.tipo !== 'COMBO') throw new BadRequestException('Solo los platillos tipo COMBO tienen componentes');
    if (Number(combo.activo) !== 1) {
      throw new BadRequestException('No se pueden editar los componentes de un platillo desactivado');
    }

    const componentes = normalizarComponentes(body?.componentes, id);
    await this.validarComponentes(componentes);

    const conn = await this.db.getConnection();
    try {
      await conn.beginTransaction();
      await conn.execute('DELETE FROM combo_componentes WHERE combo_id = ?', [id]);
      for (const componente of componentes) {
        await conn.execute(
          'INSERT INTO combo_componentes (combo_id, platillo_id, cantidad) VALUES (?, ?, ?)',
          [id, componente.platilloId, componente.cantidad],
        );
      }
      await conn.commit();
    } catch (error: any) {
      await conn.rollback();
      if (error?.code === 'ER_NO_REFERENCED_ROW_2') {
        throw new BadRequestException('Uno de los platillos componentes no existe');
      }
      if (error?.code === 'ER_DUP_ENTRY') {
        throw new BadRequestException('Un platillo no puede repetirse en el combo');
      }
      throw error;
    } finally {
      conn.release();
    }

    return this.listarComponentes(id);
  }

  private async buscarPlatillo(id: number) {
    const [rows] = await this.db.execute<RowDataPacket[]>(
      'SELECT id, tipo, activo FROM platillos WHERE id = ?', [id],
    );
    return rows[0] as { id: number; tipo: TipoPlatillo; activo: number } | undefined;
  }

  private async validarComponentes(componentes: ComponenteNormalizado[]) {
    if (!componentes.length) return;

    const ids = componentes.map((c) => c.platilloId);
    const placeholders = ids.map(() => '?').join(', ');
    const [rows] = await this.db.execute<RowDataPacket[]>(
      `SELECT id, tipo, activo FROM platillos WHERE id IN (${placeholders})`, ids,
    );
    const encontrados = new Map(rows.map((row) => [Number(row.id), row] as const));

    for (const componente of componentes) {
      const platillo = encontrados.get(componente.platilloId);
      if (!platillo) {
        throw new BadRequestException(`El platillo ${componente.platilloId} no existe`);
      }
      if (Number(platillo.activo) !== 1) {
        throw new BadRequestException(`El platillo ${componente.platilloId} está desactivado`);
      }
      if (platillo.tipo === 'COMBO') {
        throw new BadRequestException('Un combo no puede contener otro combo');
      }
    }
  }

  private async existe(id: number) {
    const [rows] = await this.db.execute<RowDataPacket[]>('SELECT id FROM platillos WHERE id = ?', [id]);
    return rows.length > 0;
  }

  private async buscarEstado(id: number): Promise<{ activo: number } | undefined> {
    const [rows] = await this.db.execute<RowDataPacket[]>('SELECT activo FROM platillos WHERE id = ?', [id]);
    return rows[0] as { activo: number } | undefined;
  }
}

function validarPlatillo(body: PlatilloBody): Required<Pick<PlatilloBody, 'nombre' | 'tipo' | 'precio'>> &
  { descripcion: string | null; ingrediente_id: number | null } {
  if (!body || typeof body.nombre !== 'string' || !body.nombre.trim()) throw new BadRequestException('nombre es obligatorio');
  if (body.nombre.trim().length > 120) throw new BadRequestException('nombre no puede exceder 120 caracteres');
  const tipo = typeof body.tipo === 'string' ? body.tipo.trim().toUpperCase() : '';
  if (!TIPOS.includes(tipo as TipoPlatillo)) throw new BadRequestException(`tipo debe ser uno de: ${TIPOS.join(', ')}`);
  const precio = Number(body.precio);
  if (!Number.isFinite(precio) || precio <= 0) {
    throw new BadRequestException('precio debe ser mayor que cero');
  }
  // Se compara con tolerancia para no rechazar precios válidos como 19.99,
  // que en punto flotante es 1998.9999999999998 al multiplicar por 100.
  const precioCentavos = Math.round(precio * 100);
  if (Math.abs(precio * 100 - precioCentavos) > 1e-6) {
    throw new BadRequestException('precio debe tener máximo dos decimales');
  }
  if (precioCentavos > MAX_PRECIO_CENTAVOS) {
    throw new BadRequestException('precio excede el máximo permitido');
  }
  const ingrediente = body.ingrediente_id;
  if (ingrediente != null && (!Number.isInteger(Number(ingrediente)) || Number(ingrediente) <= 0)) {
    throw new BadRequestException('ingrediente_id debe ser un entero positivo o null');
  }
  if (ingrediente != null && tipo !== 'BEBIDA') throw new BadRequestException('ingrediente_id solo se permite para platillos tipo BEBIDA');
  if (body.descripcion != null && typeof body.descripcion !== 'string') throw new BadRequestException('descripcion debe ser texto o null');
  if (typeof body.descripcion === 'string' && body.descripcion.length > 300) throw new BadRequestException('descripcion no puede exceder 300 caracteres');
  return { nombre: body.nombre.trim(), tipo: tipo as TipoPlatillo, precio: precioCentavos / 100,
    descripcion: body.descripcion?.trim() || null,
    ingrediente_id: ingrediente == null ? null : Number(ingrediente) };
}

function validarDisponibleOpcional(value: unknown): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') throw new BadRequestException('disponible debe ser booleano');
  return value;
}

function normalizarComponentes(value: unknown, comboId: number): ComponenteNormalizado[] {
  if (!Array.isArray(value)) throw new BadRequestException('componentes debe ser un arreglo');

  const resultado: ComponenteNormalizado[] = [];
  const vistos = new Set<number>();

  for (const item of value) {
    if (!item || typeof item !== 'object') {
      throw new BadRequestException('Cada componente debe ser un objeto con platilloId y cantidad');
    }

    const raw = item as { platilloId?: unknown; platillo_id?: unknown; cantidad?: unknown };
    const platilloId = Number(raw.platilloId ?? raw.platillo_id);
    const cantidad = raw.cantidad === undefined ? 1 : Number(raw.cantidad);

    if (!Number.isInteger(platilloId) || platilloId <= 0) {
      throw new BadRequestException('platilloId debe ser un entero positivo');
    }
    if (platilloId === comboId) {
      throw new BadRequestException('Un combo no puede contenerse a sí mismo');
    }
    if (vistos.has(platilloId)) {
      throw new BadRequestException('Un platillo no puede repetirse en el combo');
    }
    if (!Number.isInteger(cantidad) || cantidad <= 0) {
      throw new BadRequestException('cantidad debe ser un entero positivo');
    }

    vistos.add(platilloId);
    resultado.push({ platilloId, cantidad });
  }

  return resultado;
}

function parseBoolean(value: string, field: string): boolean {
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  throw new BadRequestException(`${field} debe ser true o false`);
}
