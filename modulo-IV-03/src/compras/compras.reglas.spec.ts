import { HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { UnidadCatalogo } from '../comun/unidades.js';
import type {
  CompraEstadoFila,
  IngredienteFila,
  PartidaFila,
  ProveedorFila,
  UsuarioFila,
} from './compras.tipos.js';
import type { LineaRecepcion, NuevaCompra, RecepcionCompra } from './compras.validacion.js';
import {
  construirPayloadIv02,
  estadoRecepcion,
  validarCancelacion,
  validarCreacion,
  validarRecepcion,
} from './compras.reglas.js';

function errorDe(fn: () => unknown): HttpException {
  try {
    fn();
  } catch (error) {
    if (error instanceof HttpException) return error;
    throw error;
  }
  throw new Error('Se esperaba una HttpException.');
}

const unidades = new Map<string, UnidadCatalogo>([
  ['kg', { clave: 'kg', unidadBase: 'kg', factorABase: 1 }],
  ['g', { clave: 'g', unidadBase: 'kg', factorABase: 0.001 }],
  ['l', { clave: 'l', unidadBase: 'l', factorABase: 1 }],
  ['pza', { clave: 'pza', unidadBase: 'pza', factorABase: 1 }],
]);

const ingredientes = new Map<number, IngredienteFila>([
  [10, { id: 10, nombre: 'Aceite', unidadBase: 'l', activo: true, controlaCaducidad: false }],
  [13, { id: 13, nombre: 'Queso', unidadBase: 'kg', activo: true, controlaCaducidad: true }],
]);

const proveedor: ProveedorFila = { id: 2, nombre: 'Frutas y Verduras La Huerta', activo: true };
const usuario: UsuarioFila = { id: 1, nombre: 'Admin', activo: true };

const compra: NuevaCompra = {
  proveedorId: 2,
  fecha: '2026-12-04',
  notaFolio: null,
  usuarioId: 1,
  partidas: [
    { ingredienteId: 10, cantidad: 5, unidad: 'l', costoUnitario: 48 },
    { ingredienteId: 13, cantidad: 2, unidad: 'kg', costoUnitario: 150 },
  ],
};

const partidaAceite: PartidaFila = {
  id: 9,
  ingredienteId: 10,
  ingrediente: 'Aceite',
  unidad: 'l',
  cantidad: '5.000',
  costoUnitario: '48.00',
  controlaCaducidad: false,
};

const partidaQueso: PartidaFila = {
  id: 10,
  ingredienteId: 13,
  ingrediente: 'Queso',
  unidad: 'kg',
  cantidad: '2.000',
  costoUnitario: '150.00',
  controlaCaducidad: true,
};

function linea(overrides: Partial<LineaRecepcion> = {}): LineaRecepcion {
  return {
    partidaId: 9,
    cantidadAceptada: 5,
    cantidadRechazada: 0,
    motivoRechazo: null,
    fechaCaducidad: null,
    codigoLote: null,
    ...overrides,
  };
}

function recepcion(lineas: LineaRecepcion[]): RecepcionCompra {
  return { usuarioId: 1, lineas };
}

describe('validarCreacion', () => {
  it('acepta una compra válida', () => {
    expect(() => validarCreacion(compra, { proveedor, usuario, ingredientes, unidades })).not.toThrow();
  });

  it('rechaza proveedor inactivo', () => {
    const error = errorDe(() =>
      validarCreacion(compra, { proveedor: { ...proveedor, activo: false }, usuario, ingredientes, unidades }),
    );
    expect(error.getResponse()).toMatchObject({ codigo: 'PROVEEDOR_INACTIVO' });
  });

  it('rechaza unidad incompatible', () => {
    const error = errorDe(() =>
      validarCreacion(
        { ...compra, partidas: [{ ingredienteId: 10, cantidad: 1, unidad: 'pza', costoUnitario: 10 }] },
        { proveedor, usuario, ingredientes, unidades },
      ),
    );
    expect(error.getResponse()).toMatchObject({ codigo: 'UNIDAD_INCOMPATIBLE' });
  });

  it('rechaza un total que no cabe en DECIMAL(10,2)', () => {
    const error = errorDe(() =>
      validarCreacion(
        {
          ...compra,
          partidas: [{ ingredienteId: 10, cantidad: 999_999_999.999, unidad: 'l', costoUnitario: 99_999_999.99 }],
        },
        { proveedor, usuario, ingredientes, unidades },
      ),
    );
    expect(error.getResponse()).toMatchObject({ codigo: 'MONTO_INVALIDO' });
  });
});

describe('validarRecepcion', () => {
  it('acepta una recepción completa', () => {
    const lineas = validarRecepcion(
      [partidaAceite, partidaQueso],
      recepcion([linea(), linea({ partidaId: 10, cantidadAceptada: 2, fechaCaducidad: '2026-12-18' })]),
      '2026-12-04',
    );
    expect(lineas).toHaveLength(2);
  });

  it('acepta una recepción parcial con motivo', () => {
    const lineas = validarRecepcion(
      [partidaAceite, partidaQueso],
      recepcion([
        linea(),
        linea({
          partidaId: 10,
          cantidadAceptada: 1.8,
          cantidadRechazada: 0.2,
          motivoRechazo: '2 piezas magulladas',
          fechaCaducidad: '2026-12-18',
        }),
      ]),
      '2026-12-04',
    );
    expect(lineas[1]?.cantidadAceptada).toBe(1.8);
  });

  it('exige exactamente una línea por partida', () => {
    const error = errorDe(() =>
      validarRecepcion([partidaAceite, partidaQueso], recepcion([linea()]), '2026-12-04'),
    );
    expect(error.getResponse()).toMatchObject({ codigo: 'PARTIDAS_INCOMPLETAS' });
  });

  it('rechaza una partida ajena', () => {
    const error = errorDe(() =>
      validarRecepcion(
        [partidaAceite],
        recepcion([linea(), linea({ partidaId: 99 })]),
        '2026-12-04',
      ),
    );
    expect(error.getResponse()).toMatchObject({ codigo: 'PARTIDA_NO_PERTENECE' });
  });

  it('rechaza una suma que no cuadra', () => {
    const error = errorDe(() =>
      validarRecepcion(
        [partidaAceite],
        recepcion([linea({ cantidadAceptada: 4.5, cantidadRechazada: 0.4, motivoRechazo: 'faltó' })]),
        '2026-12-04',
      ),
    );
    expect(error.getResponse()).toMatchObject({ codigo: 'CANTIDAD_NO_CUADRA' });
  });

  it('exige motivo cuando hay rechazo', () => {
    const error = errorDe(() =>
      validarRecepcion(
        [partidaAceite],
        recepcion([linea({ cantidadAceptada: 4, cantidadRechazada: 1 })]),
        '2026-12-04',
      ),
    );
    expect(error.getResponse()).toMatchObject({ codigo: 'MOTIVO_RECHAZO_REQUERIDO' });
  });

  it('exige al menos una cantidad aceptada', () => {
    const error = errorDe(() =>
      validarRecepcion(
        [partidaAceite],
        recepcion([linea({ cantidadAceptada: 0, cantidadRechazada: 5, motivoRechazo: 'todo mal' })]),
        '2026-12-04',
      ),
    );
    expect(error.getResponse()).toMatchObject({ codigo: 'SIN_CANTIDAD_ACEPTADA' });
  });

  it('exige caducidad en ingredientes que la controlan', () => {
    const error = errorDe(() =>
      validarRecepcion(
        [partidaQueso],
        recepcion([linea({ partidaId: 10, cantidadAceptada: 2 })]),
        '2026-12-04',
      ),
    );
    expect(error.getResponse()).toMatchObject({ codigo: 'FECHA_CADUCIDAD_REQUERIDA' });
  });

  it('rechaza caducidad pasada', () => {
    const error = errorDe(() =>
      validarRecepcion(
        [partidaQueso],
        recepcion([linea({ partidaId: 10, cantidadAceptada: 2, fechaCaducidad: '2026-12-01' })]),
        '2026-12-04',
      ),
    );
    expect(error.getResponse()).toMatchObject({ codigo: 'FECHA_CADUCIDAD_PASADA' });
  });

  it('rechaza caducidad en ingredientes que no la controlan', () => {
    const error = errorDe(() =>
      validarRecepcion(
        [partidaAceite],
        recepcion([linea({ fechaCaducidad: '2027-01-01' })]),
        '2026-12-04',
      ),
    );
    expect(error.getResponse()).toMatchObject({ codigo: 'FECHA_CADUCIDAD_NO_APLICA' });
  });
});

describe('estadoRecepcion', () => {
  it('marca RECIBIDA cuando se acepta todo', () => {
    expect(
      estadoRecepcion(
        [partidaAceite, partidaQueso],
        [linea(), linea({ partidaId: 10, cantidadAceptada: 2, fechaCaducidad: '2026-12-18' })],
      ),
    ).toBe('RECIBIDA');
  });

  it('marca RECIBIDA_PARCIAL cuando falta cantidad', () => {
    expect(
      estadoRecepcion(
        [partidaAceite, partidaQueso],
        [
          linea(),
          linea({
            partidaId: 10,
            cantidadAceptada: 1.8,
            cantidadRechazada: 0.2,
            motivoRechazo: 'magulladas',
            fechaCaducidad: '2026-12-18',
          }),
        ],
      ),
    ).toBe('RECIBIDA_PARCIAL');
  });
});

describe('construirPayloadIv02', () => {
  it('solo envía líneas con cantidad aceptada y mapea el lote', () => {
    const payload = construirPayloadIv02(
      4,
      1,
      [partidaAceite, partidaQueso],
      [
        linea(),
        linea({
          partidaId: 10,
          cantidadAceptada: 2,
          fechaCaducidad: '2026-12-18',
          codigoLote: 'LOT-QUE-01',
        }),
      ],
    );

    expect(payload.origenTipo).toBe('RECEPCION');
    expect(payload.origenId).toBe('4');
    expect(payload.lineas).toHaveLength(2);
    expect(payload.lineas[1]).toEqual({
      ingredienteId: 13,
      cantidad: '2.000',
      unidad: 'kg',
      costoUnitario: '150.00',
      fechaCaducidad: '2026-12-18',
      codigo: 'LOT-QUE-01',
    });
  });

  it('omite líneas con aceptada 0', () => {
    const payload = construirPayloadIv02(
      4,
      1,
      [partidaAceite, partidaQueso],
      [
        linea({ partidaId: 10, cantidadAceptada: 0, cantidadRechazada: 2, motivoRechazo: 'todo mal' }),
        linea(),
      ],
    );
    expect(payload.lineas).toHaveLength(1);
    expect(payload.lineas[0]?.ingredienteId).toBe(10);
  });
});

describe('validarCancelacion', () => {
  const compraRegistrada: CompraEstadoFila = { id: 4, estado: 'REGISTRADA' };

  it('permite cancelar una compra REGISTRADA sin lotes', () => {
    expect(() => validarCancelacion(compraRegistrada, usuario, 0)).not.toThrow();
  });

  it('rechaza una compra ya cancelada', () => {
    const error = errorDe(() => validarCancelacion({ id: 4, estado: 'CANCELADA' }, usuario, 0));
    expect(error.getResponse()).toMatchObject({ codigo: 'COMPRA_YA_CANCELADA' });
  });

  it('rechaza una compra recibida', () => {
    const error = errorDe(() => validarCancelacion({ id: 4, estado: 'RECIBIDA' }, usuario, 0));
    expect(error.getResponse()).toMatchObject({ codigo: 'COMPRA_NO_CANCELABLE' });
  });

  it('rechaza una compra con lotes', () => {
    const error = errorDe(() => validarCancelacion(compraRegistrada, usuario, 2));
    expect(error.getResponse()).toMatchObject({ codigo: 'COMPRA_CON_LOTES' });
  });

  it('rechaza un usuario inactivo', () => {
    const error = errorDe(() => validarCancelacion(compraRegistrada, { ...usuario, activo: false }, 0));
    expect(error.getResponse()).toMatchObject({ codigo: 'USUARIO_INVALIDO' });
  });
});
