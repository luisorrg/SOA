import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { MYSQL_POOL } from '../database/mysql.provider.js';
import { ejecutarIdempotente, type ResultadoIdempotente } from './idempotencia.js';
import {
  ROLES,
  aplicarMovimiento,
  bloquearLote,
  exigirUsuario,
  lotesParaConsumo,
  obtenerIngredientes,
  obtenerUnidades,
  resolverAutorizador,
  saldoVencido,
  siguienteOrigen,
  type LoteFila,
  type MovimientoAplicado,
} from './repositorio.js';
import { aMil, asignarFefo, convertirCantidad, deMil, hoyLocal } from './reglas.js';
import type {
  AjusteConteoInput,
  AjusteInput,
  CaducidadInput,
  ConsumoInput,
  ConteoInput,
  EntradasInput,
  FiltrosMovimientos,
  MermaInput,
} from './validacion.js';

const SELECT_MOVIMIENTO = `
  SELECT m.id,
         m.tipo,
         m.lote_id         AS loteId,
         l.codigo          AS loteCodigo,
         m.ingrediente_id  AS ingredienteId,
         i.nombre          AS ingrediente,
         m.cantidad,
         m.unidad,
         m.saldo_anterior  AS saldoAnterior,
         m.saldo_nuevo     AS saldoNuevo,
         m.origen_tipo     AS origenTipo,
         m.origen_id       AS origenId,
         m.motivo,
         m.usuario_id      AS usuarioId,
         u.nombre          AS usuario,
         m.autorizado_por  AS autorizadoPor,
         ua.nombre         AS autorizadoPorNombre,
         m.idempotency_key AS idempotencyKey,
         m.fecha
    FROM movimientos_inventario m
    JOIN lotes l        ON l.id = m.lote_id
    JOIN ingredientes i ON i.id = m.ingrediente_id
    JOIN usuarios u     ON u.id = m.usuario_id
    LEFT JOIN usuarios ua ON ua.id = m.autorizado_por`;

/** Lo que se descontará de un ingrediente: lotes ya bloqueados y cuánto tomar de cada uno. */
interface PasoConsumo {
  ingredienteId: number;
  lotes: Map<number, LoteFila>;
  asignaciones: { loteId: number; cantidadMil: number }[];
}

@Injectable()
export class MovimientosService {
  constructor(@Inject(MYSQL_POOL) private readonly db: Pool) {}

  // =========================================================================
  // ENTRADAS · crean un lote nuevo y su movimiento ENTRADA
  // =========================================================================
  registrarEntradas(llave: string, input: EntradasInput): Promise<ResultadoIdempotente<unknown>> {
    const operacion = input.origenTipo === 'RECEPCION' ? 'RECEPCION' : 'ENTRADA';

    return ejecutarIdempotente(this.db, llave, operacion, input, async (conn) => {
      const hoy = hoyLocal();
      const actor = await exigirUsuario(conn, input.usuarioId, ROLES.ENTRADAS);

      const ingredientes = await obtenerIngredientes(
        conn,
        input.lineas.map((l) => l.ingredienteId),
      );
      const unidades = await obtenerUnidades(conn);

      // Una recepción debe ampararse en una compra real que no esté cancelada.
      let compraId: number | null = null;
      if (input.origenTipo === 'RECEPCION') {
        compraId = Number(input.origenId);
        const [compras] = await conn.execute<RowDataPacket[]>(`SELECT id, estado FROM compras WHERE id = ?`, [
          compraId,
        ]);
        if (!compras.length) throw new NotFoundException(`La compra ${compraId} no existe`);
        if (compras[0].estado === 'CANCELADA') {
          throw new ConflictException(`La compra ${compraId} está cancelada: no se puede recibir mercancía`);
        }
      }

      const movimientos: MovimientoAplicado[] = [];
      for (const [i, linea] of input.lineas.entries()) {
        const ing = ingredientes.get(linea.ingredienteId);
        if (!ing) throw new NotFoundException(`lineas[${i}]: el ingrediente ${linea.ingredienteId} no existe`);
        if (!ing.activo) {
          throw new ConflictException(`lineas[${i}]: el ingrediente "${ing.nombre}" está desactivado`);
        }

        const conv = convertirCantidad(linea.cantidad, linea.unidad, ing.unidadBase, unidades);
        if ('error' in conv) throw new BadRequestException(`lineas[${i}]: ${conv.error}`);

        // Regla de caducidad (F-02): si el ingrediente la controla, la fecha es obligatoria.
        if (ing.controlaCaducidad && !linea.fechaCaducidad) {
          throw new BadRequestException(`lineas[${i}]: "${ing.nombre}" controla caducidad, envía fechaCaducidad`);
        }
        // No se recibe mercancía ya vencida. El inventario inicial sí puede traer lotes vencidos.
        if (input.origenTipo === 'RECEPCION' && linea.fechaCaducidad && linea.fechaCaducidad < hoy) {
          throw new BadRequestException(
            `lineas[${i}]: la fecha de caducidad ${linea.fechaCaducidad} ya pasó; no se puede recibir un lote vencido`,
          );
        }

        // La misma compra no entra dos veces para el mismo ingrediente (RN-20).
        if (input.origenTipo === 'RECEPCION') {
          const [previas] = await conn.execute<RowDataPacket[]>(
            `SELECT id FROM movimientos_inventario
              WHERE tipo = 'ENTRADA' AND origen_tipo = 'RECEPCION' AND origen_id = ? AND ingrediente_id = ?
              LIMIT 1`,
            [input.origenId, ing.id],
          );
          if (previas.length) {
            throw new ConflictException({
              codigo: 'RECEPCION_DUPLICADA',
              message: `La compra ${input.origenId} ya recibió "${ing.nombre}" (movimiento ${previas[0].id}). No se registra dos veces.`,
            });
          }
        }

        // lotes.costo_unitario va por unidad base; la línea trae el costo por la unidad indicada.
        const costoBase = Math.round((linea.costoUnitario / conv.factor) * 100) / 100;

        let loteId: number;
        try {
          const [r] = await conn.execute<ResultSetHeader>(
            `INSERT INTO lotes (ingrediente_id, compra_id, codigo, fecha_caducidad, saldo, unidad, costo_unitario, estado)
             VALUES (?, ?, ?, ?, 0, ?, ?, 'AGOTADO')`,
            [ing.id, compraId, linea.codigo, linea.fechaCaducidad, ing.unidadBase, costoBase],
          );
          loteId = r.insertId;
        } catch (error: any) {
          if (error?.code === 'ER_DUP_ENTRY') {
            throw new ConflictException(
              `lineas[${i}]: ya existe un lote con código "${linea.codigo}" para "${ing.nombre}"`,
            );
          }
          throw error;
        }
        if (!linea.codigo) {
          await conn.execute(`UPDATE lotes SET codigo = ? WHERE id = ?`, [`LOT-${ing.id}-${loteId}`, loteId]);
        }

        const lote = await bloquearLote(conn, loteId);
        movimientos.push(
          await aplicarMovimiento(conn, {
            lote,
            tipo: 'ENTRADA',
            deltaMil: conv.cantidadMil,
            origenTipo: input.origenTipo,
            origenId: input.origenId,
            motivo: input.motivo ?? (input.origenTipo === 'INVENTARIO_INICIAL' ? 'Inventario inicial' : null),
            usuarioId: actor.id,
            autorizadoPor: null,
            llave,
            hoy,
          }),
        );
      }

      return {
        origenTipo: input.origenTipo,
        origenId: input.origenId,
        lotes: movimientos.map((m) => m.loteId),
        movimientos: movimientos.map((m) => m.movimientoId),
        detalle: movimientos,
      };
    });
  }

  // =========================================================================
  // CONSUMOS · salidas por FEFO, todo o nada (INT-01 preparaciones, INT-06 ventas)
  // =========================================================================
  registrarConsumo(llave: string, input: ConsumoInput): Promise<ResultadoIdempotente<unknown>> {
    return ejecutarIdempotente(this.db, llave, 'CONSUMO', input, async (conn) => {
      const hoy = hoyLocal();
      const actor = await exigirUsuario(conn, input.usuarioId, ROLES.CONSUMOS);

      // Segunda barrera contra duplicados: un mismo origen no se consume dos veces
      // aunque alguien mande otra Idempotency-Key.
      const [previos] = await conn.execute<RowDataPacket[]>(
        `SELECT id FROM movimientos_inventario
          WHERE tipo = 'CONSUMO' AND origen_tipo = ? AND origen_id = ?
          LIMIT 1`,
        [input.origenTipo, input.origenId],
      );
      if (previos.length) {
        throw new ConflictException({
          codigo: 'CONSUMO_DUPLICADO',
          message: `El origen ${input.origenTipo} ${input.origenId} ya tiene un consumo registrado (movimiento ${previos[0].id}) con otra Idempotency-Key.`,
        });
      }

      const ingredientes = await obtenerIngredientes(
        conn,
        input.insumos.map((i) => i.ingredienteId),
      );
      const unidades = await obtenerUnidades(conn);

      // Junta los renglones del mismo ingrediente en una sola cantidad (en unidad base).
      const requerido = new Map<number, number>();
      for (const [i, insumo] of input.insumos.entries()) {
        const ing = ingredientes.get(insumo.ingredienteId);
        if (!ing) throw new NotFoundException(`insumos[${i}]: el ingrediente ${insumo.ingredienteId} no existe`);
        const conv = convertirCantidad(insumo.cantidad, insumo.unidad, ing.unidadBase, unidades);
        if ('error' in conv) throw new BadRequestException(`insumos[${i}] (${ing.nombre}): ${conv.error}`);
        requerido.set(ing.id, (requerido.get(ing.id) ?? 0) + conv.cantidadMil);
      }

      // Planea TODO antes de escribir: si algo no alcanza, no se descuenta nada.
      // Se recorre por id de ingrediente ascendente para que dos consumos simultáneos
      // bloqueen los lotes en el mismo orden y no se interbloqueen.
      const plan: PasoConsumo[] = [];
      const faltantes: Record<string, unknown>[] = [];

      for (const ingredienteId of [...requerido.keys()].sort((a, b) => a - b)) {
        const ing = ingredientes.get(ingredienteId)!;
        const necesarioMil = requerido.get(ingredienteId)!;
        const lotes = await lotesParaConsumo(conn, ingredienteId, hoy);
        const { asignaciones, faltanteMil } = asignarFefo(
          lotes.map((l) => ({ id: l.id, saldoMil: aMil(l.saldo) })),
          necesarioMil,
        );

        if (faltanteMil > 0) {
          faltantes.push({
            ingredienteId,
            ingrediente: ing.nombre,
            unidad: ing.unidadBase,
            requerido: deMil(necesarioMil),
            disponible: deMil(necesarioMil - faltanteMil),
            faltante: deMil(faltanteMil),
            // Existe pero está vencido: no cuenta (regla de caducidad).
            vencidoNoUtilizable: await saldoVencido(conn, ingredienteId, hoy),
          });
        } else {
          plan.push({ ingredienteId, lotes: new Map(lotes.map((l) => [l.id, l])), asignaciones });
        }
      }

      if (faltantes.length) {
        throw new ConflictException({
          codigo: 'STOCK_INSUFICIENTE',
          message: 'Stock insuficiente: no se descontó nada. Los lotes vencidos no cuentan como disponibles.',
          origenTipo: input.origenTipo,
          origenId: input.origenId,
          faltantes,
        });
      }

      const movimientos: MovimientoAplicado[] = [];
      for (const paso of plan) {
        for (const a of paso.asignaciones) {
          movimientos.push(
            await aplicarMovimiento(conn, {
              lote: paso.lotes.get(a.loteId)!,
              tipo: 'CONSUMO',
              deltaMil: -a.cantidadMil,
              origenTipo: input.origenTipo,
              origenId: input.origenId,
              motivo: null,
              usuarioId: actor.id,
              autorizadoPor: null,
              llave,
              hoy,
            }),
          );
        }
      }

      return {
        estado: 'CONSUMIDA',
        origenTipo: input.origenTipo,
        origenId: input.origenId,
        movimientos: movimientos.map((m) => m.movimientoId),
        detalle: movimientos,
      };
    });
  }

  // =========================================================================
  // MERMAS · salida autorizada de un lote concreto
  // =========================================================================
  registrarMerma(llave: string, input: MermaInput): Promise<ResultadoIdempotente<unknown>> {
    return ejecutarIdempotente(this.db, llave, 'MERMA', input, async (conn) => {
      const hoy = hoyLocal();
      const actor = await exigirUsuario(conn, input.usuarioId, ROLES.MERMAS);
      const autorizador = await resolverAutorizador(conn, actor, input.autorizadoPor);

      const lote = await bloquearLote(conn, input.loteId);
      const origenId = input.origenId ?? (await siguienteOrigen(conn, 'M', 'MERMA', hoy));

      const movimiento = await aplicarMovimiento(conn, {
        lote,
        tipo: 'MERMA',
        deltaMil: -aMil(input.cantidad),
        origenTipo: 'MERMA',
        origenId,
        motivo: input.motivo,
        usuarioId: actor.id,
        autorizadoPor: autorizador,
        llave,
        hoy,
      });
      return { movimientoId: movimiento.movimientoId, origenId, movimiento };
    });
  }

  // =========================================================================
  // BAJA POR CADUCIDAD · saca del saldo los lotes vencidos
  // =========================================================================
  registrarBajaCaducidad(llave: string, input: CaducidadInput): Promise<ResultadoIdempotente<unknown>> {
    return ejecutarIdempotente(this.db, llave, 'BAJA_CADUCIDAD', input, async (conn) => {
      const hoy = hoyLocal();
      const actor = await exigirUsuario(conn, input.usuarioId, ROLES.CADUCIDAD);

      let ids: number[];
      if (input.loteId !== null) {
        ids = [input.loteId];
      } else {
        const [rows] = await conn.execute<RowDataPacket[]>(
          `SELECT id FROM lotes WHERE saldo > 0 AND fecha_caducidad < ? ORDER BY id`,
          [hoy],
        );
        ids = rows.map((r) => r.id as number);
      }

      const origenId = `C-${hoy.replaceAll('-', '')}`;
      const movimientos: MovimientoAplicado[] = [];
      for (const id of ids) {
        const lote = await bloquearLote(conn, id);
        const vencido = lote.fechaCaducidad !== null && lote.fechaCaducidad < hoy;

        if (input.loteId !== null) {
          // Pedido explícito sobre un lote: debe estar de verdad vencido y con saldo.
          if (!vencido) {
            throw new ConflictException(
              lote.fechaCaducidad
                ? `El lote ${lote.codigo ?? lote.id} vence el ${lote.fechaCaducidad}: todavía no está vencido (hoy es ${hoy})`
                : `El lote ${lote.codigo ?? lote.id} no tiene fecha de caducidad`,
            );
          }
          if (lote.saldo <= 0) throw new ConflictException(`El lote ${lote.codigo ?? lote.id} ya no tiene saldo`);
        } else if (!vencido || lote.saldo <= 0) {
          continue; // cambió entre la búsqueda y el bloqueo
        }

        movimientos.push(
          await aplicarMovimiento(conn, {
            lote,
            tipo: 'CADUCIDAD',
            deltaMil: -aMil(lote.saldo),
            origenTipo: 'CADUCIDAD',
            origenId,
            motivo: input.motivo ?? `Baja por caducidad (venció el ${lote.fechaCaducidad})`,
            usuarioId: actor.id,
            autorizadoPor: null,
            llave,
            hoy,
          }),
        );
      }

      return {
        origenId,
        lotesDadosDeBaja: movimientos.length,
        movimientos: movimientos.map((m) => m.movimientoId),
        detalle: movimientos,
      };
    });
  }

  // =========================================================================
  // AJUSTES · corrección autorizada del saldo de un lote
  // =========================================================================
  registrarAjuste(llave: string, input: AjusteInput): Promise<ResultadoIdempotente<unknown>> {
    return ejecutarIdempotente(this.db, llave, 'AJUSTE', input, async (conn) => {
      const hoy = hoyLocal();
      const actor = await exigirUsuario(conn, input.usuarioId, ROLES.AJUSTES);
      const autorizador = await resolverAutorizador(conn, actor, input.autorizadoPor);

      const lote = await bloquearLote(conn, input.loteId);
      const deltaMil = input.saldoReal !== null ? aMil(input.saldoReal) - aMil(lote.saldo) : aMil(input.diferencia!);
      if (deltaMil === 0) {
        throw new BadRequestException(`El ajuste no cambia nada: el lote ya tiene ${lote.saldo} ${lote.unidad}`);
      }

      const origenId = await siguienteOrigen(conn, 'A', 'AJUSTE', hoy);
      const movimiento = await aplicarMovimiento(conn, {
        lote,
        tipo: 'AJUSTE',
        deltaMil,
        origenTipo: 'AJUSTE',
        origenId,
        motivo: input.motivo,
        usuarioId: actor.id,
        autorizadoPor: autorizador,
        llave,
        hoy,
      });
      return { movimientoId: movimiento.movimientoId, origenId, movimiento };
    });
  }

  // =========================================================================
  // CONTEOS FÍSICOS · se registran sin tocar saldos; un AJUSTE autorizado los aplica
  // =========================================================================
  registrarConteo(llave: string, input: ConteoInput): Promise<ResultadoIdempotente<unknown>> {
    return ejecutarIdempotente(this.db, llave, 'CONTEO', input, async (conn) => {
      const actor = await exigirUsuario(conn, input.usuarioId, ROLES.AJUSTES);

      // Bloquea los lotes en orden ascendente para fijar el saldo del sistema al momento del conteo.
      const lineas: { loteId: number; saldoSistema: number; cantidadContada: number; diferencia: number }[] = [];
      for (const l of [...input.lineas].sort((a, b) => a.loteId - b.loteId)) {
        const lote = await bloquearLote(conn, l.loteId);
        lineas.push({
          loteId: lote.id,
          saldoSistema: lote.saldo,
          cantidadContada: l.cantidadContada,
          diferencia: deMil(aMil(l.cantidadContada) - aMil(lote.saldo)),
        });
      }

      const [c] = await conn.execute<ResultSetHeader>(
        `INSERT INTO conteos (registrado_por, observaciones, estado) VALUES (?, ?, 'REGISTRADO')`,
        [actor.id, input.observaciones],
      );
      for (const l of lineas) {
        await conn.execute(
          `INSERT INTO conteo_lineas (conteo_id, lote_id, saldo_sistema, cantidad_contada, diferencia)
           VALUES (?, ?, ?, ?, ?)`,
          [c.insertId, l.loteId, l.saldoSistema, l.cantidadContada, l.diferencia],
        );
      }
      return {
        id: c.insertId,
        estado: 'REGISTRADO',
        lineasConDiferencia: lineas.filter((l) => l.diferencia !== 0).length,
        lineas,
      };
    });
  }

  /** Aplica como AJUSTE las diferencias de un conteo REGISTRADO y lo marca AJUSTADO. */
  ajustarConteo(llave: string, conteoId: number, input: AjusteConteoInput): Promise<ResultadoIdempotente<unknown>> {
    return ejecutarIdempotente(this.db, llave, 'AJUSTE_CONTEO', { conteoId, ...input }, async (conn) => {
      const hoy = hoyLocal();
      const actor = await exigirUsuario(conn, input.usuarioId, ROLES.AJUSTES);
      const autorizador = await resolverAutorizador(conn, actor, input.autorizadoPor);

      const [conteos] = await conn.execute<RowDataPacket[]>(
        `SELECT id, estado, observaciones FROM conteos WHERE id = ? FOR UPDATE`,
        [conteoId],
      );
      if (!conteos.length) throw new NotFoundException(`El conteo ${conteoId} no existe`);
      if (conteos[0].estado !== 'REGISTRADO') {
        throw new ConflictException(`El conteo ${conteoId} está ${conteos[0].estado}: solo se ajusta un conteo REGISTRADO`);
      }

      const [lineas] = await conn.execute<RowDataPacket[]>(
        `SELECT lote_id AS loteId, diferencia FROM conteo_lineas WHERE conteo_id = ? ORDER BY lote_id`,
        [conteoId],
      );

      const movimientos: MovimientoAplicado[] = [];
      for (const linea of lineas) {
        const deltaMil = aMil(Number(linea.diferencia));
        if (deltaMil === 0) continue;
        const lote = await bloquearLote(conn, linea.loteId);
        movimientos.push(
          await aplicarMovimiento(conn, {
            lote,
            tipo: 'AJUSTE',
            deltaMil,
            origenTipo: 'CONTEO',
            origenId: String(conteoId),
            motivo: input.motivo ?? `Ajuste por conteo físico #${conteoId}`,
            usuarioId: actor.id,
            autorizadoPor: autorizador,
            llave,
            hoy,
          }),
        );
      }

      await conn.execute(`UPDATE conteos SET estado = 'AJUSTADO' WHERE id = ?`, [conteoId]);
      return {
        conteoId,
        estado: 'AJUSTADO',
        movimientos: movimientos.map((m) => m.movimientoId),
        lineasSinDiferencia: lineas.length - movimientos.length,
        detalle: movimientos,
      };
    });
  }

  async descartarConteo(conteoId: number, usuarioId: number) {
    const conn = await this.db.getConnection();
    try {
      await conn.beginTransaction();
      await exigirUsuario(conn, usuarioId, ROLES.AJUSTES);
      const [conteos] = await conn.execute<RowDataPacket[]>(`SELECT id, estado FROM conteos WHERE id = ? FOR UPDATE`, [
        conteoId,
      ]);
      if (!conteos.length) throw new NotFoundException(`El conteo ${conteoId} no existe`);
      if (conteos[0].estado !== 'REGISTRADO') {
        throw new ConflictException(`El conteo ${conteoId} está ${conteos[0].estado}: solo se descarta un conteo REGISTRADO`);
      }
      await conn.execute(`UPDATE conteos SET estado = 'DESCARTADO' WHERE id = ?`, [conteoId]);
      await conn.commit();
      return { conteoId, estado: 'DESCARTADO' };
    } catch (error) {
      await conn.rollback().catch(() => undefined);
      throw error;
    } finally {
      conn.release();
    }
  }

  // =========================================================================
  // CONSULTAS · historial (kardex)
  // =========================================================================
  async listarMovimientos(f: FiltrosMovimientos) {
    const where: string[] = [];
    const params: (string | number)[] = [];
    const filtro = (condicion: string, valor: string | number | undefined) => {
      if (valor === undefined) return;
      where.push(condicion);
      params.push(valor);
    };

    filtro('m.ingrediente_id = ?', f.ingredienteId);
    filtro('m.lote_id = ?', f.loteId);
    filtro('m.usuario_id = ?', f.usuarioId);
    filtro('m.tipo = ?', f.tipo);
    filtro('m.origen_tipo = ?', f.origenTipo);
    filtro('m.origen_id = ?', f.origenId);
    filtro('m.fecha >= ?', f.desde);
    // "hasta" incluye todo ese día.
    filtro('m.fecha < DATE_ADD(?, INTERVAL 1 DAY)', f.hasta);

    const condicion = where.length ? ` WHERE ${where.join(' AND ')}` : '';
    const direccion = f.orden === 'asc' ? 'ASC' : 'DESC';

    const [conteo] = await this.db.execute<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM movimientos_inventario m${condicion}`,
      params,
    );
    // limite y desplazamiento ya son enteros validados: se escriben en el SQL
    // porque los placeholders en LIMIT fallan con algunas versiones de MySQL.
    const [filas] = await this.db.execute<RowDataPacket[]>(
      `${SELECT_MOVIMIENTO}${condicion}
        ORDER BY m.fecha ${direccion}, m.id ${direccion}
        LIMIT ${f.limite} OFFSET ${f.desplazamiento}`,
      params,
    );

    return { total: Number(conteo[0].total), limite: f.limite, desplazamiento: f.desplazamiento, datos: filas };
  }

  async obtenerMovimiento(id: number) {
    const [filas] = await this.db.execute<RowDataPacket[]>(`${SELECT_MOVIMIENTO} WHERE m.id = ?`, [id]);
    if (!filas.length) throw new NotFoundException('Movimiento no encontrado');
    return filas[0];
  }

  async listarConteos(estado?: string) {
    const [filas] = await this.db.execute<RowDataPacket[]>(
      `SELECT c.id, c.fecha, c.estado, c.observaciones,
              c.registrado_por AS registradoPor, u.nombre AS registradoPorNombre,
              COUNT(cl.id) AS lineas,
              COALESCE(SUM(cl.diferencia <> 0), 0) AS lineasConDiferencia
         FROM conteos c
         JOIN usuarios u ON u.id = c.registrado_por
         LEFT JOIN conteo_lineas cl ON cl.conteo_id = c.id
        ${estado ? 'WHERE c.estado = ?' : ''}
        GROUP BY c.id, c.fecha, c.estado, c.observaciones, c.registrado_por, u.nombre
        ORDER BY c.fecha DESC, c.id DESC`,
      estado ? [estado] : [],
    );
    return filas.map((f) => ({ ...f, lineas: Number(f.lineas), lineasConDiferencia: Number(f.lineasConDiferencia) }));
  }

  async obtenerConteo(id: number) {
    const [conteos] = await this.db.execute<RowDataPacket[]>(
      `SELECT c.id, c.fecha, c.estado, c.observaciones,
              c.registrado_por AS registradoPor, u.nombre AS registradoPorNombre
         FROM conteos c JOIN usuarios u ON u.id = c.registrado_por
        WHERE c.id = ?`,
      [id],
    );
    if (!conteos.length) throw new NotFoundException('Conteo no encontrado');
    const [lineas] = await this.db.execute<RowDataPacket[]>(
      `SELECT cl.lote_id AS loteId, l.codigo AS loteCodigo, l.ingrediente_id AS ingredienteId, i.nombre AS ingrediente,
              l.unidad, cl.saldo_sistema AS saldoSistema, cl.cantidad_contada AS cantidadContada, cl.diferencia
         FROM conteo_lineas cl
         JOIN lotes l ON l.id = cl.lote_id
         JOIN ingredientes i ON i.id = l.ingrediente_id
        WHERE cl.conteo_id = ?
        ORDER BY cl.lote_id`,
      [id],
    );
    return { ...conteos[0], lineas };
  }
}

