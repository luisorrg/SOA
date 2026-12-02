import { MovimientosService } from './movimientos.service.js';
import { hoyLocal, sumarDias } from './reglas.js';
import {
  parsearAjuste,
  parsearAjusteConteo,
  parsearCaducidad,
  parsearConsumo,
  parsearConteo,
  parsearEntradas,
  parsearMerma,
} from './validacion.js';

/**
 * Estas pruebas NO necesitan MySQL: usan una base de datos simulada en memoria que
 * responde a las consultas del servicio y hace cumplir las mismas reglas que las
 * migraciones (CHECK de signo y cuadre del kardex, UNIQUE de idempotency_key+lote,
 * UNIQUE de código de lote) y la atomicidad de la transacción (rollback).
 * La verificación contra MySQL real se hace con docs/pruebas.http.
 */

const HOY = hoyLocal();
const en = (dias: number) => sumarDias(HOY, dias);

interface Lote {
  id: number;
  ingredienteId: number;
  compraId: number | null;
  codigo: string | null;
  fechaCaducidad: string | null;
  saldo: number;
  unidad: string;
  costoUnitario: number;
  estado: string;
  recibidoEn: number;
}

interface Mov {
  id: number;
  tipo: string;
  loteId: number;
  ingredienteId: number;
  cantidad: number;
  unidad: string;
  saldoAnterior: number;
  saldoNuevo: number;
  origenTipo: string;
  origenId: string;
  motivo: string | null;
  usuarioId: number;
  autorizadoPor: number | null;
  llave: string | null;
}

interface Datos {
  lotes: Lote[];
  movs: Mov[];
  llaves: Map<string, { hash: string; status: number; body: string }>;
  conteos: { id: number; estado: string; observaciones: string | null }[];
  lineas: { conteoId: number; loteId: number; saldoSistema: number; contada: number; diferencia: number }[];
  siguienteMov: number;
  siguienteLote: number;
  siguienteConteo: number;
}

const INGREDIENTES = [
  { id: 4, nombre: 'Carne de cerdo', unidadBase: 'kg', controlaCaducidad: 1, activo: 1 },
  { id: 11, nombre: 'Sal', unidadBase: 'kg', controlaCaducidad: 0, activo: 1 },
  { id: 13, nombre: 'Queso amarillo', unidadBase: 'kg', controlaCaducidad: 1, activo: 1 },
  { id: 17, nombre: 'Refresco lata 355ml', unidadBase: 'pza', controlaCaducidad: 1, activo: 1 },
  { id: 99, nombre: 'Descontinuado', unidadBase: 'kg', controlaCaducidad: 0, activo: 0 },
];
const USUARIOS = [
  { id: 1, nombre: 'Propietaria', activo: 1, rol: 'ADMIN' },
  { id: 2, nombre: 'Caja 1', activo: 1, rol: 'CAJERO' },
  { id: 3, nombre: 'Cocina 1', activo: 1, rol: 'COCINA' },
  { id: 4, nombre: 'Almacén 1', activo: 0, rol: 'ALMACEN' },
  { id: 5, nombre: 'Consulta', activo: 1, rol: 'CONSULTA' },
  { id: 6, nombre: 'Almacén 2', activo: 1, rol: 'ALMACEN' },
];
const UNIDADES = [
  { clave: 'kg', unidadBase: 'kg', factorABase: 1 },
  { clave: 'g', unidadBase: 'kg', factorABase: 0.001 },
  { clave: 'l', unidadBase: 'l', factorABase: 1 },
  { clave: 'ml', unidadBase: 'l', factorABase: 0.001 },
  { clave: 'pza', unidadBase: 'pza', factorABase: 1 },
];

function datosIniciales(): Datos {
  const lote = (id: number, ingredienteId: number, codigo: string, fecha: string | null, saldo: number, unidad: string): Lote => ({
    id, ingredienteId, compraId: null, codigo, fechaCaducidad: fecha, saldo, unidad, costoUnitario: 10, estado: 'UTILIZABLE', recibidoEn: id,
  });
  return {
    lotes: [
      lote(1, 4, 'CER-1', en(2), 0.5, 'kg'),
      lote(2, 4, 'CER-2', en(7), 8, 'kg'),
      lote(3, 13, 'QUE-0', en(-3), 0.5, 'kg'), // vencido
      lote(4, 13, 'QUE-1', en(0), 1.2, 'kg'), // vence hoy: todavía sirve
      lote(5, 17, 'REF-1', en(100), 47, 'pza'),
      lote(6, 11, 'SAL-1', null, 3, 'kg'),
    ],
    movs: [],
    llaves: new Map(),
    conteos: [],
    lineas: [],
    siguienteMov: 1,
    siguienteLote: 7,
    siguienteConteo: 1,
  };
}

/** Compara como la BD: DECIMAL(12,3) exacto. */
const mil = (n: number) => Math.round(n * 1000);

function crearBD() {
  let d = datosIniciales();
  let instantanea: string | null = null;
  const errorDup = (mensaje: string) => Object.assign(new Error(mensaje), { code: 'ER_DUP_ENTRY', sqlMessage: mensaje });
  const copia = () =>
    JSON.stringify({ ...d, llaves: [...d.llaves.entries()] });
  const restaurar = (txt: string) => {
    const o = JSON.parse(txt);
    d = { ...o, llaves: new Map(o.llaves) };
  };
  const filaLote = (l: Lote) => ({
    id: l.id, ingredienteId: l.ingredienteId, compraId: l.compraId, codigo: l.codigo, fechaCaducidad: l.fechaCaducidad,
    saldo: l.saldo, unidad: l.unidad, costoUnitario: l.costoUnitario, estado: l.estado,
  });
  const fefo = (a: Lote, b: Lote) => {
    if ((a.fechaCaducidad === null) !== (b.fechaCaducidad === null)) return a.fechaCaducidad === null ? 1 : -1;
    if (a.fechaCaducidad !== b.fechaCaducidad) return (a.fechaCaducidad ?? '') < (b.fechaCaducidad ?? '') ? -1 : 1;
    return a.recibidoEn - b.recibidoEn || a.id - b.id;
  };

  async function execute(sqlCrudo: string, p: any[] = []): Promise<[any, any]> {
    const sql = sqlCrudo.replace(/\s+/g, ' ').trim();
    const r = (rows: any) => [rows, []] as [any, any];

    // ---- idempotency_keys
    if (/FROM idempotency_keys WHERE llave/.test(sql)) {
      const f = d.llaves.get(`${p[0]}|${p[1]}`);
      return r(f ? [{ hash: f.hash, status: f.status, body: f.body }] : []);
    }
    if (/^INSERT INTO idempotency_keys/.test(sql)) {
      const k = `${p[0]}|${p[1]}`;
      if (d.llaves.has(k)) throw errorDup('Duplicate entry for key idempotency_keys.PRIMARY');
      d.llaves.set(k, { hash: p[2], status: 0, body: '{}' });
      return r({});
    }
    if (/^UPDATE idempotency_keys SET/.test(sql)) {
      const f = d.llaves.get(`${p[2]}|${p[3]}`)!;
      f.status = p[0];
      f.body = p[1];
      return r({});
    }

    // ---- catálogos y usuarios
    if (/FROM usuarios u JOIN roles/.test(sql)) return r(USUARIOS.filter((u) => u.id === p[0]));
    if (/FROM ingredientes WHERE id IN/.test(sql)) return r(INGREDIENTES.filter((i) => p.includes(i.id)));
    if (/FROM unidades/.test(sql)) return r(UNIDADES);
    if (/FROM compras WHERE id/.test(sql)) {
      const compras = [{ id: 3, estado: 'REGISTRADA' }, { id: 9, estado: 'CANCELADA' }];
      return r(compras.filter((c) => c.id === p[0]));
    }

    // ---- lotes
    if (/FROM lotes l WHERE l\.id = \? FOR UPDATE/.test(sql)) return r(d.lotes.filter((l) => l.id === p[0]).map(filaLote));
    if (/FROM lotes l WHERE l\.ingrediente_id = \? AND l\.saldo > 0/.test(sql)) {
      const hoy = p[1] as string;
      return r(
        d.lotes
          .filter((l) => l.ingredienteId === p[0] && l.saldo > 0 && (l.fechaCaducidad === null || l.fechaCaducidad >= hoy))
          .sort(fefo)
          .map(filaLote),
      );
    }
    if (/SELECT COALESCE\(SUM\(saldo\), 0\) AS total FROM lotes/.test(sql)) {
      const total = d.lotes
        .filter((l) => l.ingredienteId === p[0] && l.saldo > 0 && l.fechaCaducidad !== null && l.fechaCaducidad < p[1])
        .reduce((s, l) => s + l.saldo, 0);
      return r([{ total }]);
    }
    if (/^SELECT id FROM lotes WHERE saldo > 0 AND fecha_caducidad < \?/.test(sql)) {
      return r(d.lotes.filter((l) => l.saldo > 0 && l.fechaCaducidad !== null && l.fechaCaducidad < p[0]).map((l) => ({ id: l.id })));
    }
    if (/^INSERT INTO lotes/.test(sql)) {
      const [ingredienteId, compraId, codigo, fecha, unidad, costo] = p;
      if (codigo !== null && d.lotes.some((l) => l.ingredienteId === ingredienteId && l.codigo === codigo)) {
        throw errorDup('Duplicate entry for key lotes.uk_lotes_ingrediente_codigo');
      }
      const id = d.siguienteLote++;
      d.lotes.push({ id, ingredienteId, compraId, codigo, fechaCaducidad: fecha, saldo: 0, unidad, costoUnitario: costo, estado: 'AGOTADO', recibidoEn: 1000 + id });
      return r({ insertId: id });
    }
    if (/^UPDATE lotes SET codigo/.test(sql)) {
      d.lotes.find((l) => l.id === p[1])!.codigo = p[0];
      return r({});
    }
    if (/^UPDATE lotes SET saldo/.test(sql)) {
      const l = d.lotes.find((x) => x.id === p[2])!;
      if (p[0] < 0) throw new Error('CHECK chk_lotes_saldo violado');
      l.saldo = p[0];
      l.estado = p[1];
      return r({});
    }

    // ---- movimientos (kardex)
    if (/FROM movimientos_inventario WHERE tipo = 'CONSUMO' AND origen_tipo = \? AND origen_id = \?/.test(sql)) {
      return r(d.movs.filter((m) => m.tipo === 'CONSUMO' && m.origenTipo === p[0] && m.origenId === p[1]).map((m) => ({ id: m.id })));
    }
    if (/FROM movimientos_inventario WHERE tipo = 'ENTRADA' AND origen_tipo = 'RECEPCION'/.test(sql)) {
      return r(d.movs.filter((m) => m.tipo === 'ENTRADA' && m.origenTipo === 'RECEPCION' && m.origenId === p[0] && m.ingredienteId === p[1]).map((m) => ({ id: m.id })));
    }
    if (/SELECT COUNT\(\*\) AS n FROM movimientos_inventario WHERE origen_tipo = \? AND origen_id LIKE \?/.test(sql)) {
      const base = (p[1] as string).replace('%', '');
      return r([{ n: d.movs.filter((m) => m.origenTipo === p[0] && m.origenId.startsWith(base)).length }]);
    }
    if (/^INSERT INTO movimientos_inventario/.test(sql)) {
      const [tipo, loteId, ingredienteId, cantidad, unidad, anterior, nuevo, origenTipo, origenId, motivo, usuarioId, autorizadoPor, llave] = p;
      // Mismos CHECK que la migración 040
      if (mil(nuevo) !== mil(anterior) + mil(cantidad)) throw new Error('CHECK chk_mov_cuadre violado');
      if (anterior < 0 || nuevo < 0) throw new Error('CHECK chk_mov_saldos violado');
      if (tipo === 'ENTRADA' && !(cantidad > 0)) throw new Error('CHECK chk_mov_signo violado');
      if (['CONSUMO', 'MERMA', 'CADUCIDAD'].includes(tipo) && !(cantidad < 0)) throw new Error('CHECK chk_mov_signo violado');
      if (tipo === 'AJUSTE' && cantidad === 0) throw new Error('CHECK chk_mov_signo violado');
      if (['AJUSTE', 'MERMA', 'CADUCIDAD'].includes(tipo) && motivo === null) throw new Error('CHECK chk_mov_motivo violado');
      // UNIQUE (idempotency_key, lote_id)
      if (llave !== null && d.movs.some((m) => m.llave === llave && m.loteId === loteId)) {
        throw errorDup('Duplicate entry for key movimientos_inventario.uk_mov_idempotency_lote');
      }
      const id = d.siguienteMov++;
      d.movs.push({ id, tipo, loteId, ingredienteId, cantidad, unidad, saldoAnterior: anterior, saldoNuevo: nuevo, origenTipo, origenId, motivo, usuarioId, autorizadoPor, llave });
      return r({ insertId: id });
    }

    // ---- conteos
    if (/^INSERT INTO conteos/.test(sql)) {
      const id = d.siguienteConteo++;
      d.conteos.push({ id, estado: 'REGISTRADO', observaciones: p[1] });
      return r({ insertId: id });
    }
    if (/^INSERT INTO conteo_lineas/.test(sql)) {
      d.lineas.push({ conteoId: p[0], loteId: p[1], saldoSistema: p[2], contada: p[3], diferencia: p[4] });
      return r({});
    }
    if (/FROM conteos WHERE id = \? FOR UPDATE/.test(sql)) return r(d.conteos.filter((c) => c.id === p[0]));
    if (/FROM conteo_lineas WHERE conteo_id = \?/.test(sql)) {
      return r(d.lineas.filter((l) => l.conteoId === p[0]).sort((a, b) => a.loteId - b.loteId).map((l) => ({ loteId: l.loteId, diferencia: l.diferencia })));
    }
    if (/^UPDATE conteos SET estado/.test(sql)) {
      const id = p.length ? p[0] : null;
      const c = d.conteos.find((x) => x.id === id)!;
      c.estado = /'AJUSTADO'/.test(sql) ? 'AJUSTADO' : 'DESCARTADO';
      return r({});
    }

    throw new Error(`La BD simulada no conoce esta consulta: ${sql}`);
  }

  const conexion = () => ({
    execute,
    beginTransaction: async () => { instantanea = copia(); },
    commit: async () => { instantanea = null; },
    rollback: async () => { if (instantanea) restaurar(instantanea); instantanea = null; },
    release: () => undefined,
  });
  const pool = { getConnection: async () => conexion(), execute };

  return { pool, datos: () => d };
}

function nuevo() {
  const bd = crearBD();
  const servicio = new MovimientosService(bd.pool as any);
  return { servicio, datos: bd.datos };
}

/** Falla la prueba si la promesa NO es rechazada con un error que cumpla el predicado. */
async function esperarError(promesa: Promise<unknown>, comprobar: (e: any) => void) {
  let error: any;
  try {
    await promesa;
  } catch (e) {
    error = e;
  }
  expect(error).toBeTruthy();
  comprobar(error);
}
const cuerpoError = (e: any) => e.getResponse();

const consumoBase = (extra: object = {}) =>
  parsearConsumo({ usuarioId: 3, origenTipo: 'PREPARACION_LOTE', origenId: 60, insumos: [{ ingredienteId: 4, cantidad: 0.7 }], ...extra });

describe('consumos (FEFO, caducidad, stock insuficiente)', () => {
  it('descuenta primero el lote que caduca antes y completa con el siguiente', async () => {
    const { servicio, datos } = nuevo();
    const r = await servicio.registrarConsumo('prep-60', consumoBase());

    expect(r.reutilizado).toBe(false);
    expect((r.body as any).estado).toBe('CONSUMIDA');
    const [m1, m2] = datos().movs;
    expect([m1.loteId, m1.cantidad, m1.saldoNuevo]).toEqual([1, -0.5, 0]);
    expect([m2.loteId, m2.cantidad, m2.saldoNuevo]).toEqual([2, -0.2, 7.8]);
    expect(datos().lotes[0].estado).toBe('AGOTADO');
    expect(datos().lotes[1].saldo).toBe(7.8);
    // cada movimiento queda vinculado a su origen y a la llave
    expect(m1.origenTipo).toBe('PREPARACION_LOTE');
    expect(m1.origenId).toBe('60');
    expect(m1.llave).toBe('prep-60');
  });

  it('un reintento con la misma llave no vuelve a descontar y devuelve la misma respuesta', async () => {
    const { servicio, datos } = nuevo();
    const primera = await servicio.registrarConsumo('prep-60', consumoBase());
    const segunda = await servicio.registrarConsumo('prep-60', consumoBase());

    expect(segunda.reutilizado).toBe(true);
    expect(segunda.body).toEqual(primera.body);
    expect(datos().movs).toHaveLength(2);
    expect(datos().lotes[1].saldo).toBe(7.8);
  });

  it('la misma llave con otro cuerpo se rechaza', async () => {
    const { servicio } = nuevo();
    await servicio.registrarConsumo('prep-60', consumoBase());
    await esperarError(
      servicio.registrarConsumo('prep-60', consumoBase({ insumos: [{ ingredienteId: 4, cantidad: 1 }] })),
      (e) => expect(cuerpoError(e).codigo).toBe('IDEMPOTENCY_KEY_REUTILIZADA'),
    );
  });

  it('no consume dos veces el mismo origen aunque cambie la llave', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarConsumo('prep-60', consumoBase());
    await esperarError(servicio.registrarConsumo('otra-llave', consumoBase()), (e) =>
      expect(cuerpoError(e).codigo).toBe('CONSUMO_DUPLICADO'),
    );
    expect(datos().movs).toHaveLength(2);
  });

  it('los lotes vencidos no cuentan: rechaza y explica cuánto está vencido', async () => {
    const { servicio, datos } = nuevo();
    // Queso: 1.2 utilizable (vence hoy) + 0.5 vencido. Piden 1.5.
    await esperarError(
      servicio.registrarConsumo('prep-70', consumoBase({ origenId: 70, insumos: [{ ingredienteId: 13, cantidad: 1.5 }] })),
      (e) => {
        const c = cuerpoError(e);
        expect(c.codigo).toBe('STOCK_INSUFICIENTE');
        expect(c.faltantes[0].disponible).toBe(1.2);
        expect(c.faltantes[0].faltante).toBe(0.3);
        expect(c.faltantes[0].vencidoNoUtilizable).toBe(0.5);
      },
    );
    expect(datos().movs).toHaveLength(0);
    expect(datos().lotes.find((l) => l.id === 4)!.saldo).toBe(1.2);
    // La respuesta de error no se guarda: se puede reintentar con la misma llave cuando haya stock.
    expect(datos().llaves.size).toBe(0);
  });

  it('el lote que vence hoy todavía se puede consumir', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarConsumo('prep-71', consumoBase({ origenId: 71, insumos: [{ ingredienteId: 13, cantidad: 1.2 }] }));
    expect(datos().lotes.find((l) => l.id === 4)!.saldo).toBe(0);
    expect(datos().lotes.find((l) => l.id === 3)!.saldo).toBe(0.5); // el vencido no se tocó
  });

  it('todo o nada: si un ingrediente no alcanza, tampoco se descuenta el que sí alcanzaba', async () => {
    const { servicio, datos } = nuevo();
    await esperarError(
      servicio.registrarConsumo(
        'prep-72',
        consumoBase({
          origenId: 72,
          insumos: [
            { ingredienteId: 4, cantidad: 1 },
            { ingredienteId: 13, cantidad: 5 },
          ],
        }),
      ),
      (e) => expect(cuerpoError(e).codigo).toBe('STOCK_INSUFICIENTE'),
    );
    expect(datos().movs).toHaveLength(0);
    expect(datos().lotes[0].saldo).toBe(0.5);
    expect(datos().lotes[1].saldo).toBe(8);
  });

  it('convierte gramos a la unidad base y junta renglones repetidos del mismo ingrediente', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarConsumo(
      'prep-73',
      consumoBase({
        origenId: 73,
        insumos: [
          { ingredienteId: 11, cantidad: 500, unidad: 'g' },
          { ingredienteId: 11, cantidad: 0.25 },
        ],
      }),
    );
    expect(datos().movs).toHaveLength(1);
    expect(datos().movs[0].cantidad).toBe(-0.75);
    expect(datos().lotes.find((l) => l.id === 6)!.saldo).toBe(2.25);
  });

  it('un lote sin fecha de caducidad se consume al final (después de los que sí caducan)', async () => {
    const { servicio, datos } = nuevo();
    // Sal solo tiene un lote sin fecha; agregamos otro con fecha para comprobar el orden.
    datos().lotes.push({ id: 20, ingredienteId: 11, compraId: null, codigo: 'SAL-2', fechaCaducidad: en(30), saldo: 1, unidad: 'kg', costoUnitario: 1, estado: 'UTILIZABLE', recibidoEn: 20 });
    await servicio.registrarConsumo('prep-74', consumoBase({ origenId: 74, insumos: [{ ingredienteId: 11, cantidad: 1.5 }] }));
    expect(datos().movs.map((m) => [m.loteId, m.cantidad])).toEqual([[20, -1], [6, -0.5]]);
  });

  it('rechaza usuarios inactivos, sin permiso o inexistentes', async () => {
    const { servicio, datos } = nuevo();
    await esperarError(servicio.registrarConsumo('k1', consumoBase({ usuarioId: 4 })), (e) => expect(e.message).toContain('inactivo'));
    await esperarError(servicio.registrarConsumo('k2', consumoBase({ usuarioId: 5 })), (e) => expect(e.message).toContain('CONSULTA'));
    await esperarError(servicio.registrarConsumo('k3', consumoBase({ usuarioId: 77 })), (e) => expect(e.message).toContain('usuarioId'));
    expect(datos().movs).toHaveLength(0);
  });

  it('un ingrediente que no existe da 404 y no deja nada a medias', async () => {
    const { servicio, datos } = nuevo();
    await esperarError(
      servicio.registrarConsumo('k4', consumoBase({ insumos: [{ ingredienteId: 4, cantidad: 1 }, { ingredienteId: 555, cantidad: 1 }] })),
      (e) => expect(e.message).toContain('555'),
    );
    expect(datos().movs).toHaveLength(0);
  });
});

describe('entradas', () => {
  const recepcion = (extra: object = {}, linea: object = {}) =>
    parsearEntradas({
      usuarioId: 1,
      origenTipo: 'RECEPCION',
      origenId: 3,
      lineas: [{ ingredienteId: 4, cantidad: 5, costoUnitario: 120, fechaCaducidad: en(10), ...linea }],
      ...extra,
    });

  it('crea un lote nuevo con su movimiento ENTRADA y un código automático', async () => {
    const { servicio, datos } = nuevo();
    const r = await servicio.registrarEntradas('recepcion-compra-3', recepcion());
    const lote = datos().lotes.at(-1)!;
    expect(lote.codigo).toBe(`LOT-4-${lote.id}`);
    expect(lote.compraId).toBe(3);
    expect(lote.saldo).toBe(5);
    expect(lote.estado).toBe('UTILIZABLE');
    const m = datos().movs[0];
    expect([m.tipo, m.cantidad, m.saldoAnterior, m.saldoNuevo, m.origenTipo, m.origenId]).toEqual(['ENTRADA', 5, 0, 5, 'RECEPCION', '3']);
    expect((r.body as any).lotes).toEqual([lote.id]);
  });

  it('un reintento con la misma llave no crea otro lote', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarEntradas('recepcion-compra-3', recepcion());
    const segunda = await servicio.registrarEntradas('recepcion-compra-3', recepcion());
    expect(segunda.reutilizado).toBe(true);
    expect(datos().lotes).toHaveLength(7);
    expect(datos().movs).toHaveLength(1);
  });

  it('la misma compra no entra dos veces para el mismo ingrediente aunque cambie la llave', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarEntradas('recepcion-compra-3', recepcion());
    await esperarError(servicio.registrarEntradas('otra', recepcion()), (e) =>
      expect(cuerpoError(e).codigo).toBe('RECEPCION_DUPLICADA'),
    );
    expect(datos().lotes).toHaveLength(7);
  });

  it('un ingrediente que controla caducidad exige fecha', async () => {
    const { servicio } = nuevo();
    await esperarError(servicio.registrarEntradas('k1', recepcion({}, { fechaCaducidad: null })), (e) =>
      expect(e.message).toContain('fechaCaducidad'),
    );
  });

  it('no se recibe un lote ya vencido, pero el inventario inicial sí puede traerlo', async () => {
    const { servicio, datos } = nuevo();
    await esperarError(servicio.registrarEntradas('k2', recepcion({}, { fechaCaducidad: en(-1) })), (e) =>
      expect(e.message).toContain('vencido'),
    );
    await servicio.registrarEntradas(
      'inicial-1',
      parsearEntradas({
        usuarioId: 1,
        origenTipo: 'INVENTARIO_INICIAL',
        lineas: [{ ingredienteId: 13, cantidad: 0.4, fechaCaducidad: en(-5), codigo: 'QUE-OLD' }],
      }),
    );
    const lote = datos().lotes.at(-1)!;
    expect(lote.estado).toBe('VENCIDO');
    expect(datos().movs[0].motivo).toBe('Inventario inicial');
  });

  it('convierte el costo a unidad base cuando la línea viene en gramos', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarEntradas('k3', recepcion({}, { ingredienteId: 11, cantidad: 2000, unidad: 'g', costoUnitario: 0.015, fechaCaducidad: null }));
    const lote = datos().lotes.at(-1)!;
    expect(lote.saldo).toBe(2); // 2000 g = 2 kg
    expect(lote.costoUnitario).toBe(15); // 0.015 por g = 15 por kg
  });

  it('rechaza compra inexistente, cancelada, código duplicado, ingrediente desactivado y rol sin permiso', async () => {
    const { servicio, datos } = nuevo();
    await esperarError(servicio.registrarEntradas('a', recepcion({ origenId: 404 })), (e) => expect(e.message).toContain('404'));
    await esperarError(servicio.registrarEntradas('b', recepcion({ origenId: 9 })), (e) => expect(e.message).toContain('cancelada'));
    await esperarError(servicio.registrarEntradas('c', recepcion({}, { codigo: 'CER-1' })), (e) => expect(e.message).toContain('CER-1'));
    await esperarError(servicio.registrarEntradas('d', recepcion({}, { ingredienteId: 99, fechaCaducidad: null })), (e) => expect(e.message).toContain('desactivado'));
    await esperarError(servicio.registrarEntradas('e', recepcion({ usuarioId: 3 })), (e) => expect(e.message).toContain('COCINA'));
    expect(datos().movs).toHaveLength(0);
    expect(datos().lotes).toHaveLength(6); // ni un lote a medias
  });

  it('una recepción de varias líneas es atómica: si falla la segunda, no entra ninguna', async () => {
    const { servicio, datos } = nuevo();
    await esperarError(
      servicio.registrarEntradas(
        'multi',
        parsearEntradas({
          usuarioId: 1,
          origenTipo: 'RECEPCION',
          origenId: 3,
          lineas: [
            { ingredienteId: 4, cantidad: 1, fechaCaducidad: en(5) },
            { ingredienteId: 13, cantidad: 1 }, // falta fecha
          ],
        }),
      ),
      () => undefined,
    );
    expect(datos().lotes).toHaveLength(6);
    expect(datos().movs).toHaveLength(0);
  });
});

describe('mermas', () => {
  const merma = (extra: object = {}) =>
    parsearMerma({ usuarioId: 3, autorizadoPor: 1, loteId: 5, cantidad: 2, motivo: 'Latas golpeadas', ...extra });

  it('descuenta del lote con motivo, autorizador y folio de origen', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarMerma('merma-0001', merma());
    const m = datos().movs[0];
    expect([m.tipo, m.cantidad, m.saldoNuevo, m.motivo, m.autorizadoPor]).toEqual(['MERMA', -2, 45, 'Latas golpeadas', 1]);
    expect(m.origenId).toBe(`M-${HOY.replaceAll('-', '')}-0001`);
    expect(datos().lotes.find((l) => l.id === 5)!.saldo).toBe(45);
  });

  it('exige autorizador si quien opera no es ADMIN; un ADMIN se autoriza solo', async () => {
    const { servicio, datos } = nuevo();
    await esperarError(servicio.registrarMerma('a', merma({ autorizadoPor: undefined })), (e) => expect(e.message).toContain('autorizadoPor'));
    await esperarError(servicio.registrarMerma('b', merma({ autorizadoPor: 3 })), (e) => expect(e.message).toContain('ADMIN'));
    await servicio.registrarMerma('c', merma({ usuarioId: 1, autorizadoPor: undefined }));
    expect(datos().movs[0].autorizadoPor).toBe(1);
  });

  it('no permite mermar más de lo que tiene el lote', async () => {
    const { servicio, datos } = nuevo();
    await esperarError(servicio.registrarMerma('d', merma({ cantidad: 48 })), (e) =>
      expect(cuerpoError(e).codigo).toBe('STOCK_INSUFICIENTE'),
    );
    expect(datos().movs).toHaveLength(0);
  });

  it('los folios de origen avanzan: M-…-0001, M-…-0002', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarMerma('m1', merma());
    await servicio.registrarMerma('m2', merma());
    expect(datos().movs.map((m) => m.origenId.slice(-4))).toEqual(['0001', '0002']);
  });
});

describe('baja por caducidad', () => {
  it('da de baja un lote vencido completo y queda AGOTADO', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarBajaCaducidad('cad-1', parsearCaducidad({ usuarioId: 6, loteId: 3 }));
    const m = datos().movs[0];
    expect([m.tipo, m.cantidad, m.saldoNuevo, m.origenTipo]).toEqual(['CADUCIDAD', -0.5, 0, 'CADUCIDAD']);
    expect(m.motivo).toContain('Baja por caducidad');
    expect(datos().lotes.find((l) => l.id === 3)!.estado).toBe('AGOTADO');
  });

  it('un lote que todavía no vence no se puede dar de baja', async () => {
    const { servicio, datos } = nuevo();
    await esperarError(servicio.registrarBajaCaducidad('cad-2', parsearCaducidad({ usuarioId: 6, loteId: 4 })), (e) =>
      expect(e.message).toContain('todavía no está vencido'),
    );
    await esperarError(servicio.registrarBajaCaducidad('cad-3', parsearCaducidad({ usuarioId: 6, loteId: 6 })), (e) =>
      expect(e.message).toContain('no tiene fecha'),
    );
    expect(datos().movs).toHaveLength(0);
  });

  it('sin loteId da de baja todos los vencidos con saldo y solo esos', async () => {
    const { servicio, datos } = nuevo();
    const r = await servicio.registrarBajaCaducidad('cad-4', parsearCaducidad({ usuarioId: 1 }));
    expect((r.body as any).lotesDadosDeBaja).toBe(1);
    expect(datos().movs.map((m) => m.loteId)).toEqual([3]);
    // Segunda barrida con otra llave: ya no hay nada vencido con saldo.
    const r2 = await servicio.registrarBajaCaducidad('cad-5', parsearCaducidad({ usuarioId: 1 }));
    expect((r2.body as any).lotesDadosDeBaja).toBe(0);
  });
});

describe('ajustes', () => {
  const ajuste = (extra: object = {}) =>
    parsearAjuste({ usuarioId: 6, autorizadoPor: 1, loteId: 2, saldoReal: 7.9, motivo: 'Conteo de cierre', ...extra });

  it('con saldoReal calcula la diferencia contra el saldo actual', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarAjuste('aj-1', ajuste());
    const m = datos().movs[0];
    expect([m.tipo, m.cantidad, m.saldoAnterior, m.saldoNuevo, m.autorizadoPor]).toEqual(['AJUSTE', -0.1, 8, 7.9, 1]);
    expect(m.origenId).toBe(`A-${HOY.replaceAll('-', '')}-0001`);
  });

  it('con diferencia positiva sube el saldo', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarAjuste('aj-2', ajuste({ saldoReal: undefined, diferencia: 0.25 }));
    expect(datos().lotes.find((l) => l.id === 2)!.saldo).toBe(8.25);
  });

  it('rechaza un ajuste sin cambio, un saldo negativo y un usuario sin autorizador', async () => {
    const { servicio, datos } = nuevo();
    await esperarError(servicio.registrarAjuste('a', ajuste({ saldoReal: 8 })), (e) => expect(e.message).toContain('no cambia nada'));
    await esperarError(servicio.registrarAjuste('b', ajuste({ saldoReal: undefined, diferencia: -9 })), (e) =>
      expect(cuerpoError(e).codigo).toBe('STOCK_INSUFICIENTE'),
    );
    await esperarError(servicio.registrarAjuste('c', ajuste({ autorizadoPor: undefined })), (e) => expect(e.message).toContain('autorizadoPor'));
    expect(datos().movs).toHaveLength(0);
  });
});

describe('conteos físicos', () => {
  const conteo = () =>
    parsearConteo({
      usuarioId: 6,
      observaciones: 'Cierre de cámara',
      lineas: [
        { loteId: 2, cantidadContada: 7.9 },
        { loteId: 1, cantidadContada: 0.5 },
      ],
    });

  it('registrar un conteo no cambia saldos y guarda la diferencia de cada lote', async () => {
    const { servicio, datos } = nuevo();
    const r = await servicio.registrarConteo('conteo-1', conteo());
    expect((r.body as any).lineasConDiferencia).toBe(1);
    expect(datos().lineas.map((l) => [l.loteId, l.saldoSistema, l.contada, l.diferencia])).toEqual([
      [1, 0.5, 0.5, 0],
      [2, 8, 7.9, -0.1],
    ]);
    expect(datos().movs).toHaveLength(0);
    expect(datos().lotes[1].saldo).toBe(8);
  });

  it('ajustar aplica solo las diferencias, enlaza el movimiento al conteo y lo marca AJUSTADO', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarConteo('conteo-1', conteo());
    const r = await servicio.ajustarConteo('ajuste-conteo-1', 1, parsearAjusteConteo({ usuarioId: 6, autorizadoPor: 1 }));

    const m = datos().movs[0];
    expect([m.tipo, m.loteId, m.cantidad, m.origenTipo, m.origenId, m.autorizadoPor]).toEqual(['AJUSTE', 2, -0.1, 'CONTEO', '1', 1]);
    expect(datos().movs).toHaveLength(1);
    expect((r.body as any).lineasSinDiferencia).toBe(1);
    expect(datos().conteos[0].estado).toBe('AJUSTADO');
    expect(datos().lotes[1].saldo).toBe(7.9);
  });

  it('un conteo ya ajustado no se puede ajustar otra vez con otra llave; con la misma, devuelve lo mismo', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarConteo('conteo-1', conteo());
    const body = parsearAjusteConteo({ usuarioId: 6, autorizadoPor: 1 });
    await servicio.ajustarConteo('ajuste-conteo-1', 1, body);

    await esperarError(servicio.ajustarConteo('otra', 1, body), (e) => expect(e.message).toContain('AJUSTADO'));
    const repetida = await servicio.ajustarConteo('ajuste-conteo-1', 1, body);
    expect(repetida.reutilizado).toBe(true);
    expect(datos().movs).toHaveLength(1);
  });

  it('descartar deja el conteo sin efecto y ya no se puede ajustar', async () => {
    const { servicio, datos } = nuevo();
    await servicio.registrarConteo('conteo-1', conteo());
    expect(await servicio.descartarConteo(1, 6)).toEqual({ conteoId: 1, estado: 'DESCARTADO' });
    await esperarError(servicio.ajustarConteo('x', 1, parsearAjusteConteo({ usuarioId: 6, autorizadoPor: 1 })), (e) =>
      expect(e.message).toContain('DESCARTADO'),
    );
    expect(datos().movs).toHaveLength(0);
  });
});

describe('integridad del kardex', () => {
  it('después de varias operaciones, saldo del lote = suma de sus movimientos', async () => {
    const { servicio, datos } = nuevo();
    // Parte de un kardex coherente: un movimiento inicial por lote con el saldo de arranque.
    for (const l of datos().lotes) {
      datos().movs.push({
        id: datos().siguienteMov++, tipo: 'ENTRADA', loteId: l.id, ingredienteId: l.ingredienteId, cantidad: l.saldo, unidad: l.unidad,
        saldoAnterior: 0, saldoNuevo: l.saldo, origenTipo: 'INVENTARIO_INICIAL', origenId: 'INICIAL', motivo: 'Inventario inicial',
        usuarioId: 1, autorizadoPor: 1, llave: null,
      });
    }
    await servicio.registrarConsumo('p1', consumoBase());
    await servicio.registrarMerma('m1', parsearMerma({ usuarioId: 1, loteId: 5, cantidad: 3, motivo: 'Rotura' }));
    await servicio.registrarAjuste('a1', parsearAjuste({ usuarioId: 1, loteId: 6, diferencia: -0.5, motivo: 'Derrame' }));
    await servicio.registrarBajaCaducidad('c1', parsearCaducidad({ usuarioId: 1 }));

    for (const l of datos().lotes) {
      const suma = datos().movs.filter((m) => m.loteId === l.id).reduce((s, m) => s + Math.round(m.cantidad * 1000), 0);
      expect(Math.round(l.saldo * 1000)).toBe(suma);
    }
  });
});
