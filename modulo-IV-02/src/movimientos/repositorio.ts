import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import {
  aMil,
  deMil,
  estadoCalculado,
  folioOrigen,
  type EstadoLote,
  type TipoMovimiento,
  type UnidadBase,
  type UnidadCatalogo,
} from './reglas.js';

export type Conn = PoolConnection;

// ---------------------------------------------------------------------------
// Roles que pueden operar (la autenticación real llega con PM-07; mientras tanto
// el usuario viene en el cuerpo y aquí se valida que exista, esté activo y su rol sirva).
// ---------------------------------------------------------------------------
export const ROLES = {
  ENTRADAS: ['ADMIN', 'ALMACEN'],
  CONSUMOS: ['ADMIN', 'COCINA', 'CAJERO', 'ALMACEN'],
  MERMAS: ['ADMIN', 'ALMACEN', 'COCINA'],
  CADUCIDAD: ['ADMIN', 'ALMACEN'],
  AJUSTES: ['ADMIN', 'ALMACEN'],
} as const;

// ---------------------------------------------------------------------------
// Lotes
// ---------------------------------------------------------------------------

/** Orden FEFO: caduca antes -> primero; sin fecha, al final; desempate por recepción. Igual que IV-01. */
export const ORDEN_FEFO = '(l.fecha_caducidad IS NULL), l.fecha_caducidad, l.recibido_en, l.id';

const SELECT_LOTE = `
  SELECT l.id,
         l.ingrediente_id AS ingredienteId,
         l.compra_id      AS compraId,
         l.codigo,
         DATE_FORMAT(l.fecha_caducidad, '%Y-%m-%d') AS fechaCaducidad,
         l.saldo,
         l.unidad,
         l.costo_unitario AS costoUnitario,
         l.estado
    FROM lotes l`;

export interface LoteFila {
  id: number;
  ingredienteId: number;
  compraId: number | null;
  codigo: string | null;
  fechaCaducidad: string | null;
  saldo: number;
  unidad: UnidadBase;
  costoUnitario: number;
  estado: EstadoLote;
}

/** Lee un lote y lo bloquea hasta terminar la transacción (nadie más cambia su saldo). */
export async function bloquearLote(conn: Conn, id: number): Promise<LoteFila> {
  const [rows] = await conn.execute<RowDataPacket[]>(`${SELECT_LOTE} WHERE l.id = ? FOR UPDATE`, [id]);
  if (!rows.length) throw new NotFoundException(`El lote ${id} no existe`);
  return rows[0] as unknown as LoteFila;
}

/** Lotes que SÍ se pueden consumir de un ingrediente (con saldo y no vencidos), en FEFO y bloqueados. */
export async function lotesParaConsumo(conn: Conn, ingredienteId: number, hoy: string): Promise<LoteFila[]> {
  const [rows] = await conn.execute<RowDataPacket[]>(
    `${SELECT_LOTE}
      WHERE l.ingrediente_id = ?
        AND l.saldo > 0
        AND (l.fecha_caducidad IS NULL OR l.fecha_caducidad >= ?)
      ORDER BY ${ORDEN_FEFO}
        FOR UPDATE`,
    [ingredienteId, hoy],
  );
  return rows as unknown as LoteFila[];
}

/** Saldo que existe físicamente pero está vencido (solo informativo para el error de stock). */
export async function saldoVencido(conn: Conn, ingredienteId: number, hoy: string): Promise<number> {
  const [rows] = await conn.execute<RowDataPacket[]>(
    `SELECT COALESCE(SUM(saldo), 0) AS total
       FROM lotes
      WHERE ingrediente_id = ? AND saldo > 0 AND fecha_caducidad < ?`,
    [ingredienteId, hoy],
  );
  return Number(rows[0]?.total ?? 0);
}

// ---------------------------------------------------------------------------
// Catálogos
// ---------------------------------------------------------------------------

export interface IngredienteFila {
  id: number;
  nombre: string;
  unidadBase: UnidadBase;
  controlaCaducidad: boolean;
  activo: boolean;
}

export async function obtenerIngredientes(conn: Conn, ids: readonly number[]): Promise<Map<number, IngredienteFila>> {
  const unicos = [...new Set(ids)];
  const [rows] = await conn.execute<RowDataPacket[]>(
    `SELECT id, nombre, unidad_base AS unidadBase, controla_caducidad AS controlaCaducidad, activo
       FROM ingredientes
      WHERE id IN (${unicos.map(() => '?').join(',')})`,
    unicos,
  );
  return new Map(
    rows.map((r): [number, IngredienteFila] => [
      r.id,
      {
        id: r.id,
        nombre: r.nombre,
        unidadBase: r.unidadBase,
        controlaCaducidad: Boolean(r.controlaCaducidad),
        activo: Boolean(r.activo),
      },
    ]),
  );
}

export async function obtenerUnidades(conn: Conn): Promise<Map<string, UnidadCatalogo>> {
  const [rows] = await conn.execute<RowDataPacket[]>(
    `SELECT clave, unidad_base AS unidadBase, factor_a_base AS factorABase FROM unidades`,
  );
  return new Map(
    rows.map((r): [string, UnidadCatalogo] => [
      r.clave,
      { clave: r.clave, unidadBase: r.unidadBase, factorABase: Number(r.factorABase) },
    ]),
  );
}

// ---------------------------------------------------------------------------
// Usuarios
// ---------------------------------------------------------------------------

export interface UsuarioFila {
  id: number;
  nombre: string;
  activo: boolean;
  rol: string;
}

export async function exigirUsuario(
  conn: Conn,
  id: number,
  rolesPermitidos: readonly string[],
  campo = 'usuarioId',
): Promise<UsuarioFila> {
  const [rows] = await conn.execute<RowDataPacket[]>(
    `SELECT u.id, u.nombre, u.activo, r.nombre AS rol
       FROM usuarios u
       JOIN roles r ON r.id = u.rol_id
      WHERE u.id = ?`,
    [id],
  );
  if (!rows.length) throw new BadRequestException(`${campo} ${id} no corresponde a ningún usuario`);
  const usuario: UsuarioFila = {
    id: rows[0].id,
    nombre: rows[0].nombre,
    activo: Boolean(rows[0].activo),
    rol: rows[0].rol,
  };
  if (!usuario.activo) throw new ForbiddenException(`El usuario ${usuario.nombre} (${campo}) está inactivo`);
  if (!rolesPermitidos.includes(usuario.rol)) {
    throw new ForbiddenException(
      `El rol ${usuario.rol} no puede realizar esta operación (se requiere: ${rolesPermitidos.join(', ')})`,
    );
  }
  return usuario;
}

/**
 * Quién autoriza mermas y ajustes (RN-19): siempre un ADMIN activo.
 * Si quien opera ya es ADMIN y no manda autorizadoPor, se autoriza a sí mismo.
 */
export async function resolverAutorizador(
  conn: Conn,
  actor: UsuarioFila,
  autorizadoPor: number | null,
): Promise<number> {
  if (autorizadoPor === null) {
    if (actor.rol === 'ADMIN') return actor.id;
    throw new BadRequestException('autorizadoPor es obligatorio: esta operación debe autorizarla un ADMIN');
  }
  const autorizador = await exigirUsuario(conn, autorizadoPor, ['ADMIN'], 'autorizadoPor');
  return autorizador.id;
}

// ---------------------------------------------------------------------------
// Kardex
// ---------------------------------------------------------------------------

export interface AplicarMovimiento {
  lote: LoteFila;
  tipo: TipoMovimiento;
  /** Cambio de saldo en milésimas: positivo entra, negativo sale. */
  deltaMil: number;
  origenTipo: string;
  origenId: string;
  motivo: string | null;
  usuarioId: number;
  autorizadoPor: number | null;
  llave: string;
  hoy: string;
}

export interface MovimientoAplicado {
  movimientoId: number;
  tipo: TipoMovimiento;
  loteId: number;
  loteCodigo: string | null;
  ingredienteId: number;
  cantidad: number;
  unidad: UnidadBase;
  saldoAnterior: number;
  saldoNuevo: number;
  estadoLote: EstadoLote;
  origenTipo: string;
  origenId: string;
}

/**
 * Único punto que cambia el saldo de un lote: escribe el movimiento en el kardex y
 * actualiza lotes.saldo en la MISMA transacción. El lote debe venir bloqueado.
 */
export async function aplicarMovimiento(conn: Conn, p: AplicarMovimiento): Promise<MovimientoAplicado> {
  const anteriorMil = aMil(p.lote.saldo);
  const nuevoMil = anteriorMil + p.deltaMil;
  if (nuevoMil < 0) {
    throw new ConflictException({
      codigo: 'STOCK_INSUFICIENTE',
      message: `El lote ${p.lote.codigo ?? p.lote.id} solo tiene ${p.lote.saldo} ${p.lote.unidad}; no se puede descontar ${deMil(-p.deltaMil)}`,
      loteId: p.lote.id,
      saldo: p.lote.saldo,
      unidad: p.lote.unidad,
      solicitado: deMil(-p.deltaMil),
    });
  }

  const [r] = await conn.execute<ResultSetHeader>(
    `INSERT INTO movimientos_inventario
       (tipo, lote_id, ingrediente_id, cantidad, unidad, saldo_anterior, saldo_nuevo,
        origen_tipo, origen_id, motivo, usuario_id, autorizado_por, idempotency_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      p.tipo,
      p.lote.id,
      p.lote.ingredienteId,
      deMil(p.deltaMil),
      p.lote.unidad,
      deMil(anteriorMil),
      deMil(nuevoMil),
      p.origenTipo,
      p.origenId,
      p.motivo,
      p.usuarioId,
      p.autorizadoPor,
      p.llave,
    ],
  );

  const estado = estadoCalculado(p.lote.fechaCaducidad, nuevoMil, p.hoy);
  await conn.execute(`UPDATE lotes SET saldo = ?, estado = ? WHERE id = ?`, [deMil(nuevoMil), estado, p.lote.id]);

  return {
    movimientoId: r.insertId,
    tipo: p.tipo,
    loteId: p.lote.id,
    loteCodigo: p.lote.codigo,
    ingredienteId: p.lote.ingredienteId,
    cantidad: deMil(p.deltaMil),
    unidad: p.lote.unidad,
    saldoAnterior: deMil(anteriorMil),
    saldoNuevo: deMil(nuevoMil),
    estadoLote: estado,
    origenTipo: p.origenTipo,
    origenId: p.origenId,
  };
}

/** Siguiente folio de origen del día para mermas (M) y ajustes (A): M-20261201-0001. */
export async function siguienteOrigen(
  conn: Conn,
  prefijo: 'M' | 'A',
  origenTipo: 'MERMA' | 'AJUSTE',
  hoy: string,
): Promise<string> {
  const base = folioOrigen(prefijo, hoy, 0).slice(0, -4);
  const [rows] = await conn.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS n
       FROM movimientos_inventario
      WHERE origen_tipo = ? AND origen_id LIKE ?`,
    [origenTipo, `${base}%`],
  );
  return folioOrigen(prefijo, hoy, Number(rows[0]?.n ?? 0) + 1);
}
