import {
  exigirLlave,
  parsearAjuste,
  parsearConsumo,
  parsearEntradas,
  parsearFiltros,
  parsearMerma,
} from './validacion.js';

describe('Idempotency-Key', () => {
  it('es obligatoria', () => {
    expect(() => exigirLlave(undefined)).toThrow('Idempotency-Key');
    expect(() => exigirLlave('   ')).toThrow('Idempotency-Key');
  });
  it('solo acepta caracteres seguros', () => {
    expect(exigirLlave('prep-60')).toBe('prep-60');
    expect(exigirLlave('venta-1-bebidas')).toBe('venta-1-bebidas');
    expect(() => exigirLlave('con espacio')).toThrow();
    expect(() => exigirLlave('x'.repeat(101))).toThrow();
  });
});

describe('parsearConsumo', () => {
  const base = {
    usuarioId: 3,
    origenTipo: 'PREPARACION_LOTE',
    origenId: 60,
    insumos: [{ ingredienteId: 4, cantidad: 1.5 }],
  };

  it('acepta un consumo válido y guarda origenId como texto', () => {
    const r = parsearConsumo(base);
    expect(r.origenId).toBe('60');
    expect(r.insumos[0]).toEqual({ ingredienteId: 4, cantidad: 1.5, unidad: null });
  });
  it('rechaza origen desconocido, lista vacía y cantidades inválidas', () => {
    expect(() => parsearConsumo({ ...base, origenTipo: 'COMPRA' })).toThrow('origenTipo');
    expect(() => parsearConsumo({ ...base, insumos: [] })).toThrow('insumos');
    expect(() => parsearConsumo({ ...base, insumos: [{ ingredienteId: 4, cantidad: 0 }] })).toThrow('cantidad');
    expect(() => parsearConsumo({ ...base, insumos: [{ ingredienteId: 4, cantidad: 1.2345 }] })).toThrow('3 decimales');
    expect(() => parsearConsumo({ ...base, usuarioId: 'abc' })).toThrow('usuarioId');
  });
});

describe('parsearEntradas', () => {
  const linea = { ingredienteId: 13, cantidad: 2, costoUnitario: 150, fechaCaducidad: '2026-12-20' };

  it('una recepción exige el id de la compra como origenId', () => {
    expect(() => parsearEntradas({ usuarioId: 1, origenTipo: 'RECEPCION', lineas: [linea] })).toThrow('origenId');
    const r = parsearEntradas({ usuarioId: 1, origenTipo: 'RECEPCION', origenId: 3, lineas: [linea] });
    expect(r.origenId).toBe('3');
  });
  it('rechaza fechas inexistentes y el mismo ingrediente repetido en una recepción', () => {
    expect(() =>
      parsearEntradas({
        usuarioId: 1,
        origenTipo: 'RECEPCION',
        origenId: 3,
        lineas: [{ ...linea, fechaCaducidad: '2026-02-30' }],
      }),
    ).toThrow('fechaCaducidad');
    expect(() =>
      parsearEntradas({ usuarioId: 1, origenTipo: 'RECEPCION', origenId: 3, lineas: [linea, linea] }),
    ).toThrow('repetido');
  });
  it('el inventario inicial usa INICIAL como origenId por defecto', () => {
    const r = parsearEntradas({ usuarioId: 1, origenTipo: 'INVENTARIO_INICIAL', lineas: [linea] });
    expect(r.origenId).toBe('INICIAL');
  });
});

describe('parsearMerma y parsearAjuste', () => {
  it('la merma exige motivo', () => {
    expect(() => parsearMerma({ usuarioId: 3, loteId: 1, cantidad: 1 })).toThrow('motivo');
  });
  it('el ajuste acepta saldoReal o diferencia, nunca los dos ni ninguno', () => {
    const base = { usuarioId: 1, loteId: 1, motivo: 'Conteo' };
    expect(parsearAjuste({ ...base, saldoReal: 5.9 }).saldoReal).toBe(5.9);
    expect(parsearAjuste({ ...base, diferencia: -0.5 }).diferencia).toBe(-0.5);
    expect(() => parsearAjuste(base)).toThrow('exactamente uno');
    expect(() => parsearAjuste({ ...base, saldoReal: 5, diferencia: 1 })).toThrow('exactamente uno');
    expect(() => parsearAjuste({ ...base, diferencia: 0 })).toThrow('distinto de 0');
  });
});

describe('parsearFiltros', () => {
  it('aplica valores por defecto', () => {
    const f = parsearFiltros({});
    expect(f.limite).toBe(50);
    expect(f.orden).toBe('desc');
    expect(f.desplazamiento).toBe(0);
  });
  it('valida tipo, fechas y rangos', () => {
    expect(() => parsearFiltros({ tipo: 'ROBO' })).toThrow('tipo');
    expect(() => parsearFiltros({ desde: '2026-12-02', hasta: '2026-12-01' })).toThrow('posterior');
    expect(() => parsearFiltros({ limite: '500' })).toThrow('limite');
    expect(parsearFiltros({ ingredienteId: '4', origenTipo: 'PREPARACION_LOTE', origenId: '60' }).ingredienteId).toBe(4);
  });
});
