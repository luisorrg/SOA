import { HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  parsearCancelar,
  parsearCrearCompra,
  parsearFiltrosCompras,
  parsearRecepcion,
} from './compras.validacion.js';

function errorDe(fn: () => unknown): HttpException {
  try {
    fn();
  } catch (error) {
    if (error instanceof HttpException) return error;
    throw error;
  }
  throw new Error('Se esperaba una HttpException.');
}

function compraValida(): Record<string, unknown> {
  return {
    proveedorId: 2,
    fecha: '2026-12-04',
    notaFolio: 'NOT-1',
    usuarioId: 1,
    partidas: [
      { ingredienteId: 10, cantidad: '5', unidad: 'l', costoUnitario: '48' },
      { ingredienteId: 13, cantidad: '2', unidad: 'KG', costoUnitario: '150.00' },
    ],
  };
}

describe('parsearCrearCompra', () => {
  it('normaliza una compra válida', () => {
    const compra = parsearCrearCompra(compraValida());

    expect(compra.proveedorId).toBe(2);
    expect(compra.usuarioId).toBe(1);
    expect(compra.fecha).toBe('2026-12-04');
    expect(compra.notaFolio).toBe('NOT-1');
    expect(compra.partidas).toHaveLength(2);
    expect(compra.partidas[0]).toEqual({ ingredienteId: 10, cantidad: 5, unidad: 'l', costoUnitario: 48 });
    expect(compra.partidas[1]?.unidad).toBe('kg');
  });

  it('convierte notaFolio vacía en null', () => {
    const compra = parsearCrearCompra({ ...compraValida(), notaFolio: '   ' });
    expect(compra.notaFolio).toBeNull();
  });

  it('exige la fecha', () => {
    const datos = compraValida();
    delete datos.fecha;
    expect(errorDe(() => parsearCrearCompra(datos)).getStatus()).toBe(400);
  });

  it('rechaza un ingrediente repetido', () => {
    const datos = compraValida();
    (datos.partidas as Record<string, unknown>[])[1]!.ingredienteId = 10;

    const error = errorDe(() => parsearCrearCompra(datos));
    expect(error.getStatus()).toBe(400);
    expect(error.getResponse()).toMatchObject({ codigo: 'INGREDIENTE_DUPLICADO' });
  });

  it('rechaza cantidades con más de tres decimales', () => {
    const datos = compraValida();
    (datos.partidas as Record<string, unknown>[])[0]!.cantidad = '5.0005';
    expect(errorDe(() => parsearCrearCompra(datos)).getStatus()).toBe(400);
  });

  it('rechaza costos con más de dos decimales', () => {
    const datos = compraValida();
    (datos.partidas as Record<string, unknown>[])[0]!.costoUnitario = '48.001';
    expect(errorDe(() => parsearCrearCompra(datos)).getStatus()).toBe(400);
  });

  it('exige al menos una partida', () => {
    const datos = compraValida();
    datos.partidas = [];
    expect(errorDe(() => parsearCrearCompra(datos)).getStatus()).toBe(400);
  });
});

describe('parsearRecepcion', () => {
  it('normaliza la recepción y aplica cantidadRechazada 0 por defecto', () => {
    const recepcion = parsearRecepcion({
      usuarioId: 1,
      lineas: [
        { partidaId: 9, cantidadAceptada: '5' },
        {
          partidaId: 10,
          cantidadAceptada: '1.8',
          cantidadRechazada: '0.2',
          motivoRechazo: '2 piezas magulladas',
          fechaCaducidad: '2026-12-18',
          codigoLote: 'LOT-QUE-01',
        },
      ],
    });

    expect(recepcion.usuarioId).toBe(1);
    expect(recepcion.lineas[0]).toMatchObject({
      partidaId: 9,
      cantidadAceptada: 5,
      cantidadRechazada: 0,
      motivoRechazo: null,
      fechaCaducidad: null,
      codigoLote: null,
    });
    expect(recepcion.lineas[1]).toMatchObject({
      cantidadAceptada: 1.8,
      cantidadRechazada: 0.2,
      motivoRechazo: '2 piezas magulladas',
      fechaCaducidad: '2026-12-18',
      codigoLote: 'LOT-QUE-01',
    });
  });

  it('rechaza una partida repetida', () => {
    const error = errorDe(() =>
      parsearRecepcion({
        usuarioId: 1,
        lineas: [
          { partidaId: 9, cantidadAceptada: '5' },
          { partidaId: 9, cantidadAceptada: '5' },
        ],
      }),
    );
    expect(error.getResponse()).toMatchObject({ codigo: 'PARTIDA_DUPLICADA' });
  });

  it('rechaza cantidades aceptadas negativas', () => {
    expect(
      errorDe(() =>
        parsearRecepcion({ usuarioId: 1, lineas: [{ partidaId: 9, cantidadAceptada: '-1' }] }),
      ).getStatus(),
    ).toBe(400);
  });

  it('exige al menos una línea', () => {
    expect(errorDe(() => parsearRecepcion({ usuarioId: 1, lineas: [] })).getStatus()).toBe(400);
  });
});

describe('parsearFiltrosCompras', () => {
  it('aplica valores por defecto', () => {
    const filtros = parsearFiltrosCompras({});
    expect(filtros).toMatchObject({
      pagina: 1,
      limite: 20,
      desplazamiento: 0,
      orden: 'fecha',
      direccion: 'desc',
    });
  });

  it('calcula el desplazamiento', () => {
    const filtros = parsearFiltrosCompras({ pagina: '3', limite: '10' });
    expect(filtros.desplazamiento).toBe(20);
  });

  it('rechaza un estado desconocido', () => {
    expect(errorDe(() => parsearFiltrosCompras({ estado: 'PENDIENTE' })).getResponse()).toMatchObject({
      codigo: 'ESTADO_INVALIDO',
    });
  });

  it('rechaza un rango de fechas invertido', () => {
    expect(
      errorDe(() => parsearFiltrosCompras({ desde: '2026-12-10', hasta: '2026-12-01' })).getResponse(),
    ).toMatchObject({ codigo: 'RANGO_FECHAS_INVALIDO' });
  });

  it('rechaza un límite fuera de rango', () => {
    expect(errorDe(() => parsearFiltrosCompras({ limite: '500' })).getStatus()).toBe(400);
  });
});

describe('parsearCancelar', () => {
  it('exige usuarioId', () => {
    expect(errorDe(() => parsearCancelar({})).getStatus()).toBe(400);
  });

  it('normaliza el usuario', () => {
    expect(parsearCancelar({ usuarioId: '1' })).toEqual({ usuarioId: 1 });
  });
});
