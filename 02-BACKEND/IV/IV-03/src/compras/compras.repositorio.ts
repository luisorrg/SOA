import { Inject, Injectable } from '@nestjs/common';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { MYSQL_POOL } from '../database/mysql.provider.js';
import { conflicto, noEncontrado, solicitudInvalida } from '../comun/errores.js';
import { formatearCantidad, formatearMonto } from '../comun/validacion.js';
import type { UnidadBase, UnidadCatalogo } from '../comun/unidades.js';
import type {
  CompraDetalle,
  CompraEstadoFila,
  CompraListado,
  EstadoCompra,
  IngredienteFila,
  PartidaDetalle,
  PartidaFila,
  ProveedorFila,
  UsuarioFila,
} from './compras.tipos.js';
import type { FiltrosCompras, LineaRecepcion, NuevaCompra } from './compras.validacion.js';

@Injectable()
export class ComprasRepositorio {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  async crear(conn: PoolConnection, compra: NuevaCompra): Promise<CompraDetalle> {
    try {
      const [resultado] = await conn.execute<ResultSetHeader>(
        `INSERT INTO compras (proveedor_id, fecha, nota_folio, estado, registrado_por, total)
         VALUES (?, ?, ?, 'REGISTRADA', ?, 0)`,
        [compra.proveedorId, compra.fecha, compra.notaFolio, compra.usuarioId],
      );
      const compraId = resultado.insertId;

      for (const partida of compra.partidas) {
        await conn.execute(
          `INSERT INTO compra_partidas (compra_id, ingrediente_id, cantidad, unidad, costo_unitario)
           VALUES (?, ?, ?, ?, ?)`,
          [
            compraId,
            partida.ingredienteId,
            formatearCantidad(partida.cantidad),
            partida.unidad,
            formatearMonto(partida.costoUnitario),
          ],
        );
      }

      await conn.execute(
        `UPDATE compras c
            SET c.total = (
              SELECT ROUND(COALESCE(SUM(cp.cantidad * cp.costo_unitario), 0), 2)
                FROM compra_partidas cp
               WHERE cp.compra_id = c.id
            )
          WHERE c.id = ?`,
        [compraId],
      );

      const detalle = await this.detalle(conn, compraId);
      if (!detalle) throw new Error('No se pudo releer la compra recién creada.');
      return detalle;
    } catch (error: any) {
      if (error?.code === 'ER_DUP_ENTRY') {
        const mensaje = String(error?.sqlMessage ?? '');
        if (mensaje.includes('uk_compras_proveedor_nota')) {
          throw conflicto(
            'NOTA_FOLIO_DUPLICADA',
            `Ya existe una compra del proveedor ${compra.proveedorId} con la nota ${compra.notaFolio ?? '(sin folio)'}.`,
          );
        }
        if (mensaje.includes('uk_cp_compra_ingrediente')) {
          throw solicitudInvalida('INGREDIENTE_DUPLICADO', 'El ingrediente está repetido en la compra.');
        }
      }
      if (error?.code === 'ER_NO_REFERENCED_ROW_2') {
        throw solicitudInvalida('REFERENCIA_INVALIDA', 'El proveedor, ingrediente o usuario no existe.');
      }
      if (error?.code === 'ER_CHECK_CONSTRAINT_VIOLATED' || error?.code === 'ER_CONSTRAINT_FAILED') {
        throw solicitudInvalida('DATOS_INVALIDOS', 'La compra no cumple una restricción de la base de datos.');
      }
      throw error;
    }
  }

  async detallePorId(id: number): Promise<CompraDetalle | null> {
    return this.detalle(this.db, id);
  }

  async detalle(fuente: Pool | PoolConnection, id: number): Promise<CompraDetalle | null> {
    const [cabeceras] = await (fuente as PoolConnection).execute<RowDataPacket[]>(
      `SELECT c.id, c.proveedor_id AS proveedorId, p.nombre AS proveedor,
              c.fecha, c.nota_folio AS notaFolio, c.estado, c.total,
              c.total_recibido AS totalRecibido, c.recibida_en AS recibidaEn,
              c.registrado_por AS registradoPor, u.nombre AS registradoPorNombre,
              c.recibido_por AS recibidoPor, ur.nombre AS recibidoPorNombre
         FROM compras c
         JOIN proveedores p ON p.id = c.proveedor_id
         JOIN usuarios u ON u.id = c.registrado_por
         LEFT JOIN usuarios ur ON ur.id = c.recibido_por
        WHERE c.id = ?
        LIMIT 1`,
      [id],
    );

    if (!cabeceras.length) return null;
    const c = cabeceras[0];

    const [partidas] = await (fuente as PoolConnection).execute<RowDataPacket[]>(
      `SELECT cp.id, cp.ingrediente_id AS ingredienteId, i.nombre AS ingrediente,
              cp.unidad, cp.cantidad, cp.costo_unitario AS costoUnitario,
              cp.cantidad_aceptada AS cantidadAceptada, cp.cantidad_rechazada AS cantidadRechazada,
              cp.motivo_rechazo AS motivoRechazo, i.controla_caducidad AS controlaCaducidad
         FROM compra_partidas cp
         JOIN ingredientes i ON i.id = cp.ingrediente_id
        WHERE cp.compra_id = ?
        ORDER BY cp.id`,
      [id],
    );

    const [lotes] = await (fuente as PoolConnection).execute<RowDataPacket[]>(
      `SELECT id, codigo, fecha_caducidad AS fechaCaducidad, saldo, unidad,
              costo_unitario AS costoUnitarioBase, estado, recibido_en AS recibidoEn
         FROM lotes
        WHERE compra_id = ?
        ORDER BY id`,
      [id],
    );

    const partidasDetalle: PartidaDetalle[] = partidas.map((p) => ({
      id: Number(p.id),
      ingredienteId: Number(p.ingredienteId),
      ingrediente: String(p.ingrediente),
      unidad: String(p.unidad),
      cantidad: String(p.cantidad),
      costoUnitario: String(p.costoUnitario),
      cantidadAceptada: p.cantidadAceptada === null ? null : String(p.cantidadAceptada),
      cantidadRechazada: p.cantidadRechazada === null ? null : String(p.cantidadRechazada),
      motivoRechazo: p.motivoRechazo ?? null,
      controlaCaducidad: Boolean(p.controlaCaducidad),
    }));

    return {
      id: Number(c.id),
      proveedorId: Number(c.proveedorId),
      proveedor: String(c.proveedor),
      fecha: String(c.fecha),
      notaFolio: c.notaFolio ?? null,
      estado: c.estado as EstadoCompra,
      total: String(c.total),
      totalRecibido: c.totalRecibido === null ? null : String(c.totalRecibido),
      recibidaEn: c.recibidaEn ?? null,
      registradoPor: Number(c.registradoPor),
      registradoPorNombre: String(c.registradoPorNombre),
      recibidoPor: c.recibidoPor === null ? null : Number(c.recibidoPor),
      recibidoPorNombre: c.recibidoPorNombre ?? null,
      partidas: partidasDetalle,
      lotes: lotes.map((l) => ({
        id: Number(l.id),
        codigo: String(l.codigo),
        fechaCaducidad: l.fechaCaducidad ?? null,
        saldo: String(l.saldo),
        unidad: String(l.unidad),
        costoUnitarioBase: String(l.costoUnitarioBase),
        estado: String(l.estado),
        recibidoEn: String(l.recibidoEn),
      })),
    };
  }

  async listar(filtros: FiltrosCompras): Promise<{ datos: CompraListado[]; total: number }> {
    const condiciones: string[] = [];
    const valores: (string | number | null)[] = [];

    if (filtros.desde) {
      condiciones.push('c.fecha >= ?');
      valores.push(filtros.desde);
    }
    if (filtros.hasta) {
      condiciones.push('c.fecha <= ?');
      valores.push(filtros.hasta);
    }
    if (filtros.proveedorId !== undefined) {
      condiciones.push('c.proveedor_id = ?');
      valores.push(filtros.proveedorId);
    }
    if (filtros.estado) {
      condiciones.push('c.estado = ?');
      valores.push(filtros.estado);
    }

    const donde = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const columna =
      filtros.orden === 'fecha' ? 'c.fecha' : filtros.orden === 'registrado' ? 'c.creado_en' : 'c.recibida_en';
    const direccion = filtros.direccion === 'asc' ? 'ASC' : 'DESC';

    const [conteo] = await this.db.execute<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM compras c ${donde}`,
      valores,
    );

    const [filas] = await this.db.execute<RowDataPacket[]>(
      `SELECT c.id, c.proveedor_id AS proveedorId, p.nombre AS proveedor, c.fecha,
              c.nota_folio AS notaFolio, c.estado, c.total,
              c.total_recibido AS totalRecibido, c.recibida_en AS recibidaEn,
              (SELECT COUNT(*) FROM compra_partidas cp WHERE cp.compra_id = c.id) AS totalPartidas
         FROM compras c
         JOIN proveedores p ON p.id = c.proveedor_id
         ${donde}
        ORDER BY ${columna} ${direccion}, c.id DESC
        LIMIT ? OFFSET ?`,
      // mysql2 + MySQL 8.0.22+: LIMIT/OFFSET en sentencias preparadas deben ir como texto.
      [...valores, String(filtros.limite), String(filtros.desplazamiento)],
    );

    const datos: CompraListado[] = filas.map((f) => ({
      id: Number(f.id),
      proveedorId: Number(f.proveedorId),
      proveedor: String(f.proveedor),
      fecha: String(f.fecha),
      notaFolio: f.notaFolio ?? null,
      estado: f.estado as EstadoCompra,
      total: String(f.total),
      totalRecibido: f.totalRecibido === null ? null : String(f.totalRecibido),
      recibidaEn: f.recibidaEn ?? null,
      totalPartidas: Number(f.totalPartidas),
    }));

    return { datos, total: Number(conteo[0]?.total ?? 0) };
  }

  async obtenerEstadoPorId(id: number): Promise<CompraEstadoFila | null> {
    const [filas] = await this.db.execute<RowDataPacket[]>('SELECT id, estado FROM compras WHERE id = ? LIMIT 1', [id]);
    return filas.length ? { id: Number(filas[0].id), estado: filas[0].estado as EstadoCompra } : null;
  }

  async contarLotesPorId(id: number): Promise<number> {
    const [filas] = await this.db.execute<RowDataPacket[]>(
      'SELECT COUNT(*) AS total FROM lotes WHERE compra_id = ?',
      [id],
    );
    return Number(filas[0]?.total ?? 0);
  }

  async obtenerUsuarioPorId(id: number): Promise<UsuarioFila | null> {
    const [filas] = await this.db.execute<RowDataPacket[]>(
      'SELECT id, nombre, activo FROM usuarios WHERE id = ? LIMIT 1',
      [id],
    );
    return filas.length
      ? { id: Number(filas[0].id), nombre: String(filas[0].nombre), activo: Boolean(filas[0].activo) }
      : null;
  }

  async partidasParaRecepcion(compraId: number): Promise<PartidaFila[]> {
    const [filas] = await this.db.execute<RowDataPacket[]>(
      `SELECT cp.id, cp.ingrediente_id AS ingredienteId, i.nombre AS ingrediente, cp.unidad,
              cp.cantidad, cp.costo_unitario AS costoUnitario, i.controla_caducidad AS controlaCaducidad
         FROM compra_partidas cp
         JOIN ingredientes i ON i.id = cp.ingrediente_id
        WHERE cp.compra_id = ?
        ORDER BY cp.id`,
      [compraId],
    );

    return filas.map((f) => ({
      id: Number(f.id),
      ingredienteId: Number(f.ingredienteId),
      ingrediente: String(f.ingrediente),
      unidad: String(f.unidad),
      cantidad: String(f.cantidad),
      costoUnitario: String(f.costoUnitario),
      controlaCaducidad: Boolean(f.controlaCaducidad),
    }));
  }

  async bloquear(conn: PoolConnection, compraId: number): Promise<CompraEstadoFila | null> {
    const [filas] = await conn.execute<RowDataPacket[]>(
      'SELECT id, estado FROM compras WHERE id = ? FOR UPDATE',
      [compraId],
    );
    return filas.length ? { id: Number(filas[0].id), estado: filas[0].estado as EstadoCompra } : null;
  }

  async actualizarRecepcion(
    conn: PoolConnection,
    compraId: number,
    lineas: LineaRecepcion[],
    usuarioId: number,
    estado: 'RECIBIDA' | 'RECIBIDA_PARCIAL',
  ): Promise<CompraDetalle> {
    for (const linea of lineas) {
      const [resultado] = await conn.execute<ResultSetHeader>(
        `UPDATE compra_partidas
            SET cantidad_aceptada = ?, cantidad_rechazada = ?, motivo_rechazo = ?
          WHERE id = ? AND compra_id = ?`,
        [
          formatearCantidad(linea.cantidadAceptada),
          formatearCantidad(linea.cantidadRechazada),
          linea.motivoRechazo,
          linea.partidaId,
          compraId,
        ],
      );
      if (resultado.affectedRows === 0) {
        throw noEncontrado('PARTIDA_NO_ENCONTRADA', `La partida ${linea.partidaId} no pertenece a la compra ${compraId}.`);
      }
    }

    await conn.execute(
      `UPDATE compras c
          SET c.estado = ?,
              c.total_recibido = (
                SELECT ROUND(SUM(cp.cantidad_aceptada * cp.costo_unitario), 2)
                  FROM compra_partidas cp
                 WHERE cp.compra_id = c.id
              ),
              c.recibida_en = NOW(3),
              c.recibido_por = ?
        WHERE c.id = ?`,
      [estado, usuarioId, compraId],
    );

    const detalle = await this.detalle(conn, compraId);
    if (!detalle) throw noEncontrado('COMPRA_NO_ENCONTRADA', `No existe la compra ${compraId}.`);
    return detalle;
  }

  async cancelar(compraId: number): Promise<CompraDetalle> {
    const [resultado] = await this.db.execute<ResultSetHeader>(
      `UPDATE compras SET estado = 'CANCELADA' WHERE id = ? AND estado = 'REGISTRADA'`,
      [compraId],
    );

    if (resultado.affectedRows === 0) {
      throw conflicto('COMPRA_NO_CANCELABLE', `La compra ${compraId} ya no está en estado REGISTRADA.`);
    }

    const detalle = await this.detallePorId(compraId);
    if (!detalle) throw noEncontrado('COMPRA_NO_ENCONTRADA', `No existe la compra ${compraId}.`);
    return detalle;
  }

  async obtenerProveedor(fuente: Pool | PoolConnection, id: number): Promise<ProveedorFila | null> {
    const [filas] = await (fuente as PoolConnection).execute<RowDataPacket[]>(
      'SELECT id, nombre, activo FROM proveedores WHERE id = ? LIMIT 1',
      [id],
    );
    return filas.length
      ? { id: Number(filas[0].id), nombre: String(filas[0].nombre), activo: Boolean(filas[0].activo) }
      : null;
  }

  async obtenerUsuario(fuente: Pool | PoolConnection, id: number): Promise<UsuarioFila | null> {
    const [filas] = await (fuente as PoolConnection).execute<RowDataPacket[]>(
      'SELECT id, nombre, activo FROM usuarios WHERE id = ? LIMIT 1',
      [id],
    );
    return filas.length
      ? { id: Number(filas[0].id), nombre: String(filas[0].nombre), activo: Boolean(filas[0].activo) }
      : null;
  }

  async obtenerIngredientes(fuente: Pool | PoolConnection, ids: number[]): Promise<Map<number, IngredienteFila>> {
    const mapa = new Map<number, IngredienteFila>();
    if (!ids.length) return mapa;

    const marcadores = ids.map(() => '?').join(', ');
    const [filas] = await (fuente as PoolConnection).execute<RowDataPacket[]>(
      `SELECT id, nombre, unidad_base AS unidadBase, activo, controla_caducidad AS controlaCaducidad
         FROM ingredientes
        WHERE id IN (${marcadores})`,
      ids,
    );

    for (const f of filas) {
      mapa.set(Number(f.id), {
        id: Number(f.id),
        nombre: String(f.nombre),
        unidadBase: f.unidadBase as UnidadBase,
        activo: Boolean(f.activo),
        controlaCaducidad: Boolean(f.controlaCaducidad),
      });
    }
    return mapa;
  }

  async cargarUnidades(fuente: Pool | PoolConnection): Promise<Map<string, UnidadCatalogo>> {
    const [filas] = await (fuente as PoolConnection).execute<RowDataPacket[]>(
      'SELECT clave, unidad_base AS unidadBase, factor_a_base AS factorABase FROM unidades',
    );

    const mapa = new Map<string, UnidadCatalogo>();
    for (const f of filas) {
      mapa.set(String(f.clave), {
        clave: String(f.clave),
        unidadBase: f.unidadBase as UnidadBase,
        factorABase: Number(f.factorABase),
      });
    }
    return mapa;
  }
}
